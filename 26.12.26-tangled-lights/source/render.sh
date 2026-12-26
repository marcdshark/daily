#!/bin/sh
# Every frame of the picture, after run.sh: 1920x1080, 48 samples, 180 degrees of blur on the tumble (opening over the
# first 10 frames), 90 on the pull. In batches, so a crash costs one batch; frames already on disk are not redone.
cd "$(dirname "$0")"
BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
mkdir -p final/raw
for round in $(seq 1 40); do
  miss=$(for i in $(seq 0 987); do f=$(printf 'final/raw/f%04d.npy' $i); [ -f "$f" ] || echo $i; done | head -50 | paste -sd, -)
  [ -z "$miss" ] && break
  "$BLENDER" -b --python set_final.py -- --video --pull "$PWD/pull.bin" --frames "$miss" --out "$PWD/final/raw" --scale 100 --samples 48 2>&1 | grep --line-buffered -E "^FRAME|rror|line "
done
bash post.sh final/raw final/post 0
