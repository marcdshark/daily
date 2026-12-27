import subprocess,numpy as np,sys,os,itertools
def L(n):
    f=f"{n}.png" if os.path.exists(f"{n}.png") else f"{n}.jpg"
    a=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-nostdin","-i",f,"-vf","scale=64:36","-pix_fmt","rgb24","-f","rawvideo","-"],capture_output=True).stdout,np.uint8)/255.
    a=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4).reshape(36,64,3)
    return a@[.2126,.7152,.0722]
F=[45,5,13,23,37,3,62,89];M={n:L(n) for n in F}
print({n:round(float(M[n].mean()),3) for n in F})
def swings(o): # worst share of the picture that makes a counted flash (two opposing swings of .1, darker side under .8)
    s=np.stack([M[n] for n in o]);c=np.zeros((36,64))
    d=np.diff(s,axis=0);big=(abs(d)>=.1)&(np.minimum(s[1:],s[:-1])<.8)
    last=np.zeros((36,64));n=np.zeros((36,64))
    for k in range(len(d)):
        sg=np.sign(d[k])*big[k];new=(sg!=0)&(sg!=last);n+=new;last=np.where(sg!=0,sg,last)
    return n
for name,o in [("as built",F[:7]),("dark to light",[45]+sorted([n for n in F[1:7]],key=lambda n:M[n].mean()))]:
    n=swings(o);print(name,o,"share of sheet with >=2,4,6,7 opposing swings:",[round(float((n>=k).mean()),2) for k in (2,4,6,7)])
