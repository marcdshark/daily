import sys
# keyframes: (t, zoom, x, y) with x,y = top-left of the visible window as a fraction of the input
def c(z):  # centred
    v=1/z; return ((1-v)/2,(1-v)/2)
def keys(d):  # d = row offset after the draw (row 5 runs later)
    k=[(0.00,1.00,0,0),
       (0.80,1.06,0.0,0.02),      # push toward the Spain row as the finger lands
       (1.15,1.06,0.0,0.02),
       (1.75,1.00,0,0),           # ease back while "Spain" flies up
       (11.45+d,1.08,*c(1.08)),   # slow push under the whole draw, to the lift
       (11.95+d,1.08,*c(1.08)),
       (12.55+d,1.00,0,0),        # pull out with the page's own pull-back
       (14.70+d,1.00,0,0),        # verdict lands; hold
       (15.90+d,1.04,*c(1.04)),   # slow push under the verdict
       (16.50+d,1.06,0.02,0.0566),   # lean toward the punchline: verdict + circle line, anchored at the bottom
       (18.02+d,1.07,0.02,0.0654),
       (18.03+d,1.00,0,0),        # hard cut with the page, back to the picker
       (21.30,1.03,*c(1.03))]
    return k
def expr(k, i):
    # nested if with smoothstep between keyframes; i = index into (z,x,y)
    out=f"{k[-1][i+1]}"
    for (t0,*a),(t1,*b) in reversed(list(zip(k,k[1:]))):
        A,B=a[i],b[i]
        if t1-t0<0.02: seg=f"{B}"
        else:
            u=f"min(max((it-{t0})/{t1-t0},0),1)"
            seg=f"({A}+({B}-{A})*{u}*{u}*(3-2*{u}))"
        out=f"if(lt(it,{t1}),{seg},{out})"
    return out
d=float(sys.argv[1])
k=keys(d)
z=expr(k,0); x=expr(k,1); y=expr(k,2)
print(f"zoompan=z='{z}':x='({x})*iw':y='({y})*ih':d=1:s=1080x1350:fps=60,format=yuv420p")
