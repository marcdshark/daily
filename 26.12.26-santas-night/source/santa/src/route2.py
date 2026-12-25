"""Santa's night, second pass: real children per country, real children-per-home per country, 400 m population map.
usage: route2.py r6|r8"""
import sqlite3, sys, json, math, h3, openpyxl, numpy as np
from collections import defaultdict, Counter
from datetime import datetime
from zoneinfo import ZoneInfo
from timezonefinder import TimezoneFinder
sys.stdout.reconfigure(line_buffering=True)
mode=sys.argv[1]; H=8.0
L=lambda f: json.load(open('../dl/'+f))[1]
isnum={}                        # iso3 -> iso2
for c in L('countries.json'):
    if c['region']['id']!='NA': isnum[c['id']]=c['iso2Code']
kids={isnum[r['countryiso3code']]:r['value'] for r in L('kids.json') if r['countryiso3code'] in isnum and r['value']}
popc={isnum[r['countryiso3code']]:r['value'] for r in L('pop.json') if r['countryiso3code'] in isnum and r['value']}
# UN DESA 2022: children under 15 per household with at least one, latest survey per country
name2={c['name'].lower():c['iso2Code'] for c in L('countries.json')}
from zoneinfo import available_timezones
ISO=dict((l.split('\t')[1].strip().lower(),l.split('\t')[0]) for l in open('/usr/share/zoneinfo/iso3166.tab') if l[0]!='#')
fix={'dem. republic of the congo':'CD',"lao people's dem. republic":'LA','tfyr macedonia':'MK','saint lucia':'LC','united states of america':'US','russian federation':'RU','viet nam':'VN','iran (islamic republic of)':'IR','republic of korea':'KR',"dem. people's republic of korea":'KP','türkiye':'TR','turkey':'TR','united kingdom':'GB','united republic of tanzania':'TZ','democratic republic of the congo':'CD','congo':'CG',"côte d'ivoire":'CI','bolivia (plurinational state of)':'BO','venezuela (bolivarian republic of)':'VE',"lao people's democratic republic":'LA','myanmar':'MM','syrian arab republic':'SY','republic of moldova':'MD','state of palestine':'PS','eswatini':'SZ','czechia':'CZ','czech republic':'CZ','north macedonia':'MK','cabo verde':'CV','bosnia and herzegovina':'BA','sao tome and principe':'ST','timor-leste':'TL','micronesia (fed. states of)':'FM','china, hong kong sar':'HK','china, macao sar':'MO'}
ws=openpyxl.load_workbook('../dl/hh2022.xlsx',read_only=True)['HH size and composition 2022']
R=[r for r in ws.iter_rows(values_only=True)]
hi=next(i for i,r in enumerate(R) if r[0]=='Country or area'); hd=R[hi]
col=next(i for i,x in enumerate(hd) if x and str(x).startswith('Under age 15 years among households with'))
import re
per={}; yr={}; un=set()
for r in R[hi+1:]:
    if not r[0]: continue
    n=str(r[0]).strip().lower(); cc=fix.get(n) or name2.get(n) or ISO.get(n)
    try: v=float(r[col])
    except: continue
    y=int(re.search(r'(19|20)\d\d',str(r[3])).group())
    if not cc: un.add(r[0]); continue
    if y>=yr.get(cc,0): per[cc]=v; yr[cc]=y
w=sum(kids[c] for c in kids if c in per)
wm=w/sum(kids[c]/per[c] for c in kids if c in per)
print('countries with UN ratio',len(per),'cover %.1f%% of children'%(100*w/sum(kids.values())),'unmatched names',sorted(un))
print('children-weighted kids/home %.3f'%wm)
for c in ('IN','CN','NG','US','BR','PK','ID','DE'): print('  ',c,per.get(c),yr.get(c))
z2c={}
for l in open('/usr/share/zoneinfo/zone.tab'):
    if l[0]!='#': a=l.rstrip('\n').split('\t'); z2c[a[2]]=a[0]
