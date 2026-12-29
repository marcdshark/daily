# A second pass over the archive, still never saved: other sightings of the zebras whose first crop shows too little zebra
import sys,tarfile,io,json,os,shutil
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
O=os.path.dirname(os.path.abspath(__file__)); d=json.load(open(f'{O}/instances_train2020.json')); im={i['id']:i for i in d['images']}
T=json.load(open(f'{O}/../video/tiles.json'))
# exactly the crops that ../video/tiles.json lists under keep/more/
want={}
for a in d['annotations']:
    if a['name'] in T and T[a['name']][1]==a['id'] and T[a['name']][2].startswith('keep/more/'): want.setdefault(im[a['image_id']]['file_name'],[]).append(a)
def work(name,data):
    I=Image.open(io.BytesIO(data)).convert('RGB')
    for a in want[name]:
        x,y,w,h=a['bbox']; c=I.crop((int(max(0,x)),int(max(0,y)),int(min(I.width,x+w)),int(min(I.height,y+h)))); c.thumbnail((1000,1000),Image.LANCZOS); c.save(f'{O}/keep/more/{a["id"]}.jpg',quality=88)
if __name__=='__main__':
    os.makedirs(f'{O}/keep/more',exist_ok=True); print('want',sum(map(len,want.values())),flush=True); n=0;futs=[]
    with ProcessPoolExecutor(4) as ex, tarfile.open(fileobj=sys.stdin.buffer,mode='r|gz') as tf:
        for m in tf:
            b=os.path.basename(m.name)
            if m.isfile() and b in want:
                futs.append(ex.submit(work,b,tf.extractfile(m).read())); n+=1
                if len(futs)>16: futs.pop(0).result()
                if n%50==0 and shutil.disk_usage(O).free<9e9: sys.exit('disk low')
        for f in futs: f.result()
    print('END',n,'photos',len(os.listdir(f'{O}/keep/more')),'crops')
