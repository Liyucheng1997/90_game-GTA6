#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "MirageLaw.generated.h"

class AMirageHuman;
class AMirageCar;

/** Keeps the streets alive around the player and runs the harbour police. */
UCLASS()
class MIRAGE_API AMirageLaw : public AActor
{
	GENERATED_BODY()
public:
	AMirageLaw();
	virtual void BeginPlay() override;
	virtual void Tick(float Dt) override;
	static AMirageLaw* Get(const UObject* O);
	UPROPERTY() TObjectPtr<AMirageHuman> Player;

	// ---- wanted level
	float Heat = 0;                     // 0..5
	int32 Stars() const { return FMath::Min(5, FMath::CeilToInt(Heat - .001f)); }
	bool bSeen = false; float Unseen = 0; FVector LastSeen = FVector::ZeroVector; float Bust = 0; bool bBusted = false;
	float EscapeTime() const { return 9.f + Stars() * 5.f; }
	void Crime(float Amount, const FVector& P);
	void Noise(const FVector& P, float Radius, float Amount);
	void Clear();
	int32 MaxCars = 34, MaxPeds = 40; bool bPopulate = true;
	void ClearAround(const FVector& P, float R);
	AMirageCar* StealParked(const FVector& P, float R);
	UPROPERTY() TArray<TObjectPtr<AMirageCar>> CopCars;
	UPROPERTY() TArray<TObjectPtr<AMirageHuman>> Cops;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Heli;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> HeliRotor;
	UPROPERTY() TObjectPtr<class USpotLightComponent> HeliLight;
	UPROPERTY() TObjectPtr<class UAudioComponent> HeliSnd;
	bool HeliUp() const { return HeliA > .1f; }
	static FLinearColor RandomPaint();
private:
	void Traffic(float Dt); void Peds(float Dt); void Police(float Dt); void Parked(float Dt); void Helicopter(float Dt);
	float TrT = 0, PdT = 0, CpT = 0, PkT = 0, HeliA = 0, HeliAng = 0; FVector HeliP = FVector(0, 0, 40000); TSet<int32> Taken; TMap<int32, TWeakObjectPtr<AMirageCar>> Live;
	bool Hidden(const FVector& P, float MinD) const;
};
