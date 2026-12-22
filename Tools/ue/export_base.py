"""Exports the engine's human body / head and the template cars to FBX so Blender can work from them."""
import unreal, os
out = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()) + "Art/base/"
os.makedirs(out, exist_ok=True)
jobs = {
  "/MetaHumanCharacter/Body/IdentityTemplate/SKM_Body": "SKM_Body",
  "/MetaHumanCharacter/Face/SKM_Face": "SKM_Face",
  "/Game/Characters/Mannequins/Meshes/SKM_Manny_Simple": "SKM_Manny",
  "/Game/Vehicles/SportsCar/SM_SportsCar": "SM_SportsCar",
  "/Game/Vehicles/SportsCar/SM_SportsCar_Glass": "SM_SportsCar_Glass",
  "/Game/Vehicles/SportsCar/SM_SportsCar_Wheel": "SM_SportsCar_Wheel",
  "/Game/Vehicles/OffroadCar/SM_Offroad_Body": "SM_Offroad_Body",
  "/Game/Vehicles/OffroadCar/SM_Offroad_Tire": "SM_Offroad_Tire",
  "/Game/Weapons/Pistol/Meshes/SM_Pistol": "SM_Pistol",
  "/Game/Weapons/Rifle/Meshes/SM_Rifle": "SM_Rifle",
}
for path, name in jobs.items():
    a = unreal.load_asset(path)
    if not a:
        unreal.log_warning("MIRAGE missing " + path); continue
    t = unreal.AssetExportTask()
    t.object = a; t.filename = out + name + ".fbx"; t.automated = True; t.prompt = False; t.replace_identical = True
    o = unreal.FbxExportOption(); o.ascii = False; o.level_of_detail = False; o.collision = False; o.vertex_color = True
    t.options = o
    ok = unreal.Exporter.run_asset_export_task(t)
    info = ""
    if isinstance(a, unreal.SkeletalMesh):
        info = "mats=%s skel=%s" % ([str(m.material_slot_name) for m in a.materials], a.skeleton.get_path_name())
    else:
        b = a.get_bounding_box(); info = "bounds %s %s mats=%s" % (b.min, b.max, [str(m.material_slot_name) for m in a.static_materials])
    unreal.log("MIRAGE export %s %s %s" % (name, ok, info))
