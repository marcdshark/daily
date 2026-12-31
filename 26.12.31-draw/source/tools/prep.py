# Natural Earth -> site/countries.json (the list), site/c/XX.json (one outline each), sheet/data.json (the five test ones).
# Largest piece, Web Mercator, y down, longest side 1000.
import json, math, os, shapefile
from shapely import make_valid
from shapely.geometry import shape, Polygon
from shapely.ops import unary_union, transform
B=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'
R=6378137.0
def merc(g): return transform(lambda x,y,z=None:(tuple(math.radians(v)*R for v in x), tuple(-R*math.log(math.tan(math.pi/4+math.radians(max(-84,min(84,v)))/2)) for v in y)), g)
def big(g):
    polys=[p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon']
    return max(polys,key=lambda p:p.area)
def recs(path):
    sf=shapefile.Reader(path); f=[x[0] for x in sf.fields[1:]]
    for sr in sf.iterShapeRecords(): yield dict(zip(f,sr.record)), make_valid(shape(sr.shape.__geo_interface__))
world={r['ADM0_A3']:(r,g) for r,g in recs(B+'data/ne/ne_50m_admin_0_countries')}

# Which map: the country's own people's, where Natural Earth has it. Russia is drawn without Crimea (the UN's borders).
POV={'IND':'ind','CHN':'chn','MAR':'mar','UKR':'ukr','PAK':'pak','RUS':'ukr'}
povcache={}
def pov(a3):
    p=POV[a3]
    if p not in povcache: povcache[p]={r['ADM0_A3']:g for r,g in recs(B+f'data/pov_{p}/ne_10m_admin_0_countries_{p}') if r['ADM0_A3'] in POV or r['ADM0_A3'] in ('SAH',)}
    return povcache[p][a3]
def geometry(a3):
    if a3=='RUS': # the tip past 180 degrees is stored on the far side of the map: bring it back and rejoin it
        parts=[transform(lambda x,y,z=None:(tuple(v+360 for v in x),y),p) if p.centroid.x<0 else p for p in pov(a3).geoms]
        return big(merc(big(unary_union([p.buffer(0.001) for p in parts])).simplify(0.04)))
    if a3 in POV: return big(merc(big(pov(a3)).simplify(0.04)))
    g=world[a3][1]
    # own-map unions Natural Earth splits
    if a3=='CYP': g=unary_union([g.buffer(0.02),world['CYN'][1].buffer(0.02)]).buffer(-0.02)
    if a3=='SOM': g=unary_union([g.buffer(0.02),world['SOL'][1].buffer(0.02)]).buffer(-0.02)
    return merc(big(g))

# Left out by name: we couldn't defend any single outline in a reply.
OUT={'KOS','ISR','PSX','SAH','SOL','CYN','ATA','KAS'}
MAINLAND={'USA':'mainland only','CAN':'mainland only','NOR':'mainland only','DNK':'draw Jutland'}
ISLANDS={'JPN','IDN','PHL'}
NAMES={'GBR':'Great Britain','USA':'United States','CZE':'Czechia','COD':'DR Congo','COG':'Republic of the Congo','CIV':'Ivory Coast','SWZ':'Eswatini','MKD':'North Macedonia',
 'KOR':'South Korea','PRK':'North Korea','LAO':'Laos','RUS':'Russia','BRN':'Brunei','TLS':'East Timor','SRB':'Serbia','TZA':'Tanzania','VNM':'Vietnam','SYR':'Syria','IRN':'Iran',
 'BOL':'Bolivia','VEN':'Venezuela','MDA':'Moldova','FSM':'Micronesia','CPV':'Cape Verde','GMB':'Gambia','BHS':'Bahamas','SDS':'South Sudan','TUR':'Turkey','GNB':'Guinea-Bissau','GNQ':'Equatorial Guinea','BIH':'Bosnia and Herzegovina','TWN':'Taiwan','DOM':'Dominican Republic','CAF':'Central African Republic','ARE':'United Arab Emirates'}
THE={'USA','NLD','ARE','DOM','CAF','COD','COG','GMB','BHS'}
SEARCH={'GBR':'uk united kingdom britain england scotland wales','USA':'usa us america','NLD':'holland','CIV':"cote d'ivoire",'CZE':'czech republic','TUR':'turkiye','SWZ':'swaziland','MMR':'burma','ARE':'uae','DNK':'jutland'}
def flag(code): return ''.join(chr(0x1F1E6+ord(c)-65) for c in code)
def framing(g):
    x0,y0,x1,y1=g.bounds; return (x0,y0,1000/max(x1-x0,y1-y0))
def pts(p,fr):
    x0,y0,s=fr; out=[]
    for x,y in list(p.exterior.coords)[:-1]:
        q=[round((x-x0)*s,1),round((y-y0)*s,1)]
        if not out or q!=out[-1]: out.append(q)
    return out

index=[]; shapes={}
for a3,(r,g) in world.items():
    if a3 in OUT or (r['SOVEREIGNT']!=r['ADMIN'] and r['TYPE']!='Sovereign country' and a3!='GBR'): continue
    code=r['ISO_A2_EH']
    if code=='-99' or len(code)!=2: continue
    name=NAMES.get(a3,r['NAME_LONG'])
    e={'code':code,'name':name,'flag':flag(code)}
    if a3 in THE: e['the']=1
    if a3 in SEARCH: e['find']=SEARCH[a3]
    geo=merc(g); largest=geometry(a3)
    share=big(geo).area/geo.area
    if a3 in ISLANDS or (a3 not in MAINLAND and a3 not in POV and a3 not in ('GBR','CYP') and share<0.8): e['no']='islands'
    elif len(largest.exterior.coords)<30: e['no']='too small'
    else:
        if a3 in MAINLAND: e['note']=MAINLAND[a3]
        shapes[code]=(a3,largest)
    index.append(e)
index.sort(key=lambda e:e['name'])

# Spain's extras: Portugal in Spain's frame, and its regions for the verdict
es=shapes['ES'][1]; fr=framing(es)
groups={}
for r,g in recs(B+'data/admin1/ne_10m_admin_1_states_provinces'):
    if r['adm0_a3']=='ESP': groups.setdefault(r['region'],[]).append(g)
label={'Galicia':'Galicia','Asturias':'Asturias','Cantabria':'Cantabria','País Vasco':'the Basque Country','Foral de Navarra':'Navarre','La Rioja':'La Rioja','Aragón':'Aragón','Cataluña':'Catalonia','Valenciana':'Valencia','Murcia':'Murcia','Andalucía':'Andalusia','Extremadura':'Extremadura','Castilla y León':'Castilla y León','Castilla-La Mancha':'Castilla-La Mancha','Madrid':'Madrid'}
regions=[{'name':label[k],'outline':pts(big(merc(unary_union(v).buffer(0.001))).simplify(2000),fr)} for k,v in groups.items() if k in label]

os.makedirs(B+'site/c',exist_ok=True)
test={}
for code,(a3,g) in shapes.items():
    e=next(x for x in index if x['code']==code)
    d={'code':code,'name':e['name'],'say':('the ' if e.get('the') else '')+e['name'],'outline':pts(g,framing(g))}
    if a3=='DNK': d['say']='Jutland'
    if code=='ES': d['portugal']=pts(shapes['PT'][1],fr); d['regions']=regions
    json.dump(d,open(B+f'site/c/{code}.json','w'),ensure_ascii=False,separators=(',',':'))
    if code in ('ES','IT','FR','CL','GB'): test[code]=d
json.dump(index,open(B+'site/countries.json','w'),ensure_ascii=False,separators=(',',':'))
json.dump(test,open(B+'sheet/data.json','w'),ensure_ascii=False,separators=(',',':'))
ok=[e for e in index if 'no' not in e]
print(len(index),'listed;',len(ok),'drawable')
for why in ('islands','too small'): print(why,':',', '.join(e['name'] for e in index if e.get('no')==why))
