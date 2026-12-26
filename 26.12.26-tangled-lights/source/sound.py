# The sound, all synthesised. usage: python3.13 sound.py out.wav   (numpy needed; Blender's own python has it)
# impacts.csv -> every tap on the cardboard; lamp_frames.txt -> NO's lamp; the pull's positions -> the wire running and closing.
import numpy as np,csv,sys,wave,os
B=os.path.dirname(os.path.abspath(__file__))+'/'   # this folder
SR=48000;DUR=988/60;N=int(round(DUR*SR));r=np.random.default_rng(7)
T=lambda f:(f-6)/60            # data frame -> video time
n_=lambda s:int(round(s*SR))
def band(x,lo,hi):             # smooth band-pass by FFT
    X=np.fft.rfft(x);f=np.fft.rfftfreq(len(x),1/SR);return np.fft.irfft(X/np.sqrt(1+(lo/np.maximum(f,1e-3))**6)/np.sqrt(1+(f/hi)**6),len(x))
def ring(fs,taus,amps,d):
    t=np.arange(n_(d))/SR;return sum(a*np.sin(2*np.pi*f*t+r.uniform(0,6))*np.exp(-t/k) for f,k,a in zip(fs,taus,amps))
def conv(x,h):
    L=len(x)+len(h);return np.fft.irfft(np.fft.rfft(x,L)*np.fft.rfft(h,L),L)[:len(x)]
stems={};cur='tumble'
def bus():return stems.setdefault(cur,np.zeros((N,2)))
def put(sig,t,g=1,pan=0):
    i=n_(t);sig=sig[:max(0,N-i)];a=(pan+1)*np.pi/4;m=bus();m[i:i+len(sig),0]+=g*np.cos(a)*sig;m[i:i+len(sig),1]+=g*np.sin(a)*sig
def bed(sig,g=1,pan=0):put(sig,0,g,pan)
def curve(times,vals):return np.interp(np.arange(N)/SR,times,vals)
noise=lambda:r.standard_normal(N)
# --- the tumble
rows=[list(map(float,x)) for x in list(csv.reader(open(B+'impacts.csv')))[1:]]
rows=[x for x in rows if 6<=x[0]<=375]
body=ring([165,248,372,545,790],[.060,.050,.036,.025,.016],[1,.9,.6,.4,.25],.4)   # an empty cardboard box
thump=np.zeros(N)
for f,_,hits,vmax,vsum,x,y,z in rows:
    if hits<1:continue
    th=2*np.pi*(.25+(f/60-.5)) if f>=30 else 2*np.pi*(f/60)**2
    pan=np.clip(-.35+3.2*(x*np.cos(th)-y*np.sin(th)),-.85,.4)
    thump[min(N-1,n_(T(f)))]+=vsum**.8*.10*r.uniform(.8,1.2)
    k=int(min(hits,10))
    for _ in range(k):
        v=(vsum/hits)*r.uniform(.5,1.6) if r.random()<.8 else vmax
        f0=r.uniform(2100,4300);g=.030*v**1.4
        put(ring([f0,f0*1.52,f0*2.31],[.007,.005,.003],[1,.6,.35],.05),T(f)+r.uniform(0,1/60),g,pan)      # a bulb
        nb=band(r.standard_normal(n_(.03)),500,2600)*np.exp(-np.arange(n_(.03))/SR/.005);put(nb,T(f)+r.uniform(0,1/60),g*1.1,pan)  # the wire
cur='body';bed(np.tanh(conv(thump,body)*.16),1.0,-.3)
cur='rustle'
sp=np.convolve([x[4] for x in rows],np.hanning(7)/np.hanning(7).sum(),'same')
bed(band(noise(),700,3800)*curve([0]+[T(x[0]) for x in rows]+[T(375)+.04],np.r_[0,.0011*sp,0]),1,-.3)     # rustle
# --- NO's lamp: a hum that is there until it isn't
cur='hum'
off=set([184,186,187,188,190,238,245]);lv=[];x=1
for f in range(6,420):
    x+=((0 if (f in off or f>=361) else 1)-x)*.22;lv.append(x)
