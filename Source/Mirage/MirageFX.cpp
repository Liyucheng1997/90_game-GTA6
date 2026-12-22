#include "MirageFX.h"
#include "MirageCity.h"
#include "Components/DecalComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"

float FMirageFX::Shake = 0; float FMirageFX::HurtFlash = 0;
static UMaterialInterface* Mt(const TCHAR* N) { return LoadObject<UMaterialInterface>(nullptr, *FString::Printf(TEXT("/Game/Mirage/Materials/%s.%s"), N, N)); }
static UStaticMesh* Ms(const TCHAR* N) { return LoadObject<UStaticMesh>(nullptr, *FString::Printf(TEXT("/Game/Mirage/Meshes/fx/%s.%s"), N, N)); }

AMirageFXPool* AMirageFXPool::Get(const UObject* O)
{
	static TWeakObjectPtr<AMirageFXPool> C; UWorld* W = O ? O->GetWorld() : nullptr; if (C.IsValid() && C->GetWorld() == W) return C.Get(); if (W) for (TActorIterator<AMirageFXPool> It(W); It; ++It) { C = *It; return *It; } return nullptr;
}
AMirageFXPool::AMirageFXPool() { PrimaryActorTick.bCanEverTick = true; PrimaryActorTick.TickGroup = TG_PostUpdateWork; RootComponent = CreateDefaultSubobject<USceneComponent>("Root"); }
void AMirageFXPool::BeginPlay()
{
	Super::BeginPlay(); UStaticMesh* Q = Ms(TEXT("SM_FXQuad")); UStaticMesh* R = Ms(TEXT("SM_FXRain")); UMaterialInterface *PM = Mt(TEXT("M_Puff")), *SM = Mt(TEXT("M_Streak")); SkidMat = Mt(TEXT("M_Skid")); HoleMat = Mt(TEXT("M_Hole"));
	auto Mk = [&](UStaticMesh* M, UMaterialInterface* Ma, TArray<TObjectPtr<UStaticMeshComponent>>& L, TArray<TObjectPtr<UMaterialInstanceDynamic>>& D) { UStaticMeshComponent* C = NewObject<UStaticMeshComponent>(this); C->SetupAttachment(RootComponent); C->SetUsingAbsoluteLocation(true); C->SetUsingAbsoluteRotation(true); C->SetUsingAbsoluteScale(true); C->SetStaticMesh(M); C->SetCollisionEnabled(ECollisionEnabled::NoCollision); C->SetCastShadow(false); C->SetVisibility(false); C->bAffectDistanceFieldLighting = false; C->RegisterComponent(); L.Add(C); UMaterialInstanceDynamic* I = Ma ? UMaterialInstanceDynamic::Create(Ma, this) : nullptr; if (I) C->SetMaterial(0, I); D.Add(I); };
	for (int32 i = 0; i < 190; ++i) { Mk(Q, PM, PuffC, PuffM); Puffs.AddDefaulted(); } for (int32 i = 0; i < 90; ++i) { Mk(Q, SM, StreakC, StreakM); Streaks.AddDefaulted(); }
	for (int32 i = 0; i < 10; ++i) { UPointLightComponent* L = NewObject<UPointLightComponent>(this); L->SetupAttachment(RootComponent); L->SetUsingAbsoluteLocation(true); L->IntensityUnits = ELightUnits::Candelas; L->SetCastShadows(true); L->SetVisibility(false); L->RegisterComponent(); Lights.Add(L); LightT.Add(FVector2f(9, 1)); }
	Rain = NewObject<UStaticMeshComponent>(this); Rain->SetStaticMesh(R); Rain->SetupAttachment(RootComponent); Rain->SetUsingAbsoluteLocation(true); Rain->SetCollisionEnabled(ECollisionEnabled::NoCollision); Rain->SetCastShadow(false); Rain->SetVisibility(false); Rain->bAffectDistanceFieldLighting = false; Rain->SetBoundsScale(4); if (UMaterialInterface* M = Mt(TEXT("M_Rain"))) Rain->SetMaterial(0, M); Rain->RegisterComponent();
}
void AMirageFXPool::Puff(const FVector& P, const FVector& V, float L, float S0, float S1, float A, const FLinearColor& C, float G, float Gr) { Puffs[NextPuff] = { P, V, 0, L, S0, S1, A, G, Gr, C }; if (PuffM[NextPuff]) { PuffM[NextPuff]->SetVectorParameterValue("Color", C); PuffM[NextPuff]->SetScalarParameterValue("Seed", FMath::FRand() * 50); } NextPuff = (NextPuff + 1) % Puffs.Num(); }
void AMirageFXPool::Streak(const FVector& A, const FVector& B, const FVector& V, float L, float W, bool S, const FLinearColor& C) { FStreak& X = Streaks[NextStreak]; X.A = A; X.B = B; X.V = V; X.Age = 0; X.Life = L; X.W = W; X.bSpark = S; if (StreakM[NextStreak]) StreakM[NextStreak]->SetVectorParameterValue("Color", C); NextStreak = (NextStreak + 1) % Streaks.Num(); }
void AMirageFXPool::Decal(UMaterialInterface* M, const FVector& P, const FRotator& R, const FVector& Sz)
{
	if (!M) return; UDecalComponent* D; if (Decals.Num() < 700) { D = NewObject<UDecalComponent>(this); D->SetupAttachment(RootComponent); D->SetUsingAbsoluteLocation(true); D->SetUsingAbsoluteRotation(true); D->SetFadeScreenSize(.004f); D->RegisterComponent(); Decals.Add(D); } else { D = Decals[NextDecal]; NextDecal = (NextDecal + 1) % Decals.Num(); } D->SetDecalMaterial(M); D->DecalSize = Sz; D->SetWorldLocationAndRotation(P, R); D->MarkRenderStateDirty();
}
void AMirageFXPool::Flash(const FVector& P, const FLinearColor& C, float I, float R, float L) { UPointLightComponent* X = Lights[NextLight]; LightT[NextLight] = FVector2f(L, L); X->SetWorldLocation(P); X->SetLightColor(C); X->SetIntensity(I); X->SetAttenuationRadius(R); X->SetVisibility(true); X->ComponentTags = { FName(*FString::SanitizeFloat(I)) }; NextLight = (NextLight + 1) % Lights.Num(); }

