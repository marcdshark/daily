#!/bin/bash
# post.sh <in dir> <out dir>: bloom on the bulbs, then fine grain (the same seed every run).
set -e
mkdir -p "$2"
ffmpeg -nostdin -loglevel error -y -start_number "${3:-0}" -i "$1/f%04d.png" -filter_complex "
 [0:v]format=gbrp,split=3[base][a][b];
 [a]colorlevels=rimin=0.72:gimin=0.72:bimin=0.72,gblur=sigma=6[s];
 [b]colorlevels=rimin=0.72:gimin=0.72:bimin=0.72,gblur=sigma=26[w];
 [base][s]blend=all_mode=screen[x];[x][w]blend=all_mode=screen,format=yuv444p,noise=c0s=5:c0f=t:all_seed=7,format=rgb24" -start_number "${3:-0}" "$2/f%04d.png"
