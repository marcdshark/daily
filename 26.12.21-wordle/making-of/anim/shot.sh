#!/bin/bash
# shot.sh <t> <out.png> [scale]   one frame of anim.html at time t (seconds)
D=$(cd "$(dirname "$0")" && pwd); S=${3:-1}
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=$S --window-size=1080,1350 --virtual-time-budget=2000 --screenshot="$2" "file://$D/anim.html?t=$1" >/dev/null 2>&1
