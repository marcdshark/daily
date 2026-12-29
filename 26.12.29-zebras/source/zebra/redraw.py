# Redraws the hero zebra (sighting 2898) so its own stripes carry Code 128 `1906`.
# No image model: stripe edges are traced on the photo, moved and forked, and every new hair is hide from the same row.
import sys,json,datetime,numpy as np
from PIL import Image,ImageFilter,ImageDraw
from scipy.ndimage import gaussian_filter1d as g1,gaussian_filter as g2,map_coordinates
from scanlib import W1906,read,harsh
from trace import ink
H,W=1350,1080
E=np.r_[0,np.cumsum(W1906)]
# left/right edges of the eight flank stripes at y=640; s0 stays, s1..s7 carry the code
SEED=[(640,174,209),(640,267,310),(640,369,409),(640,469,521),(640,585,642),(640,714,776),(640,855,921),(800,944,991)]
TOP,BOT=300,1068
def track(k):
    """follow each edge up and down from y=640; past where it ends, carry on along its last slope"""
    out=np.zeros((len(SEED),2,H))
    for i,s in enumerate(SEED):
        Y0=s[0]
        for j,x0 in enumerate(s[1:]):
            sign=-1 if j==0 else 1     # k goes + to - at a left edge
            for step in (-1,1):
                x=float(x0); v=0.; y=Y0; lost=False; out[i,j,Y0]=x
                while 0<=y+step<H:
                    y+=step; p=x+v
                    if not lost and 6<p<W-7:
                        a=int(round(p)); q=np.arange(a-6,a+7); r=k[y,np.clip(q,0,W-1)]
                        z=[q[n]+r[n]/(r[n]-r[n+1]) for n in range(12) if r[n]*sign*-1>0>=r[n+1]*sign*-1]
                        if z: n=min(z,key=lambda t:abs(t-p)); v=.9*v+.1*(n-x); x=n
                        else: x=p; lost=lost or abs(y-Y0)>200
                    else: x=p; lost=True
                    out[i,j,y]=x
    return g1(out,6,axis=2,mode='nearest')
def belly():
    m=Image.new('L',(W,H),255); ImageDraw.Draw(m).polygon([(130,1003),(170,1000),(200,1007),(262,1021),(330,1041),(395,1058),(470,1064),(530,1064),(600,1060),(670,1053),(737,1039),(782,1019),(838,996),(880,974),(940,939),(990,901),(1008,883),(1035,858),(1050,833),(1080,798),(1080,1350),(130,1350)],fill=0)
    return np.asarray(m.filter(ImageFilter.GaussianBlur(2)),float)/255

# which bars of the code each original stripe becomes; bars in no stripe are new thin ones that start as a point in a light gap
OWN={1:(0,1),2:(2,),3:(4,5),4:(6,7),5:(9,10),6:(12,),7:(13,14,15)}
P=dict(da=12,db=12,full=700,soft=2.4,rag=1.1,wob=2.0,
  slit={0:462,4:334,6:548,9:398,13:500,14:612},  # y where the light slit right of bar n opens
  tip={3:585,8:372,11:505},                      # y where a new bar starts
  blunt=dict(slit=10.,tip=10.),swell=8.,grow=230,          # width at the rounded top, and how long it takes to reach full width
  drop=935,                                      # below this each stripe falls the way the original one beside it does
  end={4:1012,8:964,10:1034})                    # thin bars that fade out before the belly edge
