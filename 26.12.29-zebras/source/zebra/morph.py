# The stripes moving: 72 frames, the middle bars first, eased in and out with a small overshoot
import sys,numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
from redraw import *
def amount(f):
    d=.35*np.abs(np.arange(16)-7.5)/7.5; u=np.clip((f/60-d)/.85,0,1)
    s=np.where(u<.75,(u/.75)**2*(3-2*u/.75)*1.05,1+.05*(.5+.5*np.cos(np.pi*(u-.75)/.25))); return s
def go(f):
    im=Image.open('hero-2898.png').convert('RGB'); t=track(ink())
    Image.fromarray(render(im,t,edges(t,P,np.random.default_rng(1906),amount(f)),P,belly())).save(f'../video/morph/{f:03d}.png')
if __name__=='__main__':
    with ProcessPoolExecutor(6) as ex: list(ex.map(go,range(0,73)))
    a,b=[np.asarray(Image.open(p).convert('RGB'),int) for p in ('../video/morph/072.png','redrawn.png')]; print('last frame is the redrawn still:',np.abs(a-b).max())
    a,b=[np.asarray(Image.open(p).convert('RGB'),int) for p in ('../video/morph/000.png','hero-2898.png')]; print('first frame is the photo:',np.abs(a-b).max())
