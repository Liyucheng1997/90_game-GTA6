#!/bin/bash
# One-time preparation: copies Epic template content from the local engine, generates every asset, imports it.
set -e
cd "$(dirname "$0")/.."; . Tools/env.sh; PY=${PY:-/c/Python314/python}
SC=${STARTER_CONTENT:-"/d/UE4/UE4 Projects/Demo_01/Content/StarterContent"}      # any project created with "Starter Content"
R=$UE/Templates/TemplateResources
mkdir -p Content/{Characters,Vehicles,Weapons,StarterContent} Saved
cp -r "$R/High/Characters/Content/"* Content/Characters/; cp -r "$R/Standard/Vehicles/Content/"* Content/Vehicles/; cp -r "$R/Standard/Weapons/Content/"* Content/Weapons/
cp -r "$SC/Textures" Content/StarterContent/
ue_build
UE_MH() { "$UE/Engine/Binaries/Win64/UnrealEditor-Cmd.exe" "$PROJ" -run=pythonscript -script="$PROJ_DIR/Tools/ue/$1" -EnablePlugins=MetaHumanCharacter -unattended -nosplash -stdout -AllowCommandletRendering; }
UE_MH export_base.py > Saved/export.log 2>&1
"$BLENDER" -b --factory-startup -P Tools/blender/dump_human.py
$PY Tools/world/gen_world.py; $PY Tools/world/gen_buildings.py; $PY Tools/world/gen_props.py; $PY Tools/world/gen_cars.py; $PY Tools/world/gen_fx.py; $PY Tools/world/gen_sea.py; $PY Tools/world/gen_humans.py; $PY Tools/audio/gen_audio.py
MIRAGE_TEXONLY=1 ue_py "$PROJ_DIR/Tools/ue/import_all.py" > Saved/tex.log 2>&1
ue_py "$PROJ_DIR/Tools/ue/make_materials.py" > Saved/mat.log 2>&1
ue_py "$PROJ_DIR/Tools/ue/import_all.py" > Saved/imp.log 2>&1
UE_MH import_humans.py > Saved/hum.log 2>&1
ue_py "$PROJ_DIR/Tools/ue/make_map.py" > Saved/map.log 2>&1
echo "Ready. Tools/package.sh builds the game."
