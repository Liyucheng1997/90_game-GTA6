#include "MirageCity.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/PostProcessComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/VolumetricCloudComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetMaterialLibrary.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialParameterCollection.h"
#include "Misc/FileHelper.h"
#include "PhysicsEngine/BodySetup.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

// ------------------------------------------------------------------ road edge
static void EdgeSeg(const FRoadEdge& E, float D, int32& I, float& T)
{
	D = FMath::Clamp(D, 0.f, E.Len);
	I = FMath::Clamp(Algo::UpperBound(E.S, D) - 1, 0, E.S.Num() - 2);
	T = (D - E.S[I]) / FMath::Max(E.S[I + 1] - E.S[I], 1.f);
}
FVector FRoadEdge::At(float D) const { int32 I; float T; EdgeSeg(*this, D, I, T); return FMath::Lerp(P[I], P[I + 1], T); }
FVector FRoadEdge::Dir(float D) const { return (At(FMath::Min(D + 300.f, Len)) - At(FMath::Max(D - 300.f, 0.f))).GetSafeNormal(); }
float FRoadEdge::LaneOffset(int32 L) const
{
	static const FName Bl("boulevard"), St("street"), Hi("highway"), Mt("mountain");
	if (Kind == Bl) return L == 0 ? 440.f : 850.f;
	if (Kind == St) return 155.f;
	if (Kind == Hi) return 255.f;
	if (Kind == Mt) return 185.f;
	return L == 0 ? 180.f : 520.f;
}
FVector FRoadEdge::Lane(float D, int32 L, int32 Way) const
{
	const FVector T = Dir(D) * Way; return At(D) + FVector(-T.Y, T.X, 0).GetSafeNormal() * LaneOffset(L);
}
float FRoadEdge::SpeedLimit() const
{
	static const FName Bl("boulevard"), Av("avenue"), Hi("highway"), Mt("mountain"), Br("bridge");
	return Kind == Bl ? 1500.f : Kind == Av ? 1250.f : Kind == Hi ? 2200.f : Kind == Br ? 2000.f : Kind == Mt ? 950.f : 900.f;
}
float FRoadEdge::Nearest(const FVector& Q, float& OutDist) const
{
	float Best = MAX_flt, BS = 0;
	for (int32 i = 0; i + 1 < P.Num(); ++i)
	{
		const FVector C = FMath::ClosestPointOnSegment(FVector(Q.X, Q.Y, 0), FVector(P[i].X, P[i].Y, 0), FVector(P[i + 1].X, P[i + 1].Y, 0));
		const float D = FVector2D(C.X - Q.X, C.Y - Q.Y).Size();
		if (D < Best) { Best = D; BS = S[i] + FVector2D(C.X - P[i].X, C.Y - P[i].Y).Size(); }
	}
	OutDist = Best; return FMath::Min(BS, Len);
}

// ------------------------------------------------------------------ setup
AMirageCity* AMirageCity::Get(const UObject* Ctx)
{
	static TWeakObjectPtr<AMirageCity> Cache;
	UWorld* W = Ctx ? Ctx->GetWorld() : nullptr;
	if (Cache.IsValid() && Cache->GetWorld() == W) return Cache.Get();
	if (W) for (TActorIterator<AMirageCity> It(W); It; ++It) { Cache = *It; return *It; }
	return nullptr;
}

