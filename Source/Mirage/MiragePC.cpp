#include "MiragePC.h"
#include "MirageAudio.h"
#include "MirageCar.h"
#include "MirageCity.h"
#include "MirageFX.h"
#include "MirageHUD.h"
#include "MirageHuman.h"
#include "MirageLaw.h"
#include "MirageShots.h"
#include "MirageStory.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/AudioComponent.h"
#include "Components/BoxComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/GameViewportClient.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/GameUserSettings.h"
#include "HAL/IConsoleManager.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "UnrealClient.h"
#include "Widgets/SWeakWidget.h"

AMiragePC::AMiragePC() { PrimaryActorTick.bCanEverTick = true; bShouldPerformFullTickWhenPaused = true; }
void AMiragePC::BeginPlay()
{
	Super::BeginPlay(); const bool bShots = AMirageShots::Requested(); FParse::Value(FCommandLine::Get(), TEXT("MirageTest="), TestName); FActorSpawnParameters SP; SP.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn; AMirageCity* C = AMirageCity::Get(this); AMirageStory* St = AMirageStory::Get(this); St->PC = this;
	Hero = GetWorld()->SpawnActor<AMirageHuman>(AMirageHuman::StaticClass(), FTransform(C->Places.FindRef("plaza") + FVector(1900, 900, 150)), SP); Hero->Brain = EBrain::Player; Hero->Dress("Hero", 1); Hero->SetGun(EGun::Fists); Hero->GetMesh()->bEnableUpdateRateOptimizations = false; Hero->GetMesh()->VisibilityBasedAnimTickOption = EVisibilityBasedAnimTickOption::AlwaysTickPoseAndRefreshBones; SetPawn(Hero); Hero->SetOwner(this);
	FVector G; if (C->GroundAt(Hero->GetActorLocation() + FVector(0, 0, 400), G)) Hero->SetActorLocation(G + FVector(0, 0, 100)); if (AMirageLaw* L = AMirageLaw::Get(this)) L->Player = Hero; Cam = GetWorld()->SpawnActor<ACameraActor>(); Cam->GetCameraComponent()->bConstrainAspectRatio = false; MapTex = LoadObject<UTexture2D>(nullptr, TEXT("/Game/Mirage/Textures/T_Map.T_Map"));
	C->SetHour(17.55f); FMirageAudio::Master = St->Save->Volume; Quality(St->Save->Quality); bAutoManageActiveCameraTarget = false;
	if (bShots) { bMenu = false; Fade = 0; if (AMirageLaw* L = AMirageLaw::Get(this)) { L->MaxCars = 40; } return; }
	SetViewTarget(Cam); if (GetWorld()->GetGameViewport()) { SAssignNew(Hud, SMirageHud).PC(this); GetWorld()->GetGameViewport()->AddViewportWidgetContent(SNew(SWeakWidget).PossiblyNullContent(Hud.ToSharedRef()), 10); } FInputModeGameOnly M; SetInputMode(M); bShowMouseCursor = false;
	if (!TestName.IsEmpty()) { Test = 0; if (TestName != TEXT("menu") && TestName != TEXT("keys")) Play(); if (FParse::Param(FCommandLine::Get(), TEXT("MirageMute"))) FMirageAudio::Master = 0; }
}
void AMiragePC::EndPlay(const EEndPlayReason::Type R) { if (Hud.IsValid() && GetWorld()->GetGameViewport()) GetWorld()->GetGameViewport()->RemoveAllViewportWidgets(); Super::EndPlay(R); }

