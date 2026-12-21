#!/usr/bin/env bash
# On the Mac. tag.sh <run id> <syntax|letter-count|other-proof|ok> : append-only, stamped when set. Mirrors to the machine.
set -eu
H=$(cd "$(dirname "$0")/.." && pwd); t=$(date -u +%FT%TZ)
printf '%s\t%s\t%s\n' "$1" "$2" "$t" >> "$H/runs/causes.tsv"
flyctl ssh console -a xshark-rattle-build -C "bash -c 'printf \"%s\t%s\t%s\n\" $1 $2 $t >> /data/work/causes.tsv'" >/dev/null 2>&1 || echo "(machine mirror skipped)"
echo "tagged $1 as $2 at $t"