AMirageCity::AMirageCity()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>("Root"); RootComponent->SetMobility(EComponentMobility::Static);
	Sun = CreateDefaultSubobject<UDirectionalLightComponent>("Sun"); Sun->SetupAttachment(RootComponent);
	Moon = CreateDefaultSubobject<UDirectionalLightComponent>("Moon"); Moon->SetupAttachment(RootComponent);
	Sky = CreateDefaultSubobject<USkyLightComponent>("Sky"); Sky->SetupAttachment(RootComponent);
	Atmosphere = CreateDefaultSubobject<USkyAtmosphereComponent>("Atmosphere"); Atmosphere->SetupAttachment(RootComponent);
	Fog = CreateDefaultSubobject<UExponentialHeightFogComponent>("Fog"); Fog->SetupAttachment(RootComponent);
	Clouds = CreateDefaultSubobject<UVolumetricCloudComponent>("Clouds"); Clouds->SetupAttachment(RootComponent);
	Post = CreateDefaultSubobject<UPostProcessComponent>("Post"); Post->SetupAttachment(RootComponent);
	Ocean = CreateDefaultSubobject<UStaticMeshComponent>("Ocean"); Ocean->SetupAttachment(RootComponent);

	Sun->SetMobility(EComponentMobility::Movable); Moon->SetMobility(EComponentMobility::Movable); Sky->SetMobility(EComponentMobility::Movable);
	Sun->bAtmosphereSunLight = true; Sun->AtmosphereSunLightIndex = 0; Sun->LightSourceAngle = 0.6f; Sun->Intensity = 10.f;
	Sun->bCastCloudShadows = true; Sun->CloudShadowStrength = 0.55f; Sun->CloudShadowExtent = 30.f; Sun->DynamicShadowDistanceMovableLight = 90000.f;
	Sun->VolumetricScatteringIntensity = 1.1f; Sun->ForwardShadingPriority = 1; Moon->ForwardShadingPriority = 0;
	Moon->bAtmosphereSunLight = true; Moon->AtmosphereSunLightIndex = 1; Moon->Intensity = 0.f; Moon->LightColor = FColor(196, 210, 240); Moon->LightSourceAngle = 0.5f;
	Sky->bRealTimeCapture = true; Sky->Intensity = 1.0f; Sky->bLowerHemisphereIsBlack = false; Sky->LowerHemisphereColor = FLinearColor(.02f, .03f, .04f);
	Sky->VolumetricScatteringIntensity = 0.7f;
	Fog->FogDensity = 0.006f; Fog->FogHeightFalloff = 0.10f; Fog->bEnableVolumetricFog = true; Fog->VolumetricFogScatteringDistribution = 0.55f; Fog->VolumetricFogExtinctionScale = 1.0f; Fog->VolumetricFogDistance = 14000.f;
	Fog->SetRelativeLocation(FVector(0, 0, 0));
	Clouds->LayerBottomAltitude = 2.2f; Clouds->LayerHeight = 6.5f; Clouds->TracingStartMaxDistance = 220.f; Clouds->TracingMaxDistance = 90.f;
	Post->bUnbound = true;
}

UInstancedStaticMeshComponent* AMirageCity::Isms(FName Mesh, const TCHAR* Folder)
{
	if (TObjectPtr<UInstancedStaticMeshComponent>* F = Pool.Find(Mesh)) return *F;
	UStaticMesh* M = LoadObject<UStaticMesh>(nullptr, *FString::Printf(TEXT("/Game/Mirage/Meshes/%s/SM_%s.SM_%s"), Folder, *Mesh.ToString(), *Mesh.ToString()), nullptr, LOAD_NoWarn | LOAD_Quiet);
	UInstancedStaticMeshComponent* C = nullptr;
	if (M)
	{
		C = NewObject<UInstancedStaticMeshComponent>(this, FName(*FString::Printf(TEXT("I_%s"), *Mesh.ToString())));
		C->SetStaticMesh(M); C->SetMobility(EComponentMobility::Static); C->NumCustomDataFloats = 4; C->SetupAttachment(RootComponent);
		C->SetCollisionProfileName(M->GetBodySetup() && M->GetBodySetup()->DefaultInstance.GetCollisionEnabled() == ECollisionEnabled::NoCollision ? TEXT("NoCollision") : TEXT("BlockAll"));
	}
	else UE_LOG(LogTemp, Warning, TEXT("MIRAGE mesh missing: %s"), *Mesh.ToString());
	Pool.Add(Mesh, C); return C;
}

static const FLinearColor Pastels[] = { {.86f,.82f,.74f}, {.93f,.90f,.84f}, {.80f,.56f,.42f}, {.88f,.70f,.48f}, {.62f,.72f,.70f}, {.90f,.62f,.55f}, {.74f,.78f,.80f}, {.94f,.86f,.66f}, {.55f,.66f,.74f}, {.83f,.46f,.36f}, {.95f,.94f,.92f}, {.70f,.76f,.62f} };
static const FLinearColor CrateCols[] = { {.55f,.09f,.06f}, {.05f,.18f,.36f}, {.08f,.30f,.20f}, {.72f,.33f,.05f}, {.55f,.55f,.53f}, {.62f,.50f,.08f}, {.20f,.32f,.42f}, {.30f,.06f,.10f} };

void AMirageCity::AddLamp(const FVector& P, const FVector& Dir, const FLinearColor& C, float I, float R) { Lamps.Add({ P, Dir, C, I, R }); }