def edges(t,p,rng,amount=1.):
    """x of all 32 bar edges for every row. amount: 0 the untouched zebra, 1 the redrawn one; one number, or one per bar"""
    y=np.arange(H); A=np.repeat(np.ones(16)*amount,2)
    a=t[1,0]+p['da']; b=t[7,1]-p['db']; code=a+(b-a)*(E[:,None]/57.)
    # the belly: hold the code's own x at `drop`, then add the drift of the nearest original stripes
    d0=p['drop']; mid=t.mean(1); m0=np.maximum.accumulate(mid[1:8,d0]); g=np.clip(np.gradient(mid[1:8],axis=1),-2.,2.); dr=np.cumsum(g,1); dr=dr-dr[:,d0][:,None]
    low=np.stack([code[e,d0]+np.array([np.interp(code[e,d0],m0,dr[:,yy]) for yy in y]) for e in range(32)])
    k=np.clip((y-d0+75)/150,0,1); k=k*k*(3-2*k); code=code*(1-k)+low*k
    org=np.zeros((32,H)); start=np.zeros(32)
    for s,bs in OWN.items():
        L,R=t[s]; e0,e1=2*bs[0],2*bs[-1]+1
        org[e0],org[e1]=L,R; start[e0]=start[e1]=min([p['slit'][n] for n in bs[:-1]] or [430])
        for n in bs[:-1]:
            f=(E[2*n+1]+E[2*n+2]-2*E[e0])/2/(E[e1]-E[e0]); org[2*n+1]=org[2*n+2]=L+(R-L)*f; start[2*n+1]=start[2*n+2]=min(p['slit'][n],start[e0]+40)
    for n,yt in p['tip'].items():
        l,r=org[2*n-1],org[2*n+2]; f=(E[2*n]+E[2*n+1]-2*E[2*n-1])/2/(E[2*n+2]-E[2*n-1]); org[2*n]=org[2*n+1]=l+(r-l)*f; start[2*n]=start[2*n+1]=min(yt,480)
    X=np.zeros((32,H))
    for e in range(32):
        u=np.clip((y-start[e])/(p['full']-start[e]),0,1); w=u*u*(3-2*u)
        X[e]=org[e]+(code[e]-org[e])*w*A[e]
    # forks: a blunt round top, then a slow V out to the code's width
    items=[(2*n+1,2*n+2,v,p['blunt']['slit']) for n,v in p['slit'].items()]+[(2*n,2*n+1,v,p['blunt']['tip']) for n,v in p['tip'].items()]
    for e0,e1,yt,bw in items:
        c=(X[e0]+X[e1])/2; full=code[e1]-code[e0]; amt=(A[e0]+A[e1])/2; q=np.clip((y-yt)/9.,0,1); u=np.clip((y-yt)/p['grow'],0,1)
        lean=np.sqrt(1+np.gradient(g1(c,8))**2)       # the same thickness on a slanting stripe
        wd=(bw*lean+(full-bw*lean)*u*u*(3-2*u)+p['swell']*np.sin(np.pi*u**.8))*np.sqrt(np.clip(1-(1-q)**2,0,1))*amt
        X[e0]=c-wd/2; X[e1]=c+wd/2
    for e in range(32): X[e]+=p['wob']*g1(rng.standard_normal(H),30)*10*np.clip((y-start[e])/60,0,1)*np.clip(A[e],0,1)
    for n,ye in p['end'].items():                     # a thin bar that dies out, narrowing to a round end
        c=(X[2*n]+X[2*n+1])/2; h=(X[2*n+1]-X[2*n])/2; q=np.clip((ye-y)/50.,0,1); f=1+(np.sqrt(1-(1-q)**2)*(.55+.45*q)-1)*np.clip(A[2*n],0,1); X[2*n]=c-h*f; X[2*n+1]=c+h*f
    for n,yt in p['slit'].items():                    # a closed slit: the two bars overlap, so no seam shows
        c=(X[2*n+1]+X[2*n+2])/2; shut=(X[2*n+2]<=X[2*n+1]+1)|(y<=yt+1); X[2*n+1]=np.where(shut,c+9,X[2*n+1]); X[2*n+2]=np.where(shut,c-9,X[2*n+2])
    return X
def ramp(k,x,soft): return 1/(1+np.exp(np.clip(-(x-k)/soft*1.8,-50,50)))
def tri(x,l,r):
    """fold x back and forth into [l,r]"""
    w=np.maximum(r-l,1.); u=np.mod(x-l,2*w); return l+np.where(u>w,2*w-u,u)
