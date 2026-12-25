"""The planet, 11-30 s, from the real cells. Extends the look's earth.py. No type: the page adds it.

python earth.py [frames...]     e.g. 645, 585:661, 330:900:30   (default 330:900)
    [--out DIR] [--jobs N] [--stats]
Every frame depends only on its number.
"""
import os, sys, json, warnings
os.environ.setdefault('OMP_NUM_THREADS', '1'); os.environ.setdefault('VECLIB_MAXIMUM_THREADS', '1')
warnings.filterwarnings('ignore')
import numpy as np
from scipy.ndimage import gaussian_filter as gf, zoom
from scipy.interpolate import PchipInterpolator
import rasterio
from multiprocessing import Pool
import timeline as T

HERE = os.path.dirname(os.path.abspath(__file__))
W, H, FPS = 1920, 1080, 30

# ------------------------------------------------------------------ camera
# s, lat, lon, dist, target lat, target lon, target weight, fov, roll, shift x, shift y, low,
# gain (points per home), focus blur, arc height, head trail s
K = [
    (10.4, 36, 134, 1.30, 30, 100, 0, 40, 0, 0, 0, 0,        2.0, 0, .08, .5),
    (11.0, 16, 120, 3.10, 30, 100, 0, 40, 0, 330, 150, 0,  2.0, 0, .08, .5),
    (13.6, 18, 108, 2.70, 30, 100, 0, 40, 0, 290, 150, 0,  2.4, 0, .08, .5),
    (14.6,  20, 100, 1.17, 25, 89, 1, 56, -6, 160, 90, 1,   11, 1, .85, .5),
    (15.6,  21, 93, 1.19, 25, 82, 1, 56, -6, 170, 40, 1,    13, 1, .85, .5),
    (16.6,  20, 83, 1.50, 24, 76, 1, 56, -5, 280, -10, .9,    8, .7, .60, .5),
    (17.4,  20, 66, 2.50, 20, 60, 0, 40, 0, 500, 110, 0,    3.0, 0, .10, .5),
    (18.4,   8, 44, 3.05, 10, 44, 0, 40, 0, 500, 85, 0,    2.6, 0, .10, .5),
    (19.5,  -6, 16, 2.55, 0, 16, 0, 42, 0, 330, 60, 0,     3.0, 0, .14, .5),
    (20.1,   8, 17, 2.20, 20, 12, .5, 42, 0, 320, 60, 0,    3.4, .25, .14, .5),
    (20.55, 25, 11, 1.62, 40, 5, 1, 42, 0, 300, 60, 0,      3.8, .4, .14, .5),
    (21.0,  31,  5, 1.43, 44, -1, 1, 42, 0, 250, 60, 0,     4.0, .25, .10, .5),
    (21.5,  31,  5, 1.43, 44, -1, 1, 42, 0, 250, 60, 0,     4.0, .25, .10, .5),
    (22.0,  31,  5, 1.43, 44, -1, 1, 42, 0, 250, 60, 0,     4.0, .25, .10, .5),
    (22.2,  28,   0, 2.05, 40, -6, 1, 42, 0, 610, 140, 0,   2.6, 0, .09, .5),
    (22.6,  12, -28, 3.15, 0, -28, 0, 40, 0, 495, 120, 0,   2.0, 0, .08, .5),
    (23.2,   8, -45, 3.25, 0, -45, 0, 40, 0, 500, 118, 0,   2.0, 0, .08, .5),
    (24.1,  17, -66, 3.20, 0, -66, 0, 40, 0, 465, 140, 0,   2.0, 0, .08, .5),
    (24.5,  16, -62, 3.18, 0, -62, 0, 40, 0, 470, 120, 0,   2.0, 0, .08, .5),
    (25.4,  14, -50, 2.60, 0, -50, 0, 40, 0, 20, 14, 0,     2.0, 0, .08, .5),
    (26.2,  14, -47, 2.37, 0, -47, 0, 40, 0, 0, 10, 0,      2.0, 0, .08, .5),
    (30.0,  14, -46, 2.345, 0, -46, 0, 40, 0, 0, 10, 0,     2.0, 0, .08, .5),
]

