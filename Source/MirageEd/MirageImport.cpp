#include "MirageImport.h"
#include "Misc/FileHelper.h"
#include "Misc/PackageName.h"
#include "UObject/SavePackage.h"
#include "UObject/Package.h"
#include "Engine/StaticMesh.h"
#include "StaticMeshAttributes.h"
#include "MeshDescription.h"
#include "PhysicsEngine/BodySetup.h"
#include "AssetRegistry/AssetRegistryModule.h"
#include "Materials/MaterialInterface.h"
#include "Materials/Material.h"
#include "ImageUtils.h"
#include "Engine/SkeletalMesh.h"
#include "SkeletalMeshAttributes.h"
#include "Rendering/SkeletalMeshModel.h"
#include "Animation/Skeleton.h"
#include "ReferenceSkeleton.h"
#include "PhysicsEngine/PhysicsAsset.h"
#include "Engine/Texture2D.h"
#include "Sound/SoundWave.h"
#include "Audio.h"
#include "Materials/MaterialExpression.h"

UStaticMesh* UMirageImport::ImportMbin(const FString& File, const FString& PackagePath, bool bNanite, int32 Collision, float DistanceFieldScale, const FString& MaterialFolder)
{
	TArray<uint8> D;
	if (!FFileHelper::LoadFileToArray(D, *File)) { UE_LOG(LogTemp, Error, TEXT("MIRAGE cannot read %s"), *File); return nullptr; }
	const uint8* P = D.GetData() + 4;
	auto I32 = [&P]() { int32 V; FMemory::Memcpy(&V, P, 4); P += 4; return V; };
	const int32 NV = I32(), NT = I32(), NS = I32();
	TArray<FString> Slots;
	for (int32 i = 0; i < NS; ++i) { const int32 L = I32(); Slots.Add(FString(L, (const ANSICHAR*)P)); P += L; }
	TArray<FVector3f> Pos, Nor; TArray<FVector2f> UV; TArray<FColor> Col; TArray<int32> Tri, Mat;
	Pos.SetNumUninitialized(NV); FMemory::Memcpy(Pos.GetData(), P, NV * 12); P += NV * 12;
	Nor.SetNumUninitialized(NV); FMemory::Memcpy(Nor.GetData(), P, NV * 12); P += NV * 12;
	UV.SetNumUninitialized(NV); FMemory::Memcpy(UV.GetData(), P, NV * 8); P += NV * 8;
	Col.SetNumUninitialized(NV);
	for (int32 i = 0; i < NV; ++i, P += 4) Col[i] = FColor(P[0], P[1], P[2], P[3]);
	Tri.SetNumUninitialized(NT * 3); FMemory::Memcpy(Tri.GetData(), P, NT * 12); P += NT * 12;
	Mat.SetNumUninitialized(NT); FMemory::Memcpy(Mat.GetData(), P, NT * 4);

	UPackage* Pkg = CreatePackage(*PackagePath); Pkg->FullyLoad();
	const FString Name = FPackageName::GetShortName(PackagePath);
	UStaticMesh* M = FindObject<UStaticMesh>(Pkg, *Name);
	const bool bNew = M == nullptr;
	if (bNew) M = NewObject<UStaticMesh>(Pkg, *Name, RF_Public | RF_Standalone);
	M->PreEditChange(nullptr);

	FMeshDescription MD; FStaticMeshAttributes A(MD); A.Register();
	A.GetVertexInstanceUVs().SetNumChannels(1);
	MD.ReserveNewVertices(NV); MD.ReserveNewVertexInstances(NT * 3); MD.ReserveNewTriangles(NT);
	// weld identical positions so that Nanite can simplify across seams
	TMap<FIntVector, FVertexID> Weld; Weld.Reserve(NV); TArray<FVertexID> VId; VId.SetNum(NV);
	auto VP = A.GetVertexPositions();
	for (int32 i = 0; i < NV; ++i)
	{
		const FIntVector K(FMath::RoundToInt(Pos[i].X * 50.f), FMath::RoundToInt(Pos[i].Y * 50.f), FMath::RoundToInt(Pos[i].Z * 50.f));
		if (FVertexID* F = Weld.Find(K)) VId[i] = *F;
		else { const FVertexID V = MD.CreateVertex(); VP[V] = Pos[i]; Weld.Add(K, V); VId[i] = V; }
	}
	TArray<FPolygonGroupID> Groups; auto GN = A.GetPolygonGroupMaterialSlotNames();
	TArray<FStaticMaterial> Mats;
	for (const FString& S : Slots)
	{
		const FPolygonGroupID G = MD.CreatePolygonGroup(); GN[G] = FName(*S); Groups.Add(G);
		UMaterialInterface* MI = LoadObject<UMaterialInterface>(nullptr, *FString::Printf(TEXT("%s/MI_%s.MI_%s"), *MaterialFolder, *S, *S), nullptr, LOAD_NoWarn | LOAD_Quiet);
		if (!MI) UE_LOG(LogTemp, Warning, TEXT("MIRAGE no material MI_%s for %s"), *S, *Name);
		Mats.Add(FStaticMaterial(MI, FName(*S), FName(*S)));
	}
	auto InN = A.GetVertexInstanceNormals(); auto InU = A.GetVertexInstanceUVs(); auto InC = A.GetVertexInstanceColors();
	for (int32 t = 0; t < NT; ++t)
	{
		const int32 a = Tri[t * 3], b = Tri[t * 3 + 1], c = Tri[t * 3 + 2];
		if (VId[a] == VId[b] || VId[b] == VId[c] || VId[a] == VId[c]) continue;
		FVertexInstanceID W[3]; const int32 Ix[3] = { a, b, c };
		for (int32 k = 0; k < 3; ++k)
		{
			W[k] = MD.CreateVertexInstance(VId[Ix[k]]); InN[W[k]] = Nor[Ix[k]]; InU.Set(W[k], 0, UV[Ix[k]]);
			const FColor& C = Col[Ix[k]]; const FLinearColor Lc(C); InC[W[k]] = FVector4f(Lc.R, Lc.G, Lc.B, C.A / 255.f);   // the mesh builder encodes sRGB once more, so hand it decoded values
		}
		MD.CreateTriangle(Groups[Mat[t]], { W[0], W[1], W[2] });
	}
	M->SetStaticMaterials(Mats);
	M->SetNumSourceModels(0);
	FStaticMeshSourceModel& SM = M->AddSourceModel();
	SM.BuildSettings.bRecomputeNormals = false; SM.BuildSettings.bRecomputeTangents = true; SM.BuildSettings.bGenerateLightmapUVs = false;
	SM.BuildSettings.bRemoveDegenerates = true; SM.BuildSettings.bUseFullPrecisionUVs = true; SM.BuildSettings.DistanceFieldResolutionScale = DistanceFieldScale;
	M->CreateMeshDescription(0, MoveTemp(MD)); M->CommitMeshDescription(0);
	FMeshNaniteSettings N = M->GetNaniteSettings(); N.bEnabled = bNanite; N.FallbackPercentTriangles = bNanite ? 0.35f : 1.f; N.FallbackTarget = ENaniteFallbackTarget::PercentTriangles; for (const FString& S : Slots) if (S == TEXT("Leaf") || S == TEXT("LeafDark") || S == TEXT("Palm") || S == TEXT("Grass")) N.ShapePreservation = ENaniteShapePreservation::PreserveArea; M->SetNaniteSettings(N);
	M->SetLightingGuid();
	M->CreateBodySetup(); UBodySetup* BS = M->GetBodySetup(); BS->RemoveSimpleCollision();
	BS->CollisionTraceFlag = Collision == 1 ? CTF_UseComplexAsSimple : CTF_UseDefault;
	if (Collision == 2)
	{
		FBox3f B(ForceInit); for (const FVector3f& V : Pos) B += V;
		FKBoxElem E; E.Center = FVector(B.GetCenter()); const FVector S(B.GetSize()); E.X = S.X; E.Y = S.Y; E.Z = S.Z; BS->AggGeom.BoxElems.Add(E);
	}
	if (Collision == 3) { FKSphylElem E; E.Center = FVector(0, 0, 200); E.Radius = 26; E.Length = 350; BS->AggGeom.SphylElems.Add(E); }
	if (Collision == 0) BS->DefaultInstance.SetCollisionProfileName(TEXT("NoCollision")); else BS->DefaultInstance.SetCollisionProfileName(TEXT("BlockAll"));
	BS->InvalidatePhysicsData();
	M->Build(true); M->PostEditChange(); M->MarkPackageDirty();
	if (bNew) FAssetRegistryModule::AssetCreated(M);
	FSavePackageArgs SA; SA.TopLevelFlags = RF_Public | RF_Standalone;
	UPackage::SavePackage(Pkg, M, *FPackageName::LongPackageNameToFilename(PackagePath, FPackageName::GetAssetPackageExtension()), SA);
	return M;
}

