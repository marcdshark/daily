#!/bin/sh
# departure layers: bare tiles, no sleigh, amber town. ./go.sh draft | full
cd "$(dirname "$0")"
if [ "$1" = full ]; then F="--samples 192 --out out/go"; D=out/go; else F="--gpu --samples 24 --out out/go_draft"; D=out/go_draft; fi
mkdir -p $D
/opt/homebrew/bin/blender -b --factory-startup -P scene.py -- --go --layers ground,far,town_far,town_near,roof,fore $F > $D.log 2>&1
grep -E "Error|Traceback" $D.log
cp out/layers/sky.png $D/
cd $D && ffmpeg -nostdin -loglevel error -y -i sky.png -i ground.png -i far.png -i town_far.png -i town_near.png -i roof.png -i fore.png -filter_complex "[0][1]overlay[a];[a][2]overlay[b];[b][3]overlay[c];[c][4]overlay[d];[d][5]overlay[e];[e][6]overlay,crop=1920:1080:192:108" -frames:v 1 ../go_preview.png
