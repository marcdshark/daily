import sys,re
src=open(sys.argv[1]).read().split("def scc(g)")[0]
sys.argv=['x',sys.argv[2]]; exec(src)
for a in see:
    for b in see[a]:
        if a<b and a in see.get(b,()):
            for p,q in((a,b),(b,a)):
                for m in re.finditer(r'\bsee,? (?:also )?sections? [^.]{0,120}\b'+q+r'\b',secs[p][0],re.I): print(p,'->',q,'|',secs[p][0][max(0,m.start()-130):m.end()+25])
            print()
