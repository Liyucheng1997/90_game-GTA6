#include "MirageLaw.h"
#include "MirageAudio.h"
#include "MirageCar.h"
#include "MirageCity.h"
#include "MirageHuman.h"
#include "Components/AudioComponent.h"
#include "Components/BoxComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Kismet/GameplayStatics.h"

AMirageLaw::AMirageLaw() { PrimaryActorTick.bCanEverTick = true; RootComponent = CreateDefaultSubobject<USceneComponent>("Root"); }
AMirageLaw* AMirageLaw::Get(const UObject* O) { static TWeakObjectPtr<AMirageLaw> C; UWorld* W = O ? O->GetWorld() : nullptr; if (C.IsValid() && C->GetWorld() == W) return C.Get(); if (W) for (TActorIterator<AMirageLaw> It(W); It; ++It) { C = *It; return *It; } return nullptr; }
void AMirageLaw::BeginPlay()
{
	Super::BeginPlay(); auto Mk = [&](const TCHAR* N, USceneComponent* To) { UStaticMeshComponent* C = NewObject<UStaticMeshComponent>(this); C->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, *FString::Printf(TEXT("/Game/Mirage/Meshes/props/%s.%s"), N, N), nullptr, LOAD_NoWarn | LOAD_Quiet)); C->SetupAttachment(To); C->SetCollisionEnabled(ECollisionEnabled::NoCollision); C->SetVisibility(false); C->RegisterComponent(); return C; };
	Heli = Mk(TEXT("SM_Heli"), RootComponent); HeliRotor = Mk(TEXT("SM_HeliRotor"), Heli); HeliRotor->SetRelativeLocation(FVector(0, 0, 205)); HeliLight = NewObject<USpotLightComponent>(this); HeliLight->SetupAttachment(RootComponent); HeliLight->IntensityUnits = ELightUnits::Candelas; HeliLight->SetIntensity(2600); HeliLight->SetAttenuationRadius(14000); HeliLight->SetInnerConeAngle(4); HeliLight->SetOuterConeAngle(6.5f); HeliLight->SetLightColor(FLinearColor(.85f, .93f, 1)); HeliLight->VolumetricScatteringIntensity = 3; HeliLight->SetVisibility(false); HeliLight->RegisterComponent();
}
FLinearColor AMirageLaw::RandomPaint()
{
	static const FLinearColor P[] = { {.60f,.60f,.58f}, {.72f,.71f,.68f}, {.03f,.03f,.034f}, {.10f,.105f,.11f}, {.28f,.29f,.30f}, {.34f,.03f,.025f}, {.03f,.08f,.22f}, {.05f,.19f,.22f}, {.42f,.32f,.14f}, {.55f,.20f,.05f}, {.10f,.18f,.09f}, {.52f,.48f,.38f}, {.20f,.03f,.06f} }; return P[FMath::RandRange(0, 12)];
}
bool AMirageLaw::Hidden(const FVector& P, float MinD) const
{
	const APlayerCameraManager* C = UGameplayStatics::GetPlayerCameraManager(this, 0); const FVector D = P - C->GetCameraLocation(); const float L = D.Size(); if (L < MinD) return false; return L > MinD * 2.6f || (D.GetSafeNormal() | C->GetCameraRotation().Vector()) < .35f;
}
void AMirageLaw::ClearAround(const FVector& P, float R)
{
	TArray<TWeakObjectPtr<AMirageCar>> L = AMirageCar::All(); for (auto& C : L) if (C.IsValid() && !C->bMission && !(C->Driver && C->Driver->Brain == EBrain::Player) && FVector::Dist(C->GetActorLocation(), P) < R) C->Destroy(); TArray<TWeakObjectPtr<AMirageHuman>> H = AMirageHuman::All(); for (auto& C : H) if (C.IsValid() && C->Brain == EBrain::Walker && FVector::Dist(C->GetActorLocation(), P) < R) C->Destroy();
}

