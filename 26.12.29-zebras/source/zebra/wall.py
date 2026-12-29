# The wall: 1,905 census zebras, one tile each, 15 x 127, 3:2 tiles. The first ten ride the belt and are tiles in row R0, columns 0-9.
import json,random,sys,numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
A={a['id']:a for a in json.load(open('instances_train2020.json'))['annotations']}
FL={int(k):v for k,v in json.load(open('flanks.json')).items()}; R=json.load(open('../video/tiles.json'))
TEN=[3938,3499,2951,3783,5838,2707,6612,3523,303,3940]; R0=8; MEAN,STD=112.,62.
C0,C1,Q0,Q1=6,13,5,12                                # columns and rows kept large, round the tenth zebra
from scipy.ndimage import gaussian_filter
def tone(r,std=STD,flat=0.):
    """same average brightness and contrast for every flank; flat evens out sky, hide and grass inside a tile"""
    a=np.asarray(r.convert('RGB'),'f4'); l=a@np.array([.299,.587,.114],'f4')
    if flat: lo=gaussian_filter(l,a.shape[0]*.22,mode='nearest'); a=a-(lo-l.mean())[...,None]*flat; l=a@np.array([.299,.587,.114],'f4')
    b=(a-l.mean())*np.clip(std/max(l.std(),1),.6,2.6)+MEAN
    for _ in range(3): b=b+(MEAN-(np.clip(b,0,255)@np.array([.299,.587,.114],'f4')).mean())
    return Image.fromarray(np.clip(b,0,255).astype('u1'))
def belt(i,wide=False):
    X,Y,cw=FL[i]; X,Y,cw=X+cw*.06,Y+cw*.012,cw*.88; h=cw*1056/1296; W=1296
    if wide: X-=cw/9; cw*=11/9; W=1584
    im=Image.open(f'keep/full/{i}.jpg'); assert X>=0 and X+cw<=im.width,(i,X,cw,im.width)
    return tone(im.crop((X,Y,X+cw,Y+h)).resize((W,1056),3))
FLAT=.25
def natural(r):
    """the photo as it is, a touch more contrast, brought to the common brightness"""
    a=np.asarray(r.convert('RGB'),'f4'); s=(a@np.array([.299,.587,.114],'f4')).std(); return tone(r,float(np.clip(s*1.25,46,70)),FLAT)
def tile(n):
    _,i,p,(x,y,W,H)=R[n]; im=Image.open(p).convert('RGB'); w,h=im.size; c=im.crop((x*w,y*h,(x+W)*w,(y+H)*h)); return natural(c.resize((216,144),3)),natural(c.resize((864,576),3)) if n in NEAR else None
NEAR=set()
def main():
    global NEAR
    ten=[A[i]['name'] for i in TEN]; rest=sorted(n for n in R if n not in ten); random.Random(1905).shuffle(rest)
    # weakest pictures go to the middle of the scroll, so the opening and closing rows are clean
    s=sorted(rest,key=lambda n:R[n][0]); weak=set(s[:700]); good=[n for n in rest if n not in weak]; weak=[n for n in rest if n in weak]
    k=22*15-10; m=len(rest)-k; tail=17*15; side=[n for n in good if A[R[n][1]]['viewpoint'] in('left','right') and R[n][3][2]>.6 and min(A[R[n][1]]['bbox'][2:])>=300]; end=side[:tail]; e=set(end); good=[n for n in good if n not in e]; head=good[:k]; mid=good[k:]+weak; random.Random(6).shuffle(mid); o=head+mid+end
    order=o[:R0*15]+ten+o[R0*15:]
    # faces, rears, blurred or half-sky tiles picked out by eye in the rows that come to rest: each trades places with a clean side view from mid-scroll
    bad=[(105,6),(105,12),(106,4),(106,13),(108,0),(108,1),(108,5),(108,14),(109,4),(109,5),(110,6),(110,7),(110,9),(111,6),(111,9),(114,9),(115,13),(117,0),(117,3),(117,14),(118,3),(118,11),(118,12),(119,5),(119,7),(123,4),(125,3),(125,13)]
    clean=sorted((q for q in range(30*15,100*15) if A[R[order[q]][1]]['viewpoint'] in('left','right') and min(A[R[order[q]][1]]['bbox'][2:])>=250),key=lambda q:-R[order[q]][0])
    for (r,c),q in zip(bad,clean): order[r*15+c],order[q]=order[q],order[r*15+c]
    assert len(order)==len(set(order))==1905==len(R)
    json.dump(order,open('../video/wall-order.json','w')); NEAR={order[r*15+c] for r in range(Q0,Q1) for c in range(C0,C1)}
    global tile_
    L=Image.new('RGB',(15*216,127*144)); B=Image.new('RGB',((C1-C0)*864,(Q1-Q0)*576))
    with ProcessPoolExecutor(8,initializer=init,initargs=(NEAR,)) as ex: T=dict(zip(order,ex.map(tile,order,chunksize=20)))
    tenth=belt(TEN[9],True)
    for q,n in enumerate(order):
        r,c=divmod(q,15); a,b=T[n]
        if q==R0*15+9: a,b=tenth.resize((216,144),3),tenth.resize((864,576),3)
        L.paste(a,(c*216,r*144))
        if b and Q0<=r<Q1 and C0<=c<C1: B.paste(b,((c-C0)*864,(r-Q0)*576))
    np.save('../video/w3.npy',np.asarray(L)); np.save('../video/w12.npy',np.asarray(B)); np.save('../video/w22.npy',np.asarray(tenth)); np.save('../video/w15.npy',np.asarray(L.resize((1620,127*72),Image.BOX)))
    F=Image.new('RGB',(12960,1056)); [F.paste(belt(i),(j*1296,0)) for j,i in enumerate(TEN)]; np.save('../video/belt.npy',np.asarray(F))
def init(n):
    global NEAR; NEAR=n
if __name__=='__main__':
    if len(sys.argv)>1: FLAT=float(sys.argv[1])
    main()
