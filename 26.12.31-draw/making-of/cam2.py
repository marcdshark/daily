import sys, importlib.util
spec=importlib.util.spec_from_file_location('cam','cam.py')
src=open('cam.py').read().split('d=float(sys.argv[1])')[0]
ns={}; exec(src, ns)
d=float(sys.argv[1]); k=ns['keys'](d)
def expr(i):
    out=f"{k[-1][i+1]}"
    for (t0,*a),(t1,*b) in reversed(list(zip(k,k[1:]))):
        A,B=a[i],b[i]
        if t1-t0<0.02: seg=f"{B}"
        else:
            u=f"min(max((in/60-{t0})/{t1-t0},0),1)"
            seg=f"({A}+({B}-{A})*{u}*{u}*(3-2*{u}))"
        out=f"if(lt(in/60,{t1}),{seg},{out})"
    return out
z,x,y=expr(0),expr(1),expr(2)
X=f"(({x})*W)"; Y=f"(({y})*H)"; WV=f"(W/({z}))"; HV=f"(H/({z}))"
print(f"perspective=x0='{X}':y0='{Y}':x1='{X}+{WV}':y1='{Y}':x2='{X}':y2='{Y}+{HV}':x3='{X}+{WV}':y3='{Y}+{HV}':interpolation=cubic:sense=source:eval=frame,scale=1080:1350:flags=lanczos,format=yuv420p")
