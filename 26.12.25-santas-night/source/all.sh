#!/bin/sh
# the whole film from nothing but code and data:  ./all.sh  ->  film/out/santa-30s.mp4
set -e
cd "$(dirname "$0")"
PY="$PWD/santa/venv/bin/python"
python_() { "$PY" -I "$@"; }
mkdir -p roof/out
[ "$1" = frames ] || {
  (cd roof && /opt/homebrew/bin/blender -b --factory-startup -P scene.py -- --layers sky,ground,far,town_far,town_near,roof,sleigh,fore --samples 192 --out out/layers > out/layers.log 2>&1)
  (cd roof && ./go.sh full)
  (cd roof && ./climb.sh full)
}
(cd earth && python_ -c "import sys; sys.path.insert(0,'.'); import timeline; timeline.main()" && rm -rf out/frames && ./run.sh 314:900 --jobs 4)
(cd film && python_ sound.py && rm -rf out/frames && node render.mjs out/frames 0 899 &&
  ffmpeg -nostdin -loglevel error -y -framerate 30 -i out/frames/f_%04d.png -i out/sound.wav -vf scale=out_color_matrix=bt709 -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 192k -movflags +faststart -fflags +bitexact -flags:v +bitexact -flags:a +bitexact -shortest out/santa-30s.mp4 &&
  ffmpeg -nostdin -loglevel error -y -i out/santa-30s.mp4 -vf "select='not(mod(n\,15))',scale=320:-1,tile=6x10" -frames:v 1 out/contact.png)
