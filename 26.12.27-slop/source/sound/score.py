# The score, written in code. Seeded; same file every run.  uv run --no-project --with numpy --with scipy python score.py out.wav
import numpy as np, sys
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile
SR=48000; D=25.0; N=int(SR*D); rng=np.random.default_rng(27)
dry=np.zeros((N+SR*4,2)); wet=np.zeros_like(dry)
def t(d): return np.arange(int(SR*d))/SR
def hz(m): return 440*2**((m-69)/12)
def filt(x,lo=None,hi=None,o=2):
    if lo: x=sosfilt(butter(o,lo,'hp',fs=SR,output='sos'),x)
    if hi: x=sosfilt(butter(o,hi,'lp',fs=SR,output='sos'),x)
    return x
def put(x,at,g=1.,pan=0.,rev=.15):
    i=int(at*SR)
    if i<0: x=x[-i:]; i=0
    th=(np.clip(pan,-1,1)+1)*np.pi/4
    y=np.stack([x*np.cos(th),x*np.sin(th)],1)*g*1.414 if x.ndim==1 else x*g
    n=min(len(y),len(dry)-i); dry[i:i+n]+=y[:n]; wet[i:i+n]+=y[:n]*rev
def env(n,a,r): e=np.ones(n); a=int(a*SR); r=int(r*SR); e[:a]=np.linspace(0,1,a); e[-r:]*=np.linspace(1,0,r)**2; return e
def pluck(m,d=.9,bright=.5):               # a plucked string: the wool
    f=hz(m); P=int(SR/f); b=filt(rng.uniform(-1,1,P),None,1200+9000*bright,1); n=int(SR*d); y=np.zeros(n); y[:P]=b
    damp=.5; k=.996 if m<60 else .993
    for s in range(P,n,P):
        e=min(s+P,n); prev=y[s-P:s]; y[s:e]=(k*(damp*prev+(1-damp)*np.roll(prev,1)))[:e-s]
    return y/np.max(abs(y))*env(n,.001,.12)
def pad(ms,d,a=.5,r=.8,cut=1400):
    T=t(d); L=np.zeros(len(T)); R=L.copy()
    for m in ms:
        for det in (-.07,.0,.07):
            for k in range(1,7):
                f=hz(m+det)*k
                L+=np.sin(2*np.pi*f*T+rng.uniform(0,6.28))/k**1.6; R+=np.sin(2*np.pi*f*T+rng.uniform(0,6.28))/k**1.6
    x=np.stack([filt(L,90,cut),filt(R,90,cut)],1); return x/np.max(abs(x))*env(len(T),a,r)[:,None]
