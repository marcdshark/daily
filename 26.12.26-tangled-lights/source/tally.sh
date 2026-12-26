#!/bin/sh
# One line per count. A run in which wire may have passed through wire (worstMargin not above 0) is not counted.
cd "$(dirname "$0")"
for n in "$@"; do
  for i in $(seq 1 100); do
    m=$(sed -n 's/.*worstMargin=\([-0-9.]*\)mm.*/\1/p' "count/$n/$i.sim")
    echo "$m $(cat "count/$n/$i.knot")"
  done | awk -v n="$n" '{m=$1+0; runs++; if (m<=0) {bad++; next} if ($0 ~ /counted=1/) c++; if ($0 ~ / ever=1/) e++; if (min=="" || m<min) min=m}
    END {printf "%-9s counted %d of %d, ever over half %d, pass-through runs %d, smallest margin %.2f mm\n", n, c, runs, e, bad, min}'
done
