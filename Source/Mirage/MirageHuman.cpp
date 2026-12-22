#include "MirageHuman.h"
#include "MirageAnim.h"
#include "MirageAudio.h"
#include "MirageCar.h"
#include "MirageCity.h"
#include "MirageFX.h"
#include "MirageLaw.h"
#include "Components/CapsuleComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Materials/MaterialInstanceDynamic.h"

TArray<TWeakObjectPtr<AMirageHuman>>& AMirageHuman::All() { static TArray<TWeakObjectPtr<AMirageHuman>> L; return L; }

AMirageHuman::AMirageHuman()
{
	PrimaryActorTick.bCanEverTick = true; GetCapsuleComponent()->InitCapsuleSize(32, 90);
	USkeletalMeshComponent* M = GetMesh(); M->SetRelativeLocation(FVector(0, 0, -90)); M->SetRelativeRotation(FRotator(0, -90, 0)); M->SetAnimInstanceClass(UMirageAnim::StaticClass()); M->SetCollisionProfileName(TEXT("NoCollision")); M->bEnableUpdateRateOptimizations = true; M->VisibilityBasedAnimTickOption = EVisibilityBasedAnimTickOption::OnlyTickPoseWhenRendered;
	GunMesh = CreateDefaultSubobject<UStaticMeshComponent>("Gun"); GunMesh->SetupAttachment(M, "hand_r"); GunMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	UCharacterMovementComponent* C = GetCharacterMovement(); C->bOrientRotationToMovement = true; C->RotationRate = FRotator(0, 620, 0); C->MaxAcceleration = 1700; C->BrakingDecelerationWalking = 1900; C->JumpZVelocity = 470; C->AirControl = .3f; C->GravityScale = 1.15f; C->SetWalkableFloorAngle(52); C->MaxStepHeight = 42; C->bRunPhysicsWithNoController = true; C->bEnablePhysicsInteraction = false;
	bUseControllerRotationYaw = false; AutoPossessAI = EAutoPossessAI::Disabled;
}
void AMirageHuman::BeginPlay() { Super::BeginPlay(); All().RemoveAll([](auto& P) { return !P.IsValid(); }); All().Add(this); }
void AMirageHuman::EndPlay(const EEndPlayReason::Type R) { All().Remove(this); Super::EndPlay(R); }
UMirageAnim* AMirageHuman::Anim() const { return Cast<UMirageAnim>(GetMesh()->GetAnimInstance()); }