bool UMirageImport::ConnectCustomData(UMaterial* Material, UMaterialExpression* From, const FString& OutputName, int32 Index)
{
	FExpressionInput* I = Material ? Material->GetExpressionInputForProperty(Index == 0 ? MP_CustomData0 : MP_CustomData1) : nullptr;
	if (!I || !From) return false;
	int32 Out = 0; TArray<FExpressionOutput>& O = From->GetOutputs();
	for (int32 i = 0; i < O.Num(); ++i) if (O[i].OutputName.ToString() == OutputName) Out = i;
	I->Connect(Out, From); return true;
}

static void SaveIt(UPackage* Pkg, UObject* O, const FString& Path, bool bNew)
{
	O->MarkPackageDirty(); if (bNew) FAssetRegistryModule::AssetCreated(O);
	FSavePackageArgs SA; SA.TopLevelFlags = RF_Public | RF_Standalone;
	UPackage::SavePackage(Pkg, O, *FPackageName::LongPackageNameToFilename(Path, FPackageName::GetAssetPackageExtension()), SA);
}

UTexture2D* UMirageImport::ImportTexture(const FString& File, const FString& PackagePath, int32 Kind, bool bClamp)
{
	FImage Img; if (!FImageUtils::LoadImage(*File, Img)) { UE_LOG(LogTemp, Error, TEXT("MIRAGE cannot read %s"), *File); return nullptr; }
	Img.ChangeFormat(Kind == 3 ? ERawImageFormat::G8 : ERawImageFormat::BGRA8, (Kind == 0 || Kind == 4) ? EGammaSpace::sRGB : EGammaSpace::Linear);
	UPackage* Pkg = CreatePackage(*PackagePath); Pkg->FullyLoad(); const FString Name = FPackageName::GetShortName(PackagePath);
	UTexture2D* T = FindObject<UTexture2D>(Pkg, *Name); const bool bNew = !T;
	if (bNew) T = NewObject<UTexture2D>(Pkg, *Name, RF_Public | RF_Standalone);
	T->PreEditChange(nullptr);
	T->Source.Init(Img.SizeX, Img.SizeY, 1, 1, Kind == 3 ? TSF_G8 : TSF_BGRA8, Img.RawData.GetData());
	T->SRGB = Kind == 0 || Kind == 4;
	T->CompressionSettings = Kind == 1 ? TC_Normalmap : Kind == 2 ? TC_Masks : Kind == 3 ? TC_Grayscale : Kind == 4 ? TC_BC7 : TC_Default;
	T->LODGroup = Kind == 4 ? TEXTUREGROUP_UI : Kind == 1 ? TEXTUREGROUP_WorldNormalMap : TEXTUREGROUP_World;
	if (Kind == 4) T->NeverStream = true;
	if (Kind == 4) T->MipGenSettings = TMGS_NoMipmaps;
	T->AddressX = T->AddressY = bClamp ? TA_Clamp : TA_Wrap;
	T->PostEditChange(); SaveIt(Pkg, T, PackagePath, bNew); return T;
}