tf=TimezoneFinder(); cache={}
def zone6(c):
    if c in cache: return cache[c]
    for k in range(0,8):
        for d in (h3.grid_ring(c,k) if k else [c]):
            la,lo=h3.cell_to_latlng(d); z=tf.timezone_at(lat=la,lng=lo)
            if z and not z.startswith('Etc') : cache[c]=z; return z
    cache[c]=None; return None
con=sqlite3.connect('../dl/'+('kontur_400m.gpkg' if mode=='r8' else 'kontur_population_20261201_r6.gpkg'))
acc=defaultdict(lambda:[0.0,0.0,0.0]) # (cc,zone)->pop, sum sqrt(p*a), sum p*sqrt(a) for tiny handled later
cells=[];ncell=0;lost=0
P=defaultdict(float)
G=defaultdict(list)
for c,p in con.execute('select h3,population from population'):
    if not p or p<=0: continue
    r6=c if mode=='r6' else h3.cell_to_parent(c,6)
    z=zone6(r6); ncell+=1
    if z is None: lost+=p; continue
    G[z].append((p, h3.cell_area(c,'m^2')))
print('cells',ncell,'population without zone',lost)
arr={z:np.array(v) for z,v in G.items()}
off={z:datetime(2026,12,24,22,tzinfo=ZoneInfo(z)).utcoffset().total_seconds()/3600 for z in arr}
cpop=defaultdict(float)
nocc=[z for z in arr if z not in z2c]
print('zones without country',{z:int(arr[z][:,0].sum()) for z in nocc})
for z in arr: cpop[z2c.get(z)]+=arr[z][:,0].sum()
KT=sum(kids.values()); 
def build(scale=1.0, uniform=None):
    D=defaultdict(float);N=defaultdict(float); ch=0
    for z,a in arr.items():
        cc=z2c.get(z)
        ks=kids.get(cc); share=(ks/cpop[cc]) if ks else KT/sum(popc.values())
        k=uniform or per.get(cc,wm)
        n=a[:,0]*share/(k*scale); A=a[:,1]
        d=np.where(n>=1,0.7124*np.sqrt(n*A),0.7124*n*np.sqrt(A))   # sparse cells: expected cost, no double count
        D[off[z]]+=d.sum(); N[off[z]]+=n.sum(); ch+=a[:,0].sum()*share
    return D,N,ch
def speed(D,N,h,s=21,e=30):
    W={o:D[o]+N[o]*2*h for o in D}; best=(0,)
    for a in W:
        for b in W:
            if a>=b:
                w=sum(W[o] for o in W if b<=o<=a); t=(e-b)-(s-a); best=max(best,(w/t/3600,a,b,t))
    return best,sum(W.values())
def show(t,D,N,h=H,s=21,e=30):
    b,tot=speed(D,N,h,s,e); v=b[0]; n=sum(N.values()); T=tot/v
    pw=.5*1.225*1.0*4*v**3
    print(f'{t}: homes {n/1e6:.0f}M dist {tot/1e9:.1f}M km speed {v/1e3:.0f} km/s critical UTC{b[1]:+g}..{b[2]:+g} {b[3]:g}h fly {T/3600:.1f}h homes/s {n/T:.0f} P {pw:.2e} W = {pw/1.73e17:.1f}x sun, night {pw*T:.2e} J = {pw*T/1.73e17/86400:.0f} days of sun')
D,N,ch=build(); print('children %.0f'%ch)
show('BASE',D,N)
show('no chimneys',D,N,0); show('chimney 5 m',D,N,5)
show('bed 20-07',D,N,H,20,31); show('bed 22-05',D,N,H,22,29)
for u in (1.8,2.5): 
    d,n,_=build(uniform=u); show('uniform kids/home %s'%u,d,n)
print('offsets', {o:round(N[o]/1e6,2) for o in sorted(N)})
json.dump({str(o):[D[o],N[o]] for o in N},open('../zones-%s.json'%mode,'w'))