void AMirageHuman::Dress(FName Look, int32 Seed)
{
	USkeletalMesh* K = LoadObject<USkeletalMesh>(nullptr, *FString::Printf(TEXT("/Game/Mirage/Characters/SKM_%s.SKM_%s"), *Look.ToString(), *Look.ToString())); if (!K) { UE_LOG(LogTemp, Warning, TEXT("MIRAGE look missing %s"), *Look.ToString()); return; }
	GetMesh()->SetSkeletalMesh(K); const bool bMale = Look.ToString().StartsWith("M") || Look == "Cop"; FRandomStream R(Seed); SetActorScale3D(FVector(bMale ? R.FRandRange(.97f, 1.02f) : Look == "Hero" ? .945f : R.FRandRange(.90f, .96f)));
	auto Set = [&](const TCHAR* Slot, auto Fn) { const int32 I = GetMesh()->GetMaterialIndex(FName(Slot)); if (I == INDEX_NONE || !GetMesh()->GetMaterial(I)) return; UMaterialInstanceDynamic* D = GetMesh()->CreateDynamicMaterialInstance(I); if (D) Fn(D); };
	static const FLinearColor Tops[] = { {.62f,.60f,.55f}, {.30f,.05f,.05f}, {.04f,.12f,.24f}, {.55f,.32f,.07f}, {.07f,.20f,.13f}, {.42f,.16f,.20f}, {.03f,.03f,.035f}, {.16f,.30f,.38f}, {.60f,.42f,.36f}, {.25f,.22f,.18f} };
	static const FLinearColor Pants[] = { {.028f,.042f,.085f}, {.02f,.02f,.024f}, {.22f,.17f,.11f}, {.09f,.09f,.10f}, {.05f,.075f,.12f}, {.30f,.28f,.24f} };
	static const FLinearColor Tones[] = { {.52f,.345f,.255f}, {.46f,.29f,.205f}, {.33f,.195f,.13f}, {.20f,.115f,.075f}, {.55f,.385f,.30f}, {.40f,.25f,.17f} };
	const FLinearColor A = Tops[R.RandRange(0, 9)], B = Tops[R.RandRange(0, 9)], C = Tops[R.RandRange(0, 9)], P = Pants[R.RandRange(0, 5)]; const FString N = Look.ToString();
	if (N != "Hero" && N != "Cop") Set(TEXT("Skin"), [&](auto* D) { D->SetVectorParameterValue("Tint", Tones[R.RandRange(0, 5)]); });
	Set(TEXT("Top"), [&](auto* D)
	{
		if (N == "Hero") { D->SetVectorParameterValue("ColorA", FLinearColor(.012f, .115f, .125f)); D->SetVectorParameterValue("ColorB", FLinearColor(.82f, .20f, .09f)); D->SetVectorParameterValue("ColorC", FLinearColor(.80f, .76f, .66f)); D->SetScalarParameterValue("Pattern", 5); D->SetScalarParameterValue("Rough", .46f); D->SetScalarParameterValue("Fuzz", .15f); }
		else if (N == "Cop") { D->SetVectorParameterValue("ColorA", FLinearColor(.05f, .085f, .16f)); }
		else if (N == "M3") { D->SetVectorParameterValue("ColorA", Pants[1 + 2 * R.RandRange(0, 1)]); D->SetScalarParameterValue("Fuzz", .25f); }
		else { D->SetVectorParameterValue("ColorA", A); D->SetVectorParameterValue("ColorB", B); D->SetVectorParameterValue("ColorC", C); D->SetScalarParameterValue("Pattern", N == "M1" ? 1 : N == "F2" ? (R.FRand() < .6f ? 1 : 0) : R.FRand() < .22f ? 2 : R.FRand() < .12f ? 4 : 0); }
	});
	Set(TEXT("Bottom"), [&](auto* D) { if (N == "Cop") { D->SetVectorParameterValue("ColorA", FLinearColor(.02f, .028f, .05f)); D->SetScalarParameterValue("Pattern", 0); } else if (N == "M3") { D->SetVectorParameterValue("ColorA", Pants[1]); D->SetScalarParameterValue("Pattern", 0); } else if (N == "Hero") D->SetVectorParameterValue("ColorA", FLinearColor(.018f, .022f, .035f)); else { D->SetVectorParameterValue("ColorA", P); D->SetScalarParameterValue("Pattern", P.B > P.R * 1.4f ? 3 : 0); } });
	if (N == "Hero") Set(TEXT("Top2"), [&](auto* D) { D->SetVectorParameterValue("ColorA", FLinearColor(.75f, .74f, .70f)); });
	Set(TEXT("Eye"), [&](auto* D) { static const FLinearColor I[] = { {.16f,.08f,.04f}, {.09f,.05f,.03f}, {.12f,.20f,.24f}, {.13f,.17f,.08f} }; D->SetVectorParameterValue("Iris", I[R.RandRange(0, 3)]); });
	Pace = R.FRandRange(125, 185);
}

