# keeps the loop that was read by eye, swaps out hops found wrong, grows it, prints what is new to read
import sys,json,random,time
B=sys.argv[1];sys.path.insert(0,B);from strict import *
WRONG={('5000A','1311'),('7701','1'),('7701','5'),('7701','2'),('4980C','22'),('4980C','25')}|set(map(tuple,json.load(open(B+'/wrong.json'))))
secs,head=load(B+'/law/usc26.xml');g,q,drop=links(secs)
for a in list(g):
    g[a]={b for b in g[a] if (a,b) not in WRONG and not(a in('4980C','7702B','7701') and b.isdigit() and int(b)<40)}
C=big(g,secs);g={v:sorted(g[v]) for v in secs}
read={(h['section'],h['next']) for f in ('loop-first.json','loop-second.json','loop-third.json') for h in json.load(open(B+'/'+f))['loop']}
c=[h['section'] for h in json.load(open(B+'/loop-third.json'))['loop']]
rnd=random.Random(1)
while 1:
    bad=[i for i in range(len(c)) if c[(i+1)%len(c)] not in g[c[i]]]
    if not bad:break
    i=bad[0];r=c[i+1:]+c[:i+1];best=None
    for l in range(0,40):
        for t in range(0,l+1):
            keep=r[t:len(r)-(l-t)];d=path(g,C,set(keep),keep[-1],keep[0],rnd,False)
            if d is not None and(best is None or len(keep)+len(d)>len(best)):best=keep+d
        if best:break
    c=best
c=grow(g,C,c,rnd);print('repaired',len(c))
end=time.time()+float(sys.argv[2])
while time.time()<end:
    k=rnd.randint(2,25);o=rnd.randrange(len(c));r=c[o:]+c[:o];keep=r[k:]
    d=path(g,C,set(keep),keep[-1],keep[0],rnd,False)
    if d is None:continue
    n=grow(g,C,keep+d,rnd)
    if len(n)>len(c):c=n
i=c.index('1');c=c[i:]+c[:i]
assert len(set(c))==len(c) and all(c[(i+1)%len(c)] in g[c[i]] for i in range(len(c)))
json.dump({'law':'26 U.S.C., release point 119-162 except 119-155','sections':len(secs),'links':sum(map(len,g.values())),'tangle':len(C),'loop':[{'section':v,'title':head[v],'next':c[(i+1)%len(c)],'quote':q[(v,c[(i+1)%len(c)])]} for i,v in enumerate(c)]},open(B+'/loop.json','w'),indent=1,ensure_ascii=False)
print('loop',len(c),'links',sum(map(len,g.values())),'tangle',len(C),c[:4],c[-4:])
for i,v in enumerate(c):
    w=c[(i+1)%len(c)]
    if (v,w) not in read:print(v,'>',w,'|',q[(v,w)])