void AMirageCity::AddProp(FName Kind, const FTransform& T)
{
	static const TSet<FName> Break = { "Lamp", "Bench", "Bin", "Hydrant", "Mailbox", "Planter", "Cabinet", "Newsstand", "Bollards", "Parasol", "Lounger", "TrafficLight", "PalmShort", "Shrub" };
	UInstancedStaticMeshComponent* C = Isms(Kind, TEXT("props")); if (!C) return;
	const int32 I = C->AddInstance(T, true);
	const uint32 H = GetTypeHash(FIntVector(T.GetLocation())); const float R = (H % 1000) / 1000.f; C->SetCustomDataValue(I, 0, R);
	FLinearColor Tint(1, 1, 1); if (Kind == "Container") Tint = CrateCols[H % UE_ARRAY_COUNT(CrateCols)];
	C->SetCustomDataValue(I, 1, Tint.R); C->SetCustomDataValue(I, 2, Tint.G); C->SetCustomDataValue(I, 3, Tint.B);
	int32 L = -1;
	if (Kind == "Lamp") { L = Lamps.Num(); AddLamp(T.TransformPosition(FVector(205, 0, 735)), FVector(0, 0, -1), FLinearColor(1.f, .70f, .40f), 26.f, 2600.f); }
	if (Kind == "LampDouble") for (int32 s : { -1, 1 }) AddLamp(T.TransformPosition(FVector(260 * s, 0, 900)), (T.TransformVector(FVector(.22f * s, 0, -1))).GetSafeNormal(), FLinearColor(1.f, .74f, .46f), 38.f, 3000.f);
	if (Kind == "Newsstand") AddLamp(T.TransformPosition(FVector(0, 0, 240)), FVector(0, 0, -1), FLinearColor(1.f, .9f, .75f), 8.f, 800.f);
	if (Kind == "FerrisWheel") AddLamp(T.TransformPosition(FVector(0, 0, 1200)), FVector(0, 0, -1), FLinearColor(1.f, .4f, .7f), 120.f, 5000.f);
	if (Kind == "Monument" || Kind == "Gazebo") AddLamp(T.TransformPosition(FVector(0, 0, 900)), FVector(0, 0, -1), FLinearColor(1.f, .85f, .65f), 40.f, 2600.f);
	if (Break.Contains(Kind))
	{
		const int32 B = Breakables.Add({ C, I, T.GetLocation(), Kind, false, L });
		BreakGrid.Add(FIntPoint(FMath::FloorToInt(T.GetLocation().X / 1000), FMath::FloorToInt(T.GetLocation().Y / 1000)), B);
		C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	}
}

