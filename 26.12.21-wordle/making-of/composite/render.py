#!/usr/bin/env python3
"""render.py <scorer-output.txt> <meta.txt> <error.txt> <crop.json> <out-stem>
The page holds no scoring logic: it turns the words in the scorer's output file into tile colours.
The error text is printed exactly as given; crop.json only says which line is dim and which token to underline."""
import sys, json, html, subprocess, pathlib
out_f, meta_f, err_f, crop_f, stem = sys.argv[1:6]
words = open(out_f).read().split()
meta = dict(l.split(None,1) for l in open(meta_f).read().strip().splitlines())
guess, answer = meta["guess"].strip(), meta["answer"].strip()
err = open(err_f).read().rstrip("\n").split("\n")
crop = json.load(open(crop_f))
assert len(words)==5 and len(guess)==5
CW = 36*0.6          # JetBrains Mono advance at 36
TX = 72 + 2*(176+14) # yellow tile x (third tile)
tile_mid = TX + 88
tiles = "".join(
  f'<div class="t {w}" style="left:{72+i*190}px"><span>{html.escape(ch)}</span>{"<i></i>" if w=="yellow" else ""}</div>'
  for i,(ch,w) in enumerate(zip(guess, words)))
base = [1028, 1080, 1132][-len(err):]
TL, TR = TX, TX+176          # the yellow tile's x-range: the token starts at TL and must not pass TR
lines = []; under = ""
for n,(txt,y) in enumerate(zip(err, base)):
    cls = "dim" if n in crop["dim_lines"] else "main"
    x0 = 72; shown = txt; pre_dots = post_dots = False
    st = crop.get("line_starts", {}).get(str(n))
    if st is not None:                      # explicit column crop: the line starts at column st, after a grey ellipsis
        en = crop.get('line_ends', {}).get(str(n)); shown = txt[st:en]; pre_dots = st > 0; x0 = 72; post_dots = en is not None and en < len(txt)
        if crop.get("token") and n == crop["token_line"]:
            idx = txt.index(crop["token"]); tl = len(crop["token"])
            left = 72 + ((1 if pre_dots else 0) + idx - st) * CW
            assert TL <= left + 1 and left + tl*CW <= TR, f"token x {left:.1f}..{left+tl*CW:.1f} leaves the tile {TL}..{TR}"
            under = f'<div class="u" style="left:{left:.1f}px;width:{tl*CW:.1f}px;top:{y+10}px"></div>'
            print(f"token x {left:.1f}..{left+tl*CW:.1f}, tile {TL}..{TR}")
    elif crop.get("token") and n == crop["token_line"]:
        idx = txt.index(crop["token"]); tl = len(crop["token"])
        fit = int((TR-TL)//CW)                       # token characters that fit inside the tile
        end = idx + (tl if tl <= fit else fit-1)     # cut the tail with a grey ellipsis if the token is wider
        post_dots = tl > fit
        # drop leading columns (grey ellipsis at the cut) so the token starts exactly at TL
        c = 0
        while True:
            k = (idx - c) + (1 if c else 0)
            x0 = TL - k*CW
            if x0 >= 72 - 1e-6 or c >= idx: break
            c += 1
        if x0 < 72: x0 = 72   # cannot happen unless the line is short; then the token starts a little right of TL
        pre_dots = c > 0
        shown = txt[c:end] if tl > fit else txt[c:]   # only a too-wide token is cut; otherwise the right edge cuts
        under = f'<div class="u" style="left:{TL}px;width:{(end-idx)*CW:.1f}px;top:{y+10}px"></div>'
        print(f"token line cut: from col {c}, to col {end}, origin x {x0:.1f}, token x {TL}..{TL+(end-idx)*CW:.1f}, tile {TL}..{TR}")
    maxc = int((1008 - x0)//CW)
    if n in crop.get("left_cut_lines", []) and len(shown) > maxc:
        shown = shown[-(maxc-1):]; pre_dots = True
    elif len(shown) + (1 if pre_dots else 0) > maxc:
        shown = shown[:maxc - 1 - (1 if pre_dots else 0)]; post_dots = True
    body = html.escape(shown); pre = crop.get("bold_prefix")
    if pre and shown.startswith(pre) and cls=="main": body = f'<b>{html.escape(pre)}</b>' + html.escape(shown[len(pre):])
    if pre_dots: body = '<s>…</s>' + body
    if post_dots: body += '<s>…</s>'
    lines.append(f'<div class="e {cls}" style="left:{x0:.1f}px;top:{y-36*0.8:.1f}px">{body}</div>')
page = f'''<!doctype html><meta charset=utf-8><style>
@font-face{{font-family:JB;src:url(fonts/jetbrains-mono-latin-400-normal.woff2);font-weight:400}}
@font-face{{font-family:JB;src:url(fonts/jetbrains-mono-latin-700-normal.woff2);font-weight:700}}
@font-face{{font-family:LF;src:url(fonts/libre-franklin-latin-700-normal.woff2);font-weight:700}}
html,body{{margin:0;width:1080px;height:1350px;background:#121213;overflow:hidden}}
.t{{position:absolute;top:382px;width:176px;height:176px;background:#3a3a3c;color:#fff;font:700 92px/176px LF;text-align:center}}
.t span{{display:block;padding-top:3px}}
.t.yellow{{background:#b59f3b;color:#121213}} .t.green{{background:#538d4e}}
.t i{{position:absolute;left:60px;width:56px;bottom:22px;height:8px;background:#121213}}
.l{{position:absolute;left:72px;top:{590}px;font:400 30px/1 JB;color:#818384;white-space:pre}}
.rule{{position:absolute;left:72px;top:900px;width:936px;height:1px;background:#3a3a3c}}
.e{{position:absolute;font:400 36px/1 JB;white-space:pre}} .main{{color:#d7dadc}} .dim{{color:#818384}} .e b{{font-weight:700}} .e s{{text-decoration:none;color:#818384}}
.u{{position:absolute;height:4px;background:#b59f3b}}
</style><body>
{tiles}<div class=l>answer: {html.escape(answer)}</div><div class=rule></div>{"".join(lines)}{under}
</body>'''
p = pathlib.Path(stem+".html"); p.write_text(page)
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
subprocess.run([chrome,"--headless=new","--disable-gpu","--hide-scrollbars","--force-device-scale-factor=2","--window-size=1080,1350","--virtual-time-budget=3000",f"--screenshot={stem}.png",f"file://{p.resolve()}"],check=True,capture_output=True)
print("wrote", stem+".png")
