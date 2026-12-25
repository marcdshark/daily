import sqlite3,h3,numpy as np
from datetime import datetime
from zoneinfo import ZoneInfo
from timezonefinder import TimezoneFinder
tf=TimezoneFinder(); off={}
la=[];lo=[];p=[];o=[]
for c,q in sqlite3.connect('../santa/dl/kontur_population_20261201_r6.gpkg').execute('select h3,population from population'):
    if not q or q<=0: continue
    a,b=h3.cell_to_latlng(c); z=tf.timezone_at(lat=a,lng=b)
    if not z or z.startswith('Etc'): continue
    if z not in off: off[z]=datetime(2026,12,24,22,tzinfo=ZoneInfo(z)).utcoffset().total_seconds()/3600
    la.append(a);lo.append(b);p.append(q);o.append(off[z])
np.savez('cells.npz',lat=np.array(la,'f4'),lon=np.array(lo,'f4'),pop=np.array(p,'f4'),off=np.array(o,'f4')); print(len(p))
