# One pass over the census archive, saving only what the video needs:
#   keep/ids/<census id>.jpg   the best sighting of each of the 1,905 zebras, cropped to the zebra, long side <= 1000
#   keep/full/<annotation>.jpg the whole photo for the 300 largest side-on zebras (hero candidates)
import sys,tarfile,io,json,os,shutil
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
O=os.path.dirname(os.path.abspath(__file__))
d=json.load(open(f'{O}/instances_train2020.json'))
im={i['id']:i for i in d['images']}; z=[a for a in d['annotations'] if a['category_id']==1]
SIDE={'left':1,'right':1,'frontleft':.5,'frontright':.5,'backleft':.5,'backright':.5}
def score(a):
    x,y,w,h=a['bbox']; I=im[a['image_id']]
    cut=(x<=2)+(x+w>=I['width']-2)+(y<=2)
    return w*h*SIDE.get(a['viewpoint'],.1)*(1 if 1.2<w/h<2.6 else .5)*(.8**cut)
best={}
for a in z:
    if a['name'] not in best or score(a)>score(best[a['name']]): best[a['name']]=a
hero=sorted((a for a in z if a['viewpoint'] in('left','right') and a['bbox'][3]>=1100 and 1.15<a['bbox'][2]/a['bbox'][3]<2.5),key=lambda a:-a['bbox'][2]*a['bbox'][3])[:300]
ids={};full={}
for a in best.values(): ids.setdefault(im[a['image_id']]['file_name'],[]).append(a)
for a in hero: full.setdefault(im[a['image_id']]['file_name'],[]).append(a['id'])
def work(name,data):
    if name in full: open(f'{O}/keep/full/{full[name][0]}.jpg','wb').write(data)
    if name in ids:
        I=Image.open(io.BytesIO(data)).convert('RGB')
        for a in ids[name]:
            x,y,w,h=a['bbox']; c=I.crop((int(max(0,x)),int(max(0,y)),int(min(I.width,x+w)),int(min(I.height,y+h))))
            c.thumbnail((1000,1000),Image.LANCZOS); c.save(f'{O}/keep/ids/{a["name"]}.jpg',quality=88)
def main():
    os.makedirs(f'{O}/keep/ids',exist_ok=True); os.makedirs(f'{O}/keep/full',exist_ok=True)
    json.dump({'ids':{k:a['id'] for k,a in best.items()},'full':full},open(f'{O}/keep/index.json','w'))
    n=0;futs=[]
    with ProcessPoolExecutor(6) as ex, tarfile.open(fileobj=sys.stdin.buffer,mode='r|gz') as tf:
        for m in tf:
            b=os.path.basename(m.name)
            if m.isfile() and (b in ids or b in full):
                futs.append(ex.submit(work,b,tf.extractfile(m).read())); n+=1
                if len(futs)>24: futs.pop(0).result()
                if n%200==0:
                    free=shutil.disk_usage(O).free/1e9; print(n,'photos, free',round(free,1),'GB',flush=True)
                    if free<9: sys.exit('disk low')
        for f in futs: f.result()
    print('END',n,len(os.listdir(f'{O}/keep/ids')),'ids',len(os.listdir(f'{O}/keep/full')),'full')
if __name__=='__main__': main()
