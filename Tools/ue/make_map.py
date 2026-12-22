import unreal
p = "/Game/Mirage/Maps/Harbor"
if not unreal.EditorAssetLibrary.does_asset_exist(p):
    s = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem); print("MIRAGE map", s.new_level(p)); s.save_current_level()
