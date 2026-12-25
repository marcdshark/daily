"""His light, frames 330-719 (11 s until his last home): on screen and clear of the type?
python -I -c "import sys; sys.path.insert(0,'.'); import check_light; check_light.main()"  """
import numpy as np
import earth as E, timeline as T
from check_beat import CLOCK, COUNT

def where(n):
    c = E.camera(n / 30); hl = E.head_layers(c, n / 30, T.utc_at(n / 30))
    return hl[1] if hl else None

def why(n, at):
    if at is None: return 'behind the globe'
    if not (30 < at[0] < 1890 and 30 < at[1] < 1050): return 'out of frame'
    for k, (a, b, x1, y1) in (CLOCK if 585 <= n < 660 else COUNT).items():
        if a - 40 < at[0] < x1 + 40 and b - 40 < at[1] < y1 + 40: return 'under ' + k

def main(a=330, b=720):
    E.load()
    bad = [(n, w, at and (round(at[0]), round(at[1]))) for n in range(a, b) for at in [where(n)] for w in [why(n, at)] if w]
    runs = {}
    for n, w, at in bad: runs.setdefault(w, []).append(n)
    print('%d of %d frames with his light lost' % (len(bad), b - a))
    for w, f in runs.items(): print(' ', w, len(f), 'frames', f[0], '-', f[-1])
    for r in bad[::8]: print('  ', r)
