import numpy as np
from PIL import Image,ImageFilter
def ink(path='hero-2898.png'):
    im=Image.open(path).convert('L')
    g=np.asarray(im.filter(ImageFilter.GaussianBlur(4)),float); lo=np.asarray(im.filter(ImageFilter.GaussianBlur(60)),float)
    return g-lo*.92
if __name__=='__main__':
    k=ink()
    for y in range(240,1041,40):
        b=k[y]<0; e=np.flatnonzero(np.diff(b.astype(int)))+1
        print(y,'B' if b[0] else 'w',list(map(int,e)))
