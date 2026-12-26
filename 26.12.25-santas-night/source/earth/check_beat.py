"""Frames 585-659: is his light inside the picture and clear of the type, and how much of the corner is still cold.
python -I -c "import sys; sys.path.insert(0,'.'); import check_beat; check_beat.main()"  """
import numpy as np
import earth as E, timeline as T

# boxes the type covers (x0, y0, x1, y1), with a margin for the glow
CLOCK = {'label': (50, 40, 720, 135), 'clock': (50, 140, 1000, 420), 'homes': (50, 930, 960, 1010)}
COUNT = {'label': (50, 40, 520, 135), 'counter': (50, 150, 1140, 340), 'utc': (50, 930, 450, 1010)}

def main():
    E.load()
    D = E.D
    way = D['way']
    P = D['P']
    la = np.degrees(np.arcsin(np.clip(P[:, 2], -1, 1))); lo = np.degrees(np.arctan2(P[:, 1], P[:, 0]))
    z1 = D['off'] == 1
    corner = z1 & (D['done'] > T.MINUTE - 1e-7)
    bad = []
    uk = np.flatnonzero((la > 50) & (la < 59) & (lo > -10) & (lo < 2) & (D['off'] == 0))
    covered = []
    rows = []
    for n in range(585, 720):
        BOXES = CLOCK if n < 660 else COUNT
        c = E.camera(n / 30); utc = T.utc_at(n / 30)
        hl = E.head_layers(c, n / 30, utc)
        at = hl[1] if hl else None
        why = None
        if at is None: why = 'behind the globe'
        elif not (30 < at[0] < 1890 and 30 < at[1] < 1050): why = 'out of frame'
        else:
            for k, (a, b, x1, y1) in BOXES.items():
                if a - 40 < at[0] < x1 + 40 and b - 40 < at[1] < y1 + 40: why = 'under ' + k
        if why: bad.append((n, why, at and (round(at[0]), round(at[1]))))
        if 660 <= n < 720:
            x, y, z = E.project(P[uk], c); x0, y0, x1, y1 = COUNT['counter']
            covered.append((round(100 * float(((x > x0) & (x < x1) & (y > y0) & (y < y1)).mean())), n))
        cold = corner & (D['done'] > utc + 1e-9)
        other = z1 & ~corner & (D['done'] > utc + 1e-9)
        if n in (585, 600, 615, 629, 630, 635, 640, 644, 645, 659):
            rows.append((n, at and (round(at[0]), round(at[1])), int(cold.sum()), round(100 * cold.sum() / corner.sum()), int(other.sum())))
    print('frame, head, corner cells cold, % of corner, other zone cells cold'); [print(r) for r in rows]
    print('Britain under the counter, worst frames (%, frame):', sorted(covered, reverse=True)[:5])
    print('head problems:', len(bad)); [print(b) for b in bad]
