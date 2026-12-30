import json,csv
j=json.load(open('tus_20startime_all.json'));ids=j['id'];sz=j['size'];v=j['value'];st=[(t,l.split()[1]) for t,l in list(j['dimension']['startime']['category']['label'].items())[1:]]
def g(**q):
  p=0
  for k,n in zip(ids,sz):p=p*n+(j['dimension'][k]['category']['index'][q[k]] if k in q else 0)
  return v.get(str(p))
G=list(j['dimension']['geo']['category']['index'])
X={c:[g(acl18='AC021',geo=c,startime=t) for t,_ in st] for c in G}
w=csv.writer(open('eating_by_10min_round2020.csv','w'));w.writerow(['slot_start']+G)
for i,(t,l) in enumerate(st):w.writerow([l]+[X[c][i] for c in G])
for c in('NO','FI','RS'):print(c,[(l,X[c][i]) for i,(t,l) in enumerate(st) if '09:00'<=l<='22:00'])
