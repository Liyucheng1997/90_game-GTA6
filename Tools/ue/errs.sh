#!/bin/bash
# condensed, de-duplicated errors from an Unreal log
grep -v -E "LogInit: Display|GetLastError" "$1" | grep -E "Python: .*MIRAGE|MIRAGE|LogPython: Error|Assertion|LogMaterial: (Warning|Error)|\(Node|\[SM6\]|error X|\.usf\(|\.ush\(|err0r|^\s+\(|Fatal" | sed -E 's/^\[[0-9.:-]+\]\[ *[0-9]+\]//' | grep -v "autogen" | cut -c1-${3:-260} | sort | uniq -c | sort -rn | head -${2:-40}
