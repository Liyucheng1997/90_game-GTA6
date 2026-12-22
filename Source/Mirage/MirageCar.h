#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "MirageCar.generated.h"

class AMirageHuman;
class UBoxComponent;
class USpotLightComponent;
class UAudioComponent;
class UMaterialInstanceDynamic;

struct FCarSpec
{
	FName Mesh; FName Wheel; const TCHAR* Title;
	float WheelX, WheelY, WheelR;        // cm
	FVector Half; float BoxZ;            // chassis box
	float Mass, Accel, Top, Grip;        // kg, cm/s2, cm/s, g
	float Rear;                          // share of drive on the rear axle
};

UENUM() enum class ECarMode : uint8 { Lane, Physics };

/** Own arcade car model: four sprung ray-cast wheels with a friction circle, or cheap lane following for traffic. */
UCLASS()
class MIRAGE_API AMirageCar : public AActor
{
	GENERATED_BODY()
public:
	AMirageCar();
	static const TArray<FCarSpec>& Specs();
	static int32 SpecIndex(FName Mesh);
	static AMirageCar* Spawn(UWorld* W, int32 Spec, const FTransform& T, FLinearColor Paint, ECarMode Mode);
	static TArray<TWeakObjectPtr<AMirageCar>>& All();
	void Setup(int32 Spec, FLinearColor Paint);
	virtual void Tick(float Dt) override;
	virtual void EndPlay(const EEndPlayReason::Type R) override;

	int32 SpecIx = 0; const FCarSpec& Spec() const { return Specs()[SpecIx]; }
	UPROPERTY() TObjectPtr<UBoxComponent> Box;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Body;
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Wheels;
	UPROPERTY() TArray<TObjectPtr<USpotLightComponent>> Head;
	UPROPERTY() TObjectPtr<class UPointLightComponent> Siren[2];
	UPROPERTY() TObjectPtr<UAudioComponent> Engine;
	UPROPERTY() TObjectPtr<UAudioComponent> SirenSnd;
	UPROPERTY() TObjectPtr<UAudioComponent> Skid;
	UPROPERTY() TObjectPtr<AMirageHuman> Driver;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> HeadM;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> TailM;
	UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> SirenM;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> PaintM;
	FLinearColor PaintC;

	ECarMode Mode = ECarMode::Lane;
	void SetMode(ECarMode M);
	// ---- controls
	float Throttle = 0, Steer = 0; bool bHand = false, bHorn = false; bool bNear = false; bool bSirenOn = false; bool bMission = false; bool bParked = false; bool bCopCar = false;
	float Health = 100; bool bWreck = false; float FireT = 0;
	float Speed() const;                                       // signed, cm/s along the nose
	float Rpm = .2f; int32 Gear = 1; float Slip = 0; int32 Grounded = 0; float AirTime = 0; bool bSunk = false;
	void Hurt(float D, AActor* By);
	void Explode();
	FVector DoorPos(float Side) const;
	FVector Velocity() const;
	void PlayerDrive(float InT, float InS, bool InH) { Throttle = InT; Steer = InS; bHand = InH; }
	/** Simple pursuit driver used by the police and by mission cars. */
	void AutoDrive(const FVector& Target, float WantSpeed, float Dt);

	// ---- lane following
	int32 Edge = -1, Way = 1, Lane = 0; float S = 0, V = 0; int32 NextEdge = -1; float TurnT = -1, TurnLen = 1; FVector TA, TB, TC, TD; float Angry = 0; float PauseT = 0; float FarT = 0; float StuckT = 0, RevT = 0;
	void LaneTick(float Dt);
	void PickNext();
	bool PlaceOnLane(int32 E, float D, int32 W, int32 L);
private:
	void PhysTick(float Dt);
	void Visuals(float Dt);
	float SteerA = 0, Spin[4] = { 0, 0, 0, 0 }, Comp[4] = { 0, 0, 0, 0 }, FlipT = 0, SmokeT = 0, SkidAcc = 0, HitCd = 0, HornCd = 0; bool bBrake = false; FVector LastV = FVector::ZeroVector; FVector LastSkid[4]; bool bSkid[4] = { false, false, false, false }; float PropCd = 0;
	UFUNCTION() void OnHit(UPrimitiveComponent* C, AActor* O, UPrimitiveComponent* OC, FVector N, const FHitResult& H);
	void RunOver(float Dt);
};
