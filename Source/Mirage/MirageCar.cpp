#include "MirageCar.h"
#include "MirageAudio.h"
#include "MirageCity.h"
#include "MirageFX.h"
#include "MirageHuman.h"
#include "MirageLaw.h"
#include "Components/AudioComponent.h"
#include "Components/BoxComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"

const TArray<FCarSpec>& AMirageCar::Specs()
{
	static const TArray<FCarSpec> L = {
		{ "Sedan",  "WheelA", TEXT("海鸥 GULL"),    142, 80, 34.5f, FVector(232, 88, 40), 74, 1450,  620, 5200, 1.18f, .35f },
		{ "Hatch",  "WheelA", TEXT("沙丁 SARDO"),   127, 76, 33.0f, FVector(196, 83, 42), 76, 1150,  600, 4800, 1.16f, .0f },
		{ "Suv",    "WheelC", TEXT("礁岩 REEF"),    146, 85, 39.5f, FVector(238, 94, 48), 92, 2100,  600, 4900, 1.08f, .5f },
		{ "Coupe",  "WheelB", TEXT("蝠鲼 MANTA"),   133, 85, 35.5f, FVector(220, 94, 34), 62, 1320, 1080, 7600, 1.48f, .72f },
		{ "Van",    "WheelA", TEXT("信风 TRADE"),   160, 88, 36.0f, FVector(258, 97, 66), 112, 2300, 450, 4100, 1.0f, .5f },
		{ "Pickup", "WheelC", TEXT("铁锚 ANCHOR"),  167, 86, 40.5f, FVector(260, 96, 46), 92, 2200,  640, 5000, 1.08f, .7f },
		{ "Taxi",   "WheelA", TEXT("海鸥 出租车"),   142, 80, 34.5f, FVector(232, 88, 40), 74, 1450,  640, 5200, 1.18f, .35f },
		{ "Police", "WheelA", TEXT("海鸥 巡警型"),   142, 80, 34.5f, FVector(232, 88, 40), 74, 1550,  840, 6300, 1.34f, .5f } };
	return L;
}
int32 AMirageCar::SpecIndex(FName M) { for (int32 i = 0; i < Specs().Num(); ++i) if (Specs()[i].Mesh == M) return i; return 0; }
TArray<TWeakObjectPtr<AMirageCar>>& AMirageCar::All() { static TArray<TWeakObjectPtr<AMirageCar>> L; return L; }

AMirageCar::AMirageCar()
{
	PrimaryActorTick.bCanEverTick = true; PrimaryActorTick.TickGroup = TG_PrePhysics;
	Box = CreateDefaultSubobject<UBoxComponent>("Box"); RootComponent = Box; Box->SetCollisionProfileName(TEXT("BlockAllDynamic")); Box->SetCollisionObjectType(ECC_Vehicle); Box->SetNotifyRigidBodyCollision(true); Box->SetCollisionResponseToChannel(ECC_Camera, ECR_Ignore); Box->CanCharacterStepUpOn = ECB_No;
	Body = CreateDefaultSubobject<UStaticMeshComponent>("Body"); Body->SetupAttachment(Box); Body->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	for (int32 i = 0; i < 4; ++i) { UStaticMeshComponent* W = CreateDefaultSubobject<UStaticMeshComponent>(*FString::Printf(TEXT("W%d"), i)); W->SetupAttachment(Box); W->SetCollisionEnabled(ECollisionEnabled::NoCollision); Wheels.Add(W); }
}
void AMirageCar::EndPlay(const EEndPlayReason::Type R) { All().Remove(this); Super::EndPlay(R); }

