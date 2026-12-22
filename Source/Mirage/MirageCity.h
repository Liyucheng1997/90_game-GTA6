#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "MirageCity.generated.h"

class UInstancedStaticMeshComponent;
class UStaticMesh;
class USpotLightComponent;
class UPointLightComponent;

/** One stretch of road between two crossings. All values in cm. */
struct FRoadEdge
{
	int32 A = 0, B = 0, Lanes = 1;
	FName Kind;
	float Width = 0, Sidewalk = 0, TrimA = 0, TrimB = 0, Len = 0;
	TArray<FVector> P;
	TArray<float> S;
	FVector At(float D) const;
	FVector Dir(float D) const;
	/** Centre of a lane. Dir +1 drives A to B, -1 drives B to A. Lane 0 is next to the centre line. */
	FVector Lane(float D, int32 LaneIx, int32 Way) const;
	float LaneOffset(int32 LaneIx) const;
	float SpeedLimit() const;
	float Nearest(const FVector& Q, float& OutDist) const;
};

struct FRoadNode
{
	FVector P;
	bool bSignal = false;
	TArray<int32> Edges;
};

struct FBreakable { UInstancedStaticMeshComponent* C; int32 Index; FVector P; FName Kind; bool bBroken; int32 Light; };

UCLASS()
class MIRAGE_API AMirageCity : public AActor
{
	GENERATED_BODY()
public:
	AMirageCity();
	virtual void BeginPlay() override;
	virtual void Tick(float Dt) override;

	static AMirageCity* Get(const UObject* Ctx);

	TArray<FRoadNode> Nodes;
	TArray<FRoadEdge> Edges;
	TMap<FName, FVector> Places;
	struct FParked { FVector P; float Yaw; };
	TArray<FParked> Parked;

	// ---- clock and weather
	UPROPERTY() float Hour = 17.6f;
	UPROPERTY() float DayMinutes = 24.f;
	UPROPERTY() float Rain = 0.f;
	UPROPERTY() float RainTarget = 0.f;
	UPROPERTY() float Wet = 0.f;
	UPROPERTY() float Night = 0.f;
	UPROPERTY() bool bFreezeClock = false;
	float WeatherTimer = 260.f;
	void SetHour(float H) { Hour = FMath::Fmod(H + 24.f, 24.f); }
	void SetRain(float R, bool bNow);
	FString ClockText() const;

	// ---- queries
	/** 0 red, 1 yellow, 2 green for traffic entering the node along this edge. */
	int32 Signal(int32 Node, int32 Edge) const;
	int32 NearestEdge(const FVector& Q, float& OutS, float& OutDist, bool bCityOnly = false) const;
	int32 NearestNode(const FVector& Q) const;
	bool FindPath(int32 From, int32 To, TArray<int32>& OutNodes) const;
	int32 EdgeBetween(int32 A, int32 B) const;
	bool GroundAt(const FVector& Q, FVector& Out, FVector* N = nullptr) const;
	static float WaterHeight() { return 0.f; }
	/** Knocks over lamps, benches and the like. Returns how many were hit. */
	int32 BreakProps(const FVector& Center, const FVector& Fwd, float HalfLen, float HalfWid, const FVector& Velocity);

	UPROPERTY() TObjectPtr<class UDirectionalLightComponent> Sun;
	UPROPERTY() TObjectPtr<class UDirectionalLightComponent> Moon;
	UPROPERTY() TObjectPtr<class USkyLightComponent> Sky;
	UPROPERTY() TObjectPtr<class USkyAtmosphereComponent> Atmosphere;
	UPROPERTY() TObjectPtr<class UExponentialHeightFogComponent> Fog;
	UPROPERTY() TObjectPtr<class UVolumetricCloudComponent> Clouds;
	UPROPERTY() TObjectPtr<class UPostProcessComponent> Post;
	UPROPERTY() TObjectPtr<class UStaticMeshComponent> Ocean;
	UPROPERTY() TObjectPtr<class UMaterialParameterCollection> MPC;
	UPROPERTY() TObjectPtr<class UStaticMeshComponent> Wheel;
	UPROPERTY() TObjectPtr<class UMaterialInstanceDynamic> CloudMID;
	UPROPERTY() TObjectPtr<class UStaticMeshComponent> RainMesh;

private:
	bool LoadJson();
	UInstancedStaticMeshComponent* Isms(FName Mesh, const TCHAR* Folder);
	void AddLamp(const FVector& P, const FVector& Dir, const FLinearColor& C, float Intensity, float Radius);
	void UpdateSky(float Dt);
	void UpdateLights();
	void UpdateSignals();
	UPROPERTY() TMap<FName, TObjectPtr<UInstancedStaticMeshComponent>> Pool;
	struct FLampSpot { FVector P; FVector Dir; FLinearColor C; float I; float R; bool bDead = false; };
	TArray<FLampSpot> Lamps;
	UPROPERTY() TArray<TObjectPtr<USpotLightComponent>> LampPool;
	TArray<int32> LampUse;
	TArray<FBreakable> Breakables;
	TMultiMap<FIntPoint, int32> BreakGrid;
	struct FSignalHead { FVector P; float Yaw; int32 Node; int32 Edge; };
	TArray<FSignalHead> Heads;
	UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> SignalIsm;
	int32 SignalPhase = -1;
	float LightTimer = 0, Flash = 0, FlashTimer = 6.f;
	void AddProp(FName Kind, const FTransform& T);
public:
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Loose;
	float LightningAge = 99.f;
};
