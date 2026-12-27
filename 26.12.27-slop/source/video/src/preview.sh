#!/usr/bin/env bash
# The whole video and what the checkpoint asks for: contact sheet, frame 0 and the last frame at full size.
set -eu; cd "$(dirname "$0")/.."; o=out/video-try$1; mkdir -p out
rm -rf out/bundle; npx remotion bundle src/index.jsx --out-dir=out/bundle --log=error >/dev/null
npx remotion render out/bundle video $o.mp4 --codec=h264 --crf=18 --muted --concurrency=4 --pixel-format=yuv420p --log=error
ffmpeg -nostdin -loglevel error -y -i $o.mp4 -vf "select='not(mod(n,15))',scale=384:216,tile=8x13:padding=4" -frames:v 1 $o-contact-sheet.png
ffmpeg -nostdin -loglevel error -y -i $o.mp4 -frames:v 1 $o-frame0.png
ffmpeg -nostdin -loglevel error -y -i $o.mp4 -vf "select='eq(n,1499)'" -frames:v 1 $o-last.png