AMirageCar* AMirageCar::Spawn(UWorld* W, int32 Ix, const FTransform& T, FLinearColor P, ECarMode M)
{
	FActorSpawnParameters SP; SP.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn; FTransform X = T; X.AddToTranslation(FVector(0, 0, Specs()[Ix].BoxZ));
	AMirageCar* C = W->SpawnActor<AMirageCar>(AMirageCar::StaticClass(), X, SP); if (!C) return nullptr; C->Setup(Ix, P); C->Mode = ECarMode::Lane; C->SetMode(M); All().RemoveAll([](auto& Q) { return !Q.IsValid(); }); All().Add(C); return C;
}
void AMirageCar::Setup(int32 Ix, FLinearColor P)
{
	SpecIx = Ix; const FCarSpec& Sp = Spec(); PaintC = P; bCopCar = Sp.Mesh == "Police"; Box->SetBoxExtent(Sp.Half); auto Load = [](const FString& N) { return LoadObject<UStaticMesh>(nullptr, *FString::Printf(TEXT("/Game/Mirage/Meshes/cars/SM_%s.SM_%s"), *N, *N)); };
	Body->SetStaticMesh(Load(Sp.Mesh.ToString())); Body->SetRelativeLocation(FVector(0, 0, -Sp.BoxZ));
	for (int32 i = 0; i < 4; ++i) { Wheels[i]->SetStaticMesh(Load(Sp.Wheel.ToString())); Wheels[i]->SetRelativeLocation(FVector(i < 2 ? Sp.WheelX : -Sp.WheelX, i % 2 ? Sp.WheelY : -Sp.WheelY, Sp.WheelR - Sp.BoxZ)); }
	auto Mid = [&](const TCHAR* S) -> UMaterialInstanceDynamic* { const int32 I = Body->GetMaterialIndex(FName(S)); return I == INDEX_NONE ? nullptr : Body->CreateDynamicMaterialInstance(I); };
	PaintM = Mid(TEXT("CarPaint")); HeadM = Mid(TEXT("HeadLight")); TailM = Mid(TEXT("TailLight")); if (PaintM) { PaintM->SetVectorParameterValue("Paint", P); PaintM->SetVectorParameterValue("Flip", FLinearColor(FMath::Min(1.f, P.R * 2 + .1f), FMath::Min(1.f, P.G * 2 + .1f), FMath::Min(1.f, P.B * 2 + .1f))); PaintM->SetScalarParameterValue("Dirt", Sp.Mesh == "Coupe" ? .1f : FMath::FRandRange(.15f, .7f)); if (P.GetLuminance() > .4f) PaintM->SetScalarParameterValue("Metallic", .15f); }
	if (bCopCar) for (const TCHAR* N : { TEXT("SirenRed"), TEXT("SirenBlue") }) SirenM.Add(Mid(N));
	Box->SetMassOverrideInKg(NAME_None, Sp.Mass); Box->SetLinearDamping(.02f); Box->SetAngularDamping(.6f); Box->OnComponentHit.AddDynamic(this, &AMirageCar::OnHit); Box->SetCenterOfMass(FVector(0, 0, -Sp.BoxZ * .42f));
}
void AMirageCar::SetMode(ECarMode M)
{
	const FVector V0 = GetActorForwardVector() * V; Mode = M; const bool P = M == ECarMode::Physics; Box->SetSimulatePhysics(P); if (P) { Box->SetCenterOfMass(FVector(0, 0, -Spec().BoxZ * .42f)); Box->SetPhysicsLinearVelocity(V0); Box->WakeAllRigidBodies(); bParked = false; }
}
float AMirageCar::Speed() const { return Mode == ECarMode::Lane ? V : FVector::DotProduct(Box->GetPhysicsLinearVelocity(), GetActorForwardVector()); }
FVector AMirageCar::Velocity() const { return Mode == ECarMode::Lane ? GetActorForwardVector() * V : Box->GetPhysicsLinearVelocity(); }
FVector AMirageCar::DoorPos(float Sd) const { return GetActorTransform().TransformPosition(FVector(20, Sd * (Spec().Half.Y + 60), 0)); }

