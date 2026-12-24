#!/usr/bin/env bash
# whole.sh : the whole take for the second checkpoint. Tests, clearances, thumbnail, clip twice (must match), sound, copies.
set -euo pipefail
cd "$(dirname "$0")"; O=../out/whole; mkdir -p $O; F() { ffmpeg -nostdin -loglevel error -y "$@"; }
node --test check.mjs 2>&1 | grep -E "^# (pass|fail)|^not"
node render.mjs measure x 2>&1 | grep -v Trunc | tr -d '\n'; echo
node render.mjs still $O/thumbnail.png 2>&1 | grep -v Trunc
node render.mjs clip $O/master.mp4 2>&1 | grep -v Trunc | tail -1
node render.mjs clip $O/again.mp4 2>&1 | grep -v Trunc | tail -1
echo "two renders: $(F -i $O/master.mp4 -f md5 -) $(F -i $O/again.mp4 -f md5 -)"; rm $O/again.mp4
node sound.mjs $O/sound.wav
cd $O
F -i master.mp4 -c:v libx264 -preset slow -b:v 5M -pass 1 -passlogfile p2 -an -f null /dev/null
F -i master.mp4 -i sound.wav -map 0:v -map 1:a -c:v libx264 -preset slow -b:v 5M -pass 2 -passlogfile p2 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -af "volume=8dB,aresample=192000,alimiter=limit=0.7:attack=3:release=60:level=false,aresample=48000" -c:a aac -b:a 160k -movflags +faststart take-5mbps.mp4; rm -f p2-0.log p2-0.log.mbtree
# the final file: the master's picture untouched, with the sound
mkdir -p ../final; F -i master.mp4 -i sound.wav -map 0:v -map 1:a -c:v copy -af "volume=8dB,aresample=192000,alimiter=limit=0.7:attack=3:release=60:level=false,aresample=48000" -c:a aac -b:a 256k -movflags +faststart ../final/tax-loop.mp4; cp thumbnail.png ../final/thumbnail.png
F -i take-5mbps.mp4 -vf scale=400:-2 -c:v libx264 -crf 16 -pix_fmt yuv420p -c:a copy take-400px.mp4
F -i thumbnail.png -vf scale=400:-2:flags=area -update 1 thumbnail-400px.png
F -i take-5mbps.mp4 -vf "select='not(mod(n\,30))+eq(n\,1499)',scale=480:270,tile=6x9:padding=4:color=black" -frames:v 1 -update 1 contact-sheet.png
ffprobe -v error -show_entries format=duration,bit_rate:stream=codec_type,width,height,r_frame_rate -of csv=p=0 take-5mbps.mp4
