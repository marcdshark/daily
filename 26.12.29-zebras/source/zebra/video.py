# The whole video, frame by frame from its frame number. python video.py out.mp4 [crf]   |   python video.py still <frame> out.png
import json,subprocess,sys,os,numpy as np,zxingcpp
from functools import lru_cache
from concurrent.futures import ProcessPoolExecutor
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from scipy.ndimage import uniform_filter1d,gaussian_filter
V=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../video/')
W,H,TOP,FPS,N=1080,1350,1056,60,960
HIDE=np.array([244,239,230])/255; RED=np.array([.86,.02,.08]); DARK=np.array([.05,.043,.04])
ROW=22; EAN=zxingcpp.create_barcode('290190500000',zxingcpp.BarcodeFormat.EAN13).text
Y_,X_=np.mgrid[0:H,0:W].astype('f4'); SAG=8*np.sin(np.pi*X_/W)
clamp=lambda x,a=0.,b=1.:max(a,min(b,x))
smooth=lambda u:(lambda u:u*u*(3-2*u))(clamp(u))
# ---------- type
def font(h):
    F=lambda s:ImageFont.truetype('/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf',s)
    return F(int(1000*h/-F(1000).getbbox('E',anchor='ls')[1]))
def words(items):
    """items: (x, baseline, text, cap height, anchor). Digits sit in cells of one width, so the counter doesn't jitter"""
    m=Image.new('L',(W,H)); d=ImageDraw.Draw(m)
    for x,y,t,h,a,tab in items:
        f=font(h)
        if not tab: d.text((x,y),t,font=f,fill=255,anchor=a); continue
        cell=max(d.textlength(c,font=f) for c in '0123456789')
        for c in t:
            if c.isdigit(): d.text((x+cell/2,y),c,font=f,fill=255,anchor='ms'); x+=cell
            else: d.text((x,y),c,font=f,fill=255,anchor='ls'); x+=d.textlength(c,font=f)
    return np.asarray(m,'f4')/255
def beepwords(scale,label):
    h=212*scale; d=ImageDraw.Draw(Image.new('L',(8,8))); w=d.textlength('BEEP',font=font(212)); y=1312+(h-212)/2
    if not label: return [(540,y-3,'BEEP',h,'ms',0)]
    return [(56,y,'BEEP',h,'ls',0)]+[(56+w*scale+48,yy,t,60,'ls',0) for yy,t in ((1160,'READS 1906'),(1236,'REDRAWN BY'),(1312,'OPUS 5.6'))]
def fit(t,width):
    h=100; d=ImageDraw.Draw(Image.new('L',(8,8)))
    return h*width/d.textlength(t,font=font(h))
# ---------- pictures
@lru_cache(None)
def hero(which='photo'):
    """the hero with the zebra behind it soft and dark. 'photo' at the original's own 1248 x 1560; anything else is a 1080 still"""
    if which=='photo': im=Image.open('keep/full/2898.jpg').convert('RGB').crop((837,440,2085,2000))
    else: im=Image.open(which).convert('RGB')
    k=im.width/W; m=Image.new('L',im.size); ImageDraw.Draw(m).polygon([(a*k,b*k) for a,b in ((-9,-9),(-9,62),(60,60),(170,50),(400,42),(600,20),(800,2),(800,-9))],fill=255)
    m=np.asarray(m.filter(ImageFilter.GaussianBlur(3*k)),'f4')[...,None]/255; a=np.asarray(im,'f4'); b=np.asarray(im.filter(ImageFilter.GaussianBlur(5*k)),'f4')*.5
    return Image.fromarray(np.clip(a*(1-m)+b*m,0,255).astype('u1'))
def zoomed(im,s,cy=528):
    """push in by s around (540, cy)"""
    k=im.width/W; w,h=W/s,H/s; x,y=540-540/s,cy-cy/s
    return np.asarray(im.resize((W,H),Image.BICUBIC,box=(x*k,y*k,(x+w)*k,(y+h)*k)),'f4')/255