void AMirageHuman::SetGun(EGun G)
{
	Gun = G; const TCHAR* P = G == EGun::Pistol ? TEXT("/Game/Weapons/Pistol/Meshes/SM_Pistol.SM_Pistol") : TEXT("/Game/Weapons/Rifle/Meshes/SM_Rifle.SM_Rifle");
	GunMesh->SetStaticMesh(G == EGun::Fists ? nullptr : LoadObject<UStaticMesh>(nullptr, P)); const bool bSock = GetMesh()->DoesSocketExist("HandGrip_R"); if (UMaterialInterface* Gm = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Mirage/Materials/MI_GunMetal.MI_GunMetal"))) for (int32 i = 0; i < GunMesh->GetNumMaterials(); ++i) GunMesh->SetMaterial(i, Gm); GunMesh->AttachToComponent(GetMesh(), FAttachmentTransformRules::SnapToTargetNotIncludingScale, bSock ? "HandGrip_R" : "hand_r"); ReloadT = 0;
}
FVector AMirageHuman::Muzzle() const { return GunMesh->GetStaticMesh() ? GunMesh->GetComponentTransform().TransformPosition(FVector(0, Gun == EGun::Rifle ? 50 : 21, Gun == EGun::Rifle ? 8 : 10)) : Chest(); }

bool AMirageHuman::Fire(const FVector& From, const FVector& Dir)
{
	const int32 G = int32(Gun); if (G == 0 || FireCd > 0 || ReloadT > 0 || bDead) return false; if (Mag[G] <= 0) { Reload(); return false; }
	--Mag[G]; FireCd = Gun == EGun::Pistol ? .19f : .095f; const float Spread = Brain == EBrain::Player ? (Gun == EGun::Pistol ? .5f : 1.1f) : 3.6f; const FVector D = FMath::VRandCone(Dir, FMath::DegreesToRadians(Spread)); const FVector Mz = Muzzle();
	if (UMirageAnim* A = Anim()) A->PlayUpper(Gun == EGun::Pistol ? "PFire" : "RFire", 1.2f, .12f);
	FMirageFX::Muzzle(this, Mz, Dir); FMirageAudio::At(this, Gun == EGun::Pistol ? "Shot" : "Rifle", Mz, 1.f, FMath::FRandRange(.95f, 1.05f));
	FCollisionQueryParams Q(SCENE_QUERY_STAT(Shot), true, this); if (Car) Q.AddIgnoredActor(Car); FCollisionObjectQueryParams O; O.AddObjectTypesToQuery(ECC_WorldStatic); O.AddObjectTypesToQuery(ECC_WorldDynamic); O.AddObjectTypesToQuery(ECC_Pawn); O.AddObjectTypesToQuery(ECC_PhysicsBody); O.AddObjectTypesToQuery(ECC_Vehicle);
	FHitResult H; const FVector End = From + D * 18000; const bool bHit = GetWorld()->LineTraceSingleByObjectType(H, From, End, O, Q); FMirageFX::Tracer(this, Mz, bHit ? H.ImpactPoint : End);
	if (bHit)
	{
		if (AMirageHuman* V = Cast<AMirageHuman>(H.GetActor())) { const bool bHead = H.ImpactPoint.Z > V->GetActorLocation().Z + 55 * V->GetActorScale3D().Z; V->Hurt((Gun == EGun::Pistol ? 27.f : 21.f) * (Brain == EBrain::Player ? 1.f : .34f), this, D * 26000, bHead); FMirageFX::Dust(this, H.ImpactPoint, H.ImpactNormal, FLinearColor(.25f, .02f, .02f)); }
		else if (AMirageCar* C = Cast<AMirageCar>(H.GetActor())) { C->Hurt(Gun == EGun::Pistol ? 6.f : 7.f, this); FMirageFX::Sparks(this, H.ImpactPoint, H.ImpactNormal); FMirageAudio::At(this, "Metal", H.ImpactPoint, .6f, FMath::FRandRange(.8f, 1.2f)); }
		else { FMirageFX::Dust(this, H.ImpactPoint, H.ImpactNormal, FLinearColor(.5f, .47f, .42f)); FMirageFX::Hole(this, H.ImpactPoint, H.ImpactNormal); }
	}
	if (Brain == EBrain::Player) if (AMirageLaw* L = AMirageLaw::Get(this)) L->Noise(Mz, 5500, .55f);
	for (auto& P : All()) if (P.IsValid() && P != this && P->Brain == EBrain::Walker && FVector::Dist(P->GetActorLocation(), Mz) < 4500) P->Scare(Mz, 14);
	return true;
}
void AMirageHuman::Reload()
{
	const int32 G = int32(Gun); const int32 Cap = Gun == EGun::Pistol ? 12 : 30; if (G == 0 || ReloadT > 0 || Mag[G] >= Cap || (Ammo[G] <= 0 && Brain == EBrain::Player)) return;
	ReloadT = 1.5f; if (UMirageAnim* A = Anim()) A->PlayUpper(Gun == EGun::Pistol ? "PReload" : "RReload", 1.35f); FMirageAudio::At(this, "Reload", GetActorLocation(), .5f, 1);
}
void AMirageHuman::Punch()
{
	if (PunchCd > 0 || bDead) return; PunchCd = .52f; static const FName N[3] = { "Hit1", "Hit2", "Hit3" }; if (UMirageAnim* A = Anim()) A->PlayFull(N[Combo % 3], 1.45f); ++Combo; FMirageAudio::At(this, "Whoosh", GetActorLocation(), .4f, FMath::FRandRange(.9f, 1.15f));
	const FVector F = GetActorForwardVector(); TWeakObjectPtr<AMirageHuman> Me(this); FTimerHandle T;
	GetWorldTimerManager().SetTimer(T, [Me, F]()
	{
		if (!Me.IsValid()) return; AMirageHuman* Best = nullptr; float BD = 150;
		for (auto& P : All()) if (P.IsValid() && P != Me && !P->bDead && !P->Car) { const FVector D = P->GetActorLocation() - Me->GetActorLocation(); if (D.Size() < BD && (D.GetSafeNormal2D() | F) > .35f) { BD = D.Size(); Best = P.Get(); } }
		if (Best) { Best->Hurt(Me->Brain == EBrain::Player ? 24.f : 7.f, Me.Get(), F * 9000 + FVector(0, 0, 3000), false); FMirageAudio::At(Me.Get(), "Punch", Best->GetActorLocation(), .9f, FMath::FRandRange(.9f, 1.1f)); if (AMirageLaw* L = AMirageLaw::Get(Me.Get())) if (Me->Brain == EBrain::Player) L->Crime(Best->Brain == EBrain::Cop ? 1.f : .35f, Best->GetActorLocation()); }
	}, .17f, false);
}

void AMirageHuman::Hurt(float D, AActor* By, const FVector& Imp, bool bHead)
{
	if (bDead) return; if (bHead) D *= 3.2f; if (Armor > 0) { const float A = FMath::Min(Armor, D * .7f); Armor -= A; D -= A; } Health -= D; AMirageHuman* H = Cast<AMirageHuman>(By);
	if (Brain == EBrain::Player) FMirageFX::HurtFlash = FMath::Min(1.f, FMirageFX::HurtFlash + D * .03f);
	if (Health <= 0) { Die(Imp); if (H && H->Brain == EBrain::Player && Brain != EBrain::Thug) if (AMirageLaw* L = AMirageLaw::Get(this)) L->Crime(Brain == EBrain::Cop ? 1.7f : .9f, GetActorLocation()); return; }
	if (UMirageAnim* A = Anim()) if (!bAiming || D > 20) A->PlayFull((GetActorForwardVector() | Imp) > 0 ? "Flinch2" : "Flinch1", 1.5f);
	if (By) { if (Brain == EBrain::Walker) { Scare(By->GetActorLocation(), 20); } else if (Brain != EBrain::Player && H && !Enemy) Enemy = H; }
}
void AMirageHuman::Die(const FVector& Imp)
{
	if (bDead) return; bDead = true; DeadTime = 0; Health = 0; bAiming = false; GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::NoCollision); GetCharacterMovement()->DisableMovement();
	USkeletalMeshComponent* M = GetMesh(); M->bEnableUpdateRateOptimizations = false; GunMesh->SetStaticMesh(nullptr);
	if (M->GetPhysicsAsset()) { M->SetCollisionProfileName(TEXT("Ragdoll")); M->SetCollisionResponseToChannel(ECC_Camera, ECR_Ignore); M->SetAllBodiesSimulatePhysics(true); M->SetSimulatePhysics(true); M->WakeAllRigidBodies(); M->SetAllPhysicsLinearVelocity(GetVelocity()); M->AddImpulse(Imp, "spine_03"); }
	else if (UMirageAnim* A = Anim()) A->PlayFull((GetActorForwardVector() | Imp) > 0 ? "DeathF" : "DeathB", 1.f, true);
}
void AMirageHuman::Revive(const FTransform& T)
{
	bDead = false; Health = 100; USkeletalMeshComponent* M = GetMesh(); M->SetSimulatePhysics(false); M->SetAllBodiesSimulatePhysics(false); M->SetCollisionProfileName(TEXT("NoCollision")); M->AttachToComponent(GetCapsuleComponent(), FAttachmentTransformRules::KeepRelativeTransform); M->SetRelativeLocationAndRotation(FVector(0, 0, -90), FRotator(0, -90, 0)); M->SetRelativeScale3D(FVector::OneVector);
	SetActorLocationAndRotation(T.GetLocation(), T.GetRotation(), false, nullptr, ETeleportType::ResetPhysics); GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics); GetCharacterMovement()->SetMovementMode(MOVE_Falling); GetCharacterMovement()->Velocity = FVector::ZeroVector; SetGun(Gun); if (UMirageAnim* A = Anim()) A->StopFull();
}

