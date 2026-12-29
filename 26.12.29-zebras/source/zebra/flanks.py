import json,sys,numpy as np
from PIL import Image,ImageDraw,ImageFilter
A={a['id']:a for a in json.load(open('instances_train2020.json'))['annotations']}
import os
c=[]
for f in os.listdir('keep/full'):
    i=int(f[:-4]); a=A[i]; x,y,w,h=a['bbox']; 
    if a['viewpoint']!='left' or a['name']=='IBEIS_PZ_0792' or h<1300 or w<2100: continue
    im=Image.open('keep/full/'+f); cw=1296*max(1,min(1.2,.46*w/1296)); ch=cw*1056/1296; X=x+.56*w-cw/2; Y=max(0,y+.14*h)
    if X<0 or X+cw>im.width or Y+ch>im.height: continue
    r=im.convert('RGB').crop((int(X),int(Y),int(X+cw),int(Y+ch))).resize((1296,1056),3)
    g=np.asarray(r.convert('L').filter(ImageFilter.GaussianBlur(1)),float); c.append((np.abs(np.diff(g,axis=1)).mean()/g.std(),i,r.resize((324,264)),(X,Y,cw)))
c.sort(key=lambda t:-t[0]); print(len(c)); s=Image.new('RGB',(6*324,6*264)); d=ImageDraw.Draw(s)
for j,(q,i,r,_) in enumerate(c[:36]): s.paste(r,(j%6*324,j//6*264)); d.text((j%6*324+6,j//6*264+4),str(i),fill=(255,0,0),font_size=30,stroke_width=2)
s.save(sys.argv[1]); json.dump({i:b for _,i,_,b in c},open('flanks.json','w'))
