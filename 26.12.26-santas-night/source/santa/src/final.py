import json
Z={float(k):v for k,v in json.load(open('../zones-r8.json')).items()}
def run(r=.70,h=8,A=4,s=21,e=30,quiet=0,name=''):
    W={o:D*r+N*2*h for o,(D,N) in Z.items()}; best=0
    for a in W:
        for b in W:
            if a>=b: best=max(best,sum(W[o] for o in W if b<=o<=a)/((e-b)-(s-a))/3600)
    n=sum(N for D,N in Z.values()); tot=sum(W.values()); T=tot/best; P=.5*1.225*A*best**3
    print(f'{name:22} homes {n/1e6:.0f}M house-to-house {n and sum(D*r for D,N in Z.values())/1e9:.1f}M km total {tot/1e9:.1f}M km ({tot/1.496e11:.2f} AU) {best/1e3:.0f} km/s c%{best/2.998e8*100:.2f} fly {T/3600:.1f}h {n/T:.0f}/s {1e6*T/n:.0f} us/home P {P:.2e} W {P/1.73e17:.1f} suns E {P*T:.2e} J air +{P*T/(5.15e18*1005):.0f} C')
    return best,W
v,W=run(name='BASE')
run(r=.68,name='ratio .68');run(r=.72,name='ratio .72')
run(h=0,name='no chimney');run(h=5,name='5 m chimney')
run(s=20,e=31,name='asleep 20-07');run(s=22,e=29,name='asleep 22-05')
run(A=2,name='2 m2');run(A=10,name='10 m2')
t=None
print('timetable, UTC hours from 24 Dec 00:00')
for o in sorted(W,reverse=True):
    op=21-o; t=op if t is None else max(t,op); st=t; t+=W[o]/v/3600
    if Z[o][1]>3e6 or o>=13 or o<=-10: print(f'UTC{o:+g} homes {Z[o][1]/1e6:.1f}M start {st:.2f} end {t:.2f} local {st+o:.2f}->{t+o:.2f} deadline ok {t<=30-o+1e-6}')
