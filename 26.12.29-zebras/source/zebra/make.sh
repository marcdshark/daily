#!/bin/zsh
# ./make.sh <name> [crf]: renders ../video/<name>.mp4 with sound
set -e
cd ${0:a:h}; P=venv/bin/python; V=../video
$P sound.py $V/s.wav 3.6 .47
$P video.py $V/$1-silent.mp4 ${2:-18}
ffmpeg -nostdin -v error -y -i $V/$1-silent.mp4 -i $V/s.wav -c:v copy -c:a aac -b:a 192k -ar 48000 -ac 2 -t 16 -movflags +faststart $V/$1.mp4; rm $V/$1-silent.mp4
