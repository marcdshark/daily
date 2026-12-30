#!/bin/sh
# gain and limiter, then mux under the unchanged picture. Run after sound.mjs.
set -e
cd "$(dirname "$0")"
ffmpeg -nostdin -loglevel error -y -i out/sound-raw.wav -af "volume=${1:-16}dB,alimiter=limit=0.72:attack=2:release=60:level=disabled:latency=1,apad,atrim=end_sample=1368000" -ar 48000 -c:a pcm_s16le out/sound.wav
mkdir -p ../../media
ffmpeg -nostdin -loglevel error -y -i out/preview.mp4 -i out/sound.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -ar 48000 -ac 2 -movflags +faststart ../../media/when-europe-eats-WITH-SOUND.mp4
cp out/preview.mp4 ../../media/when-europe-eats-SILENT-no-audio.mp4
ffmpeg -nostdin -hide_banner -i ../../media/when-europe-eats-WITH-SOUND.mp4 -vn -af ebur128=peak=true:framelog=verbose -f null - 2>&1 | grep -E " I:| Peak:| LRA:"
