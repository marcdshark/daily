import sys,subprocess,numpy as np
def lum(f):
    p=subprocess.Popen(['ffmpeg','-nostdin','-v','error','-i',f,'-vf','scale=180:225:flags=area','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE); a=np.frombuffer(p.stdout.read(),'u1').reshape(-1,225,180,3)/255.
    return (np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)@np.array([.2126,.7152,.0722])).astype('f4')
def swings(L,area=.25):
    """opposing swings of >=10% relative luminance (darker side under .8) over >= area of the picture within 3 frames"""
    n=len(L); ref=L[0].copy(); d=np.zeros_like(ref,'i1'); T=np.zeros(L.shape,'i1')
    for i in range(1,n):
        up=(L[i]-ref>=.1)&(ref<.8); dn=(ref-L[i]>=.1)&(L[i]<.8); T[i]=np.where(up&(d<=0),1,np.where(dn&(d>=0),-1,0)); d=np.where(up,1,np.where(dn,-1,d))
        ref=np.where(up|dn,L[i],np.where(d>0,np.maximum(ref,L[i]),np.where(d<0,np.minimum(ref,L[i]),ref)))
    ev=[]
    for i in range(n):
        for s in (1,-1):
            w=T[max(0,i-2):i+1]; net=(w==s).any(0).mean()-(w==-s).any(0).mean()
            if (w==s).any(0).mean()>=area and (not ev or ev[-1][1]!=s): ev.append((i,s))
    return ev
def worst(ev): return max((sum(1 for j,_ in ev if i<=j<i+60) for i,_ in ev),default=0)/2
def blocks(L,h,w): n,H,W=L.shape; return L[:,:H//h*h,:W//w*w].reshape(n,H//h,h,W//w,w).mean((2,4))
if __name__=='__main__':
    L=lum(sys.argv[1])
    for name,h,w in (('whole picture parts (1/20 of the frame each)',45,45),('patches of 90 px',15,15),('patches of 30 px',5,5)):
        ev=swings(blocks(L,h,w)); print(name,'| worst second',worst(ev),'flashes | swings at',[round(i/60,2) for i,_ in ev][:40])
    m=L[:,:176].mean((1,2)); print('mean brightness, every half second',[round(float(v),3) for v in m[::30]])