void AMirageFXPool::Tick(float Dt)
{
	Super::Tick(Dt); const APlayerCameraManager* Cm = UGameplayStatics::GetPlayerCameraManager(this, 0); if (!Cm) return; const FVector E = Cm->GetCameraLocation(); FMirageFX::Shake = FMath::Max(0.f, FMirageFX::Shake - Dt * 2.2f); FMirageFX::HurtFlash = FMath::Max(0.f, FMirageFX::HurtFlash - Dt * 1.4f);
	for (int32 i = 0; i < Puffs.Num(); ++i)
	{
		FPuff& P = Puffs[i]; UStaticMeshComponent* C = PuffC[i]; if (P.Age >= P.Life) { if (C->IsVisible()) C->SetVisibility(false); continue; } P.Age += Dt; const float t = FMath::Min(P.Age / P.Life, 1.f); P.V *= FMath::Exp(-Dt * 1.6f); P.V.Z -= P.Grav * Dt; P.P += P.V * Dt; const float S = FMath::Lerp(P.S0, P.S1, FMath::Sqrt(t)) / 100; const FVector N = (E - P.P).GetSafeNormal();
		C->SetWorldTransform(FTransform(FRotationMatrix::MakeFromXZ(N, FVector::UpVector).ToQuat(), P.P, FVector(1, S, S))); if (PuffM[i]) { PuffM[i]->SetScalarParameterValue("Opacity", P.A * FMath::Min(1.f, t * 9) * FMath::Square(1 - t)); PuffM[i]->SetScalarParameterValue("Glow", P.Glow * FMath::Square(1 - t)); PuffM[i]->SetScalarParameterValue("Age", t); } if (!C->IsVisible()) C->SetVisibility(true);
	}
	for (int32 i = 0; i < Streaks.Num(); ++i)
	{
		FStreak& P = Streaks[i]; UStaticMeshComponent* C = StreakC[i]; if (P.Age >= P.Life) { if (C->IsVisible()) C->SetVisibility(false); continue; } P.Age += Dt; const float t = FMath::Min(P.Age / P.Life, 1.f); if (P.bSpark) { P.V.Z -= 980 * Dt; P.A += P.V * Dt; P.B = P.A - P.V * .022f; }
		FVector A = P.A, B = P.B; if (!P.bSpark) { const FVector D = B - A; A = P.A + D * FMath::Max(0.f, t - .35f) / 1.0f; B = P.A + D * FMath::Min(1.f, t + .25f); } const FVector D = B - A; const float L = D.Size(); if (L < .1f) continue; const FVector Z = D / L, N = FVector::VectorPlaneProject(E - (A + B) * .5f, Z).GetSafeNormal(); C->SetWorldTransform(FTransform(FRotationMatrix::MakeFromXZ(N, Z).ToQuat(), (A + B) * .5f, FVector(1, P.W / 100, L / 100))); if (StreakM[i]) StreakM[i]->SetScalarParameterValue("Opacity", 1 - t); if (!C->IsVisible()) C->SetVisibility(true);
	}
	for (int32 i = 0; i < Lights.Num(); ++i) if (LightT[i].X > 0 && Lights[i]->IsVisible()) { LightT[i].X -= Dt; const float I = Lights[i]->ComponentTags.Num() ? FCString::Atof(*Lights[i]->ComponentTags[0].ToString()) : 0; Lights[i]->SetIntensity(I * FMath::Max(0.f, LightT[i].X / LightT[i].Y)); if (LightT[i].X <= 0) Lights[i]->SetVisibility(false); }
	if (AMirageCity* City = AMirageCity::Get(this))
	{
		Rain->SetWorldLocation(FVector(FMath::GridSnap(E.X, 100.0), FMath::GridSnap(E.Y, 100.0), FMath::GridSnap(E.Z, 100.0))); const bool V = City->Rain > .04f; if (Rain->IsVisible() != V) Rain->SetVisibility(V);
		for (auto& L : City->Loose) if (L && L->ComponentVelocity.SizeSquared() > 1) { FVector& V0 = L->ComponentVelocity; V0.Z -= 980 * Dt; FVector P = L->GetComponentLocation() + V0 * Dt; FVector G; if (V0.Z < 0 && City->GroundAt(P + FVector(0, 0, 60), G) && P.Z < G.Z + 12) { P.Z = G.Z + 12; V0 = V0.Size() < 160 ? FVector::ZeroVector : FVector(V0.X * .45f, V0.Y * .45f, -V0.Z * .3f); } const FVector Ax = FVector::CrossProduct(FVector::UpVector, V0).GetSafeNormal(); const float UpZ = L->GetUpVector().Z; FQuat Rq = FQuat(Ax, Dt * FMath::Min(7.f, V0.Size() * .006f)); if (V0.IsNearlyZero() && UpZ > .1f) Rq = FQuat::FindBetweenNormals(L->GetUpVector(), FVector::VectorPlaneProject(L->GetUpVector(), FVector::UpVector).GetSafeNormal() + FVector(.01f, 0, 0)); L->SetWorldLocationAndRotation(P, Rq * L->GetComponentQuat()); }
	}
}