void AMiragePC::Quality(int32 Q)
{
	AMirageStory* St = AMirageStory::Get(this); Q = FMath::Clamp(Q, 0, 3); St->Save->Quality = Q; auto S = [](const TCHAR* N, float V) { if (IConsoleVariable* C = IConsoleManager::Get().FindConsoleVariable(N)) C->Set(V, ECVF_SetByGameSetting); };
	static const float Sp[] = { 50, 58, 67, 100 }; S(TEXT("r.ScreenPercentage"), Sp[Q]); S(TEXT("sg.GlobalIlluminationQuality"), Q == 0 ? 1 : Q == 1 ? 2 : 3); S(TEXT("sg.ReflectionQuality"), Q == 0 ? 1 : Q == 1 ? 2 : 3); S(TEXT("sg.ShadowQuality"), Q == 0 ? 1 : Q == 1 ? 2 : 3); S(TEXT("sg.TextureQuality"), 3); S(TEXT("sg.EffectsQuality"), Q == 0 ? 1 : 3); S(TEXT("sg.PostProcessQuality"), Q == 0 ? 2 : 3); S(TEXT("sg.ViewDistanceQuality"), 3); S(TEXT("r.MegaLights.Allow"), Q == 0 ? 0 : 1); if (AMirageLaw* L = AMirageLaw::Get(this)) { L->MaxCars = Q == 0 ? 20 : Q == 1 ? 28 : 36; L->MaxPeds = Q == 0 ? 18 : Q == 1 ? 28 : 40; }
}
const TArray<FString> AMiragePC::MenuItems() const
{
	const AMirageStory* St = AMirageStory::Get(this); static const TCHAR* Q[] = { TEXT("低"), TEXT("中"), TEXT("高"), TEXT("极致") }; const FString Vol = FString::Printf(TEXT("音量　〈 %d 〉"), FMath::RoundToInt(St->Save->Volume * 10)), Qu = FString::Printf(TEXT("画质　〈 %s 〉"), Q[St->Save->Quality]), Se = FString::Printf(TEXT("鼠标灵敏度　〈 %.1f 〉"), St->Save->Sens);
	return { bMenu ? (St->Save->Mission > 0 ? TEXT("继续") : TEXT("开始")) : TEXT("回到蜃港"), Qu, Vol, Se, TEXT("清空进度"), TEXT("退出游戏") };
}
void AMiragePC::Play()
{
	bMenu = false; bPause = false; Fade = 1; FadeGo = 0; AMirageStory* St = AMirageStory::Get(this); if (AMirageRadio* R = AMirageRadio::Get(this)) R->bMenu = false; if (AMirageCity* C = AMirageCity::Get(this)) C->SetHour(St->Save->Hour); Look = FRotator(-6, Hero->GetActorRotation().Yaw, 0); Piv = Hero->GetActorLocation(); Hero->SetGun(EGun::Fists); if (St->Save->bRifle) Hero->Ammo[2] = 90;
	St->Tip(St->Save->Mission == 0 ? TEXT("走进光柱接第一单。WASD 移动，Shift 跑，F 上车") : TEXT("光柱处有新的委托"), 9);
}
void AMiragePC::MenuKeys()
{
	const int32 N = MenuItems().Num(); AMirageStory* St = AMirageStory::Get(this); if (Pressed(EKeys::Down, EKeys::S) || Pressed(EKeys::Gamepad_DPad_Down)) { Sel = (Sel + 1) % N; FMirageAudio::UI(this, "Tick", .4f); } if (Pressed(EKeys::Up, EKeys::W) || Pressed(EKeys::Gamepad_DPad_Up)) { Sel = (Sel + N - 1) % N; FMirageAudio::UI(this, "Tick", .4f); }
	const int32 D = (Pressed(EKeys::Right, EKeys::D) || Pressed(EKeys::Gamepad_DPad_Right) ? 1 : 0) - (Pressed(EKeys::Left, EKeys::A) || Pressed(EKeys::Gamepad_DPad_Left) ? 1 : 0); if (D) { if (Sel == 1) Quality((St->Save->Quality + D + 4) % 4); if (Sel == 2) { St->Save->Volume = FMath::Clamp(St->Save->Volume + D * .1f, 0.f, 1.f); FMirageAudio::Master = St->Save->Volume; } if (Sel == 3) St->Save->Sens = FMath::Clamp(St->Save->Sens + D * .1f, .2f, 3.f); FMirageAudio::UI(this, "Tick", .4f, 1.2f); }
	if (Pressed(EKeys::Enter, EKeys::SpaceBar) || Pressed(EKeys::Gamepad_FaceButton_Bottom)) MenuPick(); if (bPause && !bMenu && Pressed(EKeys::Escape, EKeys::Gamepad_Special_Right)) { bPause = false; UGameplayStatics::SetGamePaused(this, false); St->Store(); }
}
void AMiragePC::MenuPick()
{
	FMirageAudio::UI(this, "MissionStart", .4f, 1.3f); AMirageStory* St = AMirageStory::Get(this); if (Sel == 0) { if (bMenu) Play(); else { bPause = false; UGameplayStatics::SetGamePaused(this, false); } } if (Sel == 1) Quality((St->Save->Quality + 1) % 4); if (Sel == 4) { St->Save->Money = 250; St->Save->Mission = 0; St->Save->Tides = 0; St->Save->bRifle = false; for (auto& T : St->TideC) T->SetVisibility(true); if (St->Running()) St->Cleanup(); } St->Store(); if (Sel == 5) UKismetSystemLibrary::QuitGame(this, this, EQuitPreference::Quit, false);
}

void AMiragePC::EnterCar(AMirageCar* C)
{
	if (!C || Hero->Car || Hero->bDead) return; const bool bOcc = !C->bParked && C->Mode == ECarMode::Lane;
	if (bOcc) { FActorSpawnParameters SP; SP.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn; if (AMirageHuman* H = GetWorld()->SpawnActor<AMirageHuman>(AMirageHuman::StaticClass(), FTransform(C->DoorPos(1) + FVector(0, 0, 40)), SP)) { static const FName Lk[] = { "F1", "F3", "M1", "M2", "M3", "M4" }; H->Dress(C->bCopCar ? FName("Cop") : Lk[FMath::RandRange(0, 5)], FMath::Rand()); if (C->bCopCar) { H->Brain = EBrain::Cop; H->SetGun(EGun::Pistol); H->Enemy = Hero; if (AMirageLaw* L = AMirageLaw::Get(this)) L->Cops.Add(H); } else { float S, D; H->Edge = AMirageCity::Get(this)->NearestEdge(H->GetActorLocation(), S, D, true); H->S = S; H->Scare(C->GetActorLocation(), 14); } } }
	if (AMirageLaw* L = AMirageLaw::Get(this)) { if (!C->bMission && (bOcc || C->bCopCar)) L->Crime(C->bCopCar ? 1.6f : .45f, C->GetActorLocation()); L->CopCars.Remove(C); }
	C->bSirenOn = false; C->Tags.Reset(); C->SetMode(ECarMode::Physics); C->bParked = false; C->Driver = Hero; Hero->Car = C; Hero->bAiming = false; Hero->bSprint = false; Hero->SetActorHiddenInGame(true); Hero->GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::NoCollision); Hero->GetCharacterMovement()->DisableMovement(); Hero->AttachToActor(C, FAttachmentTransformRules::SnapToTargetNotIncludingScale); FMirageAudio::At(this, "Door", C->GetActorLocation(), .8f, 1); ShowCar = 4; ShowRadio = 4; CarT = 0; LookIdle = 9; if (AMirageRadio* R = AMirageRadio::Get(this)) R->bInCar = true;
}
void AMiragePC::LeaveCar(bool bF)
{
	AMirageCar* C = Hero->Car; if (!C) return; FVector P = C->DoorPos(-1); FHitResult H; FCollisionQueryParams Q(SCENE_QUERY_STAT(Out), false, C); Q.AddIgnoredActor(Hero); auto Bad = [&](const FVector& X) { return GetWorld()->OverlapAnyTestByObjectType(X + FVector(0, 0, 35), FQuat::Identity, FCollisionObjectQueryParams(ECC_WorldStatic), FCollisionShape::MakeCapsule(30, 70), Q); }; if (Bad(P)) P = C->DoorPos(1); if (Bad(P)) P = C->GetActorLocation() + FVector(0, 0, 190);
	const FVector V = C->Velocity(); Hero->DetachFromActor(FDetachmentTransformRules::KeepWorldTransform); Hero->Car = nullptr; C->Driver = nullptr; C->Throttle = 0; C->Steer = 0; C->bHand = false; Hero->SetActorHiddenInGame(false); Hero->SetActorLocationAndRotation(P + FVector(0, 0, 40), FRotator(0, C->GetActorRotation().Yaw, 0), false, nullptr, ETeleportType::TeleportPhysics); Hero->GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics); Hero->GetCharacterMovement()->SetMovementMode(MOVE_Falling); Hero->GetCharacterMovement()->Velocity = V * .6f; if (V.Size() > 1100) Hero->Hurt((V.Size() - 1100) * .03f, nullptr, FVector::ZeroVector, false);
	FMirageAudio::At(this, "Door", P, .8f, .92f); if (AMirageRadio* R = AMirageRadio::Get(this)) R->bInCar = false; Look.Yaw = C->GetActorRotation().Yaw;
}

