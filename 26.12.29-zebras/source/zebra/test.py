# The spec's tests, on the frames of the exported file
import sys,json,subprocess,re,tempfile,os,numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
from scanlib import read
from scanlib import harsh
F=sys.argv[1]; W,H=1080,1350
def frames(f,w=W,h=H,vf=None):
    p=subprocess.Popen(['ffmpeg','-nostdin','-v','error','-i',f]+(['-vf',vf] if vf else [])+['-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
    while len(b:=p.stdout.read(w*h*3))==w*h*3: yield np.frombuffer(b,'u1').reshape(h,w,3)
def r(a): return [(x[0],x[1],x[2]) for x in read(a)]
def ok(name,v,extra=''): print('PASS' if v else 'FAIL',name,extra,flush=True)
if __name__=='__main__':
    small=[]; got={}
    with ProcessPoolExecutor(6) as ex:
        q=[]
        for i,a in enumerate(frames(F)):
            small.append(a[::6,::6].copy()); q.append(ex.submit(r,a.copy()))
            if len(q)>40: got[len(got)]=q.pop(0).result()
        for x in q: got[len(got)]=x.result()
    n=len(got); ok('960 frames',n==960,n)
    one=lambda i,v:len(got[i])==1 and got[i][0][1]==v
    ok('shot 1: no read on any frame',not any(got[i] for i in range(120)))
    ok('shot 2: reads 2901905000004 at the beep (150) and to the cut',all(one(i,'2901905000004') for i in range(150,240)),got[150])
    ok('shot 3 and the wall: no read on any frame',not any(got[i] for i in range(240,720)),[(i,got[i]) for i in range(240,720) if got[i]][:5])
    ok('shot 4, still untouched: no read',not any(got[i] for i in range(720,751)))
    ok('beep frame to the end: exactly one read, 1906',all(one(i,'1906') for i in range(852,960)),got[852])
    first=[i for i in range(751,852) if got[i]]; print('     while the stripes move, the first frame that reads:',first[:1],got[first[0]] if first else '')
    ys=[int(p.split('x')[1]) for p in got[852][0][2].split()]; ok('the line (y 790-798) crosses the read',min(ys)<=790<=max(ys)-8,(min(ys),max(ys)))
    a=[x.copy() for i,x in enumerate(frames(F)) if i in (852,930)]
    for i,x in zip((852,930),a): h=[y[1] for y in read(harsh(x))]; ok(f'frame {i} after H.264 720 wide CRF 32',h==['1906'],h)
    from video import frame,counts,V
    with tempfile.TemporaryDirectory() as t:
        Image.fromarray(frame(900,bare=True)).save(t+'/a.png')
        subprocess.run(['ffmpeg','-v','error','-y','-loop','1','-i',t+'/a.png','-t','1','-r','60','-vf','scale=out_color_matrix=bt709:out_range=tv','-c:v','libx264','-pix_fmt','yuv420p','-crf','18',t+'/a.mp4'],check=True)
        x=list(frames(t+'/a.mp4'))[30]; ok('same picture without line, words or red',[y[1] for y in read(x)]==['1906']); ok('  and after the harsh re-encode',[y[1] for y in read(harsh(x))]==['1906'])
    c=counts(); o=json.load(open(V+'wall-order.json')); idx=json.load(open('keep/index.json'))['ids']
    ok('counter never falls, starts at 1, ends on 1,905',c[0]==1 and c[-1]==1905 and all(b>=a for a,b in zip(c,c[1:])),f'lands at {4+c.index(1905)/60:.2f} s')
    ok('wall: 1,905 different census IDs',len(set(o))==1905 and set(o)==set(idx))
    s=[json.loads(l) for l in open('scan.jsonl')]; z=[json.loads(l) for l in open('close.jsonl')]
    ok('0 beeps in both real scans',sum(bool(x[2]) for x in s)==0 and sum(bool(x[5]) for x in z)==0,(len(s),'photos',len(z),'sightings'))
    # flashes: opposing swings of 10% or more in relative luminance over a quarter of the frame, on patches of 30, 90 and 270 px
    from flash import lum,swings,worst,blocks
    L=lum(F); w=[worst(swings(blocks(L,k,k))) for k in (5,15,45)]; ok('three flashes a second at most',max(w)<=3,f'worst second {w} on 30, 90, 270 px patches')
    p=json.loads(subprocess.run(['ffprobe','-v','error','-show_streams','-of','json',F],capture_output=True,text=True).stdout)['streams']; v=p[0]
    ok('H.264 High, yuv420p, 60 fps, 1080x1350, 16 s',(v['codec_name'],v['profile'],v['pix_fmt'],v['r_frame_rate'],v['avg_frame_rate'],v['width'],v['height'])==('h264','High','yuv420p','60/1','60/1',1080,1350),(v['duration'],p[1]['codec_name'],p[1]['duration']))
    e=subprocess.run(['ffmpeg','-nostdin','-i',F,'-af','loudnorm=print_format=json','-f','null','-'],capture_output=True,text=True).stderr; I,TP=[float(re.search(k+r'" : "([-0-9.]+)',e)[1]) for k in ('input_i','input_tp')]
    ok('-14 LUFS, true peak at or under -1',abs(I+14)<=.5 and TP<=-1,(I,TP)); print('size MB',round(os.path.getsize(F)/1e6,1))