// ------------------------------------------------------------------ driving physics
void AMirageCar::PhysTick(float Dt)
{
	const FCarSpec& C = Spec(); const FTransform T = Box->GetComponentTransform(); const FVector Up = T.GetUnitAxis(EAxis::Z), Fw = T.GetUnitAxis(EAxis::X); const float M = C.Mass; Dt = FMath::Min(Dt, .034f); const float Sp = Speed();
	const float Th = bWreck ? 0 : Throttle, Max = FMath::Lerp(36.f, 6.5f, FMath::Pow(FMath::Clamp(FMath::Abs(Sp) / 5200.f, 0.f, 1.f), .55f)); SteerA = FMath::FInterpTo(SteerA, Steer * Max, Dt, FMath::Abs(Steer) > .05f ? 7.f : 11.f);
	const float Rest = 34.f, K = M * 980.f / (4 * 9.f), Cd = 2 * .42f * FMath::Sqrt(K * M / 4); const float Wet = 1.f; const AMirageCity* City = AMirageCity::Get(this); const float Mu = C.Grip * (City ? FMath::Lerp(1.f, .80f, City->Wet) : Wet);
	Grounded = 0; Slip = 0; const bool bRev = Sp < -30; const bool Br = (Th < -.05f && Sp > 120) || (Th > .05f && Sp < -120); bBrake = Br || bHand; FVector GN(0, 0, 0);
	for (int32 i = 0; i < 4; ++i)
	{
		const bool F = i < 2; const FVector L(F ? C.WheelX : -C.WheelX, i % 2 ? C.WheelY : -C.WheelY, C.WheelR - C.BoxZ + 9); const FVector A = T.TransformPosition(L + FVector(0, 0, 26)); FHitResult H; FCollisionQueryParams Q(SCENE_QUERY_STAT(Whl), true, this); FCollisionObjectQueryParams O(ECC_WorldStatic); const float Ln = 26 + Rest * .5f + C.WheelR;
		if (!GetWorld()->LineTraceSingleByObjectType(H, A, A - Up * Ln, O, Q)) { Comp[i] = FMath::FInterpTo(Comp[i], 0, Dt, 6.f); Spin[i] += (F ? Sp : Sp + Th * 900) * Dt / C.WheelR; bSkid[i] = false; continue; }
		++Grounded; GN += H.ImpactNormal; const float Cm = FMath::Clamp(Ln - H.Distance, 0.f, 32.f); const float Rt = (Cm - Comp[i]) / FMath::Max(Dt, .004f); Comp[i] = Cm; float N = FMath::Clamp(K * Cm + Cd * Rt, 0.f, M * 980.f * 2.2f); if (Cm > 26) N += K * (Cm - 26) * 3;
		const FVector Pv = Box->GetPhysicsLinearVelocityAtPoint(H.ImpactPoint); const FVector Hd = F ? FQuat(Up, FMath::DegreesToRadians(SteerA)).RotateVector(Fw) : Fw; const FVector X = FVector::VectorPlaneProject(Hd, H.ImpactNormal).GetSafeNormal(), Y = FVector::CrossProduct(H.ImpactNormal, X); const float Vx = Pv | X, Vy = Pv | Y;
		float Fx = 0; const float Sh = F ? 1 - C.Rear : C.Rear; const float Cap0 = N * Mu;
		if (bHand && !F) Fx = -FMath::Clamp(Vx * M * .25f / Dt * .3f, -Cap0 * .75f, Cap0 * .75f); else if (Br) Fx = -FMath::Sign(Vx) * FMath::Min(FMath::Abs(Vx) * M * .25f / Dt * .5f, M * 980 * 1.05f * (F ? .31f : .19f));
		else { const float Lim = Th < 0 ? 1500.f : C.Top; const float Pw = FMath::Clamp(1.12f - FMath::Pow(FMath::Abs(Vx) / Lim, 1.7f), 0.f, 1.f); Fx = Th * M * C.Accel * Sh * .5f * Pw * (Th < 0 ? .8f : 1.f); if (FMath::Abs(Th) < .05f) Fx = -Vx * M * .045f; }
		float Fy = -Vy * M * .25f / Dt * .42f; float Cap = Cap0 * (F ? 1.06f : 1.f); if (bHand && !F) Cap *= .52f; const float Sl = FMath::Abs(Vy) / FMath::Max(300.f, FMath::Abs(Vx)); if (Sl > .28f) Cap *= FMath::Lerp(1.f, .80f, FMath::Clamp((Sl - .28f) * 3, 0.f, 1.f));
		const float Mg = FMath::Sqrt(Fx * Fx + Fy * Fy); if (Mg > Cap) { const float R = Cap / Mg; Fx *= R; Fy *= R; }
		Box->AddForceAtLocation(H.ImpactNormal * N, T.TransformPosition(L)); Box->AddForceAtLocation(X * Fx + Y * Fy, H.ImpactPoint + Up * 22);
		const float S1 = FMath::Clamp((FMath::Abs(Vy) - 260) / 700, 0.f, 1.f) + ((bHand && !F && FMath::Abs(Vx) > 300) ? .7f : 0) + (Br && FMath::Abs(Vx) > 1500 ? .3f : 0) + (!F && Th > .9f && FMath::Abs(Sp) < 500 && C.Accel > 800 ? .5f : 0); Slip = FMath::Max(Slip, S1); Spin[i] += (bHand && !F ? Vx * .05f : Vx + (S1 > .4f && !F ? Th * 700 : 0)) * Dt / C.WheelR;
		if (S1 > .35f) { if (bSkid[i] && FVector::DistSquared(LastSkid[i], H.ImpactPoint) > 3000) { FMirageFX::SkidMark(this, LastSkid[i], H.ImpactPoint, H.ImpactNormal, S1); LastSkid[i] = H.ImpactPoint; if (bNear && !F && (!City || City->Wet < .4f)) FMirageFX::TyreSmoke(this, H.ImpactPoint, S1); } if (!bSkid[i]) LastSkid[i] = H.ImpactPoint; bSkid[i] = true; } else bSkid[i] = false;
		if (City && City->Wet > .5f && bNear && FMath::Abs(Vx) > 700 && FMath::FRand() < Dt * 26) FMirageFX::Spray(this, H.ImpactPoint, -Fw * .3f + Up, FMath::Clamp(FMath::Abs(Vx) / 3000, .2f, 1.f));
	}
	const FVector Vl = Box->GetPhysicsLinearVelocity(); Box->AddForce(-Vl * Vl.Size() * M * 2.1e-5f); FVector W = Box->GetPhysicsAngularVelocityInRadians();
	if (Grounded >= 3)
	{	// a gentle hand on the wheel: turns the way the driver asked for, still lets the tail go under the handbrake
		const float Want = Sp * FMath::Tan(FMath::DegreesToRadians(SteerA)) / (2 * C.WheelX); const float Lim = Mu * 980 / FMath::Max(FMath::Abs(Sp), 400.f) * 1.15f; const float Yr = FMath::Clamp(Want, -Lim, Lim); const float Ga = bHand ? 1.2f : 5.2f; Box->AddTorqueInRadians(Up * ((Yr * (bHand ? 1.7f : 1.f) - (W | Up)) * Ga), NAME_None, true); Box->AddForce(-Up * M * FMath::Square(Sp / 100) * .11f); AirTime = 0;
	}
	else { AirTime += Dt; const FVector Ax = FVector::CrossProduct(Up, FVector::UpVector); Box->AddTorqueInRadians(Ax * 2.4f - W * .9f, NAME_None, true); }
	if (Up.Z < .35f && Vl.Size() < 260) { FlipT += Dt; if (FlipT > 1.6f) { FlipT = 0; SetActorLocationAndRotation(GetActorLocation() + FVector(0, 0, 110), FRotator(0, GetActorRotation().Yaw, 0), false, nullptr, ETeleportType::TeleportPhysics); Box->SetPhysicsAngularVelocityInRadians(FVector::ZeroVector); } } else FlipT = 0;
	const float Zb = GetActorLocation().Z; if (Zb < 40) { const float Dp = FMath::Clamp((40 - Zb) / 90, 0.f, 1.f); if (!bSunk && Dp > .3f) { bSunk = true; FMirageFX::Splash(this, GetActorLocation(), 3); FMirageAudio::At(this, "Splash", GetActorLocation(), 1, .7f); } Box->AddForce(FVector(0, 0, M * 980 * .82f * Dp)); Box->AddForce(-Vl * M * 1.7f * Dp); if (Dp > .8f) Hurt(Dt * 14, nullptr); }
	const float Ga[] = { 0, .17f, .32f, .50f, .72f, 1.05f }; const float Rl = FMath::Abs(Sp) / C.Top; if (Gear < 5 && Rl > Ga[Gear]) ++Gear; else if (Gear > 1 && Rl < Ga[Gear - 1] * .82f) --Gear; const float Lo = Ga[Gear - 1] * .7f; const float WantR = bRev ? .35f + FMath::Abs(Sp) / 3000 : FMath::Clamp(.28f + (Rl - Lo) / FMath::Max(Ga[Gear] - Lo, .05f) * .66f, .2f, 1.f); Rpm = FMath::FInterpTo(Rpm, FMath::Max(WantR * (Grounded ? 1 : 1.2f), Th > .5f && FMath::Abs(Sp) < 300 ? .6f : .18f), Dt, 7.f);
	LastV = Vl; HitCd -= Dt;
}

