#!/bin/sh
# Reproduces the hero run, the lamp frames, the wall impacts, the shown pull and the four 100-box counts.
# Built and run with Apple clang 21 on arm64 (macOS). Other compilers or flags give other runs.
# Takes a few hours, nearly all of it the counts.   usage: sh run.sh [jobs]
set -e
cd "$(dirname "$0")"
F="-O3 -ffast-math -fhonor-infinities"                              # the box runs use exactly these
cc $F lights.c -o lights -lm                                        # step 1/6000 s, bending 0.08
cc $F -DHZ=12000 lights.c -o lights_half -lm                        # step halved, bending left at 0.08 (stiffer)
cc $F -DHZ=12000 -DKB=0.02 -DREBUILD=8 lights.c -o lights_a -lm     # check (a): step halved, bending a quarter
cc $F -DKB=0.32 lights.c -o lights_b -lm                            # check (b): normal step, bending four times
cc $F impacts.c -o impacts -lm
cc -O3 -ffast-math pull.c -o pull -lm                               # the shown pull was built without -fhonor-infinities
cc -O3 knotcount.c -o knotcount -lm
./lights 1 15 1 seed1.bin                       # the hero run: seed 1, 15 s, one turn a second
./knotcount seed1.bin all > lamp_frames.txt     # NO's lamp is off on the "KNOT" frames
./impacts 1 15 1 seed1_again.bin && cmp seed1.bin seed1_again.bin    # impacts.csv, from an identical run
./lights 1 20 0 still.bin > still.log               # the box left still: 20 s, no turning (read the last lines)
./pull seed1.bin pull.bin 1 .528 -.406 .167 3.3 4.5 0.3 1.6 0 0 2 1.6 0.09 1.5    # the shown pull, from data frame 375
J="${1:-8}"
sh count.sh lights      full    "$J"
sh count.sh lights_half half    "$J"
sh count.sh lights_a    half002 "$J"
sh count.sh lights_b    stiff032 "$J"
sh tally.sh full half half002 stiff032 | tee counts.txt
