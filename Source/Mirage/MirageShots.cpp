#include "MirageShots.h"
#include "MirageCity.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "HAL/FileManager.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/CommandLine.h"
#include "Misc/Paths.h"
#include "UnrealClient.h"

struct FShot { const TCHAR* Name; float Hour; float Rain; float Fov; FVector P; FVector T; bool bGround; };
/** positions: metres in the world generator's frame (x east, y north) as polar r, angle, height */
static FVector Pol(float R, float Deg, float Z) { const float A = FMath::DegreesToRadians(Deg); return FVector(R * FMath::Cos(A), -R * FMath::Sin(A), Z) * 100.f; }
static TArray<FShot> Shots()
{
	return {
		{ TEXT("bay"),      17.35f, 0, 62, Pol(500, -25, 46), Pol(700, 100, 60), false },
		{ TEXT("aerial"),   16.2f, 0, 60, Pol(780, -62, 330), Pol(520, 92, 40), false },
		{ TEXT("boulevard"),16.9f, 0, 70, Pol(620, 60, 1.9f), Pol(640, 80, 14), true },
		{ TEXT("downtown"), 13.0f, 0, 74, Pol(792, 84, 1.8f), Pol(796, 100, 34), true },
		{ TEXT("oldtown"),  15.6f, 0, 68, Pol(792, 131, 1.8f), Pol(700, 146, 6), true },
		{ TEXT("beach"),    17.2f, 0, 66, Pol(560, 14, 2.2f), Pol(570, 45, 9), true },
		{ TEXT("port"),     11.0f, 0, 66, Pol(603, 196, 2.2f), Pol(640, 170, 14), true },
		{ TEXT("bridge"),   7.0f, 0, 68, Pol(575, -23.5f, 4.f), Pol(420, 230, 34), true },
		{ TEXT("summit"),   18.0f, 0, 66, FVector(-150, -1392, 268) * 100, FVector(20, 200, -40) * 100, false },
		{ TEXT("night"),    21.5f, 0, 66, Pol(612.f, 70, 2.4f), Pol(615, 95, 20), true },
		{ TEXT("nightbay"), 21.0f, 0, 60, Pol(500, -20, 30), Pol(700, 95, 50), false },
		{ TEXT("rain"),     21.8f, 1, 70, Pol(702, 121, 1.7f), Pol(702, 140, 8), true },
		{ TEXT("street"),   16.2f, 0, 66, Pol(702, 124, 1.7f), Pol(702, 140, 5), true },
		{ TEXT("dusk"),     18.35f, 0, 66, Pol(606, 34, 2.0f), Pol(600, 70, 18), true },
		{ TEXT("sunset"),   17.75f, 0, 60, Pol(580, 20, 3.0f), Pol(620, 200, 25), true },
	};
}

bool AMirageShots::Requested(FString* Out) { FString S; const bool b = FParse::Value(FCommandLine::Get(), TEXT("MirageShots="), S, false); if (Out) *Out = S; return b; }
AMirageShots::AMirageShots() { PrimaryActorTick.bCanEverTick = true; PrimaryActorTick.TickGroup = TG_PostUpdateWork; }
void AMirageShots::BeginPlay()
{
	Super::BeginPlay(); FString S; Requested(&S); S.ParseIntoArray(Queue, TEXT(","));
	if (Queue.Num() == 1 && Queue[0] == TEXT("all")) { Queue.Reset(); for (auto& Q : Shots()) Queue.Add(Q.Name); }
	FParse::Value(FCommandLine::Get(), TEXT("MirageWarm="), Warm); Cam = GetWorld()->SpawnActor<ACameraActor>(); Cam->GetCameraComponent()->bConstrainAspectRatio = false; Next();
}
void AMirageShots::Place()
{
	AMirageCity* City = AMirageCity::Get(this);
	for (const FShot& S : Shots()) if (Queue.IsValidIndex(Index) && Queue[Index] == S.Name)
	{
		FVector P = S.P, L = S.T; if (S.bGround && City) { FVector G; if (City->GroundAt(FVector(P.X, P.Y, 6000), G)) P.Z += G.Z; if (City->GroundAt(FVector(L.X, L.Y, 6000), G)) L.Z += G.Z; }
		Cam->SetActorLocationAndRotation(P, (L - P).Rotation());
	}
}
void AMirageShots::Next()
{
	++Index; T = 0; bShot = false; FrameSum = 0; FrameN = 0;
	if (!Queue.IsValidIndex(Index)) { FGenericPlatformMisc::RequestExit(false); return; }
	AMirageCity* City = AMirageCity::Get(this);
	for (const FShot& S : Shots()) if (Queue[Index] == S.Name)
	{
		if (City) { City->bFreezeClock = true; City->SetHour(S.Hour); City->SetRain(S.Rain, true); }
		FVector P = S.P, L = S.T; if (S.bGround && City) { FVector G; if (City->GroundAt(FVector(P.X, P.Y, 6000), G)) P.Z += G.Z; if (City->GroundAt(FVector(L.X, L.Y, 6000), G)) L.Z += G.Z; }
		Cam->SetActorLocationAndRotation(P, (L - P).Rotation()); Cam->GetCameraComponent()->SetFieldOfView(S.Fov);
	}
	if (APlayerController* PC = UGameplayStatics::GetPlayerController(this, 0)) PC->SetViewTarget(Cam);
}
void AMirageShots::Tick(float Dt)
{
	Super::Tick(Dt); T += Dt; if (APlayerController* PC = UGameplayStatics::GetPlayerController(this, 0)) if (PC->GetViewTarget() != Cam) PC->SetViewTarget(Cam);
	if (T > 5.f && T - Dt <= 5.f) Place();
	const float W = Index == 0 ? Warm + 10.f : Warm; if (T > W * .5f) { FrameSum += Dt; ++FrameN; }
	if (!bShot && T > W)
	{
		bShot = true; T = W; const FString F = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("Shots") / (Queue[Index] + TEXT(".png"))); FScreenshotRequest::RequestScreenshot(F, true, false);
		UE_LOG(LogTemp, Display, TEXT("MIRAGE shot %s  %.1f ms"), *Queue[Index], FrameSum / FMath::Max(1, FrameN) * 1000.0);
	}
	if (bShot && T > W + 1.2f) Next();
}
