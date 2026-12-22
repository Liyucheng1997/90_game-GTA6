#pragma once
#include "CoreMinimal.h"
#include "Kismet/BlueprintFunctionLibrary.h"
#include "MirageImport.generated.h"

/** Editor-only helpers used by the Python asset scripts. */
UCLASS()
class UMirageImport : public UBlueprintFunctionLibrary
{
	GENERATED_BODY()
public:
	/** Builds a static mesh from a .mbin file. Collision: 0 none, 1 use the triangles, 2 one box. */
	UFUNCTION(BlueprintCallable, Category = "Mirage")
	static class UStaticMesh* ImportMbin(const FString& File, const FString& PackagePath, bool bNanite, int32 Collision, float DistanceFieldScale, const FString& MaterialFolder);

	/** Connects a node to the two shading-model specific pins (clear coat, etc.) that Python cannot name. */
	UFUNCTION(BlueprintCallable, Category = "Mirage")
	static bool ConnectCustomData(class UMaterial* Material, class UMaterialExpression* From, const FString& OutputName, int32 Index);

	/** Kind: 0 color, 1 normal map, 2 linear masks, 3 linear grayscale, 4 user interface. */
	UFUNCTION(BlueprintCallable, Category = "Mirage")
	static class UTexture2D* ImportTexture(const FString& File, const FString& PackagePath, int32 Kind, bool bClamp);

	/** Mono or stereo 16-bit wav. */
	UFUNCTION(BlueprintCallable, Category = "Mirage")
	static class USoundWave* ImportWav(const FString& File, const FString& PackagePath, bool bLoop, bool bStream);

	/** Builds a skinned mesh from a .mbsk file on the template mesh's skeleton, with joint positions taken from the source body. */
	UFUNCTION(BlueprintCallable, Category = "Mirage")
	static class USkeletalMesh* ImportMbsk(const FString& File, const FString& PackagePath, class USkeletalMesh* Template, class USkeletalMesh* JointSource, float JointScale, float JointLift, const FString& MaterialFolder);
};