def xyz(la, lo):
    a, b = np.radians(la), np.radians(lo)
    return np.stack([np.cos(a) * np.cos(b), np.cos(a) * np.sin(b), np.sin(a)], -1)

_ks = [k[0] for k in K]
_interp = PchipInterpolator(_ks, np.array([k[1:] for k in K], float), axis=0)
_tgt = PchipInterpolator(_ks, np.array([xyz(k[4], k[5]) * k[6] for k in K]), axis=0)

_ride = None
def ride():
    """where the head is at each frame, smoothed over a second and a half"""
    global _ride
    if _ride is None:
        way = D['way']
        pos = []
        for f in range(900):
            u = T.utc_at(f / FPS); i = int(np.clip(np.searchsorted(way[:, 0], u), 1, len(way) - 1))
            k = np.clip((u - way[i - 1, 0]) / max(way[i, 0] - way[i - 1, 0], 1e-9), 0, 1)
            pos.append(way[i - 1, 1:3] * (1 - k) + way[i, 1:3] * k)
        pos = np.array(pos)
        g = np.exp(-.5 * (np.arange(-45, 46) / 16.0) ** 2); g /= g.sum()
        _ride = np.stack([np.convolve(np.pad(pos[:, j], 45, mode='edge'), g, 'valid') for j in (0, 1)], 1)
    return _ride

# the 06:00 beat passed: from 19.5 to 22 s its camera comes from the keys it passed with
K_BEAT = [
    (10.4, 36, 134, 1.30, 30, 100, 0, 40, 0, 0, 0, 0,        2.0, 0, .08, .5),
    (11.0, 16, 120, 3.10, 30, 100, 0, 40, 0, 330, 150, 0,  2.0, 0, .08, .5),
    (13.6, 18, 108, 2.70, 30, 100, 0, 40, 0, 290, 150, 0,  2.4, 0, .08, .5),
    (14.6, 20, 100, 1.11, 25, 89, 1, 52, -6, 60, 40, 1,     11, 1, .85, .5),
    (15.8, 21, 93, 1.085, 25, 82, 1, 52, -6, 60, 40, 1,     13, 1, .85, .5),
    (17.0, 21, 86, 1.11, 25, 75, 1, 52, -6, 60, 40, 1,      11, 1, .42, .5),
    (18.3, 10, 52, 2.35, 20, 40, 0, 40, 0, 180, 90, 0,     3.0, 0, .10, .5),
    (19.5,  -6, 16, 2.55, 0, 16, 0, 42, 0, 330, 60, 0,     3.0, 0, .14, .5),
    (20.1,   8, 17, 2.20, 20, 12, .5, 42, 0, 320, 60, 0,    3.4, .25, .14, .5),
    (20.55, 25, 11, 1.62, 40, 5, 1, 42, 0, 300, 60, 0,      3.8, .4, .14, .5),
    (21.0,  31,  5, 1.43, 44, -1, 1, 42, 0, 250, 60, 0,     4.0, .25, .10, .5),
    (21.5,  31,  5, 1.43, 44, -1, 1, 42, 0, 250, 60, 0,     4.0, .25, .10, .5),
    (22.0,  31,  5, 1.43, 44, -1, 1, 42, 0, 250, 60, 0,     4.0, .25, .10, .5),
    (22.2,  28,   0, 2.05, 40, -6, 1, 42, 0, 610, 140, 0,   2.6, 0, .09, .5),
    (22.6,  12, -28, 3.15, 0, -28, 0, 40, 0, 495, 120, 0,   2.0, 0, .08, .5),
    (23.2,   8, -45, 3.25, 0, -45, 0, 40, 0, 500, 118, 0,   2.0, 0, .08, .5),
    (24.1,  17, -66, 3.20, 0, -66, 0, 40, 0, 465, 140, 0,   2.0, 0, .08, .5),
    (24.6,  16, -60, 3.15, 0, -60, 0, 40, 0, 270, 80, 0,    2.0, 0, .08, .5),
    (25.6,  14, -50, 3.00, 0, -50, 0, 40, 0, 0, 10, 0,      2.0, 0, .08, .5),
    (26.6,  14, -47, 2.93, 0, -47, 0, 40, 0, 0, 10, 0,      2.0, 0, .08, .5),
    (30.0, 14, -46, 2.89, 0, -46, 0, 40, 0, 0, 10, 0,      2.0, 0, .08, .5),
]
_bk = [k[0] for k in K_BEAT]
_beat = PchipInterpolator(_bk, np.array([k[1:] for k in K_BEAT], float), axis=0)
_beat_t = PchipInterpolator(_bk, np.array([xyz(k[4], k[5]) * k[6] for k in K_BEAT]), axis=0)

