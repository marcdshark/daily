# strict link reading + long search. usage: strict.py law.xml out.json seconds
import sys,re,json,time,random,multiprocessing as mp
import xml.etree.ElementTree as ET
from collections import deque,defaultdict
L=lambda e:e.tag.split('}')[-1]
SKIP={'notes','note','sourceCredit','toc','quotedContent'}
def text(e,o):
    if L(e) in SKIP: return
    if L(e)=='ref' and 'footnoteRef' in (e.get('class')or''): return
    o.append(e.text or '')
    for c in e: text(c,o);o.append(c.tail or '')
    if L(e) in('heading','content','chapeau','p','subsection','paragraph'):o.append(' ')
def load(f):
    secs={};head={}
    for s in ET.parse(f).getroot().iter():
        i=(s.get('identifier')or'').replace('\u2013','-')
        if L(s)=='section' and i.startswith('/us/usc/t26/s') and not s.get('status'):
            n=i.split('/s')[-1];o=[];text(s,o);secs[n]=re.sub(r'\s+',' ',''.join(o)).replace('\u2013','-')
            h=[c for c in s if L(c)=='heading'];head[n]=re.sub(r'\s+',' ',''.join(h[0].itertext())).strip() if h else ''
    return secs,head
SUB=r'(?:\([^)\s]{1,6}\))*'
N=r'\d+[A-Z]*(?:-\d+[A-Z]*)?'
def links(secs):
    g=defaultdict(set);q={};drop=defaultdict(list)
    for n,x in secs.items():
        for m in re.finditer(r'\b[Ss]ection(s?) ('+N+')'+SUB+r'((?:(?:, (?:and |or )?| and | or )'+N+SUB+r')*)',x):
            ks=[m[2]]+(re.findall(r'(?:, (?:and |or )?| and | or )('+N+')',m[3]) if m[1] else [])
            tail=re.split(r'[.;]',x[m.end(2):m.end()+200].replace('Internal Revenue Code of 1986','IRC'))[0]
            bad=re.search(r'\bof (?:such|that|said) (?:title|Act|Code|Law)|\bof title \d',tail) or re.search(r'\b(?:such|said|that) $',x[max(0,m.start()-6):m.start()]) or re.search(r'\bof (?:the|such|that|title|Public|said|division)\b[^.;]{0,110}?(?:\bAct\b|\bCode\b|title \d|such title|that title|Public Law|Constitution|Regulations|Amendments)',tail) or re.search(r'as in effect|repeal',tail) or re.search(r'\bU\.S\.C\.',x[m.start():m.end()+80])
            for k in ks:
                if k in secs and k!=n:
                    c=x[max(0,m.start()-110):m.end()+70]
                    if bad: drop[n].append((k,c))
                    else: g[n].add(k);q.setdefault((n,k),c)
    return g,q,drop
def big(g,V):
    rev=defaultdict(set)
    for a in g:
        for b in g[a]:rev[b].add(a)
    left=set(V);best=set()
    def reach(s,h):
        seen={s};st=[s]
        while st:
            for w in h.get(st.pop(),()):
                if w in left and w not in seen:seen.add(w);st.append(w)
        return seen
    while left:
        s=next(iter(left));c=reach(s,g)&reach(s,rev)
        if len(c)>len(best):best=c
        left-=c
    return best
def path(g,C,used,a,b,rnd,longer=True):
    p={a:None};q=deque([a])
    while q:
        v=q.popleft();ns=list(g[v]);rnd.shuffle(ns)
        for w in ns:
            if w==b and (v!=a or not longer):
                d=[]
                while v!=a:d.append(v);v=p[v]
                return d[::-1]
            if w in C and w not in used and w not in p and w!=b:p[w]=v;q.append(w)
    return None
def grow(g,C,cyc,rnd):
    ok=True
    while ok:
        ok=False;used=set(cyc);i=0
        off=rnd.randrange(len(cyc));cyc=cyc[off:]+cyc[:off]
        while i<len(cyc):
            d=path(g,C,used,cyc[i],cyc[(i+1)%len(cyc)],rnd)
            if d:cyc=cyc[:i+1]+d+cyc[i+1:];used|=set(d);ok=True
            else:i+=1
    return cyc
def work(a):
    g,C,seed,T=a;rnd=random.Random(seed);end=time.time()+T;C=set(C);cl=sorted(C);best=None
    while not best:
        s=rnd.choice(cl);d=path(g,C,{s},s,s,rnd)
        if d:best=grow(g,C,[s]+d,rnd)
    cur=best
    while time.time()<end:
        k=rnd.randint(2,rnd.choice([8,30,120]));off=rnd.randrange(len(cur));r=cur[off:]+cur[:off]
        k=min(k,len(r)-2);keep=r[k:]
        d=path(g,C,set(keep),keep[-1],keep[0],rnd,False)
        if d is None:continue
        new=grow(g,C,keep+d,rnd)
        if len(new)>=len(cur)-(rnd.random()<.02):cur=new
        if len(cur)>len(best):best=cur
    return best
if __name__=='__main__':
    secs,head=load(sys.argv[1]);g,q,drop=links(secs);C=big(g,secs)
    g={v:sorted(g[v]) for v in secs}
    print('sections',len(secs),'kept links',sum(map(len,g.values())),'dropped mentions',sum(map(len,drop.values())),'tangle',len(C),flush=True)
    with mp.Pool(8) as p: r=p.map(work,[(g,sorted(C),i,float(sys.argv[3])) for i in range(8)])
    print('lengths',sorted(map(len,r)))
    c=max(r,key=len);i=c.index('1') if '1' in c else 0;c=c[i:]+c[:i]
    assert len(set(c))==len(c) and all(c[(i+1)%len(c)] in g[c[i]] for i in range(len(c)))
    json.dump({'law':'26 U.S.C., release point 119-162 except 119-155','sections':len(secs),'links':sum(map(len,g.values())),'tangle':len(C),'loop':[{'section':v,'title':head[v],'next':c[(i+1)%len(c)],'quote':q[(v,c[(i+1)%len(c)])]} for i,v in enumerate(c)]},open(sys.argv[2],'w'),indent=1,ensure_ascii=False)
    print('start/end',c[:4],c[-3:])