def kick(g=1,f0=48): T=t(.34); return np.sin(2*np.pi*(f0*T+ 95*(1-np.exp(-T*38))/38))*np.exp(-T*11)*env(len(T),.001,.05)*g
def noise(d,lo,hi,dec): T=t(d); x=filt(rng.normal(size=len(T)),lo,hi); return x/np.max(abs(x))*np.exp(-T*dec)*env(len(T),.0008,.01)
def wood(f=820): T=t(.09); return (np.sin(2*np.pi*f*T)*np.exp(-T*70)+.5*np.sin(2*np.pi*f*2.71*T)*np.exp(-T*110)+.35*noise(.09,1500,7000,120))
def clack(): a=wood(640); b=wood(980); y=np.zeros(int(.13*SR)); y[:len(a)]+=a; o=int(.034*SR); y[o:o+len(b)]+=.7*b; return y
def key(): return .6*wood(1500+rng.uniform(-90,90))+.5*noise(.09,2500,9000,130)
def whoosh(d,up=True,lo=300,hi=6000):
    n=int(d*SR); x=rng.normal(size=n); p=np.linspace(0,1,n); p=p if up else 1-p; out=np.zeros(n); w=1024
    for i in range(0,n-w,w//2):
        c=lo*(hi/lo)**p[i]; F=np.fft.rfft(x[i:i+w]); f=np.fft.rfftfreq(w,1/SR); out[i:i+w]+=np.fft.irfft(F*np.exp(-(np.log((f+1)/c))**2*2.2))*np.hanning(w)
    out/=np.max(abs(out)); return out*(p**2 if up else p**1.2)
DUSK=[53,60,64,67,72]                      # one chord, F major 9: every sunset is exactly this
_d=None
def stab():
    global _d
    if _d is None:
        s=pad(DUSK,.9,.006,.75,2400); k=kick(.55,52); s[:len(k)]+=k[:,None]; th=noise(.12,120,1800,45); s[:len(th)]+=.35*th[:,None]; _d=s
    return _d
# ---- 0-1.85 the ask
put(pad(DUSK,2.6,.02,.9,900),0,.17,rev=.5)
HOPS=[.12+.09*k for k in range(1,10)]   # one per letter typed (opening.js)
for i,h in enumerate(HOPS): put(pluck(72+[0,2,4,7,9,7,12,16][i%8]-12,.5,.45),h,.17,.25+.05*i,.25)
put(whoosh(.28,True,500,7000),1.60,.16,.5,.2)
# ---- 1.85-5.2 again, and again
for k,a in enumerate([1.85,2.4,2.675,2.95,3.225,3.5,3.775,4.05]): put(stab(),a,.36+.012*k,rev=.22); put(noise(.07,1400,9000,60),a,.30,0,.2); put(wood(1250),a,.26,.4,.1)   # paper slap, counter tick
a,step,i=4.05+.1375,.1375,0
while a<5.08:                              # the pour: the same chord, faster than you can count
    s=stab()[:int(SR*.22)]*np.linspace(1,0,int(SR*.22))[:,None]; put(s,a,.20+.012*min(i,14),rev=.15); put(wood(1250+22*i),a,.15,.4,.05); a+=step; step=max(.034,step*.88); i+=1
put(whoosh(1.0,True,250,8000),4.2,.20,0,.2)
big=pad([41]+DUSK+[79],1.5,.004,1.2,3200); put(big,5.2,.50,rev=.5); put(kick(1,42),5.2,.75); put(noise(.22,900,9000,22),5.2,.40,0,.35); put(wood(1900),5.2,.3,.4,.2)
# ---- 6.0-7.9 the wall folds, a hundred become one
for k in range(26): put(noise(.05,900,6500,90),6.0+.4*(k/26)**1.3,.10,rng.uniform(-.7,.7),.1)
put(kick(.6,46),6.42,.5)
g=pad(DUSK+[55,62,69],3.1,1.0,1.0,620); put(g,6.35,.13,rev=.9)
for k,a in enumerate([6.4,6.5,6.6,6.7,6.8,6.9,7.0,7.10,7.16,7.22,7.28,7.33]): put(noise(.05,1400,8000,110),a,.07,(-1)**k*.3,.1)
# ---- 7.9-9.0 caught: five habits
for k in range(5): put(pluck(65+[0,0,0,0,0][k],.35,.2),7.9+.06*k,.20,(k-2)*.2,.2); put(wood(700),7.9+.06*k,.12,(k-2)*.2)
# ---- 9.0-14.5 the strikes, 109 BPM: each one adds a layer
B=60/109; S=[9.0,10.1,11.2,12.3,13.4]; NOTE=[53,57,60,64,67]
for k,s in enumerate(S):
    put(whoosh(.16,True,900,9000),s-.15,.20,.6,.05)
    put(kick(1,50),s,.62); put(noise(.16,700,7500,32),s,.26,0,.25)
    put(pluck(NOTE[k],1.1,.75),s,.44,.1,.3); put(pluck(NOTE[k]+12,.9,.8),s+.012,.24,-.2,.3)
    put(whoosh(.2,False,500,4000),s+.05,.07,-.4,.1)
    for b in range(2):
        q=s+b*1.1/2
        if b: put(kick(.8,50),q,.40)
        if k>=1:
            for h in (.25,.75): put(noise(.05,6500,None,95),q+h*.55,.10,.25,.05)
        if k>=2: put(filt(pluck([41,41,41,45,48][k],.5,.35),None,700),q+.275,.42)
        if k>=3 and b: put(noise(.12,900,5200,30),q,.17,0,.3)
        if k>=4:
            for j in range(4): put(pluck([65,72,76,79][j],.3,.6),q+j*.1375,.13,(j-1.5)*.35,.3)
# ---- 14.5-15.5 the last ask
for a in np.linspace(14.5,15.08,20): put(key(),a+rng.uniform(-.006,.006),.13,rng.uniform(-.25,.25),.05)
put(pad([48,55,60,65],1.05,.8,.05,1500),14.5,.16,rev=.3)
for k,m in enumerate([60,64,67,72,76]): put(pluck(m,.8,.8),15.24+.05*k,.26,(k-2)*.3,.35)
put(whoosh(.3,True,300,9000),15.2,.20,0,.1)
# ---- 15.5-17.25 the machine wakes
put(kick(1,45),15.5,.70); put(clack(),15.5,.55,-.1,.2); put(pad([41,53,60,64,69],1.5,.005,1.2,2600),15.5,.30,rev=.4)
for a in (15.775,16.05,16.325): put(clack(),a,.26,.2,.1)
put(whoosh(.75,True,250,3500),15.9,.09,0,.2)
for a in (16.65,16.72,16.78,16.85): put(key(),a,.42,0,.08)
put(wood(420),17.25,.62,.1,.1); put(noise(.03,2000,9000,150),17.25,.25)
# ---- 17.293-25 it knits: the beat is the carriage, turning every 0.64 s in the recording
P=.64; G0=21.133-6*P; CH=[[41,53,60,64,69],[45,55,60,64,72],[50,57,60,65,69],[48,55,62,65,71]]
turns=[G0+P*i for i in range(12)]
for i,a in enumerate(turns):
    c=CH[(i//2)%4]; seen=a>19.8; last=i==11
    if last: break
    put(kick(1,47),a,.62); put(clack(),a,.36 if seen else .22,-.8 if i%2==0 else .8,.15)
    if i%2: put(noise(.14,900,6000,28),a,.21,0,.3)
    n=int(P*SR); T=np.arange(n)/SR; z=filt(rng.normal(size=n),1800,7000); z/=np.max(abs(z)); z*=(.35+.65*(np.sin(2*np.pi*12.5*T)>0))*env(n,.04,.05)
    p=np.linspace(-.7,.7,n)*(1 if i%2==0 else -1); th=(p+1)*np.pi/4; put(np.stack([z*np.cos(th),z*np.sin(th)],1),a,.075 if seen else .045,rev=.05)
    for h in range(4): put(noise(.045,7000,None,100),a+h*P/4,.085 if h%2 else .05,.3,.03)
    put(filt(pluck(c[0],.55,.4),None,800),a,.50); put(filt(pluck(c[0]+12,.3,.4),None,900),a+P*.75,.30)
    arp=[c[1],c[2],c[3],c[4]]; 
    for j in range(4): put(pluck(arp[(j+i)%4]+12,.42,.62),a+j*P/4,.17+.05*(j==0),(-1)**j*.35,.3)
    if i%2==0: put(pad(c[1:],2*P+.15,.02,.25,1900),a,.13+.006*i,rev=.35)
f=turns[11]                                # SLOP is whole: one chord, the dusk chord, wide awake
put(whoosh(.45,True,400,8000),f-.45,.14,0,.2)
put(kick(1,42),f,.75); put(clack(),f,.45,.8,.2); put(pad([41,53,60,64,67,72],.68,.004,.5,4200),f,.42,rev=.35)
for k,m in enumerate([53,60,64,67,72,76]): put(pluck(m+12*(k>2),.66,.9),f+.018*k,.26,(k-2.5)*.3,.3)
# ---- room, glue, level
T=t(1.7); ir=np.stack([filt(rng.normal(size=len(T))*np.exp(-T*3.6),180,6500) for _ in (0,1)],1); ir/=np.sqrt((ir**2).sum(0))
rv=np.stack([fftconvolve(wet[:,c],ir[:,c])[:len(dry)] for c in (0,1)],1)
x=(dry+.55*rv)[:N]; x=np.stack([filt(x[:,c],28) for c in (0,1)],1)
x=np.tanh(x*1.15/np.percentile(abs(x),99.9)); n=int(.18*SR); x[-n:]*=(np.linspace(1,0,n)**1.5)[:,None]
wavfile.write(sys.argv[1],SR,(x/np.max(abs(x))*.89*32767).astype(np.int16)); print("turns",[round(a,3) for a in turns])
