# All the sound, synthesised: room tone, one tick per zebra closing up into a purr, one checkout beep used twice.
import sys,wave,numpy as np
from scipy.signal import butter,sosfilt
from video import counts,F_BEEP1,F_BEEP2
R=48000; n=16*R; rng=np.random.default_rng(3); t=np.arange(n)/R
bp=lambda x,a,b,o=2:sosfilt(butter(o,[a,b],'band',fs=R,output='sos'),x)
room=bp(rng.standard_normal(n),60,900,1); room*=10**(-58/20)/room.std(); room+=10**(-66/20)*np.sin(2*np.pi*100*t)
def beep():
    d=.15; x=np.arange(int(d*R))/R; s=np.sin(2*np.pi*2350*x)+.22*np.sin(2*np.pi*4700*x+.4)+.10*np.sin(2*np.pi*7050*x); e=np.clip(x/.002,0,1)*np.clip((d-x)/.006,0,1); return s*e/np.abs(s).max()
def tick(k):
    g=np.random.default_rng(k); m=int(.030*R); x=np.arange(m)/R
    c=bp(np.r_[g.standard_normal(300)*np.hanning(300),np.zeros(m-300)],900,5000,1); c=c/np.abs(c).max()*.55+.6*np.sin(2*np.pi*(520+40*g.random())*x)*np.exp(-x/.007)*np.clip(x/.0008,0,1); return c*np.exp(-x/.012)
c=np.array(counts()); tk=[4+f/60 for f in range(210) if c[f]>(c[f-1] if f else 0)]; assert len(tk)==10   # one per zebra on the belt
# from the pull-back on, zebras come faster than ticks can be told apart: the ticks close into a purr
q=7.5; rate=9.
from video import STOP
Z=4+STOP                                   # the purr stops dead when the scroll does; the push-in is silent
while q<Z-.015: tk.append(q); q+=1/rate; rate=min(rate*1.11,54)
fx=np.zeros(n)
for j,x in enumerate(tk):
    s=tick(j); i=int(x*R); gap=x-(tk[j-1] if j else 0); g=.10 if gap>.2 else .10 if gap>.08 else .11; g*=1 if x<Z-.5 else 1-.35*(x-Z+.5)/.5
    fx[i:i+len(s)]+=s[:n-i]*g
i=int(Z*R); fx[i:]=0; fx[i-96:i]*=np.linspace(1,0,96)
B=beep(); out=(room+fx*float(sys.argv[2]) if len(sys.argv)>2 else room+fx)
bz=np.zeros(n)
for f in (F_BEEP1,F_BEEP2): i=int(f/60*R); bz[i:i+len(B)]+=B*(float(sys.argv[3]) if len(sys.argv)>3 else .5)
out=out+bz; st=np.stack([out,out],1); print('peak beep',np.abs(bz).max(),'peak ticks',np.abs(fx).max(),'ticks',len(tk))
w=wave.open(sys.argv[1],'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(R); w.writeframes((np.clip(st,-1,1)*32767).astype('<i2').tobytes()); w.close()
