#!/bin/sh
# 100 boxes, seeds 1..100, 15 s each at 1 turn a second. A box counts if "knot" (more than half of the
# 1,000 fixed directions) holds for 30 frames at 60 fps unbroken. usage: sh count.sh <binary> <folder name> [jobs]
cd "$(dirname "$0")"
mkdir -p "count/$2" count/tmp
seq 1 100 | xargs -P "${3:-8}" -I@ sh -c '
  ./'"$1"' @ 15 1 count/tmp/'"$2"'@.bin > count/'"$2"'/@.sim
  ./knotcount count/tmp/'"$2"'@.bin > count/'"$2"'/@.knot
  rm count/tmp/'"$2"'@.bin'
echo done "$2" > "count/$2.done"
