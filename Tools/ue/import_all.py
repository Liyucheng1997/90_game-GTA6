"""Imports textures and .mbin meshes that are newer than their assets. MIRAGE_ONLY=folder limits the folders."""
import unreal, os
P = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())
ART = P + "Art/"
only = os.environ.get("MIRAGE_ONLY", "")
force = os.environ.get("MIRAGE_FORCE", "")
AT = unreal.AssetToolsHelpers.get_asset_tools(); EAL = unreal.EditorAssetLibrary


def newer(src, pkg):
    f = P + "Content/" + pkg[len("/Game/"):] + ".uasset"
    return force or not os.path.exists(f) or os.path.getmtime(f) < os.path.getmtime(src)


def textures():
    d = ART + "tex/"
    for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        n, x = os.path.splitext(f)
        if x.lower() not in (".png", ".tga", ".jpg", ".exr"): continue
        pkg = "/Game/Mirage/Textures/" + n
        if not newer(d + f, pkg): continue
        kind = 1 if n.endswith("_N") else 2 if n.endswith("_M") else 3 if n.endswith("_Depth") else 4 if n.startswith(("T_Map", "UI_")) else 0
        a = unreal.MirageImport.import_texture(d + f, pkg, kind, n.startswith(("T_Map", "UI_")) or n.endswith("_Depth"))
        unreal.log("MIRAGE tex %s %s" % (n, "ok" if a else "FAILED"))


def sounds():
    d = ART + "wav/"
    for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        n, x = os.path.splitext(f); pkg = "/Game/Mirage/Audio/" + n
        if x != ".wav" or not newer(d + f, pkg): continue
        a = unreal.MirageImport.import_wav(d + f, pkg, "_Loop" in n or n in ("RadioA", "RadioB", "RadioC"), n in ("RadioA", "RadioB", "RadioC")); unreal.log("MIRAGE wav %s %s" % (n, "ok" if a else "FAILED"))


def meshes():
    root = ART + "mesh/"
    for folder in sorted(os.listdir(root)):
        if only and folder not in only.split(","): continue
        for f in sorted(os.listdir(root + folder)):
            if not f.endswith(".mbin"): continue
            n = f[:-5]; pkg = "/Game/Mirage/Meshes/%s/%s" % (folder, n)
            if not newer(root + folder + "/" + f, pkg): continue
            nan = True; col = 1; df = 1.0
            if folder == "world": df = 1.0
            if n.startswith(("SM_Leaf", "SM_GrassTuft", "SM_Shrub", "SM_FX", "SM_Ocean")): col = 0
            if n.startswith(("SM_Sign", "SM_BridgeLamp", "SM_WheelRotor")): col = 0
            if n.startswith(("SM_Tree", "SM_Palm")): col = 3
            if folder == "fx": nan = False; col = 0
            if n.startswith("SM_Heli"): col = 0
            if folder == "cars": nan = "Glass" not in n; col = 0
            if n.startswith("SM_Ocean"): nan = False
            m = unreal.MirageImport.import_mbin(root + folder + "/" + f, pkg, nan, col, df, "/Game/Mirage/Materials")
            unreal.log("MIRAGE mesh %s %s" % (n, "ok" if m else "FAILED"))


textures()
sounds()
if not os.environ.get("MIRAGE_TEXONLY"): meshes()
unreal.log("MIRAGE import done")