@lru_cache(None)
def label():
    """an ordinary shop barcode on white label paper, lit from the left"""
    import numpy as np
    a=np.asarray(zxingcpp.create_barcode(EAN,zxingcpp.BarcodeFormat.EAN13).to_image(scale=1)); r=a[a.shape[0]//3]<128; i=np.flatnonzero(r); r=r[i[0]:i[-1]+1]; assert len(r)==95
    S=2; m=10.0*S; x0=(W*S-95*m)/2; rng=np.random.default_rng(5); im=Image.new('L',(W*S,H*S),255); d=ImageDraw.Draw(im)
    for j,b in enumerate(r):
        long=j<3 or 45<=j<50 or j>=92
        if b: d.rectangle((x0+j*m,-9,x0+(j+1)*m-1,(975 if long else 925)*S),fill=0)
    f=font(62*S)
    for g,c0,c1 in ((EAN[1:7],3,45),(EAN[7:],50,92)):
        for q,c in enumerate(g): d.text((x0+(c0+(c1-c0)*(q+.5)/6)*m,1003*S),c,font=f,fill=0,anchor='ms')
    d.text((x0/2-2*S,1003*S),EAN[0],font=f,fill=0,anchor='ms')
    ink=1-np.asarray(im,'f4')/255; ink=gaussian_filter(ink,1.4)
    fib=gaussian_filter(rng.standard_normal(ink.shape),(2,5)); fib/=fib.std(); big=gaussian_filter(rng.standard_normal((H//4,W//4)),12); big=np.asarray(Image.fromarray((big/big.std()).astype('f4')).resize((W*S,H*S),3))
    x=np.linspace(0,1,W*S)[None]; light=(.90-.26*x)*(1-.5*np.exp(-(x/.012)**1))*(1-.6*np.exp(-((1-x)/.016)))
    paper=light*(1+.016*fib+.022*big); out=paper*(1-ink)+(.075+.012*fib)*ink
    col=np.stack([out*1.0,out*.985,out*.95],2)
    return Image.fromarray(np.clip(col*255,0,255).astype('u1'))
# ---------- shot 3: the belt, then one camera over the wall. Wall units: a tile is 72 x 48
T_=[0,.5,1,1.5,2,2.25,2.5,2.75,3,3.25]; PULL=3.5; WIDE=4.25; PUSH=6.4; END=7.; R0=8
VMAX=float(os.environ.get('VMAX','52')); DROP=.1; SLOW=20.; RAMP=.1    # wall px a frame at full scroll, and how long it takes to reach it
Y0,Y1=528.,5568.; STOP=6.4                         # camera height at 100%: first 22 rows, last 22 rows; when the scroll has come to rest
BLUR=float(os.environ.get('BLUR','.25')); BP=float(os.environ.get('BP','2'))     # frames of shutter: on the scroll, on the pull-back
def belt(t):
    """which zebra is in the middle, in tiles, t seconds after 4.0"""
    k=max(i for i,v in enumerate(T_) if v<=max(t,0))
    if k==9: return 9.
    dur=.26 if k<4 else .16; return k+smooth((t-(T_[k+1]-dur))/dur)
@lru_cache(None)
def scroll():
    """camera height for every quarter frame of 7.5-12 s: up to full speed at once, steady, a quick drop to SLOW, then an ease-out to a stop at STOP"""
    n=int((END-PULL)*240); t=np.arange(n)/240; q=np.clip((t-(WIDE-PULL))/RAMP,0,1); up=q*q*(3-2*q)
    def path(e):
        d=np.clip((t-(STOP-PULL-e-DROP))/DROP,0,1); d=d*d*(3-2*d); x=np.clip((t-(STOP-PULL-e))/e,0,1)
        return np.r_[0,np.cumsum(up*((1-d)*VMAX+d*SLOW*(1-x)**2))]/4
    lo,hi=.05,1.6
    for _ in range(40):
        m=(lo+hi)/2; lo,hi=(m,hi) if path(m)[-1]>Y1-Y0 else (lo,m)
    p=path(hi); assert abs(p[-1]-(Y1-Y0))<3,(p[-1],Y1-Y0); print('steady scroll, frames',round((4+WIDE+RAMP)*60),'to',round((4+STOP-hi-DROP)*60),'| ease-out',round(hi,2),'s',file=sys.stderr); return p
def cam(t):
    """centre x, centre y, zoom"""
    u=smooth((t-PULL)/(WIDE-PULL)); w=clamp((t-PUSH)/(END-PUSH)); w=w**3*(10-15*w+6*w*w)
    z=22*(1/22)**u*1.5**w*(1+.01*clamp((t-END)/1.)); s=float(np.interp((t-PULL)*240,np.arange(len(scroll())),scroll()))
    q=(1/z-1/22)/(1-1/22) if t<WIDE else 1.; cx,cy=9.5*72,(R0+.5)*48
    y=cy+(Y0-cy)*q+s; return cx+(540-cx)*q,y+(528-528/z if t>=WIDE else 0),z   # the push-in is anchored on the bottom edge, so the last row stays in
@lru_cache(None)
def arr(n): return np.load(V+n,mmap_mode='r')
def view(a,k,cx,cy,z,x0=0,y0=0):
    """what the camera sees of wall picture a, drawn at k pixels per wall unit, whose corner is at wall x0, y0"""
    x1,y1,x2,y2=(cx-540/z-x0)*k,(cy-528/z-y0)*k,(cx+540/z-x0)*k,(cy+528/z-y0)*k; X1,Y1,X2,Y2=[int(np.floor(v)) for v in (x1-4,y1-4,x2+5,y2+5)]
    sub=np.zeros((Y2-Y1,X2-X1,3),'u1'); sub[:]=(13,11,10); sx1,sy1,sx2,sy2=max(X1,0),max(Y1,0),min(X2,a.shape[1]),min(Y2,a.shape[0])
    if sx2>sx1 and sy2>sy1: sub[sy1-Y1:sy2-Y1,sx1-X1:sx2-X1]=a[sy1:sy2,sx1:sx2]
    k_=(x2-x1)/W; return np.asarray(Image.fromarray(sub).resize((W,TOP),Image.BICUBIC,box=(x1-X1,y1-Y1,x2-X1,y2-Y1)),'f4')
def look3(cx,cy,z):
    if z<=1.52: return view(arr('w15.npy'),1.5,cx,cy,z)
    if z<=3.6: return view(arr('w3.npy'),3,cx,cy,z)
    o=view(arr('w12.npy'),12,cx,cy,z,6*72,5*48)
    if z>9:                                          # the tenth zebra itself, at the belt's own sharpness
        al=clamp((z-9)/4); b=view(arr('w22.npy'),22,cx,cy,z,9*72,R0*48); X=(np.arange(W)+.5-540)/z+cx; Y=(np.arange(TOP)+.5-528)/z+cy
        m=((X>9*72)&(X<10*72))[None]*((Y>R0*48)&(Y<(R0+1)*48))[:,None]*al; o=o*(1-m[...,None])+b*m[...,None]
    return o
def wallpix(t):
    if t<PULL:                                       # on the belt: a full frame of shutter and a little more, shrinking as the zebra slows
        a=arr('belt.npy'); p=belt(t); v=(belt(t+.5/FPS)-belt(t-.5/FPS))*1296; x=int(round((p+.5)*1296-540)); sp=abs(v)
        k=max(i for i,e in enumerate(T_) if e<=max(t,0)); left=(T_[k+1]-t)*FPS if k<9 else 99; w=int(sp+95*smooth(sp/60)*smooth((left-1)/5))|1; h=w//2+1
        i=np.clip(np.arange(x-h,x+W+h),0,a.shape[1]-1); s=np.asarray(a[:,i[0]:i[-1]+1],'f4'); s=s[:,i-i[0]]
        return (uniform_filter1d(s,w,axis=1) if w>1 else s)[:,h:h+W]
    d_=.5*(BP+(BLUR-BP)*smooth((t-WIDE+.1)/.15)); c=[cam(t+d/FPS) for d in (-d_,d_)]; mv=max(np.hypot(c[1][0]-c[0][0],c[1][1]-c[0][1])*c[0][2],abs(np.log(c[1][2]/c[0][2]))*540); n=int(clamp(np.ceil(mv/2.5),1,24)); out=0
    for j in range(n): out=out+look3(*cam(t+((j+.5)/n-.5)*2*d_/FPS))
    return out/n
@lru_cache(None)
def counts():
    """the number on screen, one per frame of 4.0-12.0 s: the different zebras of which at least half a tile has been in view"""
    seen=set(); out=[]
    for f in range(480):
        t=f/FPS
        if t<PULL: seen|={R0*15+i for i in range(int(np.floor(belt(t)+1e-6))+1)}
        else:
            cx,cy,z=cam(t); a=np.abs((np.arange(15)+.5)*72-cx)<=540/z; b=np.abs((np.arange(127)+.5)*48-cy)<=528/z
            seen|={int(r*15+c) for r in np.flatnonzero(b) for c in np.flatnonzero(a)}
        out.append(len(seen))
    return out
@lru_cache(None)
def heromean():
    a=zoomed(hero(),1.)[:TOP]; l=a@np.array([.299,.587,.114],'f4'); return float(l.mean())
# ---------- light, line, strip
def finish(a,f,ly=None,light=300.,fall=1.,line=1.,strip=None,mask=None,lift=True):
    short=a.shape[0]==TOP
    if short: a=np.concatenate([a,np.zeros((H-TOP,W,3),'f4')])
    if lift: a=np.clip((a-.04)*1.1,0,1)
    a=a*(1-.45*fall*np.clip(np.abs(Y_-light-SAG)/900,0,1))[...,None]
    if ly is not None and line>0:
        d=np.abs(Y_-ly-SAG); g=np.exp(-d/55)[...,None]*line; b=np.exp(-(d/11)**2)[...,None]*line; c=np.exp(-(d/3.2)**2)[...,None]*line
        a=a*(1-.75*g*np.array([0,1,1],'f4'))+g*np.array([.4,0,.02],'f4')*(.3+a); a=a*(1-b)+b*np.array([1,.05,.08],'f4'); a=a*(1-c)+c*np.array([1,.9,.86],'f4')
    k=np.clip((Y_-1040)/40,0,1)[...,None]; a=a.copy(); ground=GROUND(); a[TOP if short else 1064:]=ground[TOP if short else 1064:]
    a=a*(1-k*.86)+k*.86*DARK
    if strip=='red': a[TOP:]=RED*(.92+.08*a[TOP:])
    if mask is not None: a=a*(1-mask[...,None])+mask[...,None]*HIDE
    g=np.random.default_rng(1000+f).standard_normal((H,W),'f4')*.018
    return (np.clip(a+g[...,None],0,1)*255+.5).astype('u1')
@lru_cache(None)
def GROUND(): return zoomed(hero(),1.)*.6
@lru_cache(None)
def morph(k):
    if k==0: return Image.open('hero-2898.png').convert('RGB')
    im=Image.open(V+f'morph/{k:03d}.png').convert('RGB')
    return Image.blend(morph(0),im,k/8) if k<8 else im
def soften(im):                                      # the same darkened background as hero(), on a 1080 still
    m=np.asarray(BACK(),'f4')[...,None]/255; a=np.asarray(im,'f4'); b=np.asarray(im.filter(ImageFilter.GaussianBlur(5)),'f4')*.5
    return Image.fromarray(np.clip(a*(1-m)+b*m,0,255).astype('u1'))
@lru_cache(None)
def BACK():
    m=Image.new('L',(W,H)); ImageDraw.Draw(m).polygon([(-9,-9),(-9,62),(60,60),(170,50),(400,42),(600,20),(800,2),(800,-9)],fill=255); return m.filter(ImageFilter.GaussianBlur(3))
READY=6; F_BEEP1=150; F_BEEP2=852; STOP1,STOP2=540.,790.
def frame(f,bare=False):
    """bare: the same picture without line, words or red, for the scanner test"""
    t=f/FPS
    if t<2:
        u=clamp(t/1.5); y=300+800*(.45*u+.55*u*u); 
        return finish(zoomed(hero(),1+.02*smooth(t/2)),f,ly=y if t<1.5 else None,light=min(y,1000),mask=words([(540,1279,'DOES IT BEEP?',152,'ms',0)]))
    if t<4:
        u=clamp((t-2)/.5); y=-40+(STOP1+40)*(1-(1-u)**1.7); on=f>=F_BEEP1
        sc=1+.25*(1-clamp((f-F_BEEP1)/5))
        return finish(zoomed(label(),1+.03*(t-2)/2),f,ly=y,light=STOP1,strip='red' if on else None,mask=words(beepwords(sc,False)) if on else None,lift=False)
    if t<12:
        s=t-4; n=counts()[f-240]; a=wallpix(s)/255; z=cam(s)[2] if s>PULL else 22.
        near=clamp(np.log(z)/np.log(22)); l=(a@np.array([.299,.587,.114],'f4'))[...,None]; a=l+(a-l)*(.55+.45*near); a=np.clip(a-112/255+heromean(),0,1)
        dim=smooth((t-11)/.12)*.3; a=a*(1-dim)+.04*dim
        w=f'{n:,} ZEBRA'+('S' if n!=1 else '')
        return finish(a,f,ly=430.,light=430.,fall=near,line=smooth(1-(s-PULL)/.3),mask=words([(56,1184,w,96,'ls',1),(56,1312,'0 BEEPS',96,'ls',1)]))
    k=int(clamp(f-750,0,72)); im=soften(morph(k)); one=[(540,1253,'REDRAWN BY OPUS 5.6',fit('REDRAWN BY OPUS 5.6',950),'ms',0)]
    if bare: return finish(zoomed(im,1.),f,light=STOP2,strip=None)
    if f<822: return finish(zoomed(im,1.),f,light=300.,mask=words(one) if k>0 else None)
    u=clamp((f-822)/(F_BEEP2-822)); y=-40+(STOP2+40)*(1-(1-u)**1.7); on=f>=F_BEEP2
    return finish(zoomed(im,1+.02*smooth((f-F_BEEP2)/108),STOP2),f,ly=y,light=300+(STOP2-300)*smooth(u),strip='red' if on else None,mask=words(beepwords(1+.25*(1-clamp((f-F_BEEP2)/5)),True)) if on else words(one))
def main():
    if sys.argv[1]=='still': Image.fromarray(frame(int(sys.argv[2]))).save(sys.argv[3]); return
    p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','60','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv','-c:v','libx264','-profile:v','high','-pix_fmt','yuv420p','-r','60','-crf',sys.argv[2] if len(sys.argv)>2 else '18','-maxrate','16M','-bufsize','32M','-g','120','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',sys.argv[1]],stdin=subprocess.PIPE)
    with ProcessPoolExecutor(8) as ex:
        A0,A1=[int(x) for x in os.environ.get('FRAMES',f'0,{N}').split(',')]
        for i in range(A0,A1,96):
            for a in ex.map(frame,range(i,min(A1,i+96)),chunksize=4): p.stdin.write(a.tobytes())
            print(i,flush=True)
    p.stdin.close(); assert p.wait()==0
if __name__=='__main__': main()