void AMirageLaw::Traffic(float Dt)
{
	TrT -= Dt; if (TrT > 0) return; TrT = .12f; const AMirageCity* C = AMirageCity::Get(this); const APlayerCameraManager* Cm = UGameplayStatics::GetPlayerCameraManager(this, 0); const FVector E = Cm->GetCameraLocation(); int32 N = 0; TArray<TWeakObjectPtr<AMirageCar>> L = AMirageCar::All();
	for (auto& X : L) if (X.IsValid()) { if (X->bMission || X->bParked || CopCars.Contains(X.Get()) || (X->Driver && X->Driver->Brain == EBrain::Player)) continue; const float D = FVector::Dist(X->GetActorLocation(), E); if (X->Mode == ECarMode::Physics) { X->FarT += .12f; if (D > 9000 ? X->FarT > 6 : (D > 4500 && X->FarT > 60)) { if (Hidden(X->GetActorLocation(), 4500)) X->Destroy(); } continue; } ++N; if (D > 30000 || (D > 21000 && Hidden(X->GetActorLocation(), 15000))) X->Destroy(); }
	const float Hr = C->Hour; const float Busy = Hr < 5 ? .5f : Hr < 7 ? .75f : 1.f; if (N >= MaxCars * Busy) return;
	for (int32 k = 0; k < 14; ++k)
	{
		const int32 Ei = FMath::RandRange(0, C->Edges.Num() - 1); const FRoadEdge& Ed = C->Edges[Ei]; if (Ed.Len < Ed.TrimA + Ed.TrimB + 900) continue; const float S = FMath::FRandRange(Ed.TrimA + 300, Ed.Len - Ed.TrimB - 300); const int32 W = FMath::RandBool() ? 1 : -1, Ln = FMath::RandRange(0, Ed.Lanes - 1); const FVector P = Ed.Lane(S, Ln, W); const float D = FVector::Dist(P, E); if (D > 24000 || !Hidden(P, D < 9000 ? 5000 : 7000)) continue; bool bOk = true; for (auto& X : L) if (X.IsValid() && FVector::DistSquared(X->GetActorLocation(), P) < FMath::Square(1300.f)) { bOk = false; break; } if (!bOk) continue;
		const float R = FMath::FRand(); const bool bCop = R < .035f; const FName M = bCop ? "Police" : R < .14f ? "Taxi" : R < .44f ? "Sedan" : R < .62f ? "Hatch" : R < .77f ? "Suv" : R < .86f ? "Pickup" : R < .945f ? "Van" : "Coupe"; const FLinearColor Pt = M == "Taxi" ? FLinearColor(.78f, .36f, .02f) : bCop ? FLinearColor(.86f, .87f, .88f) : M == "Van" && FMath::RandBool() ? FLinearColor(.72f, .72f, .7f) : RandomPaint();
		if (AMirageCar* Car = AMirageCar::Spawn(GetWorld(), AMirageCar::SpecIndex(M), FTransform(P), Pt, ECarMode::Lane)) Car->PlaceOnLane(Ei, S, W, Ln); break;
	}
}
void AMirageLaw::Parked(float Dt)
{
	PkT -= Dt; if (PkT > 0) return; PkT = .35f; const AMirageCity* C = AMirageCity::Get(this); const FVector E = UGameplayStatics::GetPlayerCameraManager(this, 0)->GetCameraLocation(); int32 Made = 0;
	for (int32 i = 0; i < C->Parked.Num(); ++i)
	{
		const float D = FVector::Dist(C->Parked[i].P, E); TWeakObjectPtr<AMirageCar>* F = Live.Find(i); if (D < 15000 && !F && !Taken.Contains(i) && Made < 4)
		{
			FRandomStream R(i * 77 + 5); const float r = R.FRand(); const FName M = r < .36f ? "Sedan" : r < .64f ? "Hatch" : r < .82f ? "Suv" : r < .91f ? "Pickup" : r < .96f ? "Van" : "Coupe"; FMath::RandInit(FMath::Rand());
			if (AMirageCar* Car = AMirageCar::Spawn(GetWorld(), AMirageCar::SpecIndex(M), FTransform(FRotator(0, C->Parked[i].Yaw, 0), C->Parked[i].P), RandomPaint(), ECarMode::Lane)) { FVector G, Nn; if (C->GroundAt(C->Parked[i].P, G, &Nn) && Nn.Z > .93f && FMath::Abs(G.Z - C->Parked[i].P.Z) < 45) { const FVector Fw = FVector::VectorPlaneProject(Car->GetActorForwardVector(), Nn).GetSafeNormal(); Car->SetActorLocationAndRotation(G + Nn * Car->Spec().BoxZ, FRotationMatrix::MakeFromXZ(Fw, Nn).ToQuat()); } Car->bParked = true; Live.Add(i, Car); ++Made; }
		}
		else if (F) { AMirageCar* X = F->Get(); if (!X || !X->bParked) { Taken.Add(i); Live.Remove(i); } else if (D > 17500) { X->Destroy(); Live.Remove(i); } }
	}
}
void AMirageLaw::Peds(float Dt)
{
	PdT -= Dt; if (PdT > 0) return; PdT = .1f; const AMirageCity* C = AMirageCity::Get(this); const FVector E = UGameplayStatics::GetPlayerCameraManager(this, 0)->GetCameraLocation(); int32 N = 0; TArray<TWeakObjectPtr<AMirageHuman>> L = AMirageHuman::All();
	for (auto& X : L) if (X.IsValid() && X->Brain == EBrain::Walker) { const float D = FVector::Dist(X->GetActorLocation(), E); if ((X->bDead && X->DeadTime > 25 && D > 2500) || D > 14000 || (D > 9500 && Hidden(X->GetActorLocation(), 6000)) || X->GetActorLocation().Z < -300) X->Destroy(); else if (!X->bDead) ++N; }
	const float Hr = C->Hour; const float Busy = (Hr < 6 ? .35f : Hr < 8 ? .7f : 1.f) * (1 - .55f * C->Rain); if (N >= MaxPeds * Busy) return;
	for (int32 k = 0; k < 12; ++k)
	{
		const int32 Ei = FMath::RandRange(0, C->Edges.Num() - 1); const FRoadEdge& Ed = C->Edges[Ei]; if (Ed.Sidewalk <= 0) continue; const float S = FMath::FRandRange(Ed.TrimA, Ed.Len - Ed.TrimB); const FVector P = Ed.At(S); const float D = FVector::Dist(P, E); if (D > 10500 || !Hidden(P, 2600)) continue;
		FActorSpawnParameters SP; SP.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn; AMirageHuman* H = GetWorld()->SpawnActor<AMirageHuman>(AMirageHuman::StaticClass(), FTransform(P + FVector(0, 0, 400)), SP); if (!H) return; static const FName Lk[] = { "F1", "F2", "F3", "M1", "M2", "M3", "M4" }; H->Dress(Lk[FMath::RandRange(0, 6)], FMath::Rand()); if (!H->PlaceOnSidewalk(Ei, S, FMath::RandBool() ? 1 : -1, FMath::RandBool() ? 1 : -1)) H->Destroy(); break;
	}
}
AMirageCar* AMirageLaw::StealParked(const FVector& P, float R) { AMirageCar* B = nullptr; for (auto& C : AMirageCar::All()) if (C.IsValid() && !C->bWreck && !C->bSunk) { const float D = FMath::Min(FVector::Dist(C->GetActorLocation(), P), FMath::Min(FVector::Dist(C->DoorPos(-1), P), FVector::Dist(C->DoorPos(1), P))); if (D < R) { R = D; B = C.Get(); } } return B; }

