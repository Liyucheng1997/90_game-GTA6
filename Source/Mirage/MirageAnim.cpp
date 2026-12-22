#include "MirageAnim.h"
#include "Animation/AnimNodeBase.h"
#include "Animation/AnimSequence.h"
#include "Animation/AnimationPoseData.h"
#include "AnimationRuntime.h"
#include "BonePose.h"

UMirageClips* UMirageClips::Get()
{
	static UMirageClips* S = nullptr; if (S) return S;
	S = NewObject<UMirageClips>(); S->AddToRoot();
	static const TCHAR* L[][2] = {
		{ TEXT("Idle"), TEXT("Unarmed/MM_Idle") }, { TEXT("WalkF"), TEXT("Unarmed/Walk/MF_Unarmed_Walk_Fwd") }, { TEXT("JogF"), TEXT("Unarmed/Jog/MF_Unarmed_Jog_Fwd") }, { TEXT("Fall"), TEXT("Unarmed/Jump/MM_Fall_Loop") },
		{ TEXT("Jump"), TEXT("Unarmed/Jump/MM_Jump") }, { TEXT("Land"), TEXT("Unarmed/Jump/MM_Land") }, { TEXT("Hit1"), TEXT("Unarmed/Attack/MM_Attack_01") }, { TEXT("Hit2"), TEXT("Unarmed/Attack/MM_Attack_02") }, { TEXT("Hit3"), TEXT("Unarmed/Attack/MM_Attack_03") },
		{ TEXT("PAim"), TEXT("Pistol/MF_Pistol_Idle_ADS") }, { TEXT("PFire"), TEXT("Pistol/MM_Pistol_Fire") }, { TEXT("PReload"), TEXT("Pistol/MM_Pistol_Reload") }, { TEXT("PWalkF"), TEXT("Pistol/Walk/MF_Pistol_Walk_Fwd") }, { TEXT("PWalkB"), TEXT("Pistol/Walk/MF_Pistol_Walk_Bwd") }, { TEXT("PWalkL"), TEXT("Pistol/Walk/MF_Pistol_Walk_Left") }, { TEXT("PWalkR"), TEXT("Pistol/Walk/MF_Pistol_Walk_Right") },
		{ TEXT("RAim"), TEXT("Rifle/MF_Rifle_Idle_ADS") }, { TEXT("RFire"), TEXT("Rifle/MM_Rifle_Fire") }, { TEXT("RReload"), TEXT("Rifle/MM_Rifle_Reload") }, { TEXT("Flinch1"), TEXT("Rifle/HitReact/MM_HitReact_Front_Med_01") }, { TEXT("Flinch2"), TEXT("Rifle/HitReact/MM_HitReact_Back_Med_01") }, { TEXT("DeathF"), TEXT("Death/MM_Death_Front_01") }, { TEXT("DeathB"), TEXT("Death/MM_Death_Back_01") } };
	for (auto& R : L)
	{
		const FString P = FString::Printf(TEXT("/Game/Characters/Mannequins/Anims/%s"), R[1]); FString N; P.Split(TEXT("/"), nullptr, &N, ESearchCase::IgnoreCase, ESearchDir::FromEnd);
		UAnimSequence* A = LoadObject<UAnimSequence>(nullptr, *(P + TEXT(".") + N)); if (!A) { UE_LOG(LogTemp, Warning, TEXT("MIRAGE clip missing %s"), *P); continue; }
		S->Map.Add(R[0], A); const float D = A->ExtractRootMotionFromRange(0, A->GetPlayLength(), FAnimExtractContext()).GetTranslation().Size2D(); S->Speed.Add(R[0], D / FMath::Max(A->GetPlayLength(), .01f));
		UE_LOG(LogTemp, Display, TEXT("MIRAGE clip %s len %.2f speed %.0f"), R[0], A->GetPlayLength(), S->Speed[R[0]]);
	}
	return S;
}

void FMirageAnimProxy::PreUpdate(UAnimInstance* I, float Dt) { FAnimInstanceProxy::PreUpdate(I, Dt); In = CastChecked<UMirageAnim>(I)->In; }

static void Sample(const FMirageLayer& L, FCompactPose& P, const FBoneContainer& C)
{
	P.SetBoneContainer(&C); FBlendedCurve Cv; Cv.InitFrom(C); UE::Anim::FStackAttributeContainer At; FAnimationPoseData D(P, Cv, At);
	const float Len = L.Seq->GetPlayLength(); const double T = L.bLoop ? FMath::Fmod(L.Time, Len) : FMath::Clamp(L.Time, 0.f, Len - .001f);
	L.Seq->GetAnimationPose(D, FAnimExtractContext(T, true, FDeltaTimeRecord(), L.bLoop));
	P[FCompactPoseBoneIndex(0)].SetTranslation(FVector::ZeroVector);
}

