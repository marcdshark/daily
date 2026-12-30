import json,csv
j=json.load(open('tus_00startime_eating.json'));dim=j['dimension'];v=j['value']
geo=dim['geo']['category'];T=list(dim['startime']['category']['label'].values());S=T[1:]
G=len(geo['index']);st=[s.split()[1] for s in S]
def ser(gi,ti):return [v.get(str(((k+1)*G+gi)*2+ti)) for k in range(144)]
D={}
for c,gi in geo['index'].items():
  for y,ti in ((2010,1),(2000,0)):
    s=ser(gi,ti)
    if any(x is not None for x in s): D[c]=(geo['label'][c],y,s);break
with open('eating_by_10min.csv','w') as f:
  w=csv.writer(f);w.writerow(['slot_start']+[f'{c}_{D[c][1]}' for c in D])
  for k in range(144):w.writerow([st[k]]+[D[c][2][k] for c in D])
i=lambda t:st.index(t)
def pk(s,a,b):
  k=max(range(i(a),i(b)),key=lambda k:s[k] or 0);return st[k],s[k]
rows=[]
for c,(n,y,s) in D.items():
  rows.append((n,y,*pk(s,'10:00','15:50'),*pk(s,'16:00','23:50'),max(range(144),key=lambda k:s[k] or 0),sum(x is None for x in s)))
rows.sort(key=lambda r:r[4])
with open('peaks.csv','w') as f:
  w=csv.writer(f);w.writerow('country,survey_round,lunch_peak_slot,lunch_pct,evening_peak_slot,evening_pct,all_day_peak_slot,missing_slots'.split(','))
  for r in rows:w.writerow([*r[:6],st[r[6]],r[7]])
print(open('peaks.csv').read())
import sys
def at(t):print(t,' '.join(f'{c}{x[2][i(t)] or 0:.0f}' for c,x in sorted(D.items(),key=lambda q:-(q[1][2][i(t)] or 0))))
for h in range(6,24):
  for m in ('00','30'):at(f'{h:02}:{m}')
for t in '16:40 17:10 17:20 20:50 21:10 21:20 21:40 21:50 22:10'.split():at(t)
for c in('NO','ES'):print(c,[(st[k],D[c][2][k]) for k in range(144) if '10:30'<=st[k]<='23:00'])
