#include "MirageAudio.h"
#include "MirageCity.h"
#include "MirageLaw.h"
#include "Components/AudioComponent.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Kismet/GameplayStatics.h"
#include "Sound/SoundAttenuation.h"
#include "Sound/SoundWave.h"

float FMirageAudio::Master = 1;
USoundWave* FMirageAudio::Wave(FName N)
{
	static TMap<FName, TWeakObjectPtr<USoundWave>> M; if (TWeakObjectPtr<USoundWave>* F = M.Find(N)) if (F->IsValid()) return F->Get();
	USoundWave* W = LoadObject<USoundWave>(nullptr, *FString::Printf(TEXT("/Game/Mirage/Audio/%s.%s"), *N.ToString(), *N.ToString()), nullptr, LOAD_NoWarn | LOAD_Quiet); if (W) { W->AddToRoot(); W->bLooping = N.ToString().Contains(TEXT("_Loop")) || N == "RadioA" || N == "RadioB" || N == "RadioC"; } M.Add(N, W); return W;
}
static USoundAttenuation* Att(float R)
{
	static TMap<int32, USoundAttenuation*> M; const int32 K = FMath::RoundToInt(R / 500); if (USoundAttenuation** F = M.Find(K)) return *F; USoundAttenuation* A = NewObject<USoundAttenuation>(); A->AddToRoot(); FSoundAttenuationSettings& S = A->Attenuation;
	S.bAttenuate = true; S.bSpatialize = true; S.AttenuationShape = EAttenuationShape::Sphere; S.AttenuationShapeExtents = FVector(R * .06f, 0, 0); S.FalloffDistance = R; S.DistanceAlgorithm = EAttenuationDistanceModel::NaturalSound; S.dBAttenuationAtMax = -48; S.bAttenuateWithLPF = true; S.LPFRadiusMin = R * .2f; S.LPFRadiusMax = R; S.LPFFrequencyAtMax = 1800; M.Add(K, A); return A;
}
void FMirageAudio::At(const UObject* O, FName N, const FVector& P, float V, float Pi, float R) { if (USoundWave* W = Wave(N)) UGameplayStatics::PlaySoundAtLocation(O, W, P, V * Master, Pi, 0, Att(R)); }
void FMirageAudio::UI(const UObject* O, FName N, float V, float P) { if (USoundWave* W = Wave(N)) UGameplayStatics::PlaySound2D(O, W, V * Master, P); }
UAudioComponent* FMirageAudio::Loop(AActor* A, FName N, USceneComponent* To, float R) { USoundWave* W = Wave(N); if (!W) return nullptr; UAudioComponent* C = UGameplayStatics::SpawnSoundAttached(W, To, NAME_None, FVector::ZeroVector, EAttachLocation::KeepRelativeOffset, true, .001f, 1, 0, Att(R)); return C; }

AMirageRadio::AMirageRadio() { PrimaryActorTick.bCanEverTick = true; SetTickableWhenPaused(true); }
AMirageRadio* AMirageRadio::Get(const UObject* O) { for (TActorIterator<AMirageRadio> It(O->GetWorld()); It; ++It) return *It; return nullptr; }
const TArray<FString>& AMirageRadio::Stations() { static const TArray<FString> L = { TEXT("潮声 FM 88.4 · 合成器浪潮"), TEXT("山城夜话 95.1 · 低保真爵士"), TEXT("岸线 Riff 101.7 · 冲浪摇滚"), TEXT("电台关闭") }; return L; }
void AMirageRadio::NextStation(int32 D) { Station = (Station + D + Stations().Num()) % Stations().Num(); SwitchT = .35f; FMirageAudio::UI(this, "RadioTune", .5f); }
void AMirageRadio::Tick(float Dt)
{
	Super::Tick(Dt); auto Mk = [&](TObjectPtr<UAudioComponent>& C, FName N) { if (!C) if (USoundWave* W = FMirageAudio::Wave(N)) { C = UGameplayStatics::SpawnSound2D(this, W, .001f, 1, 0, nullptr, false, false); if (C) C->bIsUISound = true; } };
	if (!Tracks.Num()) for (const TCHAR* N : { TEXT("RadioA"), TEXT("RadioB"), TEXT("RadioC") }) { TObjectPtr<UAudioComponent> C; Mk(C, N); Tracks.Add(C); } Mk(Sea, "Sea_Loop"); Mk(CityHum, "City_Loop"); Mk(RainS, "Rain_Loop"); Mk(Wind, "Wind_Loop"); Mk(Tension, "Tension_Loop");
	const APlayerCameraManager* Cm = UGameplayStatics::GetPlayerCameraManager(this, 0); const AMirageCity* C = AMirageCity::Get(this); if (!Cm || !C) return; SwitchT -= Dt; const float M = FMirageAudio::Master; const AMirageLaw* L = AMirageLaw::Get(this); const float Heat = L ? FMath::Clamp(L->Stars() / 3.f, 0.f, 1.f) : 0;
	auto Vol = [&](UAudioComponent* A, float V) { if (A) { const float Cur = A->VolumeMultiplier; A->SetVolumeMultiplier(FMath::Max(.0011f, FMath::FInterpTo(Cur, V * M, FApp::GetDeltaTime(), 4.f))); } };
	Duck = FMath::Max(0.f, Duck - Dt); for (int32 i = 0; i < Tracks.Num(); ++i) Vol(Tracks[i], bMenu ? (i == 0 ? .55f : 0) : (bInCar && Station == i && SwitchT < 0 ? .5f : 0) * (Duck > 0 ? .35f : 1.f));
	const FVector E = Cm->GetCameraLocation(); const float R = FVector2D(E).Size() / 100; const float Shore = FMath::Clamp(1 - FMath::Abs(R - 580) / 260, 0.f, 1.f), Alt = FMath::Clamp(E.Z / 14000, 0.f, 1.f), Town = FMath::Clamp(1 - FMath::Abs(R - 800) / 420, 0.f, 1.f) * (1 - Alt); const float Ins = bInCar ? .45f : 1.f;
	Vol(Sea, (.10f + .5f * Shore) * Ins * (1 - Alt)); Vol(CityHum, .28f * Town * Ins); Vol(RainS, C->Rain * .6f * (bInCar ? .8f : 1)); Vol(Wind, (.05f + Alt * .5f) * Ins); Vol(Tension, bMenu ? 0 : Heat * (bInCar && Station < 3 ? .12f : .42f));
	if (C->LightningAge > 1.1f && C->LightningAge < 1.5f && !bThunder) { bThunder = true; FMirageAudio::UI(this, "Thunder", FMath::FRandRange(.5f, .9f), FMath::FRandRange(.8f, 1.1f)); } if (C->LightningAge > 2) bThunder = false;
}
