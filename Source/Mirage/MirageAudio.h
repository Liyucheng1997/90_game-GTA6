#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "MirageAudio.generated.h"

class UAudioComponent;
class USoundWave;

/** Radio, city ambience and interface sounds. */
UCLASS()
class MIRAGE_API AMirageRadio : public AActor
{
	GENERATED_BODY()
public:
	AMirageRadio();
	virtual void Tick(float Dt) override;
	static AMirageRadio* Get(const UObject* O);
	static const TArray<FString>& Stations();
	int32 Station = 0; bool bInCar = false; bool bMenu = true; float Duck = 0;
	void NextStation(int32 D);
	UPROPERTY() TArray<TObjectPtr<UAudioComponent>> Tracks;
	UPROPERTY() TObjectPtr<UAudioComponent> Sea;
	UPROPERTY() TObjectPtr<UAudioComponent> CityHum;
	UPROPERTY() TObjectPtr<UAudioComponent> RainS;
	UPROPERTY() TObjectPtr<UAudioComponent> Wind;
	UPROPERTY() TObjectPtr<UAudioComponent> Tension;
	bool bThunder = false; float SwitchT = 0;
};

struct FMirageAudio
{
	static float Master;
	static USoundWave* Wave(FName N);
	static void At(const UObject* O, FName N, const FVector& P, float Vol, float Pitch, float Radius = 9000);
	static void UI(const UObject* O, FName N, float Vol = 1, float Pitch = 1);
	static UAudioComponent* Loop(AActor* A, FName N, USceneComponent* To, float Radius);
};
