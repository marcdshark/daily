"""Santa's night: min constant speed so every home with children is reached between 21:00 and 06:00 local.
Assumptions: every child 0-14 on Earth (World Bank 2025: 2,005,453,953), KIDS per home, homes spread like
population (Kontur 2026-12, 3 km hexes) and evenly inside a hex, tour in a hex = 0.7124*sqrt(n*A) (BHH)."""
import sqlite3, h3, numpy as np, json
from collections import defaultdict
from datetime import datetime
from zoneinfo import ZoneInfo
from timezonefinder import TimezoneFinder
KIDS=2.5; CHILD=2005453953; H=8.0
rows=sqlite3.connect('../dl/kontur_population_20261201_r6.gpkg').execute('select h3,population from population').fetchall()
pop=sum(r[1] for r in rows); f=CHILD/pop/KIDS
tf=TimezoneFinder(); off={}
D=defaultdict(float); N=defaultdict(float); miss=0
for c,p in rows:
    la,lo=h3.cell_to_latlng(c); z=tf.timezone_at(lat=la,lng=lo)
    if z is None: miss+=1; continue
    if z not in off: off[z]=datetime(2026,12,24,22,tzinfo=ZoneInfo(z)).utcoffset().total_seconds()/3600
    n=p*f; a=h3.cell_area(c,'m^2'); o=off[z]
    D[o]+=0.7124*np.sqrt(n*a) if n>=1 else n*0.5*np.sqrt(a); N[o]+=n
tot=sum(D.values()); homes=sum(N.values())
res={}
for name,ch in(('flat',0),('with chimney down+up',2*H)):
    W={o:D[o]+N[o]*ch for o in D}
    best=(0,)
    for a in W:            # latest-offset zones start first: window = [21-o, 30-o]
        for b in W:
            if a<b: continue
            w=sum(W[o] for o in W if b<=o<=a); L=(30-b)-(21-a)
            best=max(best,(w/L/3600,a,b,L,w))
    v=best[0]; res[name]=dict(total_km=sum(W.values())/1e3,speed_kms=v/1e3,critical=best[1:4],mach=v/340,frac_c=v/299792458)
print('homes',homes,'missing tz cells',miss,'pop',pop)
print(json.dumps(res,indent=1))
print('offsets',min(D),max(D),'span h',(30-min(D))-(21-max(D)))
for o in sorted(D,key=lambda o:-N[o])[:8]: print(o,round(N[o]/1e6,1),'M homes',round(D[o]/1e9,1),'M km')
rho,Cd,A=1.225,1.0,4.0
for k,r in res.items():
    v=r['speed_kms']*1e3;P=.5*rho*Cd*A*v**3; T=sum(1 for _ in [0]) and r['total_km']*1e3/v
    print(k,'drag W %.2e'%P,'x sunlight hitting Earth (1.74e17 W) %.1f'%(P/1.74e17),'J night %.2e'%(P*T),'homes/s %.0f'%(homes/T),'flying hours %.1f'%(T/3600))
