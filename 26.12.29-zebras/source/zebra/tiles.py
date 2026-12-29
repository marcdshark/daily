# Which picture stands for each zebra on the wall: every sighting on disk, several 3:2 crops of each, scored for how much of the crop is stripes
import json,os,sys,numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
from scipy.ndimage import gaussian_filter as g
A={a['id']:a for a in json.load(open('instances_train2020.json'))['annotations']}; IDX=json.load(open('keep/index.json'))['ids']
def sources():
    s={n:[(i,f'keep/ids/{n}.jpg')] for n,i in IDX.items()}
    for d,p in (('close','near-'),('keep/more','')):
        for f in (os.listdir(d) if os.path.isdir(d) else []):
            i=int(f[len(p):-4]) if f.startswith(p) else -1
            if i in A and A[i]['name'] in s and i not in [q for q,_ in s[A[i]['name']]]: s[A[i]['name']].append((i,f'{d}/{f}'))
    return s
def stripes(c):
    """0-1: share of the 6 x 4 cells of the crop that hold strong light-dark stripes and no leaf or grass colour"""
    a=np.asarray(c.convert('RGB').resize((144,96),Image.BOX),'f4'); l=a.mean(2); lo=g(l,9); hi=g(l,1.0); sd=np.sqrt(g((hi-lo)**2,5))
    # stripes stay correlated along their length; grass doesn't: compare energy at stripe scale with energy at hair scale
    fine=np.sqrt(g((l-hi)**2,5)); chroma=g(a.max(2)-a.min(2),5); q=np.clip((sd-20)/22,0,1)*np.clip((sd/(fine+3)-1.5)/2.,0,1)*np.clip((85-chroma)/40,0,1)
    return float(np.sort(q[8:88:16,12:132:20].ravel()).mean()*.75+.25*np.sort(q[8:88:16,12:132:20].ravel())[:8].mean())
def box(w,h,cw,cx=.5,up=.25):
    W=w*cw; H=W/1.5
    if H>h*.95: H=h*.95; W=H*1.5
    if W>w: W=w; H=W/1.5
    return cx*w-W/2,(h-H)*up,W,H
def best(job):
    """the look's crop (middle of the box, with a little back and belly) of the sighting that shows most zebra; other crops only when that one is mostly not zebra"""
    n,src=job; out=[]
    for i,p in src:
        im=Image.open(p); im.draft('RGB',(800,800)); im=im.convert('RGB'); w,h=im.size; v=A[i]['viewpoint']; side=1. if v in('left','right') else .7 if 'left' in v or 'right' in v else .45
        size=min(1.,max(A[i]['bbox'][2:])/500)
        for pen,cw,cx,up in ((1,.62,.5,.3),(.8,.62,.5,.12),(.8,.62,.5,.5),(.78,.52,.5,.3),(.75,.45,.42,.25),(.75,.45,.58,.25),(.65,.38,.5,.25),(.65,.38,.5,.5)):
            x,y,W,H=box(w,h,cw,cx,up); x=min(max(x,0),w-W); c=im.crop((int(x),int(y),int(x+W),int(y+H))); q=stripes(c); out.append(((min(q,.45)+.15*q)*pen*side*(.6+.4*size),i,p,(x/w,y/h,W/w,H/h)))
    return n,max(out)
if __name__=='__main__':
    s=sources(); print('IDs',len(s),'pictures',sum(map(len,s.values())))
    with ProcessPoolExecutor(8) as ex: r=dict(ex.map(best,s.items(),chunksize=8))
    json.dump(r,open('../video/tiles.json','w')); v=sorted((x[0],n) for n,x in r.items()); q=np.array([x for x,_ in v]); print(np.percentile(q,[1,5,10,25,50,90]).round(2))
    S=Image.new('RGB',(16*120,14*80))
    for k,(_,n) in enumerate(v[:224]):
        _,i,p,(x,y,W,H)=r[n]; im=Image.open(p).convert('RGB'); w,h=im.size; S.paste(im.crop((int(x*w),int(y*h),int((x+W)*w),int((y+H)*h))).resize((118,78)),(k%16*120,k//16*80))
    S.save(sys.argv[1]); print('score at row ends',[round(v[k][0],2) for k in range(15,224,16)]); json.dump([n for _,n in v],open('../video/worst.json','w'))