void AMiragePC::Foot(float Dt)
{
	Prompt.Empty(); AMirageLaw* L = AMirageLaw::Get(this); float X = (Held(EKeys::W, EKeys::Up) ? 1 : 0) - (Held(EKeys::S, EKeys::Down) ? 1 : 0) + GetInputAnalogKeyState(EKeys::Gamepad_LeftY), Y = (Held(EKeys::D, EKeys::Right) ? 1 : 0) - (Held(EKeys::A, EKeys::Left) ? 1 : 0) + GetInputAnalogKeyState(EKeys::Gamepad_LeftX); if (bTestDrive) { X = TestThrottle; Y = TestSteer; } FVector W = FRotator(0, Look.Yaw, 0).RotateVector(FVector(X, Y, 0)); if (W.Size() < .15f) W = FVector::ZeroVector; Hero->WishDir = W.GetClampedToMaxSize(1);
	const bool bAim = Hero->Gun != EGun::Fists && (Held(EKeys::RightMouseButton) || GetInputAnalogKeyState(EKeys::Gamepad_LeftTriggerAxis) > .3f) && !Hero->bSwimming; const bool bFire = Held(EKeys::LeftMouseButton) || GetInputAnalogKeyState(EKeys::Gamepad_RightTriggerAxis) > .3f; Hero->bAiming = bTestAim || bAim || (bFire && Hero->Gun != EGun::Fists && !Hero->bSwimming); Hero->bSprint = (Held(EKeys::LeftShift) || Held(EKeys::Gamepad_LeftThumbstick) || (bTestDrive && TestThrottle > .9f)) && !Hero->bAiming; Hero->bWalk = Held(EKeys::LeftAlt); if (Hero->bWalk) Hero->Pace = 170;
	if (Pressed(EKeys::SpaceBar, EKeys::Gamepad_FaceButton_Bottom) && !Hero->bSwimming) Hero->Jump(); if (Pressed(EKeys::R, EKeys::Gamepad_FaceButton_Left)) Hero->Reload(); const AMirageStory* St = AMirageStory::Get(this); int32 G = int32(Hero->Gun); if (Pressed(EKeys::One)) G = 0; if (Pressed(EKeys::Two)) G = 1; if (Pressed(EKeys::Three)) G = 2; if (Pressed(EKeys::MouseScrollDown, EKeys::Gamepad_RightShoulder)) G = (G + 1) % 3; if (Pressed(EKeys::MouseScrollUp, EKeys::Gamepad_LeftShoulder)) G = (G + 2) % 3; if (G == 2 && !St->Save->bRifle) G = Pressed(EKeys::MouseScrollUp) ? 1 : Pressed(EKeys::Three) ? int32(Hero->Gun) : 0; if (G != int32(Hero->Gun)) { Hero->SetGun(EGun(G)); FMirageAudio::UI(this, "Tick", .5f, .8f); }
	FVector Cp; FRotator Cr; GetPlayerViewPoint(Cp, Cr); const FVector Cd = Cr.Vector(); FHitResult H; FCollisionQueryParams Q(SCENE_QUERY_STAT(AimQ), true, Hero); FCollisionObjectQueryParams O; for (ECollisionChannel Ch : { ECC_WorldStatic, ECC_WorldDynamic, ECC_Pawn, ECC_PhysicsBody, ECC_Vehicle }) O.AddObjectTypesToQuery(Ch); const FVector A0 = Cp + Cd * 260; Hero->AimPoint = GetWorld()->LineTraceSingleByObjectType(H, A0, A0 + Cd * 18000, O, Q) ? H.ImpactPoint : A0 + Cd * 18000; Spread = FMath::FInterpTo(Spread, Hero->GetVelocity().Size() * .02f, Dt, 6.f); HitMark -= Dt;
	if (bFire && Hero->Gun != EGun::Fists && Hero->bAiming) { const bool bOk = Hero->Gun == EGun::Rifle || Pressed(EKeys::LeftMouseButton) || GetInputAnalogKeyState(EKeys::Gamepad_RightTriggerAxis) > .3f; AMirageHuman* V = Cast<AMirageHuman>(H.GetActor()); const float Hp = V ? V->Health : 0; if (bOk && Hero->Fire(A0, Cd)) { Look.Pitch += Hero->Gun == EGun::Pistol ? .55f : .30f; Look.Yaw += FMath::FRandRange(-.22f, .22f); FMirageFX::Shake = FMath::Max(FMirageFX::Shake, .10f); Spread += 7; if (V && V->Health < Hp) HitMark = .18f; } }
	else if (Pressed(EKeys::LeftMouseButton, EKeys::Gamepad_FaceButton_Right) && Hero->Gun == EGun::Fists) Hero->Punch();
	if (bAim && L) for (auto& P : AMirageHuman::All()) if (P.IsValid() && P->Brain == EBrain::Walker && !P->bDead && P == H.GetActor() && FVector::Dist(P->GetActorLocation(), Hero->GetActorLocation()) < 900) { P->bSurrender = true; P->Fear = 2.5f; }
	AMirageCar* C = L ? L->StealParked(Hero->GetActorLocation(), 330) : nullptr; if (C && FMath::Abs(C->Speed()) < 700) { Prompt = FString::Printf(TEXT("F　%s"), C->Spec().Title); if (Pressed(EKeys::F, EKeys::Gamepad_FaceButton_Top)) EnterCar(C); }
}
void AMiragePC::Drive(float Dt)
{
	AMirageCar* C = Hero->Car; CarT += Dt; Prompt.Empty(); float T = (Held(EKeys::W, EKeys::Up) ? 1 : 0) - (Held(EKeys::S, EKeys::Down) ? 1 : 0) + GetInputAnalogKeyState(EKeys::Gamepad_RightTriggerAxis) - GetInputAnalogKeyState(EKeys::Gamepad_LeftTriggerAxis), S = (Held(EKeys::D, EKeys::Right) ? 1 : 0) - (Held(EKeys::A, EKeys::Left) ? 1 : 0) + GetInputAnalogKeyState(EKeys::Gamepad_LeftX); if (bTestDrive) { T = TestThrottle; S = TestSteer; } C->PlayerDrive(FMath::Clamp(T, -1.f, 1.f), FMath::Clamp(S, -1.f, 1.f), Held(EKeys::SpaceBar, EKeys::Gamepad_FaceButton_Right));
	if (C->Grounded == 0) { const FVector R = C->GetActorRightVector(), F = C->GetActorForwardVector(); C->Box->AddTorqueInRadians(R * T * 1.6f + F * -S * 1.6f, NAME_None, true); }
	HornT -= Dt; if (Held(EKeys::H, EKeys::Gamepad_LeftThumbstick) && HornT < 0) { HornT = .55f; FMirageAudio::At(this, "Horn", C->GetActorLocation(), .8f, C->Spec().Mass > 2000 ? .75f : 1.f); for (auto& P : AMirageHuman::All()) if (P.IsValid() && P->Brain == EBrain::Walker && FVector::Dist(P->GetActorLocation(), C->GetActorLocation()) < 1300) P->Scare(C->GetActorLocation(), 2); for (auto& X : AMirageCar::All()) if (X.IsValid() && X != C && FVector::Dist(X->GetActorLocation(), C->GetActorLocation()) < 1800) X->Angry = 3; }
	if (AMirageRadio* R = AMirageRadio::Get(this)) { if (Pressed(EKeys::E, EKeys::Gamepad_DPad_Right)) { R->NextStation(1); ShowRadio = 3; } if (Pressed(EKeys::Q, EKeys::Gamepad_DPad_Left)) { R->NextStation(-1); ShowRadio = 3; } } if (C->bCopCar && Pressed(EKeys::G)) C->bSirenOn = !C->bSirenOn;
	if ((Pressed(EKeys::F, EKeys::Gamepad_FaceButton_Top) && CarT > .5f) || C->bWreck || (C->bSunk && C->GetActorLocation().Z < -60)) LeaveCar();
}
void AMiragePC::Fallen(float Dt)
{
	AMirageLaw* L = AMirageLaw::Get(this); AMirageStory* St = AMirageStory::Get(this); AMirageCity* C = AMirageCity::Get(this);
	if (!bDown && (Hero->bDead || (L && L->bBusted))) { bDown = true; DownT = 0; bWasBust = !Hero->bDead; if (Hero->Car && bWasBust) { Hero->Car->Throttle = 0; Hero->Car->bHand = true; } if (bWasBust && !Hero->Car) Hero->bSurrender = true; St->Banner(bWasBust ? TEXT("被捕") : TEXT("倒下了"), bWasBust ? TEXT("港警没收了一部分现金") : TEXT("潮声诊所把你捡了回去"), bWasBust ? FLinearColor(.4f, .65f, 1) : FLinearColor(1, .32f, .26f), 5); FMirageAudio::UI(this, "MissionFail", .8f, .8f); if (St->Running()) { St->Cleanup(); } }
	if (!bDown) return; DownT += Dt; UGameplayStatics::SetGlobalTimeDilation(this, DownT < 3.2f ? .35f : 1.f); if (DownT > 1.15f) FadeGo = 1;
	if (DownT > 1.15f + .9f)
	{
		if (Hero->Car) { AMirageCar* X = Hero->Car; LeaveCar(true); if (X) X->FarT = 50; } bDown = false; UGameplayStatics::SetGlobalTimeDilation(this, 1); FadeGo = 0; Hero->bSurrender = false; Hero->Health = 100; Hero->Armor = 0; St->Pay(-FMath::Min(St->Save->Money, bWasBust ? 300 : 200)); if (L) { L->Clear(); L->bBusted = false; for (auto& X : L->CopCars) if (IsValid(X) && !X->Driver) X->Destroy(); for (auto& X : L->Cops) if (IsValid(X)) X->Destroy(); L->CopCars.Reset(); L->Cops.Reset(); }
		FVector P = Hero->GetActorLocation(); const TCHAR* N = bWasBust ? TEXT("plaza") : TEXT("park"); P = C->Places.FindRef(N) + FVector(1900, 900, 0); FVector G; if (C->GroundAt(P + FVector(0, 0, 500), G)) P = G; C->SetHour(C->Hour + 1.5f); Hero->Revive(FTransform(FRotator(0, 90, 0), P + FVector(0, 0, 100))); Look = FRotator(-6, 90, 0); Piv = P; St->Store();
	}
}