L=curve([T(f) for f in range(6,420)]+[T(420)],lv+[0]);t=np.arange(N)/SR
bed((np.sin(2*np.pi*100*t)+.5*np.sin(2*np.pi*200*t+1)+.28*np.sin(2*np.pi*300*t)+.12*np.sin(2*np.pi*700*t))*L**1.5,.010,.35)
cur='lamp'
for f in (184,186,190,238,245):put(ring([1900,3300,5200],[.003,.002,.001],[1,.7,.5],.02),T(f),.05,.35)
put(ring([310,820,1900,3100],[.030,.014,.006,.003],[1,.8,.7,.4],.2),T(361),.30,.35)                      # the lamp goes out: a clack
put(ring([82],[.09],[1],.5),T(361),.16,.1)
# --- the pull
cur='slide'
Q=np.fromfile(B+'pull.bin','<f4').reshape(-1,1001,3);V=np.linalg.norm(np.diff(Q,axis=0),axis=2)*60;t0=489/60
mv=np.convolve(np.minimum(np.median(V,axis=1),6),np.hanning(9)/np.hanning(9).sum(),'same');pt=[t0+i/60 for i in range(len(mv))]
E=curve([0,t0]+pt+[pt[-1]+.02],np.r_[0,0,mv,0]);print('pull frames',len(Q),'median speed max %.2f m/s'%mv.max(),'at',round(pt[int(mv.argmax())],2))
bed(band(noise(),450,2600)*E**.8,.020,-.05);bed(band(noise(),2600,7000)*E**1.2,.007,.05)
cur='drop';d=n_(.55);w=np.arange(d)/d;put(band(r.standard_normal(d),140,700)*np.sin(np.pi*w)**1.5*np.linspace(.6,1,d),t0,.20,-.4)          # the box drops
put(body,t0+.62,.20,-.4);put(body,t0+.70,.07,-.4)                                                         # and lands, out of frame
cur='bulbs'
for i,m in enumerate(mv):                                                                                 # bulbs ticking together
    for _ in range(r.poisson(min(m,3)*.16)):
        f0=r.uniform(2400,4600);put(ring([f0,f0*1.5],[.008,.005],[1,.5],.06),pt[i]+r.uniform(0,1/60),.022*r.uniform(.4,1),r.uniform(-.5,.5))
cur='creak';C=t0+382/60;a=C-.95;ph=a;                                                                                 # the loop closes: a creak that speeds up
while ph<C-.02:
    u=(ph-a)/(C-a);put(ring([520+500*u,1150+700*u],[.006,.004],[1,.6],.04),ph,.018+.055*u**2,0);ph+=1/(22+70*u**1.5)*r.uniform(.85,1.15)
cur='catch'
put(ring([82,164,310,520],[.13,.08,.05,.03],[1,.8,.6,.4],.7),C,.62,0)                                               # it bites
put(band(r.standard_normal(n_(.08)),300,2400)*np.exp(-np.arange(n_(.08))/SR/.014),C,.50,0)
for k,(f0,p) in enumerate(((2870,-.5),(3410,.05),(3890,.5))):put(ring([f0,f0*1.51,f0*2.4],[.16,.09,.04],[1,.45,.2],.7),C+.012+.05*k,.055,p)
# --- levels: each group set by its own peak or its loud part's rms, in dB
lev=dict(tumble=('p',-6),body=('p',-11),rustle=('r',-33),hum=('r',-44),lamp=('p',-7),slide=('r',-26),drop=('p',-12),bulbs=('p',-13),creak=('p',-14),catch=('p',-6))
mix=np.zeros((N,2))
for k,m in stems.items():
    h=lev[k];a=np.abs(m).max(1);q=a.max() if h[0]=='p' else np.sqrt((m[a>a.max()*.1]**2).mean())
    mix+=m*10**(h[1]/20)/q
# --- the room
for c in range(2):mix[:,c]+=band(noise(),60,900)*.0045
g=np.ones(N);g[-n_(.25):]=np.linspace(1,0,n_(.25));mix*=g[:,None]                                          # last quarter second out
early=np.zeros_like(mix)                                                                                  # a small dry room
for dl,gg in ((.011,.22),(.019,.16),(.031,.11),(.047,.07)):
    k=n_(dl);early[k:]+=gg*mix[:-k,::-1]
mix+=early
mix/=np.abs(mix).max()/.9
with wave.open(sys.argv[1],'wb') as o:
    o.setnchannels(2);o.setsampwidth(2);o.setframerate(SR);o.writeframes((mix*32767).astype('<i2').tobytes())
for a_,b_,nm in ((0,5.9,'tumble'),(5.9,6.2,'lamp out'),(6.5,8.1,'hold'),(8.15,10.5,'pull'),(11.5,13.3,'hang'),(14.45,14.7,'catch'),(15.2,16.2,'end')):
    s=mix[n_(a_):n_(b_)];print('%-9s rms %.1f dB peak %.1f dB'%(nm,20*np.log10(np.sqrt((s**2).mean())+1e-9),20*np.log10(np.abs(s).max()+1e-9)))