USoundWave* UMirageImport::ImportWav(const FString& File, const FString& PackagePath, bool bLoop, bool bStream)
{
	TArray<uint8> D; if (!FFileHelper::LoadFileToArray(D, *File)) return nullptr;
	FWaveModInfo W; if (!W.ReadWaveInfo(D.GetData(), D.Num())) return nullptr;
	UPackage* Pkg = CreatePackage(*PackagePath); Pkg->FullyLoad(); const FString Name = FPackageName::GetShortName(PackagePath);
	USoundWave* S = FindObject<USoundWave>(Pkg, *Name); const bool bNew = !S;
	if (bNew) S = NewObject<USoundWave>(Pkg, *Name, RF_Public | RF_Standalone);
	S->PreEditChange(nullptr);
	S->RawData.UpdatePayload(FSharedBuffer::Clone(D.GetData(), D.Num()));
	const int32 Ch = *W.pChannels, Rate = *W.pSamplesPerSec;
	S->NumChannels = Ch; S->SetSampleRate(Rate); S->SetImportedSampleRate(Rate); S->TotalSamples = W.SampleDataSize / (2 * Ch); S->Duration = float(S->TotalSamples) / Rate;
	S->bLooping = bLoop; S->LoadingBehavior = bStream ? ESoundWaveLoadingBehavior::LoadOnDemand : ESoundWaveLoadingBehavior::RetainOnLoad;
	S->InvalidateCompressedData(true); S->PostEditChange(); SaveIt(Pkg, S, PackagePath, bNew); return S;
}