#define POOL AMirageFXPool* F = AMirageFXPool::Get(O); if (!F) return
static float Rn(float A, float B) { return FMath::FRandRange(A, B); }
void FMirageFX::Muzzle(const UObject* O, const FVector& P, const FVector& D) { POOL; F->Flash(P + D * 20, FLinearColor(1, .7f, .35f), 60, 900, .06f); F->Puff(P + D * 14, D * 60, .07f, 16, 34, 1, FLinearColor(1, .62f, .25f), 14); F->Puff(P + D * 22, D * 90 + FVector(0, 0, 30), .5f, 8, 36, .22f, FLinearColor(.5f, .5f, .5f)); }
void FMirageFX::Tracer(const UObject* O, const FVector& A, const FVector& B) { POOL; F->Streak(A, B, FVector::ZeroVector, .09f, 2.2f, false, FLinearColor(1, .75f, .4f)); }
void FMirageFX::Dust(const UObject* O, const FVector& P, const FVector& N, const FLinearColor& C) { POOL; for (int32 i = 0; i < 3; ++i) F->Puff(P + N * 4, N * Rn(60, 190) + FMath::VRand() * 50, Rn(.35f, .7f), 6, Rn(28, 55), .5f, C, 0, 120); }
void FMirageFX::Sparks(const UObject* O, const FVector& P, const FVector& N) { POOL; for (int32 i = 0; i < 7; ++i) { const FVector V = (N + FMath::VRand() * .9f).GetSafeNormal() * Rn(180, 620); F->Streak(P, P, V, Rn(.2f, .55f), 1.3f, true, FLinearColor(1, .6f, .2f)); } }
void FMirageFX::Hole(const UObject* O, const FVector& P, const FVector& N) { POOL; F->Decal(F->HoleMat, P, (-N).Rotation(), FVector(6, 5, 5)); }
void FMirageFX::SkidMark(const UObject* O, const FVector& A, const FVector& B, const FVector& N, float) { POOL; const FVector D = B - A; F->Decal(F->SkidMat, (A + B) * .5f, FRotationMatrix::MakeFromXY(-N, D.GetSafeNormal()).Rotator(), FVector(12, D.Size() * .54f, 11)); }
void FMirageFX::TyreSmoke(const UObject* O, const FVector& P, float S) { POOL; F->Puff(P + FVector(0, 0, 15), FVector(Rn(-60, 60), Rn(-60, 60), Rn(40, 120)), Rn(.8f, 1.5f), 35, Rn(150, 260), .20f * FMath::Min(S, 1.f), FLinearColor(.72f, .72f, .74f)); }
void FMirageFX::Spray(const UObject* O, const FVector& P, const FVector& D, float S) { POOL; F->Puff(P, D * 160 * S, .5f, 18, 130 * S, .13f, FLinearColor(.7f, .75f, .8f), 0, 200); }
void FMirageFX::EngineSmoke(const UObject* O, const FVector& P, const FVector& V, bool bFire) { POOL; F->Puff(P, V * .4f + FVector(Rn(-20, 20), Rn(-20, 20), Rn(130, 220)), Rn(1.3f, 2.4f), 30, Rn(160, 290), .45f, bFire ? FLinearColor(.03f, .03f, .032f) : FLinearColor(.28f, .28f, .30f)); if (bFire) { F->Puff(P + FMath::VRand() * 22, V * .8f + FVector(0, 0, Rn(120, 240)), Rn(.25f, .5f), 50, 26, .9f, FLinearColor(1, .36f, .06f), 9); if (FMath::FRand() < .4f) F->Flash(P + FVector(0, 0, 60), FLinearColor(1, .45f, .12f), 45, 1300, .25f); } }
void FMirageFX::Splash(const UObject* O, const FVector& P, float S) { POOL; const FVector W(P.X, P.Y, 5); for (int32 i = 0; i < 9 * S; ++i) F->Puff(W + FMath::VRand() * 50 * S, FVector(Rn(-190, 190), Rn(-190, 190), Rn(250, 620)) * FMath::Sqrt(S), Rn(.6f, 1.2f), 20 * S, Rn(70, 130) * S, .45f, FLinearColor(.85f, .9f, .95f), 0, 800); }
void FMirageFX::Explosion(const UObject* O, const FVector& P, float S)
{
	POOL; F->Flash(P + FVector(0, 0, 120), FLinearColor(1, .55f, .2f), 2600, 7000, .55f); for (int32 i = 0; i < 15; ++i) F->Puff(P + FMath::VRand() * 90, FMath::VRand() * Rn(180, 720) + FVector(0, 0, 260), Rn(.35f, .85f), 90, Rn(260, 460), 1, FLinearColor(1, .42f, .09f), 16);
	for (int32 i = 0; i < 22; ++i) F->Puff(P + FMath::VRand() * 110, FMath::VRand() * Rn(120, 520) + FVector(0, 0, Rn(200, 560)), Rn(1.8f, 4.2f), 110, Rn(420, 780), .75f, FLinearColor(.035f, .033f, .032f)); for (int32 i = 0; i < 26; ++i) F->Streak(P, P, FMath::VRand() * Rn(500, 1700) + FVector(0, 0, 500), Rn(.6f, 1.3f), 3, true, FLinearColor(1, .5f, .15f));
}
