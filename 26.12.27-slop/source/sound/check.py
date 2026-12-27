import numpy as np,sys
from scipy.io import wavfile
from scipy.signal import butter,sosfilt
sr,x=wavfile.read(sys.argv[1]);x=x/32768;m=x.mean(1)
db=lambda v:round(20*np.log10(np.sqrt((v**2).mean())+1e-9),1)
bands=[(28,120),(120,500),(500,2000),(2000,6000),(6000,16000)]
B=[sosfilt(butter(3,b,'bp',fs=sr,output='sos'),m) for b in bands]
print("section        rms  peak | bands low>high")
for n,a,b in [("ask",0,1.85),("slams",1.85,4.05),("pour",4.05,5.2),("hit",5.2,6),("fold",6,7.35),("ghost",7.35,7.9),("habits",7.9,8.9),("s1",9,10.1),("s2",10.1,11.2),("s3",11.2,12.3),("s4",12.3,13.4),("s5",13.4,14.5),("add",14.5,15.5),("machine",15.5,17.25),("knit1",17.3,20),("knit2",20,24.3),("SLOP",24.33,25)]:
    s=slice(int(a*sr),int(b*sr));print(f"{n:10}",db(x[s]),round(20*np.log10(abs(x[s]).max()),1),"|",*[db(y[s]) for y in B])
print("clipped samples",int((abs(x)>=.999).sum()),"L/R corr",round(np.corrcoef(x[:,0],x[:,1])[0,1],2),"last 5ms",db(x[-240:]))
# attack: energy just after a cue against just before it
hp=sosfilt(butter(2,300,'hp',fs=sr,output='sos'),m);e=np.abs(hp)
for c in [1.85,2.4,2.675,2.95,3.225,3.5,3.775,4.05,5.2,9,10.1,11.2,12.3,13.4,15.5,16.65,16.72,16.78,16.85,17.25,17.293,20.493,21.773,24.333]:
    i=int(c*sr);w=e[i-int(.02*sr):i+int(.03*sr)];s=np.convolve(w,np.ones(96)/96,'same');d=np.diff(s[::24]);k=(int(np.argmax(d))*24)/sr*1000-20
    print(f"{c}: onset {k:+.0f} ms, rise {db(m[i:i+960])-db(m[i-960:i]):+.0f} dB",end=" ; ")