USkeletalMesh* UMirageImport::ImportMbsk(const FString& File, const FString& PackagePath, USkeletalMesh* Template, USkeletalMesh* Joints, float JS, float JL, const FString& MatFolder)
{
	TArray<uint8> D; if (!Template || !Joints || !FFileHelper::LoadFileToArray(D, *File)) return nullptr;
	const uint8* P = D.GetData() + 4; auto I32 = [&P]() { int32 V; FMemory::Memcpy(&V, P, 4); P += 4; return V; };
	const int32 NV = I32(), NT = I32(), NS = I32(), NB = I32(); auto Str = [&]() { const int32 L = I32(); FString S(L, (const ANSICHAR*)P); P += L; return S; };
	TArray<FString> Slots, Bones; for (int32 i = 0; i < NS; ++i) Slots.Add(Str()); for (int32 i = 0; i < NB; ++i) Bones.Add(Str());
	auto Arr = [&P](auto& A, int32 N) { A.SetNumUninitialized(N); FMemory::Memcpy(A.GetData(), P, N * A.GetTypeSize()); P += N * A.GetTypeSize(); };
	TArray<FVector3f> Pos, Nor; TArray<FVector2f> UV; TArray<uint8> Col; TArray<int32> Tri, Mat, BI; TArray<float> BW;
	Arr(Pos, NV); Arr(Nor, NV); Arr(UV, NV); Arr(Col, NV * 4); Arr(Tri, NT * 3); Arr(Mat, NT); Arr(BI, NV * 4); Arr(BW, NV * 4);

	UPackage* Pkg = CreatePackage(*PackagePath); Pkg->FullyLoad(); const FString Name = FPackageName::GetShortName(PackagePath);
	if (UObject* Old = FindObject<UObject>(Pkg, *Name)) { Old->ClearFlags(RF_Public | RF_Standalone); Old->Rename(nullptr, GetTransientPackage(), REN_DontCreateRedirectors | REN_NonTransactional); }
	USkeletalMesh* M = DuplicateObject<USkeletalMesh>(Template, Pkg, FName(*Name)); M->SetFlags(RF_Public | RF_Standalone); M->ClearFlags(RF_Transient);
	{ FScopedSkeletalMeshPostEditChange Scope(M);
	// joints: rotations and positions of the source body, scaled to the new height
	const FReferenceSkeleton& SR = Joints->GetRefSkeleton(); TArray<FTransform> SC; SC.SetNum(SR.GetRawBoneNum());
	for (int32 i = 0; i < SC.Num(); ++i) { const int32 Q = SR.GetRawParentIndex(i); SC[i] = Q >= 0 ? SR.GetRawRefBonePose()[i] * SC[Q] : SR.GetRawRefBonePose()[i]; }
	{
		FReferenceSkeletonModifier Mod(M->GetRefSkeleton(), M->GetSkeleton()); const FReferenceSkeleton& R = M->GetRefSkeleton(); TArray<FTransform> C; C.SetNum(R.GetRawBoneNum()); const TArray<FTransform> Orig = R.GetRawRefBonePose();
		for (int32 i = 0; i < C.Num(); ++i)
		{
			const int32 Q = R.GetRawParentIndex(i); FName Src = R.GetBoneName(i); const FString N = Src.ToString();
			if (N == TEXT("ik_foot_l")) Src = "foot_l"; if (N == TEXT("ik_foot_r")) Src = "foot_r"; if (N == TEXT("ik_hand_l")) Src = "hand_l"; if (N == TEXT("ik_hand_r") || N == TEXT("ik_hand_gun")) Src = "hand_r";
			const int32 S = i == 0 ? INDEX_NONE : SR.FindRawBoneIndex(Src);
			if (S != INDEX_NONE) { C[i] = SC[S]; C[i].SetScale3D(FVector::OneVector); C[i].SetLocation(FVector(SC[S].GetLocation().X * JS, SC[S].GetLocation().Y * JS, SC[S].GetLocation().Z * JS + JL)); }
			else C[i] = Q >= 0 ? Orig[i] * C[Q] : Orig[i];
			Mod.UpdateRefPoseTransform(i, Q >= 0 ? C[i].GetRelativeTransform(C[Q]) : C[i]);
		}
	}
	M->GetRefBasesInvMatrix().Empty(); M->CalculateInvRefMatrices();
	TArray<FSkeletalMaterial> Mats;
	for (const FString& S : Slots) { UMaterialInterface* MI = LoadObject<UMaterialInterface>(nullptr, *FString::Printf(TEXT("%s/MI_%s.MI_%s"), *MatFolder, *S, *S), nullptr, LOAD_NoWarn | LOAD_Quiet); Mats.Add(FSkeletalMaterial(MI, FName(*S), FName(*S))); }
	M->SetMaterials(Mats);
	while (M->GetLODNum() > 1) M->RemoveLODInfo(M->GetLODNum() - 1);
	if (M->GetImportedModel()) while (M->GetImportedModel()->LODModels.Num() > 1) M->GetImportedModel()->LODModels.RemoveAt(M->GetImportedModel()->LODModels.Num() - 1);

	FMeshDescription MD; FSkeletalMeshAttributes A(MD); A.Register(); A.GetVertexInstanceUVs().SetNumChannels(1);
	const FReferenceSkeleton& R = M->GetRefSkeleton();
	{ A.ReserveNewBones(R.GetRawBoneNum()); for (int32 i = 0; i < R.GetRawBoneNum(); ++i) { const FBoneID B = A.CreateBone(); A.GetBoneNames().Set(B, R.GetBoneName(i)); A.GetBoneParentIndices().Set(B, R.GetRawParentIndex(i)); A.GetBonePoses().Set(B, R.GetRawRefBonePose()[i]); } }
	TArray<int32> Map; for (const FString& B : Bones) Map.Add(FMath::Max(0, R.FindRawBoneIndex(FName(*B))));
	MD.ReserveNewVertices(NV); MD.ReserveNewVertexInstances(NT * 3); MD.ReserveNewTriangles(NT);
	auto VP = A.GetVertexPositions(); FSkinWeightsVertexAttributesRef SW = A.GetVertexSkinWeights();
	for (int32 i = 0; i < NV; ++i)
	{
		const FVertexID V = MD.CreateVertex(); VP[V] = Pos[i]; TArray<UE::AnimationCore::FBoneWeight> W;
		for (int32 k = 0; k < 4; ++k) if (BW[i * 4 + k] > .002f) W.Add(UE::AnimationCore::FBoneWeight(Map[BI[i * 4 + k]], BW[i * 4 + k]));
		SW.Set(V, UE::AnimationCore::FBoneWeights::Create(W));
	}
	TArray<FPolygonGroupID> G; for (const FString& S : Slots) { const FPolygonGroupID g = MD.CreatePolygonGroup(); A.GetPolygonGroupMaterialSlotNames()[g] = FName(*S); G.Add(g); }
	auto InN = A.GetVertexInstanceNormals(); auto InU = A.GetVertexInstanceUVs(); auto InC = A.GetVertexInstanceColors();
	for (int32 t = 0; t < NT; ++t)
	{
		FVertexInstanceID W[3]; if (Tri[t * 3] == Tri[t * 3 + 1] || Tri[t * 3 + 1] == Tri[t * 3 + 2] || Tri[t * 3] == Tri[t * 3 + 2]) continue;
		for (int32 k = 0; k < 3; ++k) { const int32 v = Tri[t * 3 + k]; W[k] = MD.CreateVertexInstance(FVertexID(v)); InN[W[k]] = Nor[v]; InU.Set(W[k], 0, UV[v]); const FLinearColor Lc(FColor(Col[v * 4], Col[v * 4 + 1], Col[v * 4 + 2])); InC[W[k]] = FVector4f(Lc.R, Lc.G, Lc.B, 1.f); }
		MD.CreateTriangle(G[Mat[t]], { W[0], W[1], W[2] });
	}
	if (FSkeletalMeshLODInfo* L = M->GetLODInfo(0)) { L->BuildSettings.bRecomputeNormals = false; L->BuildSettings.bRecomputeTangents = true; L->BuildSettings.bUseFullPrecisionUVs = true; L->ReductionSettings.NumOfTrianglesPercentage = 1.f; L->LODMaterialMap.Empty(); L->bHasBeenSimplified = false; }
	M->SetHasVertexColors(true); M->SetVertexColorGuid(FGuid::NewGuid());
	M->CreateMeshDescription(0, MoveTemp(MD)); M->CommitMeshDescription(0);
	M->NaniteSettings.bEnabled = false;
	FBox3f Bx(ForceInit); for (const FVector3f& V : Pos) Bx += V; M->SetImportedBounds(FBoxSphereBounds(FBox(Bx).ExpandBy(20)));
	}
	M->MarkPackageDirty(); FAssetRegistryModule::AssetCreated(M); SaveIt(Pkg, M, PackagePath, false); return M;
}