void AMirageCar::AutoDrive(const FVector& Tg, float Want, float Dt)
{
	const FVector L = GetActorTransform().InverseTransformPosition(Tg); const float Sp = Speed(); const float A = FMath::RadiansToDegrees(FMath::Atan2(L.Y, L.X));
	if (RevT > 0) { RevT -= Dt; Throttle = -1; Steer = -FMath::Sign(A); bHand = false; return; }
	Steer = FMath::Clamp(A / 26.f, -1.f, 1.f); const float Slow = FMath::Lerp(1.f, .33f, FMath::Clamp((FMath::Abs(A) - 8) / 45.f, 0.f, 1.f)); const float W = Want * Slow; Throttle = Sp < W ? 1.f : Sp > W * 1.18f ? -.8f : .2f; bHand = FMath::Abs(A) > 65 && Sp > 1100;
	if (FMath::Abs(Sp) < 130 && Want > 300) { StuckT += Dt; if (StuckT > 1.3f) { StuckT = 0; RevT = 1.2f; } } else StuckT = 0;
}

// ------------------------------------------------------------------ traffic
bool AMirageCar::PlaceOnLane(int32 E, float D, int32 W, int32 Ln)
{
	const AMirageCity* C = AMirageCity::Get(this); Edge = E; S = D; Way = W; Lane = Ln; TurnT = -1; const FRoadEdge& R = C->Edges[E]; const FVector P = R.Lane(D, Ln, W); SetActorLocationAndRotation(P + FVector(0, 0, Spec().BoxZ), (R.Dir(D) * W).Rotation(), false, nullptr, ETeleportType::TeleportPhysics); PickNext(); V = R.SpeedLimit() * .7f; return true;
}
void AMirageCar::PickNext()
{
	const AMirageCity* C = AMirageCity::Get(this); const FRoadEdge& E = C->Edges[Edge]; const int32 N = Way > 0 ? E.B : E.A; TArray<int32> O; const FVector In = E.Dir(Way > 0 ? E.Len : 0) * Way;
	for (int32 e : C->Nodes[N].Edges) if (e != Edge) { const FRoadEdge& F = C->Edges[e]; const FVector D = F.A == N ? F.Dir(0) : -F.Dir(F.Len); const float Dt = In | D; const float Cr = In.X * D.Y - In.Y * D.X; if (E.Lanes > 1 && Lane == 1 && Cr < -.5f) continue; if (E.Lanes > 1 && Lane == 0 && Cr > .5f) continue; if (F.Kind == "mountain" && FMath::FRand() < .6f) continue; O.Add(e); if (Dt > .7f) { O.Add(e); O.Add(e); } }
	if (!O.Num()) for (int32 e : C->Nodes[N].Edges) if (e != Edge) O.Add(e); NextEdge = O.Num() ? O[FMath::RandRange(0, O.Num() - 1)] : Edge;
}
void AMirageCar::LaneTick(float Dt)
{
	if (bParked || Edge < 0) { V = 0; return; } AMirageCity* C = AMirageCity::Get(this); const FRoadEdge& E = C->Edges[Edge]; const int32 N = Way > 0 ? E.B : E.A; const float Tr = Way > 0 ? E.TrimB : E.TrimA; const float Left = (Way > 0 ? E.Len - S : S) - Tr; const FVector P = GetActorLocation(), Fw = GetActorForwardVector(), Rt = GetActorRightVector(); float Want = E.SpeedLimit() * (Angry > 0 ? 1.4f : 1.f) * (1 - .15f * C->Wet), Gap = 1e6f; Angry -= Dt; PauseT -= Dt;
	const float My = Spec().Half.X;
	auto Ob = [&](const FVector& Q, float Hx, float Vo, float Wd) { const FVector D = Q - P; const float X = D | Fw, Y = FMath::Abs(D | Rt); if (X > 0 && X < 4200 && Y < Wd && FMath::Abs(D.Z) < 300) { const float G = X - My - Hx; if (G < Gap) Gap = G; const float Vs = FMath::Max(0.f, Vo) + FMath::Max(0.f, G - 180) * .9f; Want = FMath::Min(Want, G < 160 ? 0.f : Vs); } };
	for (auto& O : All()) if (O.IsValid() && O != this) { const float Al = O->GetActorForwardVector() | Fw; Ob(O->GetActorLocation(), O->Spec().Half.X, (O->Velocity() | Fw), 150 + (Al < .5f ? 70 : 0)); }
	for (auto& H : AMirageHuman::All()) if (H.IsValid() && !H->bDead && !H->Car && FVector::DistSquared(H->GetActorLocation(), P) < FMath::Square(3000.f)) Ob(H->GetActorLocation(), 60, 0, 150);
	if (Gap < 260 && Want < 50 && HornCd < 0 && FMath::FRand() < Dt * .22f) { HornCd = 5; FMirageAudio::At(this, "Horn", P, .5f, FMath::FRandRange(.85f, 1.15f)); } HornCd -= Dt;
	if (TurnT < 0)
	{
		const int32 Sg = C->Signal(N, Edge); if (Left > 0 && (Sg == 0 || (Sg == 1 && Left > V * 1.1f))) Want = FMath::Min(Want, FMath::Max(0.f, Left - 230) * .85f); if (Left < 2600) { const FRoadEdge& F = C->Edges[NextEdge]; const FVector D = F.A == N ? F.Dir(0) : -F.Dir(F.Len); const float Sh = FMath::Clamp(1 - ((E.Dir(Way > 0 ? E.Len : 0) * Way) | D), 0.f, 1.f); Want = FMath::Min(Want, FMath::Lerp(1600.f, 520.f, Sh) + FMath::Max(0.f, Left) * .55f); }
		if (!C->Nodes[N].bSignal && C->Nodes[N].Edges.Num() > 2 && Left < 700 && Left > 60) for (auto& O : All()) if (O.IsValid() && O != this && O->Mode == ECarMode::Lane && O->TurnT >= 0 && FVector::Dist2D(O->GetActorLocation(), C->Nodes[N].P) < 1500) Want = FMath::Min(Want, 60.f);
	}
	else Want = FMath::Min(Want, 900.f);
	if (PauseT > 0) Want = 0; bBrake = Want < V - 60; V = FMath::FInterpConstantTo(V, Want, Dt, Want < V ? (Gap < 700 ? 1500 : 800) : 330); V = FMath::Max(V, 0.f); FVector NP; FVector Dr;
	if (TurnT < 0)
	{
		S += V * Dt * Way; NP = E.Lane(S, Lane, Way); Dr = E.Dir(S) * Way;
		if ((Way > 0 ? E.Len - S : S) <= Tr)
		{
			const FRoadEdge& F = C->Edges[NextEdge]; const int32 NW = F.A == N ? 1 : -1; const int32 NL = FMath::Min(Lane, F.Lanes - 1); const float S2 = NW > 0 ? F.TrimA : F.Len - F.TrimB; TA = NP; TD = F.Lane(S2, NL, NW); const FVector D2 = F.Dir(S2) * NW; const float Ds = FVector::Dist(TA, TD); TB = TA + Dr * Ds * .42f; TC = TD - D2 * Ds * .42f; TurnLen = FMath::Max(Ds * 1.08f, 50.f); TurnT = 0;
		}
	}
	else
	{
		TurnT += V * Dt / TurnLen; const float t = FMath::Min(TurnT, 1.f), u = 1 - t; NP = TA * u * u * u + TB * 3 * u * u * t + TC * 3 * u * t * t + TD * t * t * t; Dr = ((TB - TA) * u * u + (TC - TB) * 2 * u * t + (TD - TC) * t * t).GetSafeNormal();
		if (TurnT >= 1) { const FRoadEdge& F = C->Edges[NextEdge]; const int32 NW = F.A == N ? 1 : -1; Lane = FMath::Min(Lane, F.Lanes - 1); S = NW > 0 ? F.TrimA : F.Len - F.TrimB; Edge = NextEdge; Way = NW; TurnT = -1; if (F.Lanes > 1) Lane = FMath::RandRange(0, 1) ? Lane : Lane; PickNext(); }
	}
	const FRotator Cur = GetActorRotation(), Go = Dr.Rotation(); const FRotator R = FMath::RInterpTo(Cur, FRotator(Go.Pitch, Go.Yaw, 0), Dt, 9.f); const float dY = FMath::FindDeltaAngleDegrees(Cur.Yaw, R.Yaw); SteerA = FMath::FInterpTo(SteerA, V > 60 ? FMath::Clamp(dY / FMath::Max(Dt, .001f) / FMath::Max(V, 200.f) * 260 * .9f, -34.f, 34.f) : SteerA, Dt, 8.f);
	SetActorLocationAndRotation(FVector(NP.X, NP.Y, FMath::FInterpTo(GetActorLocation().Z, NP.Z + Spec().BoxZ, Dt, 14.f)), R); for (float& s : Spin) s += V * Dt / Spec().WheelR; Rpm = FMath::Clamp(.22f + FMath::Fmod(V, 700.f) / 1300, .2f, .8f);
}