void AMiragePC::MenuCam(float Dt)
{
	MenuT += FMath::Min(Dt, .1f); struct FC { FVector A, B, T; float F; }; const float K = 100; auto Po = [K](float R, float D, float Z) { const float A = FMath::DegreesToRadians(D); return FVector(R * FMath::Cos(A), -R * FMath::Sin(A), Z) * K; };
	const FC S[] = { { Po(430, -18, 20), Po(430, 2, 26), Po(660, 92, 62), 50 }, { Po(612, 52, 9), Po(612, 60, 12), Po(655, 88, 40), 58 }, { Po(700, 226, 60), Po(560, 236, 50), Po(250, 60, 30), 52 }, { Po(1010, 88, 120), Po(990, 100, 126), Po(0, 0, 10), 60 } }; const int32 N = UE_ARRAY_COUNT(S); const float L = 15; const int32 i = FMath::FloorToInt(MenuT / L) % N; const float t = FMath::Fmod(MenuT, L) / L; const FVector P = FMath::Lerp(S[i].A, S[i].B, t); Cam->SetActorLocationAndRotation(P, (S[i].T - P).Rotation()); Cam->GetCameraComponent()->SetFieldOfView(S[i].F); const float E = FMath::Min(t, 1 - t) * L; Fade = MenuT < 2 ? FMath::Clamp(1.4f - MenuT, 0.f, 1.f) : FMath::Clamp(1 - E / .7f, 0.f, 1.f);
}
void AMiragePC::Camera(float Dt)
{
	float Mx, My; GetInputMouseDelta(Mx, My); const float Se = AMirageStory::Get(this)->Save->Sens * (Hero->bAiming ? .55f : 1.f); const float Gx = GetInputAnalogKeyState(EKeys::Gamepad_RightX), Gy = GetInputAnalogKeyState(EKeys::Gamepad_RightY); Mx = Mx * Se * 1.7f + (FMath::Abs(Gx) > .15f ? Gx * 160 * Dt * Se : 0); My = My * Se * 1.7f + (FMath::Abs(Gy) > .15f ? Gy * 110 * Dt * Se : 0); Look.Yaw += Mx; Look.Pitch = FMath::Clamp(Look.Pitch + My, -65.f, 48.f); LookIdle = FMath::Abs(Mx) + FMath::Abs(My) > .02f ? 0 : LookIdle + Dt; if (Pressed(EKeys::V, EKeys::Gamepad_Special_Left)) View = (View + 1) % 3;
	FVector Tg; float WantD, WantF, Side = 0, Up = 0; const AMirageCar* C = Hero->Car; TArray<AActor*> Ig = { Hero };
	if (C)
	{
		Ig.Add(const_cast<AMirageCar*>(C)); const FVector V = C->Velocity(); const float Sp = V.Size(); if (LookIdle > 1.1f && Sp > 150) { const float Rv = C->Speed() < -150 ? 180.f : 0.f; const FRotator W(FMath::Clamp(C->GetActorRotation().Pitch * .6f, -14.f, 14.f) - 9.5f, Sp > 300 && Rv == 0 ? FMath::Lerp(C->GetActorRotation().Yaw, C->GetActorRotation().Yaw + FMath::FindDeltaAngleDegrees(C->GetActorRotation().Yaw, V.Rotation().Yaw), .55f) : C->GetActorRotation().Yaw + Rv, 0); Look = FMath::RInterpTo(Look, W, Dt, 3.4f); }
		const float L = C->Spec().Half.X; static const float Mul[] = { 1.f, 1.45f, .72f }; Tg = C->GetActorLocation() + FVector(0, 0, C->Spec().Half.Z + 58); WantD = (L * 1.62f + 175) * Mul[View] + Sp * .022f; WantF = 78 + FMath::Clamp(Sp / 6000, 0.f, 1.f) * 21; Piv = Tg - V * Dt * .5f;
	}
	else { const bool A = Hero->bAiming; const bool R = Hero->bDead; Tg = (R ? Hero->GetMesh()->GetBoneLocation("pelvis") : Hero->GetActorLocation()) + FVector(0, 0, R ? 60 : 62); static const float Dd[] = { 330, 480, 220 }; WantD = A ? 185 : Dd[View]; WantF = A ? 60 : 80 + (Hero->bSprint ? 6 : 0); Side = A ? 64 : 34; Up = A ? 20 : 6; Piv = FMath::VInterpTo(Piv, Tg, Dt, 16.f); if (FVector::Dist(Piv, Tg) > 600) Piv = Tg; if (R) Look.Yaw += Dt * 9; }
	Dist = FMath::FInterpTo(Dist, WantD, Dt, 7.f); Fov = FMath::FInterpTo(Fov, WantF, Dt, 6.f); LeanX = FMath::FInterpTo(LeanX, Side, Dt, 9.f); const FRotationMatrix M(Look); const FVector Pv = Piv + M.GetUnitAxis(EAxis::Y) * LeanX + FVector(0, 0, Up); const FVector Bk = Pv - Look.Vector() * Dist; FHitResult H; FCollisionQueryParams Q(SCENE_QUERY_STAT(CamQ), false); Q.AddIgnoredActors(Ig); FVector P = Bk; if (GetWorld()->SweepSingleByObjectType(H, Piv, Bk, FQuat::Identity, FCollisionObjectQueryParams(ECC_WorldStatic), FCollisionShape::MakeSphere(16), Q)) P = H.Location; P.Z = FMath::Max(P.Z, 45.f);
	const float K = FMath::Square(FMirageFX::Shake), t = GetWorld()->GetTimeSeconds() * 28; const float Road = C ? FMath::Clamp(FMath::Abs(C->Speed()) / 6500, 0.f, 1.f) * .10f : 0; const FRotator Rs((FMath::PerlinNoise1D(t) * 3.2f) * (K + Road * .3f), FMath::PerlinNoise1D(t + 50) * 3 * (K + Road * .3f), FMath::PerlinNoise1D(t + 90) * 4 * (K + Road * .2f)); Cam->SetActorLocationAndRotation(P, Look + Rs); Cam->GetCameraComponent()->SetFieldOfView(Fov);
}

