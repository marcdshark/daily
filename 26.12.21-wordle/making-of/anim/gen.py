#!/usr/bin/env python3
"""gen.py: builds anim.html from the real files. No text is typed in by hand except the label 'exit'.
Reads: ../final/runs.tsv (id, tag, start, end, exit), ../final/causes.tsv (latest cause per run),
../final/rerun-notes.tsv (rerun_of text), ../final/drafts/d14-specs.antt line 57, ../composite/still-final.html."""
import json, re, pathlib
B = pathlib.Path(__file__).resolve().parent.parent
runs = {}
for l in open(B/"final/runs.tsv"):
    f = l.rstrip("\n").split("\t"); runs[f[0]] = dict(id=f[0], start=f[2][11:19]+"Z", exit=f[4])
for l in open(B/"final/causes.tsv"):
    f = l.split("\t"); runs[f[0]]["cause"] = f[1]          # later lines win
rr = {l.split("\t")[0]: l.split("\t")[1] for l in open(B/"final/rerun-notes.tsv")}
rows = []
for rid in sorted(runs):
    if rid == "16": continue                                # the ticker ends on run 15 (look.md)
    r = runs[rid]
    rows.append(dict(run=rid, text=f'{r["start"]}  {rid}  exit {r["exit"]}  {r["cause"]}', cause=r["cause"], exit=r["exit"], start=r["start"]))
    if rid in rr: rows.append(dict(run=rid, text="  "+rr[rid], cause="rerun", exit=r["exit"], start=r["start"]))
src = open(B/"final/drafts/d14-specs.antt").read().split("\n")[56]
assert src.startswith("Repeats g a r = (c"), src
body = src[len("Repeats g a r = "):]
data = dict(rows=rows, src=body, src_full=src)
still = (B/"composite/still-final.html").read_text()
extra_css = """
.tk{position:absolute;left:72px;top:912px;width:936px;height:312px;overflow:hidden;opacity:0}
.tk .r{position:absolute;left:0;font:400 36px/1 JB;white-space:pre;color:#818384}
.tk .r.y{color:#b59f3b} .tk .r.w{color:#d7dadc;font-weight:700}
.tie{position:absolute;background:#b59f3b;opacity:0}
.src{position:absolute;left:72px;font:400 36px/1 JB;white-space:pre;color:#d7dadc;opacity:0} .src s{text-decoration:none;color:#818384}
.t{will-change:transform} .ol{position:absolute;top:377px;width:176px;height:176px;border:2px solid #d7dadc;opacity:0}
"""
script = "<script>const D=%s;\n%s</script>" % (json.dumps(data, ensure_ascii=False), (B/"anim/timeline.js").read_text())
page = still.replace("</style>", extra_css + "</style>").replace("</body>", '<div class=ol id=o2></div><div class=ol id=o3></div><div class=tk id=tk></div><div class=src id=src></div><div class=tie id=s0></div><div class=tie id=s1></div><div class=tie id=s2></div><div class=tie id=s3></div><div class=tie id=b0></div><div class=tie id=b1></div><div class=tie id=b2></div>' + script + "</body>")
assert page != still
(B/"anim/anim.html").write_text(page)
json.dump(data, open(B/"anim/data.json","w"), ensure_ascii=False, indent=1)
print(len(rows), "rows")
