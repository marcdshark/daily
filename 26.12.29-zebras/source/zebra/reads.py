# reads.py <mp4>: what stock ZXing returns on every frame, grouped
import sys
from concurrent.futures import ProcessPoolExecutor
from itertools import groupby
from test import frames,r
if __name__=='__main__':
    with ProcessPoolExecutor(6) as ex: R=list(ex.map(r,(a.copy() for a in frames(sys.argv[1]))))
    for k,g in groupby(enumerate(R),key=lambda x:tuple(y[:2] for y in x[1])): g=list(g); print(g[0][0],'-',g[-1][0],k)
    print([(i,x) for i,x in enumerate(R) if i>=852 and len(x)!=1][:4])