bool FMirageAnimProxy::Evaluate(FPoseContext& Out)
{
	const FBoneContainer& C = Out.Pose.GetBoneContainer(); bool bAny = false; float Sum = 0;
	for (const FMirageLayer& L : In.Base)
	{
		if (!L.Seq || L.Weight < .004f) continue; Sum += L.Weight;
		if (!bAny) { Sample(L, Out.Pose, C); bAny = true; continue; }
		FCompactPose Q; Sample(L, Q, C); const float A = L.Weight / Sum;
		for (const FCompactPoseBoneIndex B : Out.Pose.ForEachBoneIndex()) { FTransform& X = Out.Pose[B]; FTransform Y = Q[B]; X.Blend(X, Y, A); }
	}
	if (!bAny) { Out.ResetToRefPose(); return true; }
	auto Bone = [&C](const TCHAR* N) { const int32 M = C.GetPoseBoneIndexForBoneName(FName(N)); return M == INDEX_NONE ? FCompactPoseBoneIndex(INDEX_NONE) : C.MakeCompactPoseIndex(FMeshPoseBoneIndex(M)); };
	if (In.Upper.Seq && In.Upper.Weight > .004f)
	{
		FCompactPose Q; Sample(In.Upper, Q, C); const FCompactPoseBoneIndex S1 = Bone(TEXT("spine_01")), S3 = Bone(TEXT("spine_03")); TArray<uint8, TInlineAllocator<256>> Lv; Lv.SetNumZeroed(Out.Pose.GetNumBones());
		for (const FCompactPoseBoneIndex B : Out.Pose.ForEachBoneIndex())
		{
			const FCompactPoseBoneIndex Pr = C.GetParentBoneIndex(B); uint8 V = Pr.GetInt() >= 0 ? Lv[Pr.GetInt()] : 0; if (B == S1) V = 1; else if (B == S3) V = 2; Lv[B.GetInt()] = V;
			if (V) { FTransform& X = Out.Pose[B]; const FTransform Y = Q[B]; X.Blend(X, Y, In.Upper.Weight * (V == 1 ? .5f : 1.f)); }
		}
	}
	if (FMath::Abs(In.Pitch) > .3f || In.HandsUp > .01f || FMath::Abs(In.Lean) > .3f)
	{
		FCSPose<FCompactPose> CS; CS.InitPose(Out.Pose);
		auto Rot = [&](const TCHAR* N, const FQuat& Q) { const FCompactPoseBoneIndex B = Bone(N); if (B.GetInt() < 0) return; FTransform T = CS.GetComponentSpaceTransform(B); T.SetRotation(Q * T.GetRotation()); CS.SetComponentSpaceTransform(B, T); };
		const FVector Side(1, 0, 0), Fwd(0, 1, 0);                     // the mesh faces +y
		if (FMath::Abs(In.Lean) > .3f) Rot(TEXT("spine_01"), FQuat(Fwd, FMath::DegreesToRadians(In.Lean)));
		if (FMath::Abs(In.Pitch) > .3f) for (const TCHAR* N : { TEXT("spine_02"), TEXT("spine_03"), TEXT("spine_04"), TEXT("spine_05") }) Rot(N, FQuat(Side, FMath::DegreesToRadians(In.Pitch * .25f)));
		if (In.HandsUp > .01f)
		{
			Rot(TEXT("upperarm_l"), FQuat(Fwd, FMath::DegreesToRadians(-105.f * In.HandsUp))); Rot(TEXT("upperarm_r"), FQuat(Fwd, FMath::DegreesToRadians(105.f * In.HandsUp)));
			Rot(TEXT("lowerarm_l"), FQuat(Fwd, FMath::DegreesToRadians(-55.f * In.HandsUp))); Rot(TEXT("lowerarm_r"), FQuat(Fwd, FMath::DegreesToRadians(55.f * In.HandsUp)));
		}
		FCSPose<FCompactPose>::ConvertComponentPosesToLocalPoses(CS, Out.Pose);
	}
	Out.Pose.NormalizeRotations();
	return true;
}

void UMirageAnim::NativeInitializeAnimation() { Super::NativeInitializeAnimation(); IdleT = FMath::FRand() * 4.f; Phase = FMath::FRand(); }
void UMirageAnim::PlayUpper(FName C, float R, float O) { Up = UMirageClips::Get()->Find(C); UpT = 0; UpRate = R; UpOut = O; }
void UMirageAnim::PlayFull(FName C, float R, bool H) { Full = UMirageClips::Get()->Find(C); FullT = 0; FullRate = R; bFullHold = H; }

