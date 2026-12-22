#!/bin/bash
# Tools/test.sh walk|drive|story|menu [extra args]: scripted run, prints the log lines and leaves pictures in Saved/Shots
cd "$(dirname "$0")/.."; . Tools/env.sh; V=$1; shift; rm -f Saved/Shots/t_${V}_*
timeout ${TMAX:-300} bash -c ". Tools/env.sh; ue_game -MirageTest=$V $*" > Saved/game.log 2>&1
L=Saved/Logs/MirageHarbor.log; grep -E "MIRAGE (test|clip|look|no|mesh)" $L | sed -E 's/^\[[^]]*\]\[ *[0-9]+\]LogTemp: //' | cut -c1-260; grep -A3 "Failed to compile" $L | cut -c1-240 | sort -u | head -12; grep -E "Fatal|Assertion|Unhandled|\[Callstack\]|Script Stack" $L | cut -c1-240 | head -24