// ------------------------------------------------------------------ damage
void AMirageCar::OnHit(UPrimitiveComponent*, AActor* O, UPrimitiveComponent*, FVector NI, const FHitResult& H)
{
	const float J = NI.Size() / FMath::Max(1.f, Spec().Mass); AMirageCar* Oc = Cast<AMirageCar>(O); if (Oc && Oc->Mode == ECarMode::Lane && J > 40) { Oc->V *= .4f; Oc->SetMode(ECarMode::Physics); Oc->Box->AddImpulseAtLocation(-NI * .5f, H.ImpactPoint); Oc->FarT = 0; }
	if (J < 170 || HitCd > 0) return; HitCd = .16f; const float P = FMath::Clamp((J - 170) / 1300, 0.f, 1.f); if (H.ImpactNormal.Z > .75f && P < .5f) return; FMirageAudio::At(this, P > .35f ? "Crash" : "Bump", H.ImpactPoint, .35f + P * .65f, FMath::FRandRange(.9f, 1.1f)); FMirageFX::Sparks(this, H.ImpactPoint, H.ImpactNormal);
	const bool bPl = Driver && Driver->Brain == EBrain::Player; Hurt(P * (bPl ? 17 : 30), O); if (bPl) { FMirageFX::Shake = FMath::Max(FMirageFX::Shake, P); if (P > .6f) Driver->Hurt((P - .6f) * 40, nullptr, FVector::ZeroVector, false); if (Oc && P > .12f) if (AMirageLaw* L = AMirageLaw::Get(this)) L->Crime(Oc->bCopCar ? .6f : .1f, GetActorLocation()); }
}
void AMirageCar::Hurt(float D, AActor* By)
{
	if (bWreck) return; Health -= D; if (By && Mode == ECarMode::Lane && Health < 70) Angry = 20; if (Health <= 0 && FireT <= 0 && !bSunk) FireT = .01f; if (bSunk && Health <= 0) { bWreck = true; if (Engine) Engine->Stop(); }
}
void AMirageCar::Explode()
{
	if (bWreck) return; bWreck = true; bSirenOn = false; const FVector P = GetActorLocation(); FMirageFX::Explosion(this, P, 1.f); FMirageAudio::At(this, "Explosion", P, 1.f, FMath::FRandRange(.9f, 1.05f), 30000); if (Mode == ECarMode::Lane) SetMode(ECarMode::Physics); Box->AddImpulse(FVector(FMath::FRandRange(-90.f, 90.f), FMath::FRandRange(-90.f, 90.f), 620) * Spec().Mass); Box->AddAngularImpulseInRadians(FVector(FMath::FRandRange(-2.f, 2.f), FMath::FRandRange(-2.f, 2.f), 0), NAME_None, true);
	if (PaintM) { PaintM->SetVectorParameterValue("Paint", FLinearColor(.012f, .011f, .01f)); PaintM->SetScalarParameterValue("Dirt", 1); PaintM->SetScalarParameterValue("Metallic", 0); PaintM->SetScalarParameterValue("Flake", 0); } if (Engine) Engine->Stop(); if (HeadM) HeadM->SetScalarParameterValue("Emissive", 0); if (TailM) TailM->SetScalarParameterValue("Emissive", 0);
	TArray<TWeakObjectPtr<AMirageHuman>> Hs = AMirageHuman::All(); for (auto& H : Hs) if (H.IsValid() && !H->bDead) { const FVector D = H->GetActorLocation() - P; const float R = D.Size(); if (R < 750) H->Hurt(H->Car == this ? 85.f : 130 * (1 - R / 750), this, (D.GetSafeNormal() + FVector(0, 0, .7f)) * 40000, false); else H->Scare(P, 16); }
	TArray<TWeakObjectPtr<AMirageCar>> Cs = All(); for (auto& C : Cs) if (C.IsValid() && C != this) { const FVector D = C->GetActorLocation() - P; const float R = D.Size(); if (R < 800) { if (C->Mode == ECarMode::Lane) C->SetMode(ECarMode::Physics); C->Box->AddImpulse((D.GetSafeNormal() + FVector(0, 0, .5f)) * 500 * (1 - R / 800) * C->Spec().Mass); C->Hurt(70 * (1 - R / 800), this); } }
	const float Ds = FVector::Dist(P, UGameplayStatics::GetPlayerCameraManager(this, 0)->GetCameraLocation()); FMirageFX::Shake = FMath::Max(FMirageFX::Shake, FMath::Clamp(1.4f - Ds / 3500, 0.f, 1.f)); if (AMirageLaw* L = AMirageLaw::Get(this)) L->Noise(P, 9000, .8f);
}
void AMirageCar::RunOver(float Dt)
{
	const float Sp = Velocity().Size(); if (Sp < 260) return; const FTransform T = GetActorTransform(); const FVector Hf = Spec().Half; AMirageHuman* Dv = Driver;
	for (auto& H : AMirageHuman::All()) if (H.IsValid() && !H->bDead && !H->Car && H != Dv) { const FVector L = T.InverseTransformPosition(H->GetActorLocation()); if (FMath::Abs(L.X) < Hf.X + 34 && FMath::Abs(L.Y) < Hf.Y + 26 && FMath::Abs(L.Z) < 170) { FMirageAudio::At(this, "Bump", H->GetActorLocation(), .9f, .7f); H->Hurt(Sp > 900 ? 200 : Sp * .06f, Dv ? (AActor*)Dv : this, (Velocity() * 34 + FVector(0, 0, 13000)), false); if (!H->bDead) H->LaunchCharacter(Velocity() * .5f + FVector(0, 0, 220), true, true); return; } }
	if (Mode == ECarMode::Lane) return; for (auto& H : AMirageHuman::All()) if (H.IsValid() && H->Brain == EBrain::Walker && !H->bDead && Sp > 900) { const FVector D = H->GetActorLocation() - GetActorLocation(); if (D.Size() < 1000 && (D.GetSafeNormal() | Velocity().GetSafeNormal()) > .8f) H->Scare(GetActorLocation(), 3); }
}

