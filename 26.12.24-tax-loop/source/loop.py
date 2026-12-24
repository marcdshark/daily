import sys,re,time,random
import xml.etree.ElementTree as ET
from collections import defaultdict,deque
t0=time.time()
root=ET.parse(sys.argv[1]).getroot()
L=lambda e:e.tag.split('}')[-1]
SKIP={'notes','note','sourceCredit','toc'}
secs={}
def text(e,out,refs):
    if L(e) in SKIP or L(e)=='quotedContent': return
    if L(e)=='ref': refs.append(e.get('href') or '')
    out.append(e.text or '')
    for c in e:
        text(c,out,refs); out.append(c.tail or '')
    if L(e) in('heading','content','chapeau','p','subsection','paragraph'): out.append(' ')
for s in root.iter():
    if L(s)=='section' and (s.get('identifier')or'').startswith('/us/usc/t26/s') and not s.get('status'):
        n=s.get('identifier').split('/s')[-1]; o=[];r=[]; text(s,o,r)
        secs[n]=(re.sub(r'\s+',' ',''.join(o)),r)
print('live sections',len(secs),'words',sum(len(x[0].split()) for x in secs.values()))
tag=defaultdict(set); txt=defaultdict(set); see=defaultdict(set); ctx={}
num=r'(\d+[A-Z]*(?:-\d+)?)'
for n,(x,r) in secs.items():
    for h in r:
        m=re.match(r'/us/usc/t26/s([^/]+)',h)
        if m and m[1] in secs and m[1]!=n: tag[n].add(m[1])
    for m in re.finditer(r'\bsections? '+num+r'((?:\([^)]{1,5}\))*)((?:,? (?:and|or|,)? ?\d+[A-Z]*(?:\([^)]{1,5}\))*)*)',x):
        after=x[m.end():m.end()+45]
        if re.match(r',? ?(?:of|to) (?:the|title|such|that|chapter|part|Public)\b(?! (?:Internal Revenue Code of 1986|section))',after): continue
        for k in [m[1]]+re.findall(r'(?<![\w(])\d+[A-Z]*',m[3]):
            if k in secs and k!=n:
                txt[n].add(k); ctx.setdefault((n,k),x[max(0,m.start()-90):m.end()+40])
                if re.search(r'\bsee,? (?:also )?$',x[:m.start()][-12:],re.I): see[n].add(k)
def scc(g):
    sys.setrecursionlimit(10**6); idx={};low={};st=[];on=set();res=[]
    def f(v):
        idx[v]=low[v]=len(idx);st.append(v);on.add(v)
        for w in g.get(v,()):
            if w not in idx: f(w);low[v]=min(low[v],low[w])
            elif w in on: low[v]=min(low[v],idx[w])
        if low[v]==idx[v]:
            c=[]
            while 1:
                w=st.pop();on.discard(w);c.append(w)
                if w==v:break
            res.append(c)
    for v in list(secs):
        if v not in idx:f(v)
    return sorted(res,key=len,reverse=True)
def longest(g,comp,secs_=25):
    C=set(comp);best=[];end=time.time()+secs_;steps=0;exact=True
    for s in sorted(C):
        # exact DFS, smallest node as root
        A={v for v in C if v>=s};path=[s];stk=[iter([w for w in g[s] if w in A])];on={s}
        while stk:
            steps+=1
            if steps%4096==0 and time.time()>end: return best,False
            w=next(stk[-1],None)
            if w is None: stk.pop();on.discard(path.pop());continue
            if w==s:
                if len(path)>len(best):best=path[:]
            elif w not in on: path.append(w);on.add(w);stk.append(iter([u for u in g[w] if u in A]))
    return best,exact
def heur(g,comp,T=25):
    # grow a cycle: replace edge a->b by the detour a->x..->b using unused nodes
    C=set(comp);best=[];end=time.time()+T
    while time.time()<end:
        s=random.choice(comp);p={s:None};q=deque([s]);cyc=None
        while q and not cyc:
            v=q.popleft()
            for w in g[v]:
                if w==s:
                    cyc=[v]
                    while p[cyc[-1]] is not None:cyc.append(p[cyc[-1]])
                    cyc.reverse();break
                if w in C and w not in p:p[w]=v;q.append(w)
        if not cyc: continue
        ok=True
        while ok and time.time()<end:
            ok=False;used=set(cyc);order=list(range(len(cyc)));random.shuffle(order)
            for i in order:
                a,b=cyc[i],cyc[(i+1)%len(cyc)];p={a:None};q=deque([a]);hit=None
                while q and hit is None:
                    v=q.popleft();ns=list(g[v]);random.shuffle(ns)
                    for w in ns:
                        if w==b and v!=a:hit=v;break
                        if w in C and w not in used and w not in p:p[w]=v;q.append(w)
                if hit:
                    d=[]
                    while hit!=a:d.append(hit);hit=p[hit]
                    cyc=cyc[:i+1]+d[::-1]+cyc[i+1:];ok=True;break
        if len(cyc)>len(best):best=cyc[:]
    return best
for name,g in(('tagged refs',tag),('any "section N"',txt),('literal "see section N"',see)):
    cs=scc(g);print('\n==',name,'| links',sum(map(len,g.values())),'| tangles',[len(c) for c in cs if len(c)>1][:12])
    if len(cs[0])<2: continue
    b,ex=longest(g,cs[0],15);h=heur(g,cs[0],25)
    print('exact search',len(b),'finished' if ex else 'NOT finished','| heuristic',len(h))
    c=b if ex or len(b)>len(h) else h
    assert all(c[(i+1)%len(c)] in g[c[i]] for i in range(len(c))) and len(set(c))==len(c)
    print(' > '.join(c[:25]+(['...'] if len(c)>25 else [])))
    if name.startswith('literal'):
        for i in range(len(c)): print(c[i],'->',c[(i+1)%len(c)],'|',ctx[(c[i],c[(i+1)%len(c)])])
    out=max(g,key=lambda k:len(g[k]));inn=defaultdict(int)
    for v in g.values():
        for w in v:inn[w]+=1
    m=max(inn,key=inn.get);print('sends you out most:',out,len(g[out]),'| pointed to most:',m,inn[m])
print('time',round(time.time()-t0,1))
