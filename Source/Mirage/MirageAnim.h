#pragma once
#include "CoreMinimal.h"
#include "Animation/AnimInstance.h"
#include "Animation/AnimInstanceProxy.h"
#include "MirageAnim.generated.h"

class UAnimSequence;

struct FMirageLayer { const UAnimSequence* Seq = nullptr; float Time = 0; float Weight = 0; bool bLoop = true; };
struct FMirageAnimInput
{
	TArray<FMirageLayer, TInlineAllocator<6>> Base;
	FMirageLayer Upper;          // spine and arms only
	float Pitch = 0;             // aim up / down, degrees
	float HandsUp = 0;
	float Lean = 0;
};

/** All blending is done in code: a handful of motion-capture clips, an upper-body layer, aim pitch and a hands-up pose. */
struct FMirageAnimProxy : public FAnimInstanceProxy
{
	FMirageAnimProxy() {}
	FMirageAnimProxy(UAnimInstance* I) : FAnimInstanceProxy(I) {}
	virtual void PreUpdate(UAnimInstance* I, float Dt) override;
	virtual bool Evaluate(FPoseContext& Out) override;
	FMirageAnimInput In;
};

/** Clips shared by every person in the city. */
UCLASS()
class UMirageClips : public UObject
{
	GENERATED_BODY()
public:
	static UMirageClips* Get();
	UPROPERTY() TMap<FName, TObjectPtr<UAnimSequence>> Map;
	UPROPERTY() TMap<FName, float> Speed;
	const UAnimSequence* Find(FName N) const { const TObjectPtr<UAnimSequence>* P = Map.Find(N); return P ? P->Get() : nullptr; }
};

UCLASS()
class MIRAGE_API UMirageAnim : public UAnimInstance
{
	GENERATED_BODY()
public:
	FMirageAnimInput In;
	virtual FAnimInstanceProxy* CreateAnimInstanceProxy() override { return new FMirageAnimProxy(this); }
	virtual void DestroyAnimInstanceProxy(FAnimInstanceProxy* P) override { delete P; }
	virtual void NativeInitializeAnimation() override;
	virtual void NativeUpdateAnimation(float Dt) override;

	// set by the owner every frame
	FVector Vel = FVector::ZeroVector;
	float Yaw = 0;
	bool bAir = false, bSwim = false, bAim = false, bRifle = false, bArmed = false;
	float AimPitch = 0, WantHandsUp = 0;
	void PlayUpper(FName Clip, float Rate = 1.f, float BlendOut = .2f);
	void PlayFull(FName Clip, float Rate = 1.f, bool bHold = false);
	bool IsPlayingFull() const { return Full != nullptr; }
	void StopFull() { Full = nullptr; }
private:
	float Phase = 0, Move = 0, Run = 0, Air = 0, AimW = 0, IdleT = 0, AirT = 0;
	FVector2f Dir = FVector2f(1, 0);
	const UAnimSequence* Up = nullptr; float UpT = 0, UpRate = 1, UpOut = .2f, UpW = 0;
	const UAnimSequence* Full = nullptr; float FullT = 0, FullRate = 1, FullW = 0; bool bFullHold = false;
};
