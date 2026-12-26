"""The night's timetable and the order homes turn amber in.

Zone start and end times come from the corrected sums (santa/src/final.py, unchanged logic).
Which home inside a zone is first is ours: an east-to-west sweep, so the drawn path is an
illustration of the plan, not a route.

python -I timeline.py   ->  out/timeline.json (zones, keys), out/homes.npz (cells with done times)
"""
import json, os
import numpy as np
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
os.makedirs(HERE + '/out', exist_ok=True)
FPS = 30
rng = np.random.default_rng(25)

# ---- the corrected timetable, UTC hours counted from 24 Dec 00:00 (final.py with its BASE values)
Z = {float(k): v for k, v in json.load(open(HERE + '/../santa/zones-r8.json')).items()}
R, H, S, E = .70, 8, 21, 30
W = {o: D * R + N * 2 * H for o, (D, N) in Z.items()}
speed = 0
for a in W:
    for b in W:
        if a >= b:
            speed = max(speed, sum(W[o] for o in W if b <= o <= a) / ((E - b) - (S - a)) / 3600)
zones = []
t = None
for o in sorted(W, reverse=True):
    op = S - o
    t = op if t is None else max(t, op)
    st = t
    t += W[o] / speed / 3600
    zones.append(dict(off=o, start=st, end=t, homes=Z[o][1]))

# ---- film seconds -> UTC hours; the look's clock table
# central Europe's last minute (05:59 there) is held for the half second before 21.5 s and is the north-west corner of Spain
MINUTE = 29.0 - 1.0 / 60 + 1e-7
TIP = (43.3, -8.6)
KEYS = [(11.0, 13.0), (13.5, 16.3501), (14.5, 18.2334), (17.0, 21.6334), (19.5, 26.7167), (21.0, MINUTE), (21.5, 29.0), (22.0, 29.0), (24.0, zones[-1]['end'])]

def utc_at(s):
    if s <= KEYS[0][0]: return KEYS[0][1]
    if s >= KEYS[-1][0]: return KEYS[-1][1]
    for (a, ua), (b, ub) in zip(KEYS, KEYS[1:]):
        if a <= s <= b:
            u = (s - a) / (b - a)
            if a == 19.5:                             # the clock slows as it closes on 05:59
                m0, m1 = 2.0 * (ub - ua), .05
                return (2*u**3 - 3*u**2 + 1) * ua + (u**3 - 2*u**2 + u) * m0 + (-2*u**3 + 3*u**2) * ub + (u**3 - u**2) * m1
            if a == 22.0: u = u ** 1.6                # the Americas sweep starts gently, so the camera can get there
            return ua + (ub - ua) * u

def homes_at(utc):
    return sum(z['homes'] * (1.0 if utc >= z['end'] - 1e-9 else 0.0 if utc <= z['start'] else (utc - z['start']) / (z['end'] - z['start'])) for z in zones)

def xyz(la, lo):
    a, b = np.radians(la), np.radians(lo)
    return np.stack([np.cos(a) * np.cos(b), np.cos(a) * np.sin(b), np.sin(a)], -1)

