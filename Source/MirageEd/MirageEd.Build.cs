using UnrealBuildTool;
public class MirageEd : ModuleRules
{
	public MirageEd(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "UnrealEd", "AssetRegistry",
			"MeshDescription", "StaticMeshDescription", "SkeletalMeshDescription", "PhysicsCore", "RenderCore", "RHI", "ImageCore" });
	}
}
