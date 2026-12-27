#!/bin/bash
# picture + score -> one finished file.   bash export.sh <picture.mp4> <sound.wav> <out.mp4>
# A render with no matrix tag is BT.601 (Remotion's default): convert it. One tagged bt709 is already right: only label it.
set -e
[ $# = 3 ] || { echo "usage: export.sh picture.mp4 sound.wav out.mp4"; exit 1; }
M=$(ffprobe -v error -select_streams v:0 -show_entries stream=color_space -of csv=p=0 "$1")
case "$M" in
  bt709) CV="format=yuv420p";;
  unknown|""|smpte170m|bt470bg) CV="scale=in_color_matrix=bt601:in_range=tv:out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p";;
  *) echo "unexpected colour matrix: $M"; exit 1;;
esac
ffmpeg -v error -nostdin -y -i "$1" -i "$2" -map 0:v -map 1:a -vf "$CV,setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv" \
 -c:v libx264 -preset slow -profile:v high -r 60 -crf 16 -maxrate 24M -bufsize 32M -g 120 -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
 -af "volume=0.6dB,aresample=192000,alimiter=limit=0.82:attack=2:release=60:level=false,aresample=48000" -c:a aac -b:a 192k -ar 48000 -ac 2 -t 25 -movflags +faststart "$3"
echo "matrix in: ${M:-none} -> $3"
