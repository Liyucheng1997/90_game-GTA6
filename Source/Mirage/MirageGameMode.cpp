#include "MirageGameMode.h"
#include "MirageAudio.h"
#include "MirageCity.h"
#include "MirageFX.h"
#include "MirageLaw.h"
#include "MiragePC.h"
#include "MirageShots.h"
#include "MirageStory.h"
#include "Engine/World.h"

void AMirageGameMode::InitGame(const FString& M, const FString& O, FString& E)
{
	Super::InitGame(M, O, E); PlayerControllerClass = AMiragePC::StaticClass(); DefaultPawnClass = nullptr; HUDClass = nullptr; bStartPlayersAsSpectators = false;
	UWorld* W = GetWorld(); W->SpawnActor<AMirageCity>(); W->SpawnActor<AMirageFXPool>(); W->SpawnActor<AMirageLaw>(); W->SpawnActor<AMirageRadio>(); W->SpawnActor<AMirageStory>();
}
void AMirageGameMode::StartPlay() { Super::StartPlay(); if (AMirageShots::Requested()) GetWorld()->SpawnActor<AMirageShots>(); }