void AMiragePC::PlayerTick(float Dt)
{
	Super::PlayerTick(Dt); if (!Hero || !Cam || AMirageShots::Requested()) return; const float Rd = FApp::GetDeltaTime(); Fps = FMath::Lerp(Fps, 1.f / FMath::Max(Rd, .001f), .05f); AMirageStory* St = AMirageStory::Get(this); ShowCar -= Dt; ShowRadio -= Dt; if (GetViewTarget() != Cam) SetViewTarget(Cam);
	if (Test >= 0) AutoTest(Rd); if (bMenu) { MenuCam(Rd); MenuKeys(); return; } if (bPause) { MenuKeys(); return; } if (Pressed(EKeys::Escape, EKeys::Gamepad_Special_Right) && !bMap) { bPause = true; Sel = 0; UGameplayStatics::SetGamePaused(this, true); return; } if (Pressed(EKeys::M, EKeys::Tab) || (bMap && Pressed(EKeys::Escape))) { bMap = !bMap; FMirageAudio::UI(this, "Tick", .5f, bMap ? 1.2f : .9f); } Fade = FMath::FInterpConstantTo(Fade, FadeGo, Rd, 1.4f);
	if (!Hero->bDead && !bDown) { if (Hero->Car) Drive(Dt); else Foot(Dt); } Fallen(Dt); Camera(Dt); HealT = AMirageLaw::Get(this)->Stars() == 0 ? HealT + Dt : 0; if (!Hero->bDead && HealT > 6 && Hero->Health < 100) Hero->Health = FMath::Min(100.f, Hero->Health + Dt * 4);
	if (AMirageCity* C = AMirageCity::Get(this)) { if (Pressed(EKeys::T)) C->SetHour(C->Hour + 1); if (Pressed(EKeys::Y)) { C->SetRain(C->RainTarget > 0 ? 0 : 1, false); C->WeatherTimer = 240; } }
	RouteT -= Dt; if (RouteT < 0) { RouteT = .5f; Route.Reset(); const FVector T = St->Target(); const AMirageCity* C = AMirageCity::Get(this); const FVector P = Hero->Car ? Hero->Car->GetActorLocation() : Hero->GetActorLocation(); if (!T.IsZero() && FVector::Dist(T, P) > 2500) { float S0, D0, S1, D1; const int32 E0 = C->NearestEdge(P, S0, D0), E1 = C->NearestEdge(T, S1, D1); if (E0 >= 0 && E1 >= 0) { Route.Add(P); auto Seg = [&](int32 E, float A, float B) { const FRoadEdge& Ed = C->Edges[E]; const int32 N = FMath::Max(1, FMath::RoundToInt(FMath::Abs(B - A) / 1500)); for (int32 i = 0; i <= N; ++i) Route.Add(Ed.At(FMath::Lerp(A, B, float(i) / N))); }; if (E0 == E1) Seg(E0, S0, S1); else { TArray<int32> Best; float Bl = 1e12f; int32 Ba = 0, Bb = 0; for (int32 a = 0; a < 2; ++a) for (int32 b = 0; b < 2; ++b) { const FRoadEdge &A = C->Edges[E0], &B = C->Edges[E1]; TArray<int32> Pa; if (!C->FindPath(a ? A.B : A.A, b ? B.B : B.A, Pa)) continue; float L = (a ? A.Len - S0 : S0) + (b ? B.Len - S1 : S1); for (int32 i = 0; i + 1 < Pa.Num(); ++i) { const int32 e = C->EdgeBetween(Pa[i], Pa[i + 1]); if (e >= 0) L += C->Edges[e].Len; } if (L < Bl) { Bl = L; Best = Pa; Ba = a; Bb = b; } } Seg(E0, S0, Ba ? C->Edges[E0].Len : 0); for (int32 i = 0; i + 1 < Best.Num(); ++i) { const int32 e = C->EdgeBetween(Best[i], Best[i + 1]); if (e < 0) continue; const bool F = C->Edges[e].A == Best[i]; Seg(e, F ? 0 : C->Edges[e].Len, F ? C->Edges[e].Len : 0); } Seg(E1, Bb ? C->Edges[E1].Len : 0, S1); } Route.Add(T); } } }
}

