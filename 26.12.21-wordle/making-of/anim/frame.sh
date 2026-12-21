#!/bin/bash
# frame.sh <k>  renders frame k (t=k/30) at 1080x1350 into frames/
D=$(cd "$(dirname "$0")" && pwd); k=$1; t=$(python3 -c "print(f'{$k/30:.5f}')")
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --user-data-dir=/tmp/chr-$k --force-device-scale-factor=1 --window-size=1080,1350 --virtual-time-budget=2000 --screenshot="$D/frames/f$(printf %04d $k).png" "file://$D/anim.html?t=$t" >/dev/null 2>&1; rm -rf /tmp/chr-$k
