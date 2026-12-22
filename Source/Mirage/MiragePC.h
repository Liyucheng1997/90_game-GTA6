#pragma once
#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "MiragePC.generated.h"

class AMirageHuman;
class AMirageCar;
class SMirageHud;

/** Input, camera, getting in and out of cars, dying and coming back, menus. */
UCLASS()
class MIRAGE_API AMiragePC : public APlayerController
{
	GENERATED_BODY()
public:
	AMiragePC();
	virtual void BeginPlay() override;
	virtual void PlayerTick(float Dt) override;
	virtual void EndPlay(const EEndPlayReason::Type R) override;
	UPROPERTY() TObjectPtr<AMirageHuman> Hero;
	UPROPERTY() TObjectPtr<class ACameraActor> Cam;
	UPROPERTY() TObjectPtr<class UTexture2D> MapTex;
	TSharedPtr<SMirageHud> Hud;

	bool bMenu = true, bPause = false, bMap = false; int32 Sel = 0; float MenuT = 0; float Fade = 1, FadeGo = 0; float Fps = 60;
	int32 View = 0; FString Prompt; float HitMark = 0; float ShowRadio = 0; float ShowCar = 0; float Spread = 0;
	TArray<FVector> Route; float RouteT = 0;
	void Play(); void Quality(int32 Q); void MenuPick(); const TArray<FString> MenuItems() const;
	void EnterCar(AMirageCar* C); void LeaveCar(bool bForce = false);
private:
	void Keys(float Dt); void Foot(float Dt); void Drive(float Dt); void Camera(float Dt); void MenuCam(float Dt); void Fallen(float Dt); void MenuKeys(); void AutoTest(float Dt);
	FRotator Look = FRotator(-8, 0, 0); float Dist = 330, LookIdle = 9, Fov = 78, DownT = 0, LeanX = 0, CarT = 0, HornT = 0, HealT = 0; FVector CamP = FVector::ZeroVector, Piv = FVector::ZeroVector; bool bDown = false, bWasBust = false; float Test = -1; int32 TestI = 0; FString TestName; bool Pressed(FKey A, FKey B = EKeys::Invalid) const { return WasInputKeyJustPressed(A) || (B != EKeys::Invalid && WasInputKeyJustPressed(B)); } bool Held(FKey A, FKey B = EKeys::Invalid) const { return IsInputKeyDown(A) || (B != EKeys::Invalid && IsInputKeyDown(B)); }
	float TestThrottle = 0, TestSteer = 0; bool bTestDrive = false, bTestAim = false; float DropT = 0;
};
