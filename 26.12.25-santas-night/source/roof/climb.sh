#!/bin/sh
# the 30 frames from the roof to orbit. ./climb.sh draft | full
cd "$(dirname "$0")"
if [ "$1" = full ]; then F="--samples 96 --out out/climb"; D=out/climb; R=0:30; else F="--gpu --samples 8 --out out/climb_draft"; D=out/climb_draft; R=${2:-0:30}; fi
mkdir -p $D
/opt/homebrew/bin/blender -b --factory-startup -P scene.py -- --climb $R $F > $D.log 2>&1
grep -E "Error|Traceback" $D.log
ffmpeg -nostdin -loglevel error -y -pattern_type glob -i "$D/c_*.png" -vf "scale=384:-1,tile=5x6" -frames:v 1 $D-sheet.png
