"""Needs -EnablePlugins=MetaHumanCharacter so that the joint source can be read."""
import unreal, os
P = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()); D = P + "Art/human/"
T = unreal.load_asset("/Game/Characters/Mannequins/Meshes/SKM_Quinn_Simple"); J = unreal.load_asset("/MetaHumanCharacter/Body/IdentityTemplate/SKM_Body")
only = os.environ.get("MIRAGE_ONLY", "")
for f in sorted(os.listdir(D)):
    if f.endswith(".mbsk") and (not only or f[:-5] in only.split(",")):
        m = unreal.MirageImport.import_mbsk(D + f, "/Game/Mirage/Characters/SKM_" + f[:-5], T, J, 1 / .8461224, (-.10313 / .8461224 + .1219) * 100, "/Game/Mirage/Materials"); unreal.log("MIRAGE human %s %s" % (f, "ok" if m else "FAILED"))
