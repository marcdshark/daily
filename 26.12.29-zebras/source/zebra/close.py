# Second pass: every labelled zebra on its own, as if the scanner were held up to it.
# Beep = zxing-cpp stock read. Near miss = a code found that fails its own check (return_errors).
import sys,tarfile,io,json,time,os,collections
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
import zxingcpp
O=sys.argv[1]
d=json.load(open(f'{O}/instances_train2020.json'))
cats={c['id']:c['name'] for c in d['categories']}
fn={i['id']:i['file_name'] for i in d['images']}
box=collections.defaultdict(list)
for a in d['annotations']:
    if 'zebra' in cats[a['category_id']].lower(): box[os.path.basename(fn[a['image_id']])].append((a['id'],a.get('name'),a['bbox']))
def scan(name,data):
    im=Image.open(io.BytesIO(data)).convert('RGB'); out=[]
    for aid,who,(x,y,w,h) in box[name]:
        c=im.crop((int(max(0,x)),int(max(0,y)),int(min(im.width,x+w)),int(min(im.height,y+h))))
        if min(c.size)<20: out.append((aid,who,c.size,'small',[],[])); continue
        beeps=[];near=[]
        for ang in (0,15,30,45,60,75):
            r=c if ang==0 else c.rotate(ang,expand=True,fillcolor=(128,128,128))
            for b in zxingcpp.read_barcodes(r,return_errors=True):
                (beeps if b.valid else near).append((ang,str(b.format),b.text,str(b.error),str(b.position)))
        if beeps or near: c.save(f'{O}/close/{"BEEP" if beeps else "near"}-{aid}.jpg',quality=92)
        out.append((aid,who,c.size,'ok',beeps,near))
    return name,out
def main():
    print(cats,'zebra boxes',sum(map(len,box.values())),flush=True)
    t=time.time(); n=z=bz=nz=0; futs=[]; log=open(f'{O}/close.jsonl','w')
    def done(f):
        nonlocal n,z,bz,nz
        name,out=f.result(); n+=1
        for o in out:
            z+=1; bz+=bool(o[4]); nz+=bool(o[5]); log.write(json.dumps([name,*o])+'\n')
            if o[4]: print('BEEP',name,o,flush=True)
        if n%500==0: print(n,'photos',z,'zebras',bz,'beep',nz,'near',round(time.time()-t),'s',flush=True)
    with ProcessPoolExecutor(8) as ex, tarfile.open(fileobj=sys.stdin.buffer,mode='r|gz') as tf:
        for m in tf:
            b=os.path.basename(m.name)
            if m.isfile() and b in box:
                futs.append(ex.submit(scan,b,tf.extractfile(m).read()))
                if len(futs)>32: done(futs.pop(0))
        for f in futs: done(f)
    print('END',n,'photos',z,'zebras',bz,'beep',nz,'near',round(time.time()-t),'s',flush=True)
if __name__=='__main__': main()