def camera(s):
    la, lo, dist, _, _, _, fov, roll, sx, sy, low, gain, focus, arc, trail = (_beat if 19.5 <= s < 22.0 else _interp)(np.clip(s, 10.4, 30))
    C = xyz(la, lo) * dist; Tg = (_beat_t if 19.5 <= s < 22.0 else _tgt)(np.clip(s, 10.4, 30))
    if low > 0 and 14 < s < 18.3:
        hla, hlo = ride()[int(round(s * FPS))]
        Cr = xyz(hla * .45 + 8.5, hlo + 12.5) * (dist + .045); Tr = xyz(hla * .7 + 8, hlo + 1.0)
        C = C * (1 - low) + Cr * low; C *= (dist + .045 * low) / np.linalg.norm(C); Tg = Tg * (1 - low) + Tr * low
    f = Tg - C; f /= np.linalg.norm(f)
    low = np.clip(low, 0, 1)
    up = np.array([0, 0, 1.]) * (1 - low) + C / np.linalg.norm(C) * low
    r = np.cross(f, up); r /= np.linalg.norm(r); u = np.cross(r, f)
    a = np.radians(roll); r, u = r * np.cos(a) + u * np.sin(a), -r * np.sin(a) + u * np.cos(a)
    return dict(C=C, f=f, r=r, u=u, F=H / 2 / np.tan(np.radians(fov) / 2), sx=sx, sy=sy, gain=gain,
                focus=float(np.clip(focus, 0, 1)), arc=arc, trail=trail, T=Tg)

def project(P, c):
    v = P - c['C']; z = v @ c['f']
    zs = np.where(z > 1e-6, z, 1e-6)
    return W / 2 + c['F'] * (v @ c['r']) / zs + c['sx'], H / 2 - c['F'] * (v @ c['u']) / zs + c['sy'], z

def facing(P, c):
    """not hidden behind the globe"""
    v = c['C'] - P
    b = np.einsum('ij,ij->i', P, v / np.linalg.norm(v, axis=1, keepdims=True))
    r2 = np.einsum('ij,ij->i', P, P)
    return (b > 0) | (b * b - r2 + 1 < 0)

def splat(x, y, w):
    """bilinear, so points glide instead of shimmering"""
    out = np.zeros((H + 2) * (W + 2))
    k = (x > -1) & (x < W) & (y > -1) & (y < H)
    x, y, w = x[k] - .0, y[k] - .0, w[k]
    ix = np.floor(x).astype(np.int64); iy = np.floor(y).astype(np.int64)
    fx = x - ix; fy = y - iy
    base = (iy + 1) * (W + 2) + ix + 1
    for dx, dy, ww in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
        out += np.bincount(base + dy * (W + 2) + dx, w * ww, len(out))
    return out.reshape(H + 2, W + 2)[1:-1, 1:-1].astype(np.float32)