def render(im,t,X,p,body):
    """pure light hide and pure dark hide everywhere, each borrowed from the nearest hide on the same row; the edges choose between them"""
    src=np.asarray(im,float); x=np.arange(W)[None,:]; pad=7
    y=np.arange(H)[:,None]*np.ones((1,W)); xs=np.repeat(x*1.,H,0)
    S=t[:,:,:,None]                                  # stripes, side, row, 1
    xd=xs.copy(); cand=[]; own=np.ones((H,W))         # light layer: hide slid sideways from the gap on either side, cross-faded, never mirrored
    for i in range(8):
        L,R=S[i]; m=(L+R)/2; D=(m-L)+2*pad+8
        own*=1-ramp(L-pad-4,xs,3)*(1-ramp(R+pad+4,xs,3))
        wl=ramp(L-pad-4,xs,3)*(1-ramp(m,xs,9)); wr=ramp(m,xs,9)*(1-ramp(R+pad+4,xs,3))
        off=(R+D+pad>W-2)|(i==7)                               # nothing to the right inside the frame: take it all from the left
        cand+=[(wl,xs-D),(wr*off,xs-(R-L)-2*pad-8),(wr*~off,xs+D)]
    f3=g2(np.random.default_rng(3).standard_normal((H,W)),2)*40
    for i in range(-1,8):                            # dark layer in each original gap
        if i<0: continue
        L=S[i][1]; R=S[i+1][0] if i<7 else np.full((H,1),W+60.); m=(L+R)/2
        q=min(pad,7); ins=(xs>L-q)&(xs<R+q)
        wa=np.maximum(L-S[i][0]-2*q,6); fl=L-q-1-np.mod(L-q-1-(xs-wa),wa)
        if i<7: wb=np.maximum(S[i+1][1]-R-2*q,6); fr=R+q+1+np.mod(xs+wb-(R+q+1),wb); fr=np.where(fr>W-2,fl,fr)
        else: fr=fl
        xd=np.where(ins,np.where(xs+f3<m,fl,fr),xd)
    get=lambda xx:np.stack([map_coordinates(src[...,c],[y,np.clip(xx,0,W-1)],order=1) for c in range(3)],2)
    clean=src.copy()
    for cx,cy,rr,dx,dy in ((384,421,24,20,66),(380,842,20,-6,48)):
        g=np.clip(1.6-np.hypot(xs-cx,y-cy)/rr,0,1)[...,None]; clean=clean*(1-g)+np.roll(np.roll(src,-dy,0),-dx,1)*g
    get2=lambda xx:np.stack([map_coordinates(clean[...,c],[y,np.clip(xx,0,W-1)],order=1) for c in range(3)],2)
    ok=lambda xx:np.clip(map_coordinates(g2(body,2),[y,np.clip(xx,0,W-1)],order=1)*10-9,0,1)
    own=own*ok(xs); soft_=lambda v,m,s:np.stack([g2(v[...,c]*m,s) for c in range(3)],2)/(g2(m,s)+1e-6)[...,None]
    base=soft_(src,own+1e-5,14); dk=(1-own)*0+np.max([ramp(S[i][0]+pad,xs,2)*(1-ramp(S[i][1]-pad,xs,2)) for i in range(8)],0)*ok(xs)
    dbase=soft_(src,dk+1e-5,14)
    light=src*own[...,None]+base*.02; tot=own+.02
    for w,xx in cand: w=w*ok(xx); light=light+get2(xx)*w[...,None]; tot=tot+w
    light=light/tot[...,None]; v=ok(xd)[...,None]; dark=get(xd)*v+dbase*(1-v)
    k=np.clip((np.arange(H)-955)/25.,0,1)[:,None,None]; dark=dark*(1-k)+np.roll(dark,90,0)*k   # near the belly the stripes are too thin to borrow from: use the hair 90 px higher
    rn=np.random.default_rng(7); f=g2(rn.standard_normal((H,W)),(1.3,2.6)); f=f/f.std()*p['rag']*(1-.35*np.clip((y-600)/100,0,1)); xj=xs+f; f2=g2(rn.standard_normal((H,W)),(1,1.3)); yt_=y+f2/f2.std()*2; yj=y+f2/f2.std()*.6*(y<960)   # ragged hair along every new edge
    at=lambda e:np.interp(yj,np.arange(H),X[e])
    ink_=np.zeros((H,W))
    for n in range(16):
        L,R=at(2*n),at(2*n+1); fade=ramp(p['tip'][n]+2,yt_,2) if n in p['tip'] else 1.
        fade=fade*(at(2*n+1)-at(2*n)>1)
        ink_=np.maximum(ink_,ramp(L,xj,p['soft'])*(1-ramp(R,xj,p['soft']))*fade)
    for n,v in p['slit'].items():                     # ragged tops for the light forks
        ink_=np.maximum(ink_,ramp(at(2*n),xj,p['soft'])*(1-ramp(at(2*n+3),xj,p['soft']))*(1-ramp(v+2,yt_,2))*(y>v-20))
    # only touch what moved: between stripe s0 and the stripe after s7, below the first fork, on the body
    lo=np.maximum(t[0,1],np.where(np.arange(H)>880,150+(np.arange(H)-880)*.3,0))[:,None]+10; hi=t[7,1][:,None]+24
    old=np.zeros((H,W))
    for i in range(1,8): old=np.maximum(old,ramp(np.interp(yj,np.arange(H),t[i,0]),xj,p['soft'])*(1-ramp(np.interp(yj,np.arange(H),t[i,1]),xj,p['soft'])))
    M=np.clip(g2((np.abs(ink_-old)>.08).astype(float),3)*6,0,1)*np.clip((xs-lo)/8,0,1)*np.clip((hi-xs)/6,0,1)*body*(y>TOP)
    out=dark*ink_[...,None]+light*(1-ink_[...,None])
    return np.clip(src*(1-M[...,None])+out*M[...,None],0,255).astype('u1')
def log(name,p,res):
    """every version that gets put in front of the scanner is counted here"""
    n=sum(1 for _ in open('tries.jsonl'))+1 if __import__('os').path.exists('tries.jsonl') else 1
    open('tries.jsonl','a').write(json.dumps([n,datetime.datetime.now().isoformat(timespec='seconds'),name,p,res])+'\n'); return n
if __name__=='__main__':
    im=Image.open('hero-2898.png').convert('RGB'); t=track(ink())
    a=render(im,t,edges(t,P,np.random.default_rng(1906)),P,belly())
    r={'png':read(a),'harsh':read(harsh(a))}; print('try',log(sys.argv[1],P,r),r)
    Image.fromarray(a).save(sys.argv[1])
