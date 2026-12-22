#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "MirageFX.generated.h"

class UMaterialInstanceDynamic;

/** Pooled soft sprites, sparks, tracers, decals, flashes and rain. */
UCLASS()
class MIRAGE_API AMirageFXPool : public AActor
{
	GENERATED_BODY()
public:
	AMirageFXPool();
	virtual void BeginPlay() override;
	virtual void Tick(float Dt) override;
	struct FPuff { FVector P, V; float Age = 9, Life = 1, S0 = 10, S1 = 50, A = 1, Glow = 0, Grav = 0; FLinearColor C; };
	struct FStreak { FVector A, B, V; float Age = 9, Life = .1f, W = 1; bool bSpark = false; };
	TArray<FPuff> Puffs; TArray<FStreak> Streaks; int32 NextPuff = 0, NextStreak = 0, NextDecal = 0, NextLight = 0;
	UPROPERTY() TArray<TObjectPtr<class UStaticMeshComponent>> PuffC;
	UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> PuffM;
	UPROPERTY() TArray<TObjectPtr<class UStaticMeshComponent>> StreakC;
	UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> StreakM;
	UPROPERTY() TArray<TObjectPtr<class UDecalComponent>> Decals;
	UPROPERTY() TArray<TObjectPtr<class UPointLightComponent>> Lights;
	TArray<FVector2f> LightT;
	UPROPERTY() TObjectPtr<UMaterialInterface> SkidMat;
	UPROPERTY() TObjectPtr<UMaterialInterface> HoleMat;
	UPROPERTY() TObjectPtr<class UStaticMeshComponent> Rain;
	void Puff(const FVector& P, const FVector& V, float Life, float S0, float S1, float A, const FLinearColor& C, float Glow = 0, float Grav = 0);
	void Streak(const FVector& A, const FVector& B, const FVector& V, float Life, float W, bool bSpark, const FLinearColor& C);
	void Decal(UMaterialInterface* M, const FVector& P, const FRotator& R, const FVector& Size);
	void Flash(const FVector& P, const FLinearColor& C, float I, float R, float Life);
	static AMirageFXPool* Get(const UObject* O);
};

struct FMirageFX
{
	static float Shake, HurtFlash;
	static void Muzzle(const UObject* O, const FVector& P, const FVector& D);
	static void Tracer(const UObject* O, const FVector& A, const FVector& B);
	static void Dust(const UObject* O, const FVector& P, const FVector& N, const FLinearColor& C);
	static void Sparks(const UObject* O, const FVector& P, const FVector& N);
	static void Hole(const UObject* O, const FVector& P, const FVector& N);
	static void SkidMark(const UObject* O, const FVector& A, const FVector& B, const FVector& N, float S);
	static void TyreSmoke(const UObject* O, const FVector& P, float S);
	static void Spray(const UObject* O, const FVector& P, const FVector& D, float S);
	static void EngineSmoke(const UObject* O, const FVector& P, const FVector& V, bool bFire);
	static void Splash(const UObject* O, const FVector& P, float S);
	static void Explosion(const UObject* O, const FVector& P, float S);
};