def main():
    d = np.load(HERE + '/../look/cells.npz')
    lat, lon, pop, off = (d[k].astype('f8') for k in ('lat', 'lon', 'pop', 'off'))
    P = xyz(lat, lon)
    done = np.full(len(lat), np.inf)
    way = []                                   # the head's stops: (utc, lat, lon)
    by_off = {z['off']: z for z in zones}
    for o in sorted(set(off.tolist()), reverse=True):
        i = np.flatnonzero(off == o)
        z = by_off.get(o) or by_off[min(by_off, key=lambda k: abs(k - o))]
        end = z['end']
        corner = i[:0]
        if o == 1:       # keep the corner back: exactly the homes of one plan minute, nearest the tip of Galicia
            sp = i[(lat[i] > 40) & (lat[i] < 44.2) & (lon[i] > -9.6) & (lon[i] < -3)]
            dist = np.linalg.norm(P[sp] - xyz(*TIP), axis=1)
            sp = sp[np.argsort(dist)]
            share = (z['end'] - MINUTE) / (z['end'] - z['start'])
            corner = sp[:np.searchsorted(np.cumsum(pop[sp]), share * pop[i].sum())]
            i = np.setdiff1d(i, corner)
            end = MINUTE - 2e-7
        n = int(np.clip(z['homes'] / 3.5e5, 4, 620))
        n = min(n, len(i))
        w = i[rng.choice(len(i), n, p=pop[i] / pop[i].sum(), replace=False)]
        # one thread moving west: the next stop is the nearest one not far behind the eastern front
        la_, lo_ = lat[w], lon[w].copy()
        if o >= 11: lo_ = np.where(lo_ < 0, lo_ + 360, lo_)
        Pw = P[w]
        europe = ((la_ > 36) & (lo_ < -2.2)) | (la_ > 37.6) | ((lo_ > 11.8) & (la_ > 34.5))
        if o == 1:       # Africa first, northwards; then Europe from east to west
            groups = [(~europe, la_, -1), (europe, lo_, 1)]
        elif o == 0:     # Britain and Portugal first
            groups = [(europe, lo_, 1), (~europe, lo_, 1)]
        else:
            groups = [(np.ones(n, bool), lo_, 1)]
        order = []
        for group, axis, sign in groups:
            left = group.copy(); a_ = axis * sign
            while left.any():
                front = a_[left].max()
                cand = np.flatnonzero(left & (a_ > front - 7))
                if not order or (o == 1 and len(order) == 0): nxt = cand[np.argmax(a_[cand])]
                else: nxt = cand[np.argmin(((Pw[cand] - Pw[order[-1]]) ** 2).sum(1))]
                order.append(nxt); left[nxt] = False
        w = w[np.array(order)]
        tree = cKDTree(P[w])
        _, k = tree.query(P[i], workers=1)
        wp = np.bincount(k, weights=pop[i], minlength=n)
        cum = np.concatenate([[0], np.cumsum(wp)]) / wp.sum()
        dur = end - z['start']
        done[i] = z['start'] + dur * np.minimum(1.0, cum[k] + (cum[k + 1] - cum[k]) * (.15 + .85 * rng.random(len(i))))
        if not len(corner):
            done[i[np.argmax(np.where(k == n - 1, done[i], -1))]] = end      # the zone's last home, exactly on its end
        for j in range(n):
            way.append((z['start'] + dur * cum[j + 1], lat[w[j]], lon[w[j]], o))
        if len(corner):       # the corner closes from its landward side to the tip, across the minute
            c = corner[::-1]
            cc = np.cumsum(pop[c]) / pop[c].sum()
            done[c] = MINUTE + (z['end'] - MINUTE) * cc
            done[c[-1]] = z['end']
            for q in (.12, .3, .48, .66, .84, 1.0):
                j = c[min(np.searchsorted(cc, q), len(c) - 1)] if q < 1 else c[-1]
                way.append((z['end'] if q == 1 else MINUTE + (z['end'] - MINUTE) * q, lat[j], lon[j], o))
            print('corner: %d cells, %.2f M homes, lat %.1f..%.1f lon %.1f..%.1f' % (len(c), z['homes'] * pop[c].sum() / (pop[i].sum() + pop[c].sum()) / 1e6,
                  lat[c].min(), lat[c].max(), lon[c].min(), lon[c].max()))
    way.sort(key=lambda x: (x[0], -x[3]))
    np.savez(HERE + '/out/homes.npz', lat=lat.astype('f4'), lon=lon.astype('f4'), pop=pop.astype('f4'), off=off.astype('f4'), done=done,
             way=np.array(way, 'f8'))
    frames = {}
    for f in range(900):
        s = f / FPS
        u = utc_at(s)
        frames[f] = dict(utc=u, homes=homes_at(u))
    json.dump(dict(speed_kms=speed / 1e3, zones=zones, frames=[frames[f] for f in range(900)]), open(HERE + '/out/timeline.json', 'w'))
    with open(HERE + '/out/timeline.js', 'w') as fh:
        fh.write('const TL = ' + json.dumps([[round(frames[f]['utc'], 6), int(frames[f]['homes'])] for f in range(900)]) + ';\n')
    print('speed', round(speed / 1e3), 'km/s; homes', round(homes_at(99) / 1e6), 'M; last', zones[-1]['end'], 'cells', len(lat))
    for s in (11, 13.5, 14.5, 17, 19.5, 21.5, 24):
        u = utc_at(s); print(s, '%02d:%02d' % (int(u) % 24, int((u % 1) * 60 + 1e-6)), round(homes_at(u) / 1e7) * 10, 'M')

if __name__ == '__main__':
    main()
