#!/bin/bash
# Builds the playable Windows release into Release/
cd "$(dirname "$0")/.."; . Tools/env.sh
"$UE/Engine/Build/BatchFiles/RunUAT.bat" BuildCookRun -project="$PROJ" -noP4 -platform=Win64 -clientconfig=Shipping -build -cook -stage -pak -iostore -compressed -prereqs -archive -archivedirectory="$PROJ_DIR/Release" -utf8output -nodebuginfo > Saved/package.log 2>&1
grep -E "BUILD SUCCESSFUL|BUILD FAILED|Error:|error C|ERROR:" Saved/package.log | sort -u | head -20; du -sh Release/Windows 2>/dev/null