void AMirageHuman::Tick(float Dt)
{
	Super::Tick(Dt); FireCd -= Dt; PunchCd -= Dt;
	if (ReloadT > 0) { ReloadT -= Dt; if (ReloadT <= 0) { const int32 G = int32(Gun), Cap = Gun == EGun::Pistol ? 12 : 30; const int32 N = Brain == EBrain::Player ? FMath::Min(Cap - Mag[G], Ammo[G]) : Cap - Mag[G]; Mag[G] += N; if (Brain == EBrain::Player) Ammo[G] -= N; } }
	if (bDead) { DeadTime += Dt; return; }
	if (Car) { GetCharacterMovement()->Velocity = FVector::ZeroVector; return; }
	UCharacterMovementComponent* C = GetCharacterMovement(); const bool bWater = GetActorLocation().Z < 35 && C->IsFalling();
	if (bWater && !bSwimming) { bSwimming = true; C->SetMovementMode(MOVE_Flying); FMirageFX::Splash(this, GetActorLocation(), 1); FMirageAudio::At(this, "Splash", GetActorLocation(), 1, 1); }
	if (bSwimming)
	{
		FHitResult H; const bool bG = GetWorld()->LineTraceSingleByObjectType(H, GetActorLocation(), GetActorLocation() - FVector(0, 0, 150), FCollisionObjectQueryParams(ECC_WorldStatic)); if (bG && H.ImpactPoint.Z > -95) { bSwimming = false; C->SetMovementMode(MOVE_Falling); }
		C->MaxFlySpeed = bSprint ? 260 : 170; C->BrakingDecelerationFlying = 300; C->Velocity.Z = FMath::FInterpTo(C->Velocity.Z, (-28.f - GetActorLocation().Z) * 2.2f, Dt, 5.f);
	}
	if (Brain != EBrain::Player) Brains(Dt);
	const bool bFace = bAiming && !bSwimming; C->bOrientRotationToMovement = !bFace;
	if (bFace) { const FRotator W(0, (AimPoint - GetActorLocation()).Rotation().Yaw, 0); SetActorRotation(FMath::RInterpTo(GetActorRotation(), W, Dt, 15.f)); }
	C->MaxWalkSpeed = bAiming ? 210 : bSprint ? 640 : bWalk ? Pace : 420;
	if (!WishDir.IsNearlyZero()) AddMovementInput(WishDir, 1.f, true);
	if (C->IsMovingOnGround() && GetVelocity().Size2D() > 60) { StepAcc += GetVelocity().Size2D() * Dt; if (StepAcc > (bSprint ? 165 : 105)) { StepAcc = 0; if (Brain == EBrain::Player) FMirageAudio::At(this, "Step", GetActorLocation() - FVector(0, 0, 85), bSprint ? .5f : .3f, FMath::FRandRange(.85f, 1.15f)); } }
	if (UMirageAnim* A = Anim()) { A->Vel = GetVelocity(); A->Yaw = GetActorRotation().Yaw; A->bAir = C->IsFalling(); A->bSwim = bSwimming; A->bAim = bAiming && Gun != EGun::Fists; A->bArmed = Gun != EGun::Fists; A->bRifle = Gun == EGun::Rifle; A->WantHandsUp = bSurrender ? 1 : 0; A->AimPitch = FMath::Clamp((AimPoint - Chest()).Rotation().Pitch, -50.f, 55.f); }
}