// ------------------------------------------------------------------ per frame
void AMirageCar::Tick(float Dt)
{
	Super::Tick(Dt); if (Dt <= 0) return; const APlayerCameraManager* Cm = UGameplayStatics::GetPlayerCameraManager(this, 0); const float Ds = Cm ? FVector::Dist(Cm->GetCameraLocation(), GetActorLocation()) : 0; bNear = Ds < 7000;
	if (Mode == ECarMode::Lane) LaneTick(Dt); else PhysTick(Dt); RunOver(Dt); PropCd -= Dt;
	if (FMath::Abs(Speed()) > 180 && PropCd < 0 && Mode == ECarMode::Physics) { PropCd = .03f; if (AMirageCity* C = AMirageCity::Get(this)) { const int32 N = C->BreakProps(GetActorLocation() + Velocity() * .035f, GetActorForwardVector(), Spec().Half.X, Spec().Half.Y, Velocity()); if (N) { FMirageAudio::At(this, "Bump", GetActorLocation(), .8f, FMath::FRandRange(.9f, 1.2f)); FMirageFX::Sparks(this, GetActorLocation() + GetActorForwardVector() * Spec().Half.X, FVector::UpVector); Box->SetPhysicsLinearVelocity(Box->GetPhysicsLinearVelocity() * FMath::Pow(.94f, N)); if (Driver && Driver->Brain == EBrain::Player) { FMirageFX::Shake = FMath::Max(FMirageFX::Shake, .18f); Hurt(.8f, nullptr); } } } }
	Visuals(Dt);
}
void AMirageCar::Visuals(float Dt)
{
	const FCarSpec& C = Spec(); const AMirageCity* City = AMirageCity::Get(this); const bool Pl = Driver && Driver->Brain == EBrain::Player;
	for (int32 i = 0; i < 4; ++i) { const bool F = i < 2; const float Z = Mode == ECarMode::Physics ? FMath::Clamp(Comp[i] - 9.f, -9.f, 12.f) : 0; Wheels[i]->SetRelativeLocationAndRotation(FVector(F ? C.WheelX : -C.WheelX, i % 2 ? C.WheelY : -C.WheelY, C.WheelR - C.BoxZ + Z), FQuat(FVector::UpVector, F ? FMath::DegreesToRadians(SteerA) : 0) * FQuat(FVector::RightVector, FMath::Fmod(Spin[i], 2 * PI))); }
	const float Ni = City ? FMath::Clamp(City->Night * 1.2f + City->Rain * .6f, 0.f, 1.f) : 0; const bool On = !bWreck && !bParked && Ni > .15f; if (HeadM && !bWreck) HeadM->SetScalarParameterValue("Emissive", On ? 26.f : bParked ? 0.f : .4f); if (TailM && !bWreck) TailM->SetScalarParameterValue("Emissive", (bBrake && !bParked ? 13.f : 0.f) + (On ? 2.6f : .05f));
	const float Ds = FVector::Dist(UGameplayStatics::GetPlayerCameraManager(this, 0)->GetCameraLocation(), GetActorLocation());
	if (On && Ds < 13000) { if (!Head.Num()) for (int32 s : { -1, 1 }) { USpotLightComponent* L = NewObject<USpotLightComponent>(this); L->SetupAttachment(Box); L->IntensityUnits = ELightUnits::Candelas; L->SetRelativeLocationAndRotation(FVector(C.Half.X + 6, s * C.Half.Y * .72f, 0), FRotator(-3.5f, s * 2.f, 0)); L->SetInnerConeAngle(9); L->SetOuterConeAngle(30); L->SetIntensity(Pl ? 190 : 110); L->SetAttenuationRadius(Pl ? 6500 : 3600); L->SetLightColor(FLinearColor(1, .93f, .82f)); L->SetSourceRadius(7); L->VolumetricScatteringIntensity = Pl ? 1.0f : .7f; L->RegisterComponent(); Head.Add(L); } for (auto& L : Head) if (!L->IsVisible()) L->SetVisibility(true); } else for (auto& L : Head) if (L->IsVisible()) L->SetVisibility(false);
	if (bCopCar)
	{
		const float t = GetWorld()->GetTimeSeconds() * 2.6f + GetUniqueID() * .37f; for (int32 i = 0; i < 2; ++i) { const float O = bSirenOn ? FMath::Square(FMath::Max(0.f, FMath::Sin((t * .62f + i * .5f) * 2 * PI))) : 0.f; if (SirenM.IsValidIndex(i) && SirenM[i]) SirenM[i]->SetScalarParameterValue("Emissive", O * 60); if (bSirenOn && !Siren[i]) { UPointLightComponent* L = NewObject<UPointLightComponent>(this); L->SetupAttachment(Box); L->IntensityUnits = ELightUnits::Candelas; L->SetRelativeLocation(FVector(-40, i ? -45 : 45, 130)); L->SetLightColor(i ? FLinearColor(.06f, .2f, 1) : FLinearColor(1, .04f, .03f)); L->SetAttenuationRadius(2600); L->RegisterComponent(); Siren[i] = L; } if (Siren[i]) Siren[i]->SetIntensity(O * FMath::Lerp(18.f, 42.f, Ni)); }
		if (bSirenOn && !SirenSnd) SirenSnd = FMirageAudio::Loop(this, "Siren_Loop", Box, 12000); if (SirenSnd) SirenSnd->SetVolumeMultiplier(bSirenOn ? .55f : .001f);
	}
	const bool Snd = !bWreck && !bParked && (Pl || Ds < 3500); if (Snd && !Engine) Engine = FMirageAudio::Loop(this, C.Mesh == "Coupe" ? "EngineSport_Loop" : C.Mass > 2000 ? "EngineBig_Loop" : "Engine_Loop", Box, Pl ? 6000 : 3500); if (Engine) { Engine->SetPitchMultiplier(FMath::Lerp(.55f, 2.05f, Rpm)); Engine->SetVolumeMultiplier(Snd ? (Pl ? .34f + .30f * FMath::Abs(Throttle) : .22f) : .001f); }
	if (Pl && !Skid) Skid = FMirageAudio::Loop(this, "Skid_Loop", Box, 5000); if (Skid) { Skid->SetVolumeMultiplier(FMath::Max(.001f, FMath::Clamp(Slip, 0.f, 1.f) * .55f * (City ? 1 - City->Wet * .6f : 1))); Skid->SetPitchMultiplier(.85f + Slip * .25f); }
	SmokeT -= Dt; if (Health < 40 && !bWreck && SmokeT < 0 && Ds < 9000) { SmokeT = .11f; FMirageFX::EngineSmoke(this, GetActorTransform().TransformPosition(FVector(C.Half.X * .7f, 0, C.Half.Z)), Velocity(), Health < 15 || FireT > 0); } if (bWreck && SmokeT < 0 && Ds < 12000 && !bSunk) { SmokeT = .14f; FMirageFX::EngineSmoke(this, GetActorLocation() + FMath::VRand() * 60, FVector::ZeroVector, FarT < 25); }
	if (FireT > 0 && !bWreck) { FireT += Dt; if (FireT > 5.5f) Explode(); }
}
