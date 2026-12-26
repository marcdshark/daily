"""Does the 400 m map overstate the walk? At random homes worldwide: put homes on Meta/CIESIN 30 m built-up pixels,
solve the actual tour (LKH) through the nearest 500, compare with the 400 m formula on the same homes."""
import sqlite3, numpy as np, h3, elkai, rasterio, sys
from rasterio.windows import from_bounds
from collections import Counter
rng=np.random.default_rng(int(sys.argv[1]))
con=sqlite3.connect('../dl/kontur_population_20261201_r6.gpkg')
R=con.execute('select h3,population from population where population>0').fetchall()
p=np.array([r[1] for r in R]); pick=rng.choice(len(R),45,p=p/p.sum(),replace=False)
F=0.2475/2.08; M=500
src=rasterio.open('/vsicurl/https://dataforgood-fb-data.s3.amazonaws.com/hrsl-cogs/hrsl_general/hrsl_general-latest.vrt')
T=[];S=[];none=0
for i in pick:
    la,lo=h3.cell_to_latlng(R[i][0]); 
    try: a=src.read(1,window=from_bounds(lo-.06,la-.06,lo+.06,la+.06,src.transform),boundless=False)
    except Exception as e: none+=1; continue
    a=np.where(np.isfinite(a)&(a>0),a,0)
    if a.sum()*F<M*1.5: none+=1; continue
    n=rng.poisson(a*F); r,c=np.repeat(np.argwhere(n>0),n[n>0],axis=0).T
    if len(r)<M*1.5: none+=1; continue
    k=111320.; px=.12/a.shape[1]; lat=la+.06-(r+rng.random(len(r)))*px; lon=lo-.06+(c+rng.random(len(c)))*px
    x=(lon-lo)*k*np.cos(np.radians(la)); y=(lat-la)*k
    j=np.argmin(abs(x)+abs(y)+ (rng.random(len(x))*4000)); d=np.hypot(x-x[j],y-y[j]); s=np.argpartition(d,M)[:M]
    if d[s].max()>5500: none+=1; continue
    cells=[h3.latlng_to_cell(u,v,8) for u,v in zip(lat,lon)]; C=Counter(cells)
    f=np.array([.7124*np.sqrt(h3.cell_area(cells[q],'m^2')/C[cells[q]]) for q in s]).sum()
    X=np.stack([x[s],y[s]],1); D=np.hypot(*(X[:,None]-X[None]).transpose(2,0,1))
    t=elkai.DistanceMatrix((D*10).astype(int).tolist()).solve_tsp(runs=1); L=D[t[:-1],t[1:]].sum()
    T.append(L/M);S.append(f/M);open("../detail.csv","a").write(f"{la:.3f},{lo:.3f},{L/M:.3f},{f/M:.3f}\n")
T=np.array(T);S=np.array(S)
b=[ (lambda q:T[q].mean()/S[q].mean())(rng.integers(0,len(T),len(T))) for _ in range(2000)]
print('places used',len(T),'skipped',none,'real tour m/home %.1f'%T.mean(),'400 m formula %.1f'%S.mean(),'ratio %.3f'%(T.mean()/S.mean()),'95%%: %.3f-%.3f'%tuple(np.percentile(b,[2.5,97.5])))