// ------------------------------------------------------------------ brains
bool AMirageHuman::PlaceOnSidewalk(int32 E, float D, int32 Sd, int32 W)
{
	AMirageCity* City = AMirageCity::Get(this); if (!City) return false; Edge = E; S = D; Side = Sd; Way = W; FVector G; const FVector P = WalkTarget(0); if (!City->GroundAt(P + FVector(0, 0, 200), G)) return false; if (FMath::Abs(G.Z - P.Z) > 160) return false;
	SetActorLocationAndRotation(G + FVector(0, 0, 95), FRotator(0, (City->Edges[E].Dir(D) * W).Rotation().Yaw, 0), false, nullptr, ETeleportType::TeleportPhysics); return true;
}
FVector AMirageHuman::WalkTarget(float Ahead) const
{
	const AMirageCity* City = AMirageCity::Get(this); const FRoadEdge& E = City->Edges[Edge]; const float D = FMath::Clamp(S + Ahead * Way, 0.f, E.Len); const FVector T = E.Dir(D), N(-T.Y, T.X, 0); const float J = FMath::Sin(D * .0011f + GetUniqueID()) * E.Sidewalk * .16f; return E.At(D) + N.GetSafeNormal() * Side * (E.Width * .5f + E.Sidewalk * .62f + J);
}
void AMirageHuman::NextEdge()
{	// keep to the same kerb: take the neighbouring street on that side, so nobody has to cross
	const AMirageCity* City = AMirageCity::Get(this); const FRoadEdge& E = City->Edges[Edge]; const int32 N = Way > 0 ? E.B : E.A; const FVector In = E.Dir(Way > 0 ? E.Len : 0) * Way; const int32 Rel = Side * Way; int32 Best = -1; float BA = 1e9;
	for (int32 e : City->Nodes[N].Edges)
	{
		if (e == Edge || City->Edges[e].Sidewalk <= 0) continue; const FRoadEdge& F = City->Edges[e]; const FVector O = F.A == N ? F.Dir(0) : F.Dir(F.Len) * -1; float A = FMath::RadiansToDegrees(FMath::Atan2(In.X * O.Y - In.Y * O.X, In | O)) * Rel; const float K = 180 - A; if (K < BA) { BA = K; Best = e; }
	}
	if (Best < 0) { Way = -Way; Side = Side; return; }
	const FRoadEdge& F = City->Edges[Best]; const int32 NW = F.A == N ? 1 : -1; Side = Rel * NW; Way = NW; Edge = Best; S = NW > 0 ? F.TrimA * .6f : F.Len - F.TrimB * .6f;
}
void AMirageHuman::Scare(const FVector& From, float A) { if (Brain != EBrain::Walker || bDead) return; Fear = FMath::Max(Fear, A); FearFrom = From; Pause = 0; }
void AMirageHuman::Brains(float Dt) { if (Brain == EBrain::Walker) WalkBrain(Dt); else if (Brain == EBrain::Static) WishDir = FVector::ZeroVector; else FightBrain(Dt); }
void AMirageHuman::WalkBrain(float Dt)
{
	if (bSurrender) { WishDir = FVector::ZeroVector; if (Fear <= 0) bSurrender = false; Fear -= Dt; return; }
	if (Edge < 0) { WishDir = FVector::ZeroVector; return; }
	const FVector P = GetActorLocation(); bWalk = Fear <= 0; bSprint = Fear > 0;
	if (Fear > 0)
	{
		Fear -= Dt; Think -= Dt; if (Think < 0) { Think = .4f; const AMirageCity* City = AMirageCity::Get(this); float D, d; const int32 E = City->NearestEdge(P, D, d, true); if (E >= 0) { Edge = E; S = D; const FVector T = City->Edges[E].Dir(D); Way = (T | (P - FearFrom)) > 0 ? 1 : -1; Side = (FVector(-T.Y, T.X, 0) | (P - City->Edges[E].At(D))) > 0 ? 1 : -1; } }
	}
	if (Pause > 0) { Pause -= Dt; WishDir = FVector::ZeroVector; return; }
	const AMirageCity* City = AMirageCity::Get(this); const FRoadEdge& E = City->Edges[Edge]; const FVector T = E.Dir(S); S = FMath::Clamp(S + ((P - E.At(S)) | T), 0.f, E.Len);
	if ((Way > 0 && S > E.Len - E.TrimB * .55f) || (Way < 0 && S < E.TrimA * .55f)) NextEdge();
	FVector D = WalkTarget(180) - P; D.Z = 0; WishDir = D.GetSafeNormal();
	Think -= Dt; if (Fear <= 0 && Think < 0) { Think = FMath::FRandRange(4.f, 12.f); if (FMath::FRand() < .13f) Pause = FMath::FRandRange(2.f, 6.f); }
	for (auto& O : All()) if (O.IsValid() && O != this && !O->bDead) { const FVector Q = P - O->GetActorLocation(); const float L = Q.Size2D(); if (L < 95 && L > 1) WishDir += FVector(Q.X, Q.Y, 0) / L * (1 - L / 95) * 1.2f; }
	WishDir = WishDir.GetClampedToMaxSize(1);
}
void AMirageHuman::FightBrain(float Dt)
{
	if (!Enemy || Enemy->bDead) { bAiming = false; WishDir = FVector::ZeroVector; return; }
	const FVector P = GetActorLocation(); const FVector E = Enemy->Car ? Enemy->Car->GetActorLocation() + FVector(0, 0, 60) : Enemy->Chest(); const float D = FVector::Dist(P, E); Think -= Dt; bWalk = false;
	if (Think < 0) { Think = FMath::FRandRange(.25f, .45f); FHitResult H; FCollisionQueryParams Q(SCENE_QUERY_STAT(See), true, this); Q.AddIgnoredActor(Enemy); if (Enemy->Car) Q.AddIgnoredActor(Enemy->Car); const bool bBlock = GetWorld()->LineTraceSingleByObjectType(H, Chest() + FVector(0, 0, 25), E, FCollisionObjectQueryParams(ECC_WorldStatic), Q); SightT = bBlock ? FMath::Min(SightT, 0.f) - .3f : FMath::Max(SightT, 0.f) + .3f; Cover = FMath::FRandRange(-1.f, 1.f); }
	const bool bSee = SightT > 0; AimPoint = E; const AMirageLaw* Law = AMirageLaw::Get(this); const bool bLethal = Brain == EBrain::Thug || (Law && Law->Stars() >= 2);
	if (Brain == EBrain::Cop && Law && Law->Stars() <= 0) { bAiming = false; WishDir = FVector::ZeroVector; return; }
	if (bSee && bLethal && D < 3200 && Gun != EGun::Fists)
	{
		bAiming = true; bSprint = false; const FVector To = (E - P).GetSafeNormal2D(); WishDir = FVector(-To.Y, To.X, 0) * Cover * .7f + (D > 1500 ? To * .8f : D < 500 ? -To * .6f : FVector::ZeroVector); Aim01 += Dt;
		if (Aim01 > .7f) { Fire(Chest() + FVector(0, 0, 20), (E - Chest()).GetSafeNormal()); if (Gun == EGun::Pistol) FireCd = FMath::Max(FireCd, FMath::FRandRange(.35f, .9f)); else if (FMath::FRand() < .1f) FireCd = FMath::FRandRange(.5f, 1.1f); }
	}
	else
	{
		bAiming = false; Aim01 = 0; bSprint = D > 350; FVector Go = (E - P).GetSafeNormal2D();
		if (!bSee && D > 900) if (AMirageCity* City = AMirageCity::Get(this)) { TArray<int32> Path; if (City->FindPath(City->NearestNode(P), City->NearestNode(E), Path) && Path.Num() > 1) { FVector N = City->Nodes[Path[0]].P; if (FVector::Dist2D(N, P) < 1500) N = City->Nodes[Path[1]].P; Go = (N - P).GetSafeNormal2D(); } }
		WishDir = D > 120 ? Go : FVector::ZeroVector; if (D < 150 && !Enemy->Car && Brain == EBrain::Thug) { Punch(); }
	}
	for (auto& O : All()) if (O.IsValid() && O != this && !O->bDead && O != Enemy) { const FVector Q = P - O->GetActorLocation(); const float L = Q.Size2D(); if (L < 130 && L > 1) WishDir += FVector(Q.X, Q.Y, 0) / L * (1 - L / 130); }
	WishDir = WishDir.GetClampedToMaxSize(1);
}
