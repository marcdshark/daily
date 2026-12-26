#!/bin/bash
# The final cut, after run.sh and render.sh: frames 489-510 rendered again (set_cut.py: the rim lamps skip the falling
# box, whose lid they turned near-white), the sound (sound.py), the export to tangled-lights.mp4.
set -e
cd "$(dirname "$0")"; B=$PWD
BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
PY="${PY:-$(ls /Applications/Blender.app/Contents/Resources/*/python/bin/python3.13)}"   # any python with numpy
"$BLENDER" -b --python set_cut.py -- --video --pull "$B/pull.bin" --frames $(seq -s, 489 510 | sed 's/,$//') --out "$B/cut/raw" --scale 100 --samples 48
bash post.sh cut/raw cut/post 489
mkdir -p cut/all
for i in $(seq 0 987); do f=$(printf f%04d.png $i); [ -f cut/post/$f ] && ln -sf $B/cut/post/$f cut/all/$f || ln -sf $B/final/post/$f cut/all/$f; done
"$PY" sound.py cut/raw.wav
ffmpeg -nostdin -loglevel error -y -i cut/raw.wav -af "volume=6.5dB,aresample=192000,alimiter=limit=0.83:attack=2:release=60:level=0,aresample=48000" cut/m6.5.wav
ffmpeg -nostdin -loglevel error -y -framerate 60 -i cut/all/f%04d.png -i cut/m6.5.wav -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -profile:v high -preset slow -crf 16 -maxrate 24M -bufsize 48M -g 120 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -c:a aac -b:a 192k -ar 48000 -ac 2 -movflags +faststart tangled-lights.mp4
