#!/bin/bash
# Tools/shots.sh bay,night [extra args]: renders the fixed cameras to Saved/Shots
cd "$(dirname "$0")/.."; . Tools/env.sh; V=$1; shift
timeout 1500 bash -c ". Tools/env.sh; ue_game -MirageShots=$V $*" > Saved/game.log 2>&1
L=Saved/Logs/MirageHarbor.log; grep -E "MIRAGE (shot|test|city)" $L | sed -E 's/^\[[^]]*\]\[ *[0-9]+\]LogTemp: //' ; grep -A3 "Failed to compile" $L | grep -v LogStatic | cut -c1-260 | sort -u | head -12; grep -E "Fatal|Assertion|Unhandled" $L | head -4
