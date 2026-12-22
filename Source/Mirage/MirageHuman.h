#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "MirageHuman.generated.h"

class AMirageCar;
class UMirageAnim;

UENUM() enum class EBrain : uint8 { Player, Walker, Cop, Thug, Static };
UENUM() enum class EGun : uint8 { Fists, Pistol, Rifle };

/** Everyone on foot: the player, passers-by, officers and mission characters. */
UCLASS()
class MIRAGE_API AMirageHuman : public ACharacter
{
	GENERATED_BODY()
public:
	AMirageHuman();
	virtual void BeginPlay() override;
	virtual void Tick(float Dt) override;
	void Dress(FName Look, int32 Seed);

	UPROPERTY() EBrain Brain = EBrain::Walker;
	UPROPERTY() float Health = 100.f;
	UPROPERTY() float Armor = 0.f;
	UPROPERTY() EGun Gun = EGun::Fists;
	UPROPERTY() bool bAiming = false;
	UPROPERTY() bool bSprint = false;
	UPROPERTY() bool bWalk = false;
	UPROPERTY() bool bSwimming = false;
	UPROPERTY() TObjectPtr<AMirageCar> Car;            // driving or riding
	UPROPERTY() TObjectPtr<UStaticMeshComponent> GunMesh;
	int32 Ammo[3] = { 0, 24, 60 }, Mag[3] = { 0, 12, 30 };
	float FireCd = 0, ReloadT = 0, PunchCd = 0; int32 Combo = 0;
	FVector AimPoint = FVector::ZeroVector;
	FVector WishDir = FVector::ZeroVector;
	bool bDead = false; float DeadTime = 0;

	void SetGun(EGun G);
	bool Fire(const FVector& From, const FVector& Dir);
	void Punch();
	void Reload();
	void Hurt(float Dmg, AActor* By, const FVector& Impulse, bool bHead);
	void Die(const FVector& Impulse);
	void Revive(const FTransform& T);
	UMirageAnim* Anim() const;
	FVector Muzzle() const;
	FVector Chest() const { return GetActorLocation() + FVector(0, 0, 35); }

	// ---- walking brain
	int32 Edge = -1; int32 Side = 1; int32 Way = 1; float S = 0; float Pace = 150;
	float Fear = 0; FVector FearFrom = FVector::ZeroVector; float Think = 0; float Pause = 0; bool bSurrender = false; bool bPhoned = false;
	void Scare(const FVector& From, float Amount);
	bool PlaceOnSidewalk(int32 E, float D, int32 InSide, int32 InWay);
	UPROPERTY() TObjectPtr<AMirageHuman> Enemy; float SightT = 0; float Cover = 0; float Aim01 = 0;
	static TArray<TWeakObjectPtr<AMirageHuman>>& All();
	virtual void EndPlay(const EEndPlayReason::Type R) override;
private:
	void Brains(float Dt);
	void WalkBrain(float Dt);
	void FightBrain(float Dt);
	FVector WalkTarget(float Ahead) const;
	void NextEdge();
	float StepAcc = 0;
};
