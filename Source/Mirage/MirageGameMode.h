#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "MirageGameMode.generated.h"

UCLASS()
class MIRAGE_API AMirageGameMode : public AGameModeBase
{
	GENERATED_BODY()
public:
	virtual void InitGame(const FString& MapName, const FString& Options, FString& Error) override;
	virtual void StartPlay() override;
};