def wide(a, sigma, k=8):
    small = a[:H // k * k, :W // k * k].reshape(H // k, k, W // k, k).mean((1, 3))
    small = gf(small, sigma / k)
    return zoom(small, (H / small.shape[0], W / small.shape[1]), order=1)

def hexc(h):
    h = h.lstrip('#'); return ((np.array([int(h[i:i+2], 16) for i in (0, 2, 4)]) / 255) ** 2.2).astype(np.float32)

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def rnd(i, k, salt):
    """a fixed number in 0..1 for point k of cell i"""
    x = (i.astype(np.uint64) * np.uint64(0x9E3779B97F4A7C15) + k.astype(np.uint64) * np.uint64(0xBF58476D1CE4E5B9) + np.uint64(salt * 0x94D049BB133111EB % 2**64))
    x ^= x >> np.uint64(31); x *= np.uint64(0xD6E8FEB86659FD93); x ^= x >> np.uint64(29)
    return (x >> np.uint64(40)).astype(np.float64) / (1 << 24)

D = None
def load():
    global D
    if D is not None: return
    d = np.load(HERE + '/out/homes.npz')
    la, lo = d['lat'].astype('f8'), d['lon'].astype('f8')
    P = xyz(la, lo)
    E = np.stack([-np.sin(np.radians(lo)), np.cos(np.radians(lo)), np.zeros_like(lo)], -1)
    N = np.cross(P, E)
    idx = np.arange(len(la))
    cellv = np.exp(1.8 * (rnd(idx, idx * 0, 5) - .5))   # villages brighter and dimmer than each other
    D = dict(P=P, E=E.astype('f4'), N=N.astype('f4'), pop=d['pop'].astype('f8'), done=d['done'], off=d['off'], way=d['way'], cellv=cellv.astype('f4'))

_room = None
def text_room():
    """soft boxes where the closing lines sit (film.js ending())"""
    global _room
    if _room is None:
        m = np.zeros((H, W), np.float32)
        for x0, y0, x1, y1 in ((330, 290, 1590, 420), (360, 535, 1560, 700)):
            m[y0:y1, x0:x1] = 1
        _room = gf(m, 30)
    return _room

def body(c):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    ax = ((xx - W / 2 - c['sx']) / c['F'])[..., None]; ay = ((yy - H / 2 - c['sy']) / c['F'])[..., None]
    Dr = c['f'].astype('f4') + ax * c['r'].astype('f4') - ay * c['u'].astype('f4')
    Dr /= np.linalg.norm(Dr, axis=-1, keepdims=True)
    C = c['C'].astype('f4')
    b = Dr @ C; q = b * b - (C @ C - 1); hit = (q > 0) & (b < 0)
    t = -b - np.sqrt(np.maximum(q, 0)); Nn = C + t[..., None] * Dr
    mu = np.where(hit, np.clip(-(Nn * Dr).sum(-1), 0, 1), 0)
    miss = np.sqrt(np.maximum(C @ C - b * b, 0)) - 1
    depth = np.where(hit, (Nn - C) @ c['f'].astype('f4'), 0)
    return hit, mu, np.where(hit, 0, miss), depth

def head_layers(c, s, utc):
    """the white-hot head and the thread behind it, hop by hop"""
    way = D['way']; t = way[:, 0]
    i = int(np.searchsorted(t, utc + 1e-9, side='right'))       # hops finished
    if i == 0: return None
    since = T.utc_at(s - c['trail'])
    j = int(np.searchsorted(t, since, side='right'))
    j = max(min(j, i - 1), i - 700)
    j = max(j - 1, 0)
    pts = xyz(way[j:i + 1, 1], way[j:i + 1, 2])
    X = []; Wt = []; n = len(pts) - 1
    head = pts[min(i - j - 1, len(pts) - 1)]
    for a in range(n):
        p, q = pts[a], pts[a + 1]
        frac = 1.0
        if j + a + 1 >= i:                                     # the hop under way
            t0 = t[i - 1]; t1 = t[i] if i < len(t) else t0 + 1
            frac = np.clip((utc - t0) / max(t1 - t0, 1e-9), 0, 1)
        L = np.linalg.norm(q - p)
        m = int(np.clip(L * c['F'] / max(np.linalg.norm(c['C'] - p), .05) / .8, 6, 500))
        u = np.linspace(0, frac, m)[:, None]
        lim = (.07, .16) if 14.0 <= s < 17.2 else (.22, .45)          # seen from close, shorter jumps already loop
        long_ = 1.0 - smooth(*lim, L) if (14.0 <= s < 19.5 or s >= 22.0) else 1.0         # a long jump leaves no stray line
        g = p * (1 - u) + q * u; g /= np.linalg.norm(g, axis=1, keepdims=True)
        g *= 1 + min(c['arc'] * L, .035) * np.sin(np.pi * u)
        X.append(g)
        age = np.clip((utc - t[min(j + a, len(t) - 1)]) / max(utc - since, 1e-3), 0, 1)
        Wt.append(np.full(m, (1 - age) ** 1.1 + .03, np.float32) * min(1.0, L * c['F'] / m) * min(1.0, .06 / max(L, 1e-6)) ** .9 * long_)
        if a == n - 1: head = g[-1]
    if not X: return None
    X = np.concatenate(X); w = np.concatenate(Wt)
    x, y, z = project(X, c); v = facing(X, c) & (z > .01)
    line = splat(x[v], y[v], w[v])
    hx, hy, hz = project(head[None], c)
    seen = facing(head[None], c)[0] and hz[0] > .01
    return line, (float(hx[0]), float(hy[0])) if seen else None

def render(n, stats=False):
    load()
    s = n / FPS
    utc = T.utc_at(s)
    c = camera(s)
    hit, mu, miss, depth = body(c)
    im = np.zeros((H, W, 3), np.float32) + hexc('#05070D')
    im += np.where(hit, .35 + .65 * (1 - mu) ** 2, 0)[..., None] * hexc('#101A30')
    im += np.where(hit, (1 - mu) ** 5 * .9, np.exp(-miss / .018) * .75)[..., None] * hexc('#5C7FBE')

    # ---- homes
    P = D['P']
    x, y, z = project(P, c)
    vis = np.einsum('ij,ij->i', P, c['C'] - P) > 0
    vis &= (z > .005) & (x > -40) & (x < W + 40) & (y > -40) & (y < H + 40)
    iv = np.flatnonzero(vis)
    zc = z[iv]
    B = np.clip((D['pop'][iv] / 22000.0) ** 1.0, .02, 9) * D['cellv'][iv]       # thin land stays dim: cities carry the light
    n_ = np.clip(B * c['gain'], 1, 40)
    full = np.ceil(n_).astype(np.int64)
    cell = np.repeat(iv, full)
    start = np.repeat(np.cumsum(full) - full, full)
    k = np.arange(len(cell)) - start
    wt = np.minimum(1.0, np.repeat(n_, full) - k)                       # the last point of a cell fades in
    wt *= np.repeat(B / n_ * max(1.0, c['gain'] / 2.2), full)
    # half of a cell's homes huddle in a village, half are scattered round it
    village = (k % 2) == 0
    ra = np.sqrt(rnd(cell, k, 1)) * np.where(village, .00016, .0009); an = rnd(cell, k, 2) * 2 * np.pi
    oa = np.sqrt(rnd(cell, cell * 0, 7)) * .0005; ob = rnd(cell, cell * 0, 8) * 2 * np.pi
    Q = P[cell] + D['E'][cell] * (ra * np.cos(an) + oa * np.cos(ob))[:, None] + D['N'][cell] * (ra * np.sin(an) + oa * np.sin(ob))[:, None]
    Q /= np.linalg.norm(Q, axis=1, keepdims=True)
    px, py, pz = project(Q, c)
    wt = wt * np.exp(1.4 * (rnd(cell, k, 3) - .5))
    done = D['done'][cell] <= utc + 1e-9
    fresh = np.where(done, np.exp(-np.maximum(utc - D['done'][cell], 0) / .10), 0)
    # the corner he has left to last: its cold points stand out until he gets there
    stand = 1.0 + 2.6 * ((D['off'][cell] == 1) & (D['done'][cell] > T.MINUTE - 1e-7)) * smooth(20.6, 21.0, s)
    # from the last minute until he starts on them, the homes an hour behind stay cold and drop back
    if 624 <= n < 660:
        stand = stand * (1 - (2 / 3) * smooth(623, 630, n) * (D['off'][cell] == 0))
    cold = splat(px[~done], py[~done], (wt * stand)[~done])
    hot = splat(px[done], py[done], (wt * (1 + 1.6 * fresh))[done])

    # ---- focus: close shots blur what is far from where we look
    cs = gf(cold, .55); hs = gf(hot, .55)
    if c['focus'] > .01:
        z0 = float((c['T'] - c['C']) @ c['f']) if np.linalg.norm(c['T']) > .5 else np.linalg.norm(c['C']) - 1
        co = np.abs(np.where(hit, depth, z0 * 2) - z0) / z0
        co = gf(co.astype(np.float32), 6)
        w1 = smooth(.12, .5, co) * c['focus']; w2 = smooth(.6, 1.3, co) * c['focus']
        for name in ('c', 'h'):
            a = cold if name == 'c' else hot
            out = (cs if name == 'c' else hs) * (1 - w1) + gf(a, 1.9) * w1 * (1 - w2) + gf(a, 5) * w1 * w2
            if name == 'c': cs = out
            else: hs = out
    tone = lambda a, k_: a / (a + k_)                                    # keeps a range from dim to bright
    cv = tone(cs, 1.0)
    hv = tone(hs, .85)
    im += cv[..., None] * hexc('#A9C0E6') * .95
    im += hv[..., None] * hexc('#FF8A1E') * 1.2 + (hv ** 3)[..., None] * hexc('#FFD9A0') * .5
    g1 = wide(hv, 12, 4); g2 = wide(hv, 60, 8)
    im += (g1 * .38 + g2 * .34)[..., None] * hexc('#FF7A18')

    if 645 < n < 661:       # one soft amber swell runs back across central Europe
        u = (n - 645) / 15.0
        ang = np.arccos(np.clip(P[cell] @ xyz(*T.TIP), -1, 1))
        w_ = np.exp(-((ang - .46 * u) / .07) ** 2) * (D['off'][cell] == 1) * (P[cell, 2] > np.sin(np.radians(36)))
        on = w_ > .02
        wave = splat(px[on], py[on], (wt * w_)[on])
        env = np.sin(np.pi * u) ** .6
        near_, far_ = gf(wave, 2.5), wide(wave, 18, 4)
        im += ((near_ / (near_ + .5) * .75 + far_ / (far_ + .7) * .5) * env)[..., None] * hexc('#FFA030')

    # ---- him
    # his trail cools over the first frames of the 06:00 hold, not before
    held = 645 <= n < 660
    hl = head_layers(c, 21.5 - 1e-3 if held else s, utc)
    if hl:
        line, at = hl
        L = (1 - .6 * smooth(20.9, 21.05, s) * (1 - smooth(21.38, 21.5, s))) * (1 - smooth(645, 653, n) * held) * np.clip(gf(line, 1.1) * (2.6 + 2.2 * c['focus'] * (s < 18)), 0, 1.3)
        fade = 1 - smooth(23.97, 24.15, s)      # his light goes out with the last home
        im += (L * fade)[..., None] * hexc('#FFE3B5') + (gf(L.astype(np.float32), 5) * 1.6 * fade)[..., None] * hexc('#FF8A1E')
        if at and fade > 0:
            yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
            r2 = (xx - at[0]) ** 2 + (yy - at[1]) ** 2
            # his halo draws in over the last minute, so it does not wash out the corner
            tight = smooth(20.6, 21.0, s) * (1 - smooth(22.0, 22.3, s))
            im += ((np.exp(-r2 / 60) * 4 + (np.exp(-r2 / 1500) * .7 + np.exp(-r2 / 18000) * .18) * (1 - .82 * tight)) * fade)[..., None] * hexc('#FFE9C8')

    # ---- the turn: heat spreads from the lit land across the sea, one warm ramp: deep amber, gold, white
    white = float(np.clip((s - 24.0) / 2.0, 0, 1))
    if white > 0:
        glow = np.clip(wide(hv, 70, 8) * 2.2 + wide(hv, 180, 8) * 1.6, 0, 1)
        u = np.clip(white * 1.22 - (1 - glow) * .22, 0, 1)      # the sea starts almost with the land
        u = (.8 * u + .2 * smooth(0, 1, u))[..., None]
        every = gf(splat(px, py, wt / max(1.0, c['gain'] / 2.2)), 1.6)
        tex = every / (every + .22)
        words = text_room() * float(smooth(25.6, 26.0, s))        # the land under the words is paler
        tex = tex * (1 - .78 * words)
        sh = hit * (.80 + .20 * mu)
        snow, land = hexc('#FFF6E6'), hexc('#E89A48')
        wh = sh[..., None] * snow - (tex * .9 * hit)[..., None] * (snow - land)
        halo = (np.exp(-miss / .045) * .75 + np.exp(-miss / .20) * .13) * (~hit)
        wh = (wh + halo[..., None] * hexc('#FFC27A') + (~hit)[..., None] * hexc('#0A0808')).astype(np.float32)
        # the night's blue drains out before any warmth arrives, so the two never mix to grey
        k = smooth(0, .16, u)
        cool = smooth(-.01, .03, im[..., 2] - im[..., 0])[..., None]          # the rim and the sea, not the lit land
        turned = (1 - cool) * im * np.array([1, .8, .3], np.float32) + cool * im.max(-1, keepdims=True) * np.array([.55, .16, .015], np.float32)
        base = im * (1 - k) + turned * k
        deep, amber, gold = hexc('#5A2004'), hexc('#D0640A'), hexc('#FFBC48')
        sea = deep * smooth(0, .24, u) + (amber - deep) * smooth(.2, .5, u) + (gold - amber) * smooth(.46, .76, u)
        inside = hit[..., None]
        warm = np.maximum(base, sea * np.where(inside, 1.0, 0.0))
        rim = (np.exp(-miss / .05) * .8 + np.exp(-miss / .20) * .1)[..., None] * hexc('#C8620A')
        warm = np.where(inside, warm, base + (rim + hexc('#05070D') - base) * smooth(.1, .5, u))
        # a trace of the coasts stays while the sea catches up, so the ball is still Earth
        coast = np.clip(every / (every + .05), 0, 1) * hit
        warm = warm * (1 - .34 * coast[..., None] * smooth(.2, .5, u) * np.array([.55, 1, 1], np.float32))
        t_ = smooth(.72, 1.0, u)
        im = (warm * (1 - t_) + wh * t_).astype(np.float32)

    im = np.clip(im, 0, None)
    im = np.where(im > .8, .8 + .2 * (1 - np.exp(-(im - .8) / .2)), im)
    o = im ** (1 / 2.2)
    o += np.random.default_rng(1000 + n).normal(0, .009, (H, W, 1))
    o = (np.clip(o, 0, 1) * 255 + .5).astype('u1')
    info = None
    if stats:
        z1 = D['off'] == 1
        info = dict(frame=n, utc=utc, cold_in_ce=int((D['done'][z1] > utc + 1e-9).sum()), amber_in_ce=int((D['done'][z1] <= utc + 1e-9).sum()))
    return o, info

def one(job):
    n, out, stats = job
    o, info = render(n, stats)
    with rasterio.open(f'{out}/e_{n:04d}.png', 'w', driver='PNG', width=W, height=H, count=3, dtype='uint8') as fh:
        fh.write(o.transpose(2, 0, 1))
    return info

def main(argv):
    out = HERE + '/out/frames'; jobs = 4; stats = False; frames = []
    it = iter(argv)
    for a in it:
        if a == '--out': out = next(it)
        elif a == '--jobs': jobs = int(next(it))
        elif a == '--stats': stats = True
        elif ':' in a:
            frames += list(range(*[int(v) for v in a.split(':')]))
        else: frames.append(int(a))
    frames = frames or list(range(330, 900))
    os.makedirs(out, exist_ok=True)
    load()
    with Pool(jobs) as pool:
        for info in pool.imap(one, [(n, out, stats) for n in frames]):
            if info: print(json.dumps(info), flush=True)

if __name__ == '__main__':
    main(sys.argv[1:])
