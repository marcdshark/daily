#!/usr/bin/env bash
# On the machine. run.sh <draft-tag> <targets...>   (inputs in /data/work/in/<tag>/{lib.rt,specs.antt,proofs.antt})
# Puts the draft in place, builds it, keeps the verbatim output, appends one line to /data/work/runs.tsv.
set -u
. /data/fly/env.sh
W=/data/work; R=$W/repo/rattle; tag=$1; shift; targets="$*"
mkdir -p $W/runs $W/drafts
if [ ! -x $R/build/rattle ] && [ -x $R/build/stage2/rattle ]; then
  cp $R/build/stage2/rattle $R/build/rattle; echo "compiler: stage 2 used directly" > $W/compiler-used.txt
elif [ -x $R/build/rattle ] && [ ! -f $W/compiler-used.txt ]; then echo "compiler: bootstrap's installed build/rattle (stage 5)" > $W/compiler-used.txt; fi
id=$(printf %02d $(( $(ls $W/runs | grep -c '\.out$') + 1 )))
D=$R/tests/programs/wordle; mkdir -p $D/scorer/{src,specs,proofs} $D/app/src
cp -r $W/crate/app $W/crate/scorer $D/
I=$W/in/$tag
pkg=${targets%% *}   # the first target names the package the draft goes into: scorer, or control
mkdir -p $D/$pkg/{src,specs,proofs}
[ -f $D/$pkg/BUILD.bazel ] || printf 'load("//bazel:rules.bzl", "rattle_library")\n\nrattle_library(\n    name = "%s",\n)\n' $pkg > $D/$pkg/BUILD.bazel
cp $I/lib.rt $D/$pkg/src/lib.rt; cp $I/specs.antt $D/$pkg/specs/Lib.antt; cp $I/proofs.antt $D/$pkg/proofs/Lib.antt
cp $I/lib.rt $W/drafts/$tag-lib.rt; cp $I/specs.antt $W/drafts/$tag-specs.antt; cp $I/proofs.antt $W/drafts/$tag-proofs.antt
tl=""; for t in $targets; do tl="$tl //tests/programs/wordle/$t"; done
start=$(date -u +%FT%TZ)
( cd $R && echo "\$ bazel build$tl" && bazel build$tl ) > $W/runs/$id.out 2>&1
code=$?
end=$(date -u +%FT%TZ)
first=$(grep -v 'HOME' $W/runs/$id.out | grep -m1 -i 'error' | tr '\t' ' ')
printf '%s\t%s\t%s\t%s\t%s\t%s\tuntagged\n' "$id" "$tag" "$start" "$end" "$code" "$first" >> $W/runs.tsv
echo "ID=$id"; echo "CODE=$code"
echo "----OUT"; base64 < $W/runs/$id.out; echo "----LINE"; tail -n 1 $W/runs.tsv; echo "----END"