bool AMirageCity::LoadJson()
{
	FString Txt; if (!FFileHelper::LoadFileToString(Txt, *(FPaths::ProjectContentDir() / TEXT("Mirage/Data/city.json")))) { UE_LOG(LogTemp, Error, TEXT("MIRAGE city.json missing")); return false; }
	TSharedPtr<FJsonObject> J; if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Txt), J)) return false;
	auto V3 = [](const TArray<TSharedPtr<FJsonValue>>& A, int32 O = 0) { return FVector(A[O]->AsNumber(), A[O + 1]->AsNumber(), A[O + 2]->AsNumber()); };
	for (auto& T : J->GetArrayField(TEXT("tiles")))
	{
		const FString N = T->AsString();
		UStaticMesh* M = LoadObject<UStaticMesh>(nullptr, *FString::Printf(TEXT("/Game/Mirage/Meshes/world/%s.%s"), *N, *N)); if (!M) continue;
		UStaticMeshComponent* C = NewObject<UStaticMeshComponent>(this, FName(*N)); C->SetStaticMesh(M); C->SetMobility(EComponentMobility::Static); C->SetupAttachment(RootComponent); C->SetCollisionProfileName(TEXT("BlockAll")); C->RegisterComponent();
	}
	if (UStaticMesh* M = LoadObject<UStaticMesh>(nullptr, TEXT("/Game/Mirage/Meshes/world/SM_Bridge.SM_Bridge")))
	{
		UStaticMeshComponent* C = NewObject<UStaticMeshComponent>(this, "Bridge"); C->SetStaticMesh(M); C->SetMobility(EComponentMobility::Static); C->SetupAttachment(RootComponent); C->SetCollisionProfileName(TEXT("BlockAll")); C->RegisterComponent();
	}
	for (auto& V : J->GetArrayField(TEXT("nodes"))) { auto O = V->AsObject(); FRoadNode N; N.P = V3(O->GetArrayField(TEXT("p"))); N.bSignal = O->GetIntegerField(TEXT("sig")) > 0; Nodes.Add(N); }
	for (auto& V : J->GetArrayField(TEXT("edges")))
	{
		auto O = V->AsObject(); FRoadEdge E; E.A = O->GetIntegerField(TEXT("a")); E.B = O->GetIntegerField(TEXT("b")); E.Kind = FName(*O->GetStringField(TEXT("kind"))); E.Lanes = O->GetIntegerField(TEXT("lanes"));
		E.Width = O->GetNumberField(TEXT("w")); E.Sidewalk = O->GetNumberField(TEXT("sw")); auto& Tr = O->GetArrayField(TEXT("trim")); E.TrimA = Tr[0]->AsNumber(); E.TrimB = Tr[1]->AsNumber();
		auto& Pt = O->GetArrayField(TEXT("pts")); for (int32 i = 0; i + 2 < Pt.Num(); i += 3) E.P.Add(V3(Pt, i));
		E.S.Add(0); for (int32 i = 1; i < E.P.Num(); ++i) E.S.Add(E.S.Last() + FVector2D(E.P[i] - E.P[i - 1]).Size()); E.Len = E.S.Last();
		const int32 Ix = Edges.Add(E); Nodes[E.A].Edges.Add(Ix); Nodes[E.B].Edges.Add(Ix);
	}
	for (auto& V : J->GetArrayField(TEXT("buildings")))
	{
		auto& A = V->AsArray(); UInstancedStaticMeshComponent* C = Isms(FName(*A[0]->AsString()), TEXT("buildings")); if (!C) continue;
		const FTransform T(FRotator(0, A[4]->AsNumber(), 0), V3(A, 1), V3(A, 5)); const int32 I = C->AddInstance(T, true); const int32 H = A[8]->AsNumber();
		const FLinearColor Q = Pastels[H % UE_ARRAY_COUNT(Pastels)]; C->SetCustomDataValue(I, 0, (H % 997) / 997.f); C->SetCustomDataValue(I, 1, Q.R); C->SetCustomDataValue(I, 2, Q.G); C->SetCustomDataValue(I, 3, Q.B);
	}
	for (auto& V : J->GetArrayField(TEXT("props")))
	{
		auto& A = V->AsArray(); const FName K(*A[0]->AsString()); const float S = A[5]->AsNumber(); const FTransform T(FRotator(0, A[4]->AsNumber(), 0), V3(A, 1), FVector(S));
		if (K == "FerrisWheel")
		{
			if (UStaticMesh* M = LoadObject<UStaticMesh>(nullptr, TEXT("/Game/Mirage/Meshes/props/SM_WheelRotor.SM_WheelRotor"), nullptr, LOAD_NoWarn | LOAD_Quiet))
			{
				Wheel = NewObject<UStaticMeshComponent>(this, "Wheel"); Wheel->SetStaticMesh(M); Wheel->SetMobility(EComponentMobility::Movable); Wheel->SetupAttachment(RootComponent); Wheel->SetRelativeTransform(FTransform(T.GetRotation(), T.TransformPosition(FVector(0, 0, 3300)))); Wheel->SetCollisionEnabled(ECollisionEnabled::NoCollision); Wheel->RegisterComponent();
			}
		}
		if (K == "TrafficLight" && A.Num() > 7) Heads.Add({ T.GetLocation(), float(A[4]->AsNumber()), int32(A[6]->AsNumber()), int32(A[7]->AsNumber()) });
		AddProp(K, T);
	}
	for (auto& V : J->GetArrayField(TEXT("parked"))) { auto& A = V->AsArray(); Parked.Add({ V3(A), float(A[3]->AsNumber()) }); }
	if (UInstancedStaticMeshComponent* C = Isms("BridgeLamp", TEXT("props"))) for (auto& V : J->GetArrayField(TEXT("bridge_lights"))) C->AddInstance(FTransform(V3(V->AsArray())), true);
	for (auto& K : J->GetObjectField(TEXT("places"))->Values) Places.Add(FName(*K.Key), V3(K.Value->AsArray()));
	for (const TCHAR* N : { TEXT("SignalRed"), TEXT("SignalYellow"), TEXT("SignalGreen") }) SignalIsm.Add(Isms(N, TEXT("props")));
	for (auto& K : Pool) if (K.Value)
	{
		const FString N = K.Key.ToString();
		if (N == "GrassTuft") { K.Value->SetCullDistances(6000, 11000); K.Value->SetCastShadow(false); K.Value->bAffectDistanceFieldLighting = false; }
		if (N.StartsWith("Signal")) { K.Value->SetMobility(EComponentMobility::Movable); K.Value->SetCastShadow(false); }
		if (!K.Value->IsRegistered()) K.Value->RegisterComponent();
	}
	UE_LOG(LogTemp, Display, TEXT("MIRAGE city: %d nodes, %d edges, %d lamps, %d breakables"), Nodes.Num(), Edges.Num(), Lamps.Num(), Breakables.Num());
	return true;
}

