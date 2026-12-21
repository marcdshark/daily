#!/usr/bin/env bash
# On the Mac. compile.sh <draft-tag> <lib.rt> <specs.antt> <proofs.antt> [target...]   (default target: scorer)
# One command: uploads the draft, compiles on the machine, fetches the verbatim output, exit code and log line,
# and writes them to build/runs/. Prints timestamp and billed time so far.
set -eu
H=$(cd "$(dirname "$0")/.." && pwd); tag=$1; lib=$2; spec=$3; proof=$4; shift 4; targets="${*:-scorer}"
A=xshark-rattle-build
tmp=$(mktemp -d); mkdir $tmp/in; cp "$lib" $tmp/in/lib.rt; cp "$spec" $tmp/in/specs.antt; cp "$proof" $tmp/in/proofs.antt; cp "$H/fly/run.sh" $tmp/in/run.sh
tar czf $tmp/p.tgz -C $tmp in
now=$(date -u +%FT%TZ)
res=$(base64 -i $tmp/p.tgz | flyctl ssh console -a $A -C "bash -c 'mkdir -p /data/work/in/$tag && base64 -d | tar xzf - -C /data/work/in/$tag --strip-components=1 && bash /data/work/in/$tag/run.sh $tag $targets'" 2>&1 | tr -d '\r')
id=$(echo "$res" | sed -n 's/^ID=//p'); code=$(echo "$res" | sed -n 's/^CODE=//p')
[ -n "$id" ] || { echo "$res" >&2; echo "compile.sh: no run id came back" >&2; exit 1; }
mkdir -p "$H/runs"
echo "$res" | awk '/^----OUT/{f=1;next}/^----LINE/{f=0}f' | base64 -d > "$H/runs/$id.out"
echo "$res" | awk '/^----LINE/{f=1;next}/^----END/{f=0}f' >> "$H/runs/runs.tsv"
cp "$lib" "$H/runs/$id-$tag-lib.rt"; cp "$spec" "$H/runs/$id-$tag-specs.antt"; cp "$proof" "$H/runs/$id-$tag-proofs.antt"
start=$(awk -F'\t' '$3=="" && NR>1{print $2}' "$H/fly/billing.tsv" | tail -1)
python3 - "$start" "$now" <<'PY'
import sys,datetime as d
f=lambda s:d.datetime.strptime(s,"%Y-%m-%dT%H:%M:%SZ")
s,n=f(sys.argv[1]),f(sys.argv[2]); h=(n-s).total_seconds()/3600
print(f"billed so far in the open period: {h:.2f} h = ${h*0.7334:.2f} machine at $0.7334/h (volumes extra, see cost line)")
PY
echo "run $id  draft $tag  exit $code  at $now  output: $H/runs/$id.out"
echo "tag its cause now:  $H/fly/tag.sh $id <syntax|letter-count|other-proof|ok>"
