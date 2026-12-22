#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "GameFramework/SaveGame.h"
#include "MirageStory.generated.h"

class AMirageHuman;
class AMirageCar;
class AMiragePC;

UCLASS()
class UMirageSave : public USaveGame
{
	GENERATED_BODY()
public:
	UPROPERTY() int32 Money = 250;
	UPROPERTY() int32 Mission = 0;
	UPROPERTY() float Hour = 16.6f;
	UPROPERTY() float Volume = .8f;
	UPROPERTY() int32 Quality = 2;
	UPROPERTY() float Sens = 1.f;
	UPROPERTY() int32 Tides = 0;            // bitmask of found tide boxes
	UPROPERTY() bool bRifle = false;
};

enum class EStep : uint8 { Talk, Go, GoCar, EnterCar, Kill, Wreck, Lose, Survive, Pick };
struct FStep
{
	EStep Kind; FString Goal; FVector P = FVector::ZeroVector; float R = 600; float Time = 0; TArray<TPair<FString, FString>> Lines; TFunction<void()> Start;
};
struct FMissionDef { FString Name, Giver; FVector At; int32 Pay; TFunction<void(TArray<FStep>&)> Build; };

/** Five original commissions, tide boxes hidden around the island, and the messages that go with them. */
UCLASS()
class MIRAGE_API AMirageStory : public AActor
{
	GENERATED_BODY()
public:
	AMirageStory();
	virtual void BeginPlay() override;
	virtual void Tick(float Dt) override;
	static AMirageStory* Get(const UObject* O);
	UPROPERTY() TObjectPtr<UMirageSave> Save;
	UPROPERTY() TObjectPtr<AMiragePC> PC;
	void Store();
	TArray<FMissionDef> Missions; TArray<FStep> Steps; int32 Active = -1, Step = 0; float StepT = 0, Timer = 0, Cool = 0;
	bool Running() const { return Active >= 0; }
	void Begin(int32 M); void Fail(const FString& Why); void Pass(); void NextStep();
	/** Where the map should point, or zero. */
	FVector Target() const; FString Goal() const;
	// ---- messages for the screen
	FString Speaker, Line; float LineT = 0; TArray<TPair<FString, FString>> Queue;
	FString Big, Small; float BigT = 0; FLinearColor BigC = FLinearColor::White;
	FString Hint; float HintT = 0;
	void Say(const TArray<TPair<FString, FString>>& L); void Banner(const FString& B, const FString& S, const FLinearColor& C, float T = 4); void Tip(const FString& T, float D = 5);
	void Pay(int32 M);
	UPROPERTY() TArray<TObjectPtr<AMirageHuman>> Foes;
	UPROPERTY() TObjectPtr<AMirageCar> TargetCar;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Beam;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Item;
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> TideC;
	TArray<FVector> TideP;
	AMirageHuman* Foe(const FVector& P, bool bRifle); AMirageCar* MissionCar(FName M, const FVector& P, float Yaw, FLinearColor C); FVector Road(const FVector& P, float* Yaw = nullptr) const;
	void Cleanup(); int32 WaveN = 0;
};