void UMirageAnim::NativeUpdateAnimation(float Dt)
{
	Super::NativeUpdateAnimation(Dt); UMirageClips* K = UMirageClips::Get(); if (Dt <= 0) return;
	const float Sp = Vel.Size2D(); IdleT += Dt; AirT = bAir ? AirT + Dt : 0;
	const FVector Loc = FRotator(0, -Yaw, 0).RotateVector(FVector(Vel.X, Vel.Y, 0)); const FVector2f Want = Sp > 5 ? FVector2f(Loc.X, Loc.Y) / Sp : Dir; Dir = FVector2f(FMath::Vector2DInterpTo(FVector2D(Dir), FVector2D(Want), Dt, 9.f));
	const float WS = 175.f, JS = 480.f;
	Move = FMath::FInterpTo(Move, FMath::Clamp(Sp / 90.f, 0.f, 1.f), Dt, 10.f); Run = FMath::FInterpTo(Run, FMath::Clamp((Sp - WS * 1.2f) / (JS * .8f - WS), 0.f, 1.f), Dt, 8.f);
	Air = FMath::FInterpTo(Air, (bAir && AirT > .08f) || bSwim ? 1.f : 0.f, Dt, bAir ? 12.f : 9.f); AimW = FMath::FInterpTo(AimW, bAim ? 1.f : 0.f, Dt, 14.f);
	const UAnimSequence *Wk = K->Find("WalkF"), *Jg = K->Find("JogF"); if (!Wk || !Jg) return;
	const float Cyc = FMath::Lerp(WS * Wk->GetPlayLength(), JS * Jg->GetPlayLength(), Run); Phase = FMath::Fmod(Phase + Dt * FMath::Max(Sp, 40.f) / Cyc, 1.f);
	In.Base.Reset(); auto Add = [this](const UAnimSequence* S, float T, float W, bool L = true) { if (S && W > .004f) In.Base.Add({ S, T, W, L }); };
	const float G = 1 - Air; Add(K->Find("Idle"), IdleT, (1 - Move) * G + .0041f);
	const float Strafe = AimW * (1 - Run);
	if (Strafe > .02f && Move > .01f)
	{
		const float F = FMath::Max(Dir.X, 0.f), B = FMath::Max(-Dir.X, 0.f), R = FMath::Max(Dir.Y, 0.f), Lf = FMath::Max(-Dir.Y, 0.f), S = FMath::Max(F + B + R + Lf, .01f); const FName N[4] = { "PWalkF", "PWalkB", "PWalkR", "PWalkL" }; const float W[4] = { F / S, B / S, R / S, Lf / S };
		for (int32 i = 0; i < 4; ++i) if (const UAnimSequence* A = K->Find(N[i])) Add(A, Phase * A->GetPlayLength(), Move * G * Strafe * W[i]);
	}
	Add(Wk, Phase * Wk->GetPlayLength(), Move * G * (1 - Run) * (1 - Strafe)); Add(Jg, Phase * Jg->GetPlayLength(), Move * G * Run);
	Add(K->Find("Fall"), IdleT, Air);
	if (Full) { FullT += Dt * FullRate; const float L = Full->GetPlayLength(); FullW = FMath::FInterpTo(FullW, FullT > L - .22f && !bFullHold ? 0.f : 1.f, Dt, 16.f); if (FullT >= L && !bFullHold) Full = nullptr; } else FullW = FMath::FInterpTo(FullW, 0.f, Dt, 12.f);
	if (Full && FullW > .004f) { for (FMirageLayer& L : In.Base) L.Weight *= 1 - FullW; Add(Full, FullT, FullW, false); }
	if (Up) { UpT += Dt * UpRate; UpW = FMath::FInterpTo(UpW, UpT > Up->GetPlayLength() - UpOut ? 0.f : 1.f, Dt, 22.f); if (UpT >= Up->GetPlayLength()) Up = nullptr; }
	const UAnimSequence* Hold = K->Find(bRifle ? "RAim" : "PAim");
	if (Up && UpW > .02f) In.Upper = { Up, UpT, FMath::Max(UpW, AimW), false }; else In.Upper = { Hold, IdleT, bArmed ? AimW : 0.f, true };
	In.Pitch = -AimPitch * AimW; In.HandsUp = FMath::FInterpTo(In.HandsUp, WantHandsUp, Dt, 7.f);
}
