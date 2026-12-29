# Which way does the scrolling wall seem to move? Share of visible motion energy going up, at 60 and 30 fps.
# A model of the eye (phone at reading distance), not a viewer. Pass: above 0.5 at both rates.
# usage: drift-check.py clip.mp4 first last   (frames of the constant-speed scroll, at least 48)
import sys,subprocess,numpy as np
clip,a,b=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); W,H=1080,1350
raw=subprocess.run(['ffmpeg','-nostdin','-v','error','-i',clip,'-vf',f'select=between(n\\,{a}\\,{b})','-fps_mode','passthrough','-f','rawvideo','-pix_fmt','gray','-'],stdout=subprocess.PIPE).stdout
F=np.frombuffer(raw,np.uint8).reshape(-1,H,W)[:,:1024].astype(np.float32).reshape(-1,1024,W//4,4).mean(3)
assert len(F)>=48
def share(v,fps,ppd=87.):
    v=v-v.mean(0,keepdims=True); t,h,w=v.shape
    v=v*np.hanning(t)[:,None,None]*np.hanning(h)[None,:,None]
    P=(np.abs(np.fft.fft2(v,axes=(0,1)))**2).mean(2)
    ft=np.fft.fftfreq(t,1/fps); ky=np.fft.fftfreq(h)*ppd; k=np.abs(ky)+1e-6
    E=P*(np.exp(-(np.log2(k/3)/1.3)**2/2)[None]*(np.exp(-(np.abs(ft)/14)**2)*(np.abs(ft)>1))[:,None])**2
    d=ft[:,None]*ky[None]; return E[d>0].sum()/(E[d>0].sum()+E[d<0].sum())
print('going up, 60 fps %.2f | 30 fps %.2f'%(share(F[:48],60),share(F[:48:2],30)))
