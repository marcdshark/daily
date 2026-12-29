# Streams the zebra census archive and runs zxing-cpp, stock settings, on every photo.
import sys, tarfile, io, json, time, os
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
import zxingcpp
OUT=sys.argv[1]
def scan(name,data):
    im=Image.open(io.BytesIO(data)).convert('RGB')
    r=[(str(b.format),b.text,str(b.position)) for b in zxingcpp.read_barcodes(im)]
    if r: open(f'{OUT}/hits/{os.path.basename(name)}','wb').write(data)
    return name,im.size,r
def main():
    # control: a real EAN-13 must beep
    import numpy as np
    bc=zxingcpp.create_barcode('5901234123457',zxingcpp.BarcodeFormat.EAN13)
    ctl=zxingcpp.read_barcodes(Image.fromarray(np.array(bc.to_image(scale=4))))
    print('control',[(str(b.format),b.text) for b in ctl],flush=True)
    t=time.time(); n=0; futs=[]
    log=open(f'{OUT}/scan.jsonl','w')
    def done(f):
        nonlocal n
        name,size,r=f.result(); n+=1
        log.write(json.dumps([name,size,r])+'\n'); log.flush()
        if r: print('BEEP',name,r,flush=True)
        if n%100==0: print(n,round(time.time()-t),'s',flush=True)
    with ProcessPoolExecutor(8) as ex, tarfile.open(fileobj=sys.stdin.buffer,mode='r|gz') as tf:
        for m in tf:
            if not m.isfile(): continue
            d=tf.extractfile(m).read()
            if m.name.lower().endswith(('.jpg','.jpeg')):
                futs.append(ex.submit(scan,m.name,d))
                if len(futs)>32: done(futs.pop(0))
            elif m.name.endswith('.json'):
                open(f'{OUT}/{os.path.basename(m.name)}','wb').write(d)
        for f in futs: done(f)
    print('END',n,round(time.time()-t),'s',flush=True)
if __name__=='__main__': main()