void AMirageCity::BeginPlay()
{
	Super::BeginPlay();
	MPC = LoadObject<UMaterialParameterCollection>(nullptr, TEXT("/Game/Mirage/Materials/MPC_World.MPC_World"));
	if (UStaticMesh* M = LoadObject<UStaticMesh>(nullptr, TEXT("/Game/Mirage/Meshes/sea/SM_Ocean.SM_Ocean"))) { Ocean->SetStaticMesh(M); Ocean->SetCollisionEnabled(ECollisionEnabled::NoCollision); Ocean->SetCastShadow(false); Ocean->bAffectDistanceFieldLighting = false; Ocean->SetBoundsScale(1.1f); }
	if (UStaticMesh* M = LoadObject<UStaticMesh>(nullptr, TEXT("/Game/Mirage/Meshes/fx/SM_FXSky.SM_FXSky"), nullptr, LOAD_NoWarn | LOAD_Quiet)) { UStaticMeshComponent* S = NewObject<UStaticMeshComponent>(this, "Stars"); S->SetStaticMesh(M); S->SetupAttachment(RootComponent); S->SetCollisionEnabled(ECollisionEnabled::NoCollision); S->SetCastShadow(false); S->bAffectDistanceFieldLighting = false; S->bVisibleInRayTracing = false; S->RegisterComponent(); }
	if (UMaterialInterface* CM = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud_Inst.m_SimpleVolumetricCloud_Inst"))) { CloudMID = UMaterialInstanceDynamic::Create(CM, this); Clouds->SetMaterial(CloudMID); }
	LoadJson();
	const int32 NPool = 420;
	for (int32 i = 0; i < NPool; ++i)
	{
		USpotLightComponent* L = NewObject<USpotLightComponent>(this); L->SetMobility(EComponentMobility::Movable); L->SetupAttachment(RootComponent);
		L->IntensityUnits = ELightUnits::Candelas; L->SetInnerConeAngle(38); L->SetOuterConeAngle(74); L->SetSourceRadius(14); L->SetCastShadows(true); L->VolumetricScatteringIntensity = 1.6f; L->bUseInverseSquaredFalloff = true; L->SetVisibility(false);
		L->RegisterComponent(); LampPool.Add(L); LampUse.Add(-1);
	}
	GAreScreenMessagesEnabled = false; UpdateSky(0); UpdateSignals();
}

void AMirageCity::SetRain(float R, bool bNow) { RainTarget = R; if (bNow) { Rain = R; Wet = R > 0 ? 1.f : 0.f; } }
FString AMirageCity::ClockText() const { const int32 M = FMath::FloorToInt(Hour * 60.f); return FString::Printf(TEXT("%02d:%02d"), (M / 60) % 24, M % 60); }

// ------------------------------------------------------------------ sky, exposure, grading
void AMirageCity::UpdateSky(float Dt)
{
	const float Ang = (Hour - 6.f) / 12.f * 180.f;                     // 6h rises in the east, 18h sets in the west across the bay mouth
	const float El = FMath::RadiansToDegrees(FMath::Asin(FMath::Sin(FMath::DegreesToRadians(Ang)) * 0.90f));
	const float Az = 8.f + Ang * 0.93f;                                // over the sea to the south
	Sun->SetWorldRotation(FRotator(-El, Az + 180.f, 0));
	Moon->SetWorldRotation(FRotator(-FMath::Max(24.f, 52.f - FMath::Abs(FMath::Fmod(Hour + 12.f, 24.f) - 12.f) * 4.f), 215.f, 0));
	Night = 1.f - FMath::SmoothStep(-5.f, 4.5f, El);
	const float Day = FMath::SmoothStep(-3.f, 8.f, El), Cl = Rain;
	Sun->SetIntensity(FMath::Lerp(0.f, 10.f, FMath::SmoothStep(-4.f, 3.f, El)) * FMath::Lerp(1.f, .10f, Cl)); Sun->SetVisibility(El > -5.f);
	const float Low = 1.f - FMath::SmoothStep(4.f, 30.f, El); Sun->SetTemperature(FMath::Lerp(5900.f, 4600.f, Low)); Sun->SetUseTemperature(true);
	const float Fl = Flash > 0 ? Flash * 14.f : 0.f;
	Moon->SetIntensity(FMath::Lerp(0.f, .075f, Night) * FMath::Lerp(1.f, .35f, Cl) + Fl);
	Sky->SetIntensity(FMath::Lerp(FMath::Lerp(2.7f, 3.4f, Low), 1.9f, Night));
	Fog->SetFogDensity(FMath::Lerp(FMath::Lerp(.0045f, .010f, Low), .030f, Cl)); Fog->SetFogHeightFalloff(FMath::Lerp(.09f, .035f, Cl));
	Fog->SetVolumetricFogExtinctionScale(FMath::Lerp(1.2f, 2.2f, FMath::Max(Night * .7f, Cl)));
	Fog->SetVolumetricFogAlbedo(FColor(235, 238, 245)); Sky->SetVolumetricScatteringIntensity(FMath::Lerp(.7f, .10f, Night)); Fog->SetSkyAtmosphereAmbientContributionColorScale(FLinearColor::White * FMath::Lerp(1.f, .12f, Night * Cl));
	Atmosphere->SetMieScatteringScale(FMath::Lerp(.006f, .012f, Low)); Atmosphere->SetRayleighScatteringScale(.0331f);
	Clouds->SetVisibility(true);
	if (CloudMID) { CloudMID->SetScalarParameterValue("CloudGlobalScale", 5.5f); CloudMID->SetScalarParameterValue("StormInfluence", Cl); }
	FPostProcessSettings& S = Post->Settings;
	S.bOverride_AutoExposureMethod = true; S.AutoExposureMethod = AEM_Histogram;
	S.bOverride_AutoExposureMinBrightness = S.bOverride_AutoExposureMaxBrightness = S.bOverride_AutoExposureBias = S.bOverride_AutoExposureSpeedUp = S.bOverride_AutoExposureSpeedDown = true;
	S.AutoExposureMinBrightness = FMath::Lerp(0.6f, -2.1f, Night); S.AutoExposureMaxBrightness = FMath::Lerp(3.6f, .4f, Night);
	S.AutoExposureBias = FMath::Lerp(FMath::Lerp(.45f, .85f, Low), .45f, Night) - .1f * Cl;
	S.bOverride_LocalExposureHighlightContrastScale = S.bOverride_LocalExposureShadowContrastScale = S.bOverride_LocalExposureDetailStrength = true; S.LocalExposureHighlightContrastScale = FMath::Lerp(.72f, .80f, Night); S.LocalExposureShadowContrastScale = FMath::Lerp(.50f, .70f, Night); S.LocalExposureDetailStrength = 1.05f; S.AutoExposureSpeedUp = 4.f; S.AutoExposureSpeedDown = 2.f;
	S.bOverride_BloomIntensity = S.bOverride_BloomThreshold = true; S.BloomIntensity = FMath::Lerp(.45f, .85f, Night); S.BloomThreshold = -1.f;
	S.bOverride_LensFlareIntensity = true; S.LensFlareIntensity = .25f;
	S.bOverride_VignetteIntensity = true; S.VignetteIntensity = .38f;
	S.bOverride_SceneFringeIntensity = true; S.SceneFringeIntensity = .18f;
	S.bOverride_FilmGrainIntensity = true; S.FilmGrainIntensity = .10f;
	S.bOverride_MotionBlurAmount = S.bOverride_MotionBlurMax = true; S.MotionBlurAmount = .35f; S.MotionBlurMax = 3.f;
	S.bOverride_ColorSaturation = S.bOverride_ColorContrast = S.bOverride_ColorGainShadows = S.bOverride_ColorGainHighlights = true;
	S.ColorSaturation = FVector4(1, 1, 1, FMath::Lerp(FMath::Lerp(1.10f, 1.0f, Low * (1 - Night)), .96f, Cl)); S.ColorContrast = FVector4(1, 1, 1, 1.07f);
	S.ColorGainShadows = FMath::Lerp(FVector4(.95f, 1.0f, 1.07f, 1), FVector4(.97f, 1.0f, 1.04f, 1), Night); S.ColorGainHighlights = FVector4(1.04f, 1.0f, .94f, 1);
	S.bOverride_LumenSceneLightingQuality = S.bOverride_LumenFinalGatherQuality = S.bOverride_LumenMaxTraceDistance = true; S.LumenSceneLightingQuality = 1.f; S.LumenFinalGatherQuality = 1.f; S.LumenMaxTraceDistance = 40000.f;
	S.bOverride_LumenSceneViewDistance = true; S.LumenSceneViewDistance = 60000.f;
	S.bOverride_LumenReflectionQuality = true; S.LumenReflectionQuality = 1.f;
	if (MPC)
	{
		UKismetMaterialLibrary::SetScalarParameterValue(this, MPC, "Night", FMath::Clamp(Night * 1.0f + Cl * .25f, 0.f, 1.f));
		UKismetMaterialLibrary::SetScalarParameterValue(this, MPC, "Wet", Wet); UKismetMaterialLibrary::SetScalarParameterValue(this, MPC, "Rain", Rain);
		UKismetMaterialLibrary::SetScalarParameterValue(this, MPC, "Hour", Hour); UKismetMaterialLibrary::SetScalarParameterValue(this, MPC, "Wind", FMath::Lerp(1.f, 2.3f, Cl));
	}
}

void AMirageCity::UpdateLights()
{
	const APlayerCameraManager* Cam = UGameplayStatics::GetPlayerCameraManager(this, 0); if (!Cam) return;
	const float OnAmt = FMath::Clamp(Night * 1.15f + Rain * .5f, 0.f, 1.f);
	if (OnAmt < .02f) { for (int32 i = 0; i < LampPool.Num(); ++i) if (LampUse[i] >= 0) { LampPool[i]->SetVisibility(false); LampUse[i] = -1; } return; }
	const FVector C = Cam->GetCameraLocation() + Cam->GetCameraRotation().Vector() * 9000.f;
	TArray<TPair<float, int32>> Near; Near.Reserve(Lamps.Num());
	for (int32 i = 0; i < Lamps.Num(); ++i) if (!Lamps[i].bDead) { const float D = FVector::DistSquared(Lamps[i].P, C); if (D < FMath::Square(75000.f)) Near.Emplace(D, i); }
	Near.Sort([](const TPair<float, int32>& A, const TPair<float, int32>& B) { return A.Key < B.Key; });
	const int32 N = FMath::Min(Near.Num(), LampPool.Num()); TSet<int32> Want; for (int32 i = 0; i < N; ++i) Want.Add(Near[i].Value);
	TArray<int32> Free; TSet<int32> Have;
	for (int32 i = 0; i < LampPool.Num(); ++i) { if (LampUse[i] >= 0 && Want.Contains(LampUse[i])) { Have.Add(LampUse[i]); LampPool[i]->SetIntensity(Lamps[LampUse[i]].I * OnAmt); } else Free.Add(i); }
	for (int32 W : Want) if (!Have.Contains(W) && Free.Num())
	{
		const int32 i = Free.Pop(); USpotLightComponent* L = LampPool[i]; const FLampSpot& S = Lamps[W]; LampUse[i] = W;
		L->SetWorldLocationAndRotation(S.P, S.Dir.Rotation()); L->SetLightColor(S.C); L->SetIntensity(S.I * OnAmt); L->SetAttenuationRadius(S.R); L->SetVisibility(true);
	}
	for (int32 i : Free) if (LampUse[i] >= 0) { LampPool[i]->SetVisibility(false); LampUse[i] = -1; }
}

// ------------------------------------------------------------------ signals
static constexpr float CycleLen = 34.f;
int32 AMirageCity::Signal(int32 Node, int32 Edge) const
{
	if (!Nodes.IsValidIndex(Node) || !Nodes[Node].bSignal) return 2;
	const FRoadEdge& E = Edges[Edge]; const FVector D = (E.A == Node ? E.Dir(100) : E.Dir(E.Len - 100)); const FVector R = FVector(Nodes[Node].P.X, Nodes[Node].P.Y, 0).GetSafeNormal();
	const bool bRadial = FMath::Abs(D | R) > .7f; float T = FMath::Fmod(GetWorld()->GetTimeSeconds() + Node * 5.3f, CycleLen);
	if (bRadial) T = FMath::Fmod(T + CycleLen * .5f, CycleLen);
	return T < 13.f ? 2 : T < 16.f ? 1 : 0;
}
void AMirageCity::UpdateSignals()
{
	const int32 Ph = FMath::FloorToInt(GetWorld()->GetTimeSeconds() * 2.f); if (Ph == SignalPhase) return; SignalPhase = Ph;
	if (SignalIsm.Num() < 3 || !SignalIsm[0]) return;
	TArray<FTransform> X[3];
	for (const FSignalHead& H : Heads) { const int32 S = Signal(H.Node, H.Edge); X[S].Add(FTransform(FRotator(0, H.Yaw, 0), H.P)); }
	for (int32 i = 0; i < 3; ++i) if (SignalIsm[i]) { SignalIsm[i]->ClearInstances(); SignalIsm[i]->AddInstances(X[i], false, true); }
}

void AMirageCity::Tick(float Dt)
{
	Super::Tick(Dt);
	if (!bFreezeClock)
	{
		Hour = FMath::Fmod(Hour + Dt * 24.f / (DayMinutes * 60.f), 24.f);
		WeatherTimer -= Dt; if (WeatherTimer < 0) { RainTarget = RainTarget > 0 ? 0.f : FMath::FRandRange(.55f, 1.f); WeatherTimer = RainTarget > 0 ? FMath::FRandRange(90.f, 160.f) : FMath::FRandRange(260.f, 480.f); }
	}
	Rain = FMath::FInterpConstantTo(Rain, RainTarget, Dt, .06f); Wet = FMath::FInterpConstantTo(Wet, Rain > .1f ? 1.f : 0.f, Dt, Rain > .1f ? .05f : .012f);
	Flash = FMath::Max(0.f, Flash - Dt * 3.2f); LightningAge += Dt;
	if (Rain > .7f && !bFreezeClock) { FlashTimer -= Dt; if (FlashTimer < 0) { Flash = FMath::FRandRange(.5f, 1.f); FlashTimer = FMath::FRandRange(7.f, 22.f); LightningAge = 0; } }
	UpdateSky(Dt); UpdateSignals();
	LightTimer -= Dt; if (LightTimer < 0) { LightTimer = .2f; UpdateLights(); }
	if (Wheel) Wheel->AddLocalRotation(FRotator(Dt * 2.2f, 0, 0));
}

// ------------------------------------------------------------------ queries
int32 AMirageCity::NearestEdge(const FVector& Q, float& OutS, float& OutDist, bool bCityOnly) const
{
	int32 Best = -1; OutDist = MAX_flt;
	for (int32 i = 0; i < Edges.Num(); ++i)
	{
		if (bCityOnly && Edges[i].Sidewalk <= 0) continue;
		const FBox B(Edges[i].P); if (B.ComputeSquaredDistanceToPoint(FVector(Q.X, Q.Y, FMath::Clamp(Q.Z, B.Min.Z, B.Max.Z))) > FMath::Square(FMath::Min(OutDist, 1.e7f))) continue;
		float D; const float S = Edges[i].Nearest(Q, D); if (D < OutDist) { OutDist = D; OutS = S; Best = i; }
	}
	return Best;
}
int32 AMirageCity::NearestNode(const FVector& Q) const
{
	int32 B = 0; float D = MAX_flt; for (int32 i = 0; i < Nodes.Num(); ++i) { const float d = FVector::DistSquared2D(Q, Nodes[i].P); if (d < D) { D = d; B = i; } } return B;
}
int32 AMirageCity::EdgeBetween(int32 A, int32 B) const { for (int32 e : Nodes[A].Edges) if (Edges[e].A == B || Edges[e].B == B) return e; return -1; }
bool AMirageCity::FindPath(int32 From, int32 To, TArray<int32>& Out) const
{
	TArray<float> D; D.Init(MAX_flt, Nodes.Num()); TArray<int32> Pr; Pr.Init(-1, Nodes.Num()); TArray<bool> Done; Done.Init(false, Nodes.Num()); D[From] = 0;
	for (;;)
	{
		int32 U = -1; for (int32 i = 0; i < Nodes.Num(); ++i) if (!Done[i] && D[i] < MAX_flt && (U < 0 || D[i] < D[U])) U = i;
		if (U < 0) return false; if (U == To) break; Done[U] = true;
		for (int32 e : Nodes[U].Edges) { const int32 V = Edges[e].A == U ? Edges[e].B : Edges[e].A; const float C = D[U] + Edges[e].Len * 1000.f / Edges[e].SpeedLimit(); if (C < D[V]) { D[V] = C; Pr[V] = U; } }
	}
	Out.Reset(); for (int32 v = To; v >= 0; v = Pr[v]) Out.Insert(v, 0); return true;
}
bool AMirageCity::GroundAt(const FVector& Q, FVector& Out, FVector* N) const
{
	FHitResult H; FCollisionQueryParams QP(SCENE_QUERY_STAT(MirageGround), true);
	if (!GetWorld()->LineTraceSingleByObjectType(H, Q + FVector(0, 0, 400), FVector(Q.X, Q.Y, FMath::Min(Q.Z - 4000.0, -5000.0)), FCollisionObjectQueryParams(ECC_WorldStatic), QP)) return false;
	Out = H.ImpactPoint; if (N) *N = H.ImpactNormal; return true;
}
int32 AMirageCity::BreakProps(const FVector& Center, const FVector& Fwd, float HL, float HW, const FVector& Vel)
{
	int32 Hit = 0; const FIntPoint G(FMath::FloorToInt(Center.X / 1000), FMath::FloorToInt(Center.Y / 1000)); const FVector Rt(-Fwd.Y, Fwd.X, 0);
	for (int32 x = -1; x <= 1; ++x) for (int32 y = -1; y <= 1; ++y)
	{
		TArray<int32> L; BreakGrid.MultiFind(G + FIntPoint(x, y), L);
		for (int32 b : L)
		{
			FBreakable& B = Breakables[b]; if (B.bBroken) continue; const FVector D = B.P - Center; if (FMath::Abs(D.Z) > 300 || FMath::Abs(D | Fwd) > HL + 30 || FMath::Abs(D | Rt) > HW + 25) continue;
			B.bBroken = true; ++Hit; FTransform T; B.C->GetInstanceTransform(B.Index, T, true); FTransform Hid = T; Hid.SetScale3D(FVector(.001f)); Hid.SetLocation(T.GetLocation() - FVector(0, 0, 5000)); B.C->UpdateInstanceTransform(B.Index, Hid, true, true, true);
			if (B.Light >= 0) { Lamps[B.Light].bDead = true; LightTimer = 0; }
			UStaticMeshComponent* M = NewObject<UStaticMeshComponent>(this); M->SetStaticMesh(B.C->GetStaticMesh()); M->SetMobility(EComponentMobility::Movable); M->SetWorldTransform(T); M->SetCollisionEnabled(ECollisionEnabled::NoCollision); M->RegisterComponent();
			M->ComponentVelocity = Vel * FMath::FRandRange(.55f, .9f) + FVector(FMath::FRandRange(-150.f, 150.f), FMath::FRandRange(-150.f, 150.f), FMath::FRandRange(180.f, 420.f) + Vel.Size() * .12f); M->ComponentTags.Add(B.Kind); Loose.Add(M);
			if (Loose.Num() > 40) { if (Loose[0]) Loose[0]->DestroyComponent(); Loose.RemoveAt(0); }
		}
	}
	return Hit;
}