// ------------------------------------------------------------------ law
void AMirageLaw::Crime(float A, const FVector& P)
{
	bool bWit = Heat > 0; if (!bWit) { for (auto& H : AMirageHuman::All()) if (H.IsValid() && !H->bDead && H != Player && (H->Brain == EBrain::Walker || H->Brain == EBrain::Cop) && FVector::Dist(H->GetActorLocation(), P) < 5000) { bWit = true; break; } for (auto& C : AMirageCar::All()) if (C.IsValid() && C->bCopCar && FVector::Dist(C->GetActorLocation(), P) < 7000) bWit = true; }
	if (!bWit) return; const float Old = Heat; Heat = FMath::Clamp(Heat + A * (Heat < 1 ? 1.f : Heat < 3 ? .5f : .28f), 0.f, 5.f); if (Heat < .34f) return; Unseen = 0; LastSeen = Player ? Player->GetActorLocation() : P; if (FMath::CeilToInt(Old - .001f) < Stars()) FMirageAudio::UI(this, "Star", .6f, .9f + Stars() * .06f);
}
void AMirageLaw::Noise(const FVector& P, float R, float A) { if (!Player || FVector::Dist(Player->GetActorLocation(), P) > 3000) return; for (auto& H : AMirageHuman::All()) if (H.IsValid() && !H->bDead && H->Brain == EBrain::Walker && FVector::Dist(H->GetActorLocation(), P) < R) { Crime(A * .3f, P); return; } if (Heat > 0) Crime(A * .1f, P); }
void AMirageLaw::Clear() { Heat = 0; Unseen = 0; bSeen = false; Bust = 0; }
void AMirageLaw::Police(float Dt)
{
	const AMirageCity* C = AMirageCity::Get(this); if (!Player) return; const FVector P = Player->Car ? Player->Car->GetActorLocation() : Player->GetActorLocation(); const int32 St = Stars(); CopCars.RemoveAll([](auto& X) { return !IsValid(X); }); Cops.RemoveAll([](auto& X) { return !IsValid(X); });
	if (Heat > 0 && Heat < .34f) Heat = FMath::Max(0.f, Heat - Dt * .03f);
	bSeen = false; auto See = [&](const FVector& A, float R) { if (FVector::Dist(A, P) > R) return false; FHitResult H; return !GetWorld()->LineTraceSingleByObjectType(H, A, P + FVector(0, 0, 60), FCollisionObjectQueryParams(ECC_WorldStatic)); };
	if (St > 0)
	{
		for (auto& X : CopCars) if (!bSeen && !X->bWreck && See(X->GetActorLocation() + FVector(0, 0, 90), 11000)) bSeen = true; for (auto& X : Cops) if (!bSeen && !X->bDead && See(X->Chest(), 8000)) bSeen = true; if (HeliA > .8f && FVector::Dist2D(HeliP, P) < 9000 && See(HeliP - FVector(0, 0, 250), 14000)) bSeen = true;
		if (bSeen) { Unseen = 0; LastSeen = P; } else { Unseen += Dt; if (Unseen > EscapeTime()) { Clear(); FMirageAudio::UI(this, "Escaped", .7f); } }
	}
	static const int32 WantC[] = { 0, 1, 2, 4, 5, 7 }; CpT -= Dt; int32 Act = 0; for (auto& X : CopCars) if (!X->bWreck) ++Act;
	if (St > 0 && CpT < 0 && Act < WantC[St])
	{	// arrive from a crossing out of sight
		CpT = 2.2f; int32 Bn = -1; float Bd = 1e9; for (int32 i = 0; i < C->Nodes.Num(); ++i) { const FVector N = C->Nodes[i].P; const float D = FVector::Dist(N, LastSeen); if (D < 7500 || D > 24000 || !Hidden(N, 6500)) continue; const float K = D + FMath::FRandRange(0.f, 6000.f); if (K < Bd) { Bd = K; Bn = i; } }
		if (Bn >= 0) { const int32 Ei = C->Nodes[Bn].Edges[0]; const FRoadEdge& Ed = C->Edges[Ei]; const FVector D = (LastSeen - C->Nodes[Bn].P).GetSafeNormal2D(); if (AMirageCar* X = AMirageCar::Spawn(GetWorld(), AMirageCar::SpecIndex("Police"), FTransform(D.Rotation(), C->Nodes[Bn].P + FVector(0, 0, 30)), FLinearColor(.86f, .87f, .88f), ECarMode::Physics)) { X->bSirenOn = true; X->Box->SetPhysicsLinearVelocity(D * 900); CopCars.Add(X); } }
	}
	for (auto& X : AMirageCar::All()) if (X.IsValid() && X->bCopCar && X->Mode == ECarMode::Lane && !X->bParked && St > 0 && !X->Driver && FVector::Dist(X->GetActorLocation(), P) < 9000 && Act < WantC[St] + 1) { X->SetMode(ECarMode::Physics); X->bSirenOn = true; CopCars.Add(X.Get()); break; }
	for (auto& X : CopCars)
	{
		if (X->bWreck || X->Driver) continue; const FVector Q = X->GetActorLocation(); const float D = FVector::Dist(Q, P); if (St <= 0) { X->bSirenOn = false; X->Throttle = 0; X->bHand = true; if (Hidden(Q, 5000)) X->Destroy(); continue; } if (D > 32000 && Hidden(Q, 9000)) { X->Destroy(); continue; } X->bHand = false;
		const FVector Goal = bSeen ? P : LastSeen; FVector Tg = Goal; const FVector Pv = Player->Car ? Player->Car->Velocity() : Player->GetVelocity(); bool bDirect = false; { FHitResult H; FCollisionQueryParams Qp(SCENE_QUERY_STAT(CopSee), true, X); bDirect = D < 6500 && !GetWorld()->LineTraceSingleByObjectType(H, Q + FVector(0, 0, 60), Goal + FVector(0, 0, 60), FCollisionObjectQueryParams(ECC_WorldStatic), Qp); }
		if (bDirect) Tg = Goal + Pv * FMath::Clamp(D / 5000, 0.f, .8f);
		else { TArray<int32> Pa; const int32 A = C->NearestNode(Q), B = C->NearestNode(Goal); if (C->FindPath(A, B, Pa) && Pa.Num()) { int32 k = 0; if (Pa.Num() > 1 && (FVector::Dist2D(C->Nodes[Pa[0]].P, Q) < 1600 || ((C->Nodes[Pa[1]].P - C->Nodes[Pa[0]].P) | (Q - C->Nodes[Pa[0]].P)) > 0)) k = 1; if (k == 1) { const int32 e = C->EdgeBetween(Pa[0], Pa[1]); if (e >= 0) { const FRoadEdge& Ed = C->Edges[e]; float Off; const float S = Ed.Nearest(Q, Off); const int32 W = Ed.A == Pa[0] ? 1 : -1; Tg = Ed.Lane(FMath::Clamp(S + W * 1500, 0.f, Ed.Len), 0, W); } else Tg = C->Nodes[Pa[1]].P; } else Tg = C->Nodes[Pa[0]].P; } }
		const float Ps = Pv.Size(); const bool bFoot = !Player->Car || Ps < 250; if (bFoot && D < 1700) { X->AutoDrive(Tg, 0, Dt); X->Throttle = FMath::Abs(X->Speed()) > 80 ? -FMath::Sign(X->Speed()) : 0; X->bHand = true; if (FMath::Abs(X->Speed()) < 220 && X->Tags.Num() == 0) { X->Tags.Add("Out"); for (int32 s : { -1, 1 }) { FActorSpawnParameters SP; SP.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AdjustIfPossibleButAlwaysSpawn; if (AMirageHuman* H = GetWorld()->SpawnActor<AMirageHuman>(AMirageHuman::StaticClass(), FTransform(X->DoorPos(s) + FVector(0, 0, 60)), SP)) { H->Brain = EBrain::Cop; H->Dress("Cop", FMath::Rand()); H->SetGun(St >= 4 ? EGun::Rifle : EGun::Pistol); H->Enemy = Player; H->Health = 90; Cops.Add(H); } } } }
		else X->AutoDrive(Tg, bDirect ? FMath::Max(1500.f, Ps * 1.25f + 500) : 2600, Dt);
	}
	Bust = FMath::Max(0.f, Bust - Dt * .5f);
	for (auto& X : Cops)
	{
		const float D = FVector::Dist(X->GetActorLocation(), P); if (X->bDead) { if (X->DeadTime > 20 && D > 3000) X->Destroy(); continue; } if (D > 12000 || (St <= 0 && Hidden(X->GetActorLocation(), 3000))) { X->Destroy(); continue; } X->Enemy = Player; if (St <= 0) continue; const float Pv = Player->Car ? Player->Car->Velocity().Size() : 0; if (D < (Player->Car ? 420.f : 190.f) && Pv < 160 && St <= 3 && !Player->bDead) Bust += Dt * 1.1f;
	}
	if (Bust > 1.6f && !bBusted) bBusted = true;
}
void AMirageLaw::Helicopter(float Dt)
{
	const bool W = Stars() >= 3 && Player; HeliA = FMath::FInterpConstantTo(HeliA, W ? 1.f : 0.f, Dt, .12f); const bool V = HeliA > .01f; if (Heli->IsVisible() != V) { Heli->SetVisibility(V); HeliRotor->SetVisibility(V); if (V && Player) HeliP = Player->GetActorLocation() + FVector(16000, 9000, 9000); } if (!V) { HeliLight->SetVisibility(false); if (HeliSnd) HeliSnd->SetVolumeMultiplier(.001f); return; }
	HeliAng += Dt * .16f; const FVector T = (bSeen ? Player->GetActorLocation() : LastSeen); const FVector Go = T + FVector(FMath::Cos(HeliAng) * 3200, FMath::Sin(HeliAng) * 3200, 4600 + (1 - HeliA) * 9000) + (W ? FVector::ZeroVector : FVector(22000, 0, 12000)); const FVector O = HeliP; HeliP = FMath::VInterpTo(HeliP, Go, Dt, .75f); const FVector Vv = (HeliP - O) / FMath::Max(Dt, .001f); const FRotator R(FMath::Clamp(-Vv.Size() * .006f, -16.f, 0.f), (T - HeliP).Rotation().Yaw, FMath::Clamp(Vv.X * .003f, -9.f, 9.f)); Heli->SetWorldLocationAndRotation(HeliP, FMath::RInterpTo(Heli->GetComponentRotation(), R, Dt, 1.6f)); HeliRotor->AddLocalRotation(FRotator(0, Dt * 2100, 0));
	const FVector Aim = T + FVector(FMath::Sin(HeliAng * 7) * 160, FMath::Cos(HeliAng * 5) * 160, 0) * (bSeen ? .35f : 3.f); const FVector Lp = HeliP - FVector(0, 0, 130); HeliLight->SetWorldLocationAndRotation(Lp, FMath::RInterpTo(HeliLight->GetComponentRotation(), (Aim - Lp).Rotation(), Dt, 4.f)); HeliLight->SetVisibility(HeliA > .5f); if (!HeliSnd) HeliSnd = FMirageAudio::Loop(this, "Heli_Loop", Heli, 16000); if (HeliSnd) HeliSnd->SetVolumeMultiplier(HeliA * .8f);
}
void AMirageLaw::Tick(float Dt) { Super::Tick(Dt); if (!AMirageCity::Get(this) || !UGameplayStatics::GetPlayerCameraManager(this, 0)) return; if (bPopulate) { Traffic(Dt); Peds(Dt); Parked(Dt); } Police(Dt); Helicopter(Dt); }
