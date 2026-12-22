using UnrealBuildTool;
public class MirageEditorTarget : TargetRules
{
	public MirageEditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.AddRange(new string[] { "Mirage", "MirageEd" });
	}
}
