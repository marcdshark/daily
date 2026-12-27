import re,csv,pathlib,collections
runs=list(csv.DictReader(open(pathlib.Path(__file__).parent/"runs.csv")))
root=pathlib.Path(__file__).parent; P=root/"hundred"; C=collections.Counter; cat=C(); tit=C(); fonts=C(); hit=C(); other=[]; toks=0; durs=[]
for i in range(1,101):
    h=(P/f"{i}.html").read_text(); r=runs[i-1]; toks+=int(r["output_tokens"]); durs.append(float(r["seconds"]))
    t=re.sub("&nbsp;"," ",re.search(r"<title>(.*?)</title>",h,re.S)[1].strip()); tit[t]+=1
    l=t.lower()
    k="tide" if re.search(r"tide|low water|slack water|sea pool|skerrow",l) else "sun" if re.search(r"dusk|dayl|day\b|days\b|twilight|sunset|dark|light|night|blue hour|sundown",l) and "lake" not in l else "other"
    cat[k]+=1
    if k=="other": other.append((i,t))
    m=re.search(r"font-family:\s*([^;}]+)|--\w+:\s*([^;]*(?:Optima|Candara)[^;]*)",h); 
    for w in ("Optima","Candara","Gill Sans","Avenir","Palatino","Iowan"): fonts[w]+= w in h
    low=re.sub("<[^>]+>"," ",h).lower()
    for n,rx in {"lower the sun":"lower the sun","night doesn't/does not fall":r"night (doesn.t|does not|didn.t) fall","any latitude":"latitude","slider":"","scroll":r"\bscroll to\b","drag":r"\bdrag\b"}.items():
        hit[n]+= ('type="range"' in h) if n=="slider" else bool(re.search(rx,low))
print(cat,other); print([x for x in tit.most_common() if x[1]>1]); print(fonts,hit); print("tokens",toks,"median s",sorted(durs)[50],min(durs),max(durs),"exact duplicate html:",100-len({(P/f'{i}.html').read_text() for i in range(1,101)}))
print("pages that call new Date():",sum("new Date()" in (P/f"{i}.html").read_text() for i in range(1,101)))
