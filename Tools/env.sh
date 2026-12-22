# Shared settings for the build scripts. Source this from Git Bash.
export UE="/f/UE5/UE_5.7"
export PROJ_DIR="F:/UEProjects/MirageHarbor"          # ASCII junction to this repository
export PROJ="$PROJ_DIR/MirageHarbor.uproject"
export UE_LocalDataCachePath="F:/DevCache/UnrealDDC"
export BLENDER="/d/Blender/blender.exe"
ue_build() { "$UE/Engine/Build/BatchFiles/Build.bat" ${1:-MirageEditor} Win64 ${2:-Development} -Project="$PROJ" -WaitMutex -NoHotReloadFromIDE; }
ue_py()    { "$UE/Engine/Binaries/Win64/UnrealEditor-Cmd.exe" "$PROJ" -run=pythonscript -script="$1" -unattended -nosplash -stdout -FullStdOutLogOutput -AllowCommandletRendering; }
ue_game()  { "$UE/Engine/Binaries/Win64/UnrealEditor.exe" "$PROJ" -game -windowed -ResX=${RX:-1920} -ResY=${RY:-1080} -ForceRes -unattended -nosplash -NoSound -RenderOffscreen -forcelogflush "$@"; }