// ------------------------------------------------------------------ scripted self test: -MirageTest=<name>
void AMiragePC::AutoTest(float Dt)
{
	Test += FMath::Min(Dt, .1f); auto Shot = [this](const TCHAR* N) { const FString F = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("Shots") / (FString(TEXT("t_")) + TestName + TEXT("_") + N + TEXT(".png"))); FScreenshotRequest::RequestScreenshot(F, true, false); }; auto At = [this](float T) { if (Test > T && TestI == FMath::RoundToInt(T * 10)) return false; if (Test > T && TestI < FMath::RoundToInt(T * 10)) { TestI = FMath::RoundToInt(T * 10); return true; } return false; }; AMirageStory* St = AMirageStory::Get(this); AMirageCity* C = AMirageCity::Get(this); AMirageLaw* L = AMirageLaw::Get(this);
	auto Log = [&](const TCHAR* N) { const AMirageCar* X = Hero->Car; int32 Cars = 0, Peds = 0; for (auto& c : AMirageCar::All()) if (c.IsValid() && !c->bParked) ++Cars; for (auto& p : AMirageHuman::All()) if (p.IsValid()) ++Peds; UE_LOG(LogTemp, Display, TEXT("MIRAGE test %s t=%.1f pos=%s speed=%.0f grounded=%d hp=%.0f stars=%d cars=%d peds=%d step=%d/%d goal=%s fps=%.0f"), N, Test, *Hero->GetActorLocation().ToCompactString(), X ? X->Speed() * .036f : Hero->GetVelocity().Size() * .036f, X ? X->Grounded : -1, X ? X->Health : Hero->Health, L->Stars(), Cars, Peds, St->Step, St->Steps.Num(), *St->Goal(), Fps); };
	if (TestName == TEXT("menu")) { if (At(16)) Shot(TEXT("a")); if (At(18)) FGenericPlatformMisc::RequestExit(false); return; }
	if (TestName == TEXT("keys"))
	{	// real key events, starting from the title screen
		auto K = [this](FKey Key, bool bDown) { InputKey(FInputKeyEventArgs::CreateSimulated(Key, bDown ? IE_Pressed : IE_Released, bDown ? 1.f : 0.f)); }; auto Tap = [&](FKey Key, float T) { if (At(T)) K(Key, true); if (At(T + .2f)) K(Key, false); };
		Tap(EKeys::Down, 2); Tap(EKeys::Up, 2.6f); Tap(EKeys::Enter, 3.2f); if (At(4)) Log(bMenu ? TEXT("STILL IN MENU") : TEXT("started")); if (At(5)) K(EKeys::W, true); if (At(6)) K(EKeys::LeftShift, true); if (At(8)) { Log(TEXT("sprint W+Shift")); K(EKeys::W, false); K(EKeys::LeftShift, false); }
		Tap(EKeys::Two, 9); if (At(9.5f)) K(EKeys::RightMouseButton, true); Tap(EKeys::LeftMouseButton, 10); Tap(EKeys::LeftMouseButton, 10.6f); if (At(11.5f)) { UE_LOG(LogTemp, Display, TEXT("MIRAGE test pistol mag=%d aiming=%d"), Hero->Mag[1], Hero->bAiming ? 1 : 0); K(EKeys::RightMouseButton, false); }
		if (At(12)) { float Y; const FVector P = St->Road(Hero->GetActorLocation(), &Y); St->MissionCar("Suv", P, Y, FLinearColor(.3f, .05f, .05f)); Hero->SetActorLocation(P + FRotator(0, Y, 0).RotateVector(FVector(0, 190, 110))); } Tap(EKeys::F, 13); if (At(13.8f)) Log(Hero->Car ? TEXT("in car") : TEXT("NOT IN CAR")); if (At(14)) K(EKeys::W, true); if (At(17)) { Log(TEXT("throttle")); K(EKeys::W, false); K(EKeys::SpaceBar, true); } if (At(19)) { Log(TEXT("handbrake")); K(EKeys::SpaceBar, false); } Tap(EKeys::E, 19.4f);
		if (At(20)) { int32 Pl = 0, Ld = 0; if (AMirageRadio* R = AMirageRadio::Get(this)) { for (auto& A : R->Tracks) if (A) { ++Ld; Pl += A->IsPlaying(); } UE_LOG(LogTemp, Display, TEXT("MIRAGE test audio tracks=%d playing=%d station=%d sea=%d city=%d engine=%d"), Ld, Pl, R->Station, R->Sea && R->Sea->IsPlaying() ? 1 : 0, R->CityHum && R->CityHum->IsPlaying() ? 1 : 0, Hero->Car && Hero->Car->Engine && Hero->Car->Engine->IsPlaying() ? 1 : 0); } }
		Tap(EKeys::F, 21); if (At(22)) Log(Hero->Car ? TEXT("STILL IN CAR") : TEXT("out of car")); Tap(EKeys::M, 22.4f); if (At(23)) { UE_LOG(LogTemp, Display, TEXT("MIRAGE test map=%d"), bMap ? 1 : 0); } Tap(EKeys::M, 23.3f); Tap(EKeys::Escape, 24); if (At(24.8f)) UE_LOG(LogTemp, Display, TEXT("MIRAGE test pause=%d"), bPause ? 1 : 0); Tap(EKeys::Escape, 25.2f); if (At(26)) UE_LOG(LogTemp, Display, TEXT("MIRAGE test pause=%d"), bPause ? 1 : 0); if (At(27)) FGenericPlatformMisc::RequestExit(false); return;
	}
	float Hr = -1, Rn = -1; if (Test < .2f) { if (FParse::Value(FCommandLine::Get(), TEXT("MirageHour="), Hr)) C->SetHour(Hr); if (FParse::Value(FCommandLine::Get(), TEXT("MirageRain="), Rn)) { C->SetRain(Rn, true); C->WeatherTimer = 999; } }
	if (TestName == TEXT("walk")) { bTestDrive = true; if (At(6)) { Log(TEXT("idle")); Shot(TEXT("idle")); } if (Test > 7 && Test < 10) TestThrottle = .6f; if (At(9)) { Log(TEXT("jog")); Shot(TEXT("jog")); } if (Test > 10) TestThrottle = 0; if (At(10.5f)) { Hero->SetGun(EGun::Pistol); Look.Yaw = Hero->GetActorRotation().Yaw + 150; } if (Test > 11 && Test < 14) { bTestAim = true; Look.Pitch = 0; } else bTestAim = false; if (At(13)) { Log(TEXT("aim")); Shot(TEXT("aim")); } if (At(13.6f)) Shot(TEXT("fire")); if (Test > 13.4f && Test < 14) Hero->Fire(Hero->Chest(), Hero->GetActorForwardVector()); if (At(15.f)) { Look = FRotator(-2, Hero->GetActorRotation().Yaw + 200, 0); Dist = 120; View = 2; } if (At(17)) Shot(TEXT("face")); if (At(19)) { Hero->Hurt(500, nullptr, FVector(20000, 0, 9000), false); } if (At(20.f)) { Log(TEXT("dead")); Shot(TEXT("dead")); } if (At(26)) { Log(TEXT("revived")); Shot(TEXT("revived")); } if (At(28)) FGenericPlatformMisc::RequestExit(false); return; }
	if (TestName == TEXT("drive"))
	{
		bTestDrive = true; if (At(4)) { float Y; const FVector P = St->Road(C->Places.FindRef("plaza"), &Y); Hero->SetActorLocation(P + FVector(0, 0, 100)); FString Ca = TEXT("Coupe"); FParse::Value(FCommandLine::Get(), TEXT("MirageCar="), Ca); if (AMirageCar* X = St->MissionCar(FName(*Ca), P, Y, FLinearColor(.012f, .20f, .22f))) EnterCar(X); Log(TEXT("entered")); } if (Test > 80) { Log(TEXT("end")); FGenericPlatformMisc::RequestExit(false); return; } if (!Hero->Car) return; if (At(6)) Log(TEXT("rest"));
		if (Test > 7) { float S, D; const FVector Pp = Hero->Car->GetActorLocation(); const int32 E = C->NearestEdge(Pp, S, D); const FRoadEdge& Ed = C->Edges[E]; const int32 W = (Ed.Dir(S) | Hero->Car->GetActorForwardVector()) > 0 ? 1 : -1; const float Lf = W > 0 ? Ed.Len - S : S; FVector Tg = Ed.Lane(FMath::Clamp(S + W * 1400, 0.f, Ed.Len), 0, W); if (Lf < 1400) { const int32 N = W > 0 ? Ed.B : Ed.A; float Bd = -9; const FVector In = Ed.Dir(S) * W; for (int32 e : C->Nodes[N].Edges) if (e != E) { const FRoadEdge& F = C->Edges[e]; const int32 w2 = F.A == N ? 1 : -1; const float d = In | (F.Dir(w2 > 0 ? 0 : F.Len) * w2); if (d > Bd) { Bd = d; Tg = F.Lane(w2 > 0 ? 1400 - Lf : F.Len - 1400 + Lf, 0, w2); } } } Hero->Car->AutoDrive(Tg, 2300, Dt); TestThrottle = Hero->Car->Throttle; TestSteer = Hero->Car->Steer; }
		for (float t : { 9.f, 12.f, 16.f, 20.f, 26.f, 32.f, 40.f }) if (At(t)) { Log(TEXT("drive")); Shot(*FString::Printf(TEXT("%02d"), int32(t))); } if (At(43)) { L->Heat = 4; L->LastSeen = Hero->GetActorLocation(); } for (float t : { 52.f, 60.f, 70.f }) if (At(t)) { Log(TEXT("chase")); Shot(*FString::Printf(TEXT("chase%02d"), int32(t))); } if (At(72)) Hero->Car->Explode(); if (At(72.4f)) Shot(TEXT("boom")); if (At(74)) { Log(TEXT("boom")); FGenericPlatformMisc::RequestExit(false); } return;
	}
	if (TestName == TEXT("crowd"))
	{
		bTestDrive = true; AMirageHuman* Best = nullptr; float Bd = 1e9; for (auto& P : AMirageHuman::All()) if (P.IsValid() && P != Hero && !P->bDead) { const float D = FVector::Dist(P->GetActorLocation(), Hero->GetActorLocation()); if (D < Bd) { Bd = D; Best = P.Get(); } }
		if (At(4)) { Hero->SetActorLocation(St->Road(C->Places.FindRef("park") + FVector(0, 9000, 0)) + FVector(900, 500, 150)); }
		if (Best && Test > 5 && Test < 26) { Look = FMath::RInterpTo(Look, FRotator(-3, (Best->GetActorLocation() - Hero->GetActorLocation()).Rotation().Yaw, 0), Dt, 5); TestThrottle = Bd > 420 ? 1.f : 0.f; View = 2; } for (float t : { 10.f, 14.f, 18.f, 22.f }) if (At(t)) { Log(TEXT("crowd")); Shot(*FString::Printf(TEXT("%02d"), int32(t))); }
		if (At(24)) { L->Heat = 3.2f; L->LastSeen = Hero->GetActorLocation(); Hero->SetGun(EGun::Pistol); } if (Test > 26) { TestThrottle = 0; Hero->Health = 100; bTestAim = L->Cops.Num() > 0; for (auto& X : L->Cops) if (IsValid(X) && !X->bDead) { Look = FMath::RInterpTo(Look, (X->Chest() - Cam->GetActorLocation()).Rotation(), Dt, 6); break; } } for (float t : { 32.f, 38.f, 44.f }) if (At(t)) { Log(TEXT("law")); Shot(*FString::Printf(TEXT("law%02d"), int32(t))); }
		if (At(46)) bMap = true; if (At(47)) Shot(TEXT("map")); if (At(48)) { bMap = false; bPause = true; } if (At(49)) Shot(TEXT("pause")); if (At(50)) FGenericPlatformMisc::RequestExit(false); return;
	}
	if (TestName == TEXT("story"))
	{	// plays every mission by teleporting between goals, to prove that each step can finish
		static float Hold = 0; Hold -= Dt; if (Test < 3) return; Hero->Health = 100; if (!St->Running()) { if (St->Save->Mission >= St->Missions.Num()) { Log(TEXT("ALL DONE")); FGenericPlatformMisc::RequestExit(false); Test = -1; return; } if (Hold < 0 && !bDown) { L->Clear(); if (Hero->Car) LeaveCar(); Hero->SetActorLocation(St->Missions[St->Save->Mission].At + FVector(0, 0, 120)); Hold = 3; Log(*FString::Printf(TEXT("mission%d"), St->Save->Mission)); } return; }
		if (Hold > 0) return; Hold = 1.f; if (!St->Steps.IsValidIndex(St->Step)) return; Log(TEXT("step")); const FStep& S = St->Steps[St->Step]; auto Tp = [&](const FVector& P) { if (Hero->Car) { Hero->Car->SetActorLocation(P + FVector(0, 0, 130), false, nullptr, ETeleportType::TeleportPhysics); } else Hero->SetActorLocation(P + FVector(0, 0, 120)); };
		if (S.Kind == EStep::Go || S.Kind == EStep::GoCar) Tp(S.P); if (S.Kind == EStep::EnterCar && St->TargetCar) EnterCar(St->TargetCar); if (S.Kind == EStep::Kill) for (auto& F : St->Foes) if (F) F->Hurt(500, Hero, FVector(1, 0, 0), false); if (S.Kind == EStep::Wreck && St->TargetCar) { if (St->StepT > 8) St->TargetCar->Hurt(90, Hero); } if (S.Kind == EStep::Lose) L->Clear(); if (S.Kind == EStep::Pick) { if (Hero->Car) LeaveCar(); Hero->SetActorLocation(St->Item->GetComponentLocation() + FVector(0, 0, 60)); } if (S.Kind == EStep::Survive) { for (auto& F : St->Foes) if (F && !F->bDead) F->Hurt(500, Hero, FVector(1, 0, 0), false); St->Timer = FMath::Min(St->Timer, 12.f); } if (S.Kind == EStep::Talk) { St->Queue.Reset(); St->LineT = .1f; } return;
	}
}
