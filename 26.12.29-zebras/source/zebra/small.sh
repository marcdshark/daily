#!/bin/zsh
# small.sh <in.mp4> <out.mp4> [video kbit/s]: the under-9.8 MB copy, two-pass, same size, length and frame rate; the first half second is kept sharper, since frame 0 is the still people see
set -e; T=$(mktemp -d); B=${3:-4760}
X=(-c:v libx264 -preset veryslow -tune grain -profile:v high -pix_fmt yuv420p -b:v ${B}k -maxrate 12M -bufsize 16M -g 120 -x264-params zones=0,30,q=18 -colorspace bt709 -color_primaries bt709 -color_trc bt709)
[[ -n $TUNE ]] && X[6]=$TUNE
ffmpeg -nostdin -v error -y -i $1 $X -pass 1 -passlogfile $T/p -an -f null /dev/null
ffmpeg -nostdin -v error -y -i $1 $X -pass 2 -passlogfile $T/p -c:a aac -b:a 160k -ar 48000 -ac 2 -movflags +faststart $2; rm -r $T
