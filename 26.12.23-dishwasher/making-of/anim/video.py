# Every frame from the passes and the export's hit times. No 3D here.
#   EXPORTS=... python3 anim/video.py <passes dir> <frames dir> <scale> [--frames 0,30,...] [--jobs 3]
import sys, os, json, math, argparse
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from multiprocessing import Pool
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
import plan
from plan import GRID, PUB, SCORE, HERO, BEST, OFF, smooth, clamp
from hits import masks

ap = argparse.ArgumentParser(); ap.add_argument('passes'); ap.add_argument('out'); ap.add_argument('scale', type=float)
ap.add_argument('--frames'); ap.add_argument('--jobs', type=int, default=3)
A = ap.parse_args()
S = A.scale
PORCELAIN, SLATE, TOMATO, GREY = (246, 241, 230), (18, 27, 33), (196, 42, 20), (140, 152, 158)
W, H = int(1920 * S), int(1080 * S)
px = lambda v: int(round(v * S))

# ---------------- hits ----------------
NEVER = 1e9
BINOMIAL = np.outer([1, 4, 6, 4, 1], [1, 4, 6, 4, 1]).ravel()            # two 1-2-1 blurs, as masks() does
def neighbours(a, fill):
    q = np.pad(a, 1, constant_values=fill)
    return np.stack([q[:-2, 1:-1], q[2:, 1:-1], q[1:-1, :-2], q[1:-1, 2:]])
def smooth_times(t, inside):
    """the weighted median of the hit times around each cell: at every angle that equals blurring what is white
    by then and cutting at half, so the moving edge is smoothed exactly like the final one"""
    G = t.shape[0]; a = np.where(inside, t, -1.0); known = inside.copy()
    for _ in range(G // 24):                                      # carry past the rim
        n = neighbours(np.where(known, a, -1.0), -1.0); new = ~known & (n >= 0).any(0)
        a[new] = np.nanmin(np.where(n >= 0, n, np.nan)[:, new], 0)
        known |= new
    a[~known] = NEVER
    q = np.pad(a, 2, mode='edge')
    win = np.lib.stride_tricks.sliding_window_view(q, (5, 5)).reshape(G, G, 25)
    order = np.argsort(win, axis=2, kind='stable')
    k = (np.cumsum(BINOMIAL[order], axis=2) > 128).argmax(2)
    med = np.take_along_axis(np.take_along_axis(win, order, 2), k[..., None], 2)[..., 0]
    med = np.where(med >= NEVER, np.inf, med)
    for _ in range(G):                                            # cells never white take a neighbour's time, only for interpolating
        miss = np.isinf(med)
        if not miss.any() or miss.all(): break
        med[miss] = neighbours(med, np.inf).min(0)[miss]
    return np.where(np.isinf(med), NEVER, med).astype(np.float32)

class Load:
    cache = {}
    def __init__(self, name):
        L = plan.load(name); self.name = name; self.plates = L['plates']; G, K = L['G'], L['K']; self.K = K
        self.final = [m > .5 for m in masks(L)]
        self.time = []; times = []; weights = []
        yy, xx = np.mgrid[0:G, 0:G]; inside = np.hypot((xx + .5) / G * 2 - 1, (yy + .5) / G * 2 - 1) < 1
        for p, cells in zip(L['plates'], L['hit']):
            t = np.array(cells, np.float32).reshape(G, G).T       # rows v, columns u
            hit = t >= 0
            times.append(t[hit]); weights.append(np.full(hit.sum(), p['R'] ** 2))
            self.time.append(smooth_times(np.where(hit, t, NEVER), inside))
        total = sum(p['R'] ** 2 for p in L['plates']) * inside.sum()
        t = np.concatenate(times); w = np.concatenate(weights); o = np.argsort(t)
        self.t, self.cum = t[o], np.concatenate([[0], np.cumsum(w[o])]) * 100 / total
        self.score = L['score']
        assert abs(self.cum[-1] - self.score) < 1e-6
    @staticmethod
    def get(name):
        if name not in Load.cache: Load.cache[name] = Load(name)
        return Load.cache[name]
    def value(self, angle): return float(self.cum[np.searchsorted(self.t, angle, side='left')])
    def sample(self, m, u, v):
        """time each face point turns white (inf: never)"""
        F, T = self.final[m], self.time[m]; N, G = F.shape[0], T.shape[0]
        white = F[np.minimum((v * N).astype(int), N - 1), np.minimum((u * N).astype(int), N - 1)]
        x = np.clip(u * G - .5, 0, G - 1); y = np.clip(v * G - .5, 0, G - 1)          # between cell centres: no staircase
        i = np.minimum(x.astype(int), G - 2); j = np.minimum(y.astype(int), G - 2); a = x - i; b = y - j
        t = (T[j, i] * (1 - a) + T[j, i + 1] * a) * (1 - b) + (T[j + 1, i] * (1 - a) + T[j + 1, i + 1] * a) * b
        return np.where(white, t, np.inf).astype(np.float32)

# ---------------- passes ----------------
img = lambda f: np.asarray(Image.open(f'{A.passes}/{f}').convert('RGB'), np.float32)
class Tile:
    cache = {}
    def __init__(self, name):
        L = self.L = Load.get(name); self.red, white, wet = img(f'{name}-red.png'), img(f'{name}-white.png'), img(f'{name}-wet.png')
        z = np.load(f'{A.passes}/{name}-uv.npz'); ids, u, v = z['id'].astype(np.int8), z['u'], z['v']
        for _ in range(3):                                       # grow each plate by a subpixel or so: its soft edge is in the renders
            for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
                take = (ids < 0) & (np.roll(ids, d, ax) >= 0)
                for a in (ids, u, v): a[take] = np.roll(a, d, ax)[take]
        C = self.C = ids.shape[0] // 2
        sub = lambda a: a.reshape(C, 2, C, 2).transpose(0, 2, 1, 3).reshape(C * C, 4)
        ids, u, v = sub(ids), sub(u), sub(v)
        self.idx = np.nonzero((ids >= 0).any(1))[0]
        ids, u, v = ids[self.idx], u[self.idx] / 65535.0, v[self.idx] / 65535.0
        T = np.full(ids.shape, np.inf, np.float32)
        for m in range(12):
            s = ids == m; T[s] = L.sample(m, u[s], v[s])
        self.T = T
        solid = Image.open(f'{A.passes}/{name}-solid.png').convert('L').filter(ImageFilter.MaxFilter(3))
        self.cover = np.asarray(solid.filter(ImageFilter.GaussianBlur(.6)), np.float32) / 255      # every plate surface
        f = self.idx
        self.d_white = (white - self.red).reshape(-1, 3)[f]; self.d_wet = (wet - white).reshape(-1, 3)[f] + 10
        self.spill = (white - self.red)                           # faint tint on the steel follows the whole load
        self.spill.reshape(-1, 3)[f] = 0
    @staticmethod
    def get(name):
        if name not in Tile.cache: Tile.cache[name] = Tile(name)
        return Tile.cache[name]
    def at(self, angle, wet_k=0.0, arm=True):
        """the load's canvas with the arm turned to angle and everything hit before it white"""
        K = self.L.K; done = (self.T < angle)
        alpha = done.mean(1)
        out = self.red + self.spill * (self.L.value(angle) / 100)
        flat = out.reshape(-1, 3)
        flat[self.idx] += self.d_white * alpha[:, None]
        if wet_k > 0:
            age = angle - self.T
            gloss = np.where(done & (age < wet_k), 1 - age / wet_k, 0).mean(1)
            flat[self.idx] += self.d_wet * gloss[:, None]
        if arm: out += arm_delta(angle / K, self.C) * (1 - self.cover[..., None])
        return out

ARM = {}
def arm_delta(turn, C):
    """the arm seen through the rack floor, averaged over the last few degrees as motion blur"""
    if not ARM:
        none = img('arm-none.png'); ARM['d'] = [img(f'arm-{i:02d}.png') - none for i in range(72)]
    out = 0
    for k, w in ((0, .5), (1, .3), (2, .2)):
        a = (turn * 72 - k * 0.6) % 72; i = int(a); f = a - i
        out = out + w * (ARM['d'][i] * (1 - f) + ARM['d'][(i + 1) % 72] * f)
    if out.shape[0] != C:
        out = np.stack([np.asarray(Image.fromarray(out[..., c].astype(np.float32), 'F').resize((C, C), Image.BILINEAR)) for c in range(3)], -1)
    return out

to_image = lambda a: Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8))
def window(canvas, rect, size):
    """rect in canvas fractions (x, y, w, h) -> an image of size"""
    C = canvas.width; x, y, w, h = rect
    return canvas.resize(size, Image.LANCZOS if w * C > size[0] else Image.BICUBIC, box=(x * C, y * C, (x + w) * C, (y + h) * C))
def tile_rect(w, h, zoom=1.0):
    """the part of the canvas a tile of shape w x h shows: full width, from the air line down"""
    rh = h / w
    r = (0.0, OFF, 1.0, rh)
    if zoom != 1.0:
        cx, cy = .5, OFF + rh / 2; r = (cx - .5 / zoom, cy - rh / 2 / zoom, 1 / zoom, rh / zoom)
    return r

# ---------------- type ----------------
FONT = '/System/Library/Fonts/Avenir Next Condensed.ttc'
HEAVY = next(i for i in range(12) if ImageFont.truetype(FONT, 20, index=i).getname()[1] == 'Heavy')
FC = {}
def font(s):
    if s not in FC: FC[s] = ImageFont.truetype(FONT, s, index=HEAVY)
    return FC[s]
def width(s, size):
    f = font(max(4, px(size))); cell = max(f.getlength(d) for d in '0123456789')
    return sum(cell if c.isdigit() else f.getlength(c) for c in s) / S
def text(im, x, y, s, size, alpha=1.0, anchor='l', color=PORCELAIN, shadow=True):
    """baseline text in 1080p units; digits in fixed cells so numbers don't jitter"""
    if alpha <= 0.01 or size < 4: return
    f = font(max(4, px(size))); cell = max(f.getlength(d) for d in '0123456789')
    ws = [cell if c.isdigit() else f.getlength(c) for c in s]
    total = sum(ws); asc, desc = f.getmetrics(); pad = px(size / 6) + 3
    layer = Image.new('L', (int(total) + 2 * pad, asc + desc + 2 * pad), 0); d = ImageDraw.Draw(layer)
    cx = pad
    for c, w in zip(s, ws):
        d.text((cx + (w - f.getlength(c)) / 2, pad + asc), c, font=f, fill=255, anchor='ls'); cx += w
    X = px(x) - pad - (int(total / 2) if anchor == 'm' else 0); Y = px(y) - asc - pad
    if shadow:
        sh = layer.filter(ImageFilter.GaussianBlur(max(2, px(size / 16)))).point(lambda v: int(min(255, v * 1.3) * .6 * alpha))
        im.paste((8, 12, 15), (X, Y), sh)
    im.paste(color, (X, Y), layer.point(lambda v: int(v * alpha)))

def scrim(tile, frac, strength):
    w, h = tile.size; n = int(h * frac)
    a = (np.linspace(0, 1, n) ** 1.2 * strength * 255).astype(np.uint8)
    tile.paste(SLATE, (0, h - n), Image.fromarray(np.repeat(a[:, None], w, 1)))
def dim(tile, k): return tile.point(lambda v: int(v * k))
def rect(im, box, color, alpha=1.0):
    x0, y0, x1, y1 = [px(v) for v in box]
    if x1 <= x0 or y1 <= y0 or alpha <= 0: return
    im.paste(color, (x0, y0), Image.new('L', (x1 - x0, y1 - y0), int(255 * alpha)))

# ---------------- clock ----------------
K = Load.get('winner').K
WET = lambda speed: 0.4 * speed                                   # steps a hit stays wet, at this many steps a second
def shared_angle(t):
    """shots 1 and 2: a sixth of a turn done at 0 s, the full turn at 7.5 s"""
    return K / 6 + (5 * K / 6) * min(t, 7.5) / 7.5
SPEED = (5 * K / 6) / 7.5

# winner: a whole turn 12 to 16 s; the moment its number passes the best published figure sits on a beat
_w = Load.get('winner')
_cross = float(_w.t[np.searchsorted(_w.cum[1:], round(SCORE[BEST]) + .5, side='right')]) + 1      # the first moment the screen reads one more than the best published
T_CROSS = min(15.5, max(12.5, round((12 + 4 * _cross / K) * 2) / 2))
def winner_angle(t):
    if t <= 12: return 0.0
    if t >= 16: return float(K)
    # two constant speeds, meeting where the number passes the best published figure
    b = (K - _cross) / (16 - T_CROSS)
    return _cross * (t - 12) / (T_CROSS - 12) if t < T_CROSS else _cross + b * (t - T_CROSS)

# ---------------- the wall ----------------
def layout(p):
    """p 0: the hero tile fills the first frame; p 1: the wall"""
    lg = lambda a, b: a * (b / a) ** p
    w, h, g = lg(1000, 379), lg(936, 330), lg(16, 6)
    f = (lg(1000, 379) - 1000) / (379 - 1000)                      # positions follow the zoom
    cx, cy = 960 + (959.5 - 960) * f, 540 + (577 - 540) * f
    return {(r, c): (cx + (c - 2) * (w + g) - w / 2, cy + (r - 1) * (h + g) - h / 2, w, h) for r in range(3) for c in range(5)}

def place(frame, tile_img, box):
    frame.paste(tile_img, (px(box[0]), px(box[1])))
def box_size(box):
    return (px(box[0] + box[2]) - px(box[0]), px(box[1] + box[3]) - px(box[1]))

def label(frame, box, name, value, p, hero=False, alpha=1.0):
    x, y, w, h = box
    q = (w - 379) / (1000 - 379)                                  # 1 at first-frame size, 0 on the wall
    big = hero
    ns, ps = (46 + 38 * q, 96 + 114 * q) if big else (46 * w / 379, 96 * w / 379)
    lx = x + (18 + 37 * q if big else 18 * w / 379)
    nb = y + h - (108 + 148 * q if big else 108 * h / 330); pb = y + h - (20 + 48 * q if big else 20 * h / 330)
    text(frame, lx, nb, name, ns, alpha)
    text(frame, lx, pb, f'{value:.0f}%', ps, alpha)
    if big:
        a = clamp((q - .25) / .5)
        text(frame, lx + width(f'{value:.0f}%', ps) + 34 * q, pb, 'hit by water', 84, a * alpha)

def corner(frame, p):
    x = 30; text(frame, x, 56, 'Simulation', 44)
    text(frame, x + width('Simulation', 44), 56, ': % hit by water', 44, clamp((p - .6) / .4))

def wall_frame(t):
    u = clamp(t / 2.0)
    p = 0.10 * u + 0.90 * smooth(u) ** 1.25                        # already moving in frame 1
    push = 1 + 0.03 * smooth((t - 2) / 6)
    ang = shared_angle(t); wet = WET(SPEED) if t < 7.9 else 0
    frame = Image.new('RGB', (W, H), SLATE)
    boxes = layout(p); cells = {}
    for cell, name in GRID.items():
        box = boxes[cell]; x, y, w, h = box
        if x > 1920 or y > 1080 or x + w < 0 or y + h < 0: continue
        T = Tile.get(name)
        tile = window(to_image(T.at(ang, wet)), tile_rect(w, h, push), box_size(box))
        if name != HERO and p < 1: tile = tile.filter(ImageFilter.GaussianBlur(3 * S * (1 - p)))
        if name in PUB:
            scrim(tile, .52, .92 if name != HERO else .55 + .37 * p)
        else: tile = dim(tile, 1 - .1 * p)
        cells[cell] = tile; place(frame, tile, box)
    rect(frame, (0, 0, 1920, 76), SLATE, clamp((p - .55) / .45))
    for cell, name in GRID.items():
        if name not in PUB: continue
        x, y, w, h = boxes[cell]
        if x > 1920 or y > 1080 or x + w < 0 or y + h < 0: continue
        label(frame, boxes[cell], PUB[name], Load.get(name).value(ang), p, hero=name == HERO)
    corner(frame, p)
    return frame

# ---------------- the search ----------------
FLIPS = plan.flips()
DISTINCT = json.load(open(os.path.join(plan.EXPORTS, 'sample.json')))['distinct']
FLIP_CACHE = {}
def flip_canvas(i):
    if i not in FLIP_CACHE: FLIP_CACHE[i] = Image.open(f'{A.passes}/flip-{i}.png').convert('RGB')
    return FLIP_CACHE[i]

def search_frame(t, counter=True):
    frame = Image.new('RGB', (W, H), SLATE); boxes = layout(1)
    for cell, name in GRID.items():
        box = boxes[cell]; size = box_size(box)
        if name in PUB:
            tile = window(to_image(Tile.get(name).at(float(K))), tile_rect(379, 330, 1.03), size)
            tile = dim(tile, 1 - .5 * smooth((t - 8) / .4))
            scrim(tile, .52, .92)
        else:
            done = [i for (at, i) in FLIPS[cell] if at <= t]
            if not done:
                tile = dim(window(to_image(Tile.get(name).at(float(K))), tile_rect(379, 330, 1.03), size), .9)
            elif done[-1] == 'winner':
                tile = window(to_image(Tile.get('winner').at(0.0)), tile_rect(379, 330, 1.03), size)
            else:
                tile = window(flip_canvas(done[-1]), tile_rect(379, 330, 1.03), size)
                tile = dim(tile.filter(ImageFilter.GaussianBlur(1.6 * S)), .9)
        place(frame, tile, box)
    rect(frame, (0, 0, 1920, 76), SLATE)
    for cell, name in GRID.items():
        if name in PUB: label(frame, boxes[cell], PUB[name], SCORE[name], 1)
    corner_plain(frame, 1)
    if counter:
        a = smooth((t - 8) / .25) * float(counter)
        x0, x1 = boxes[(0, 1)][0], boxes[(0, 3)][0] + 379
        rect(frame, (x0, 141, x1, 356), SLATE, .93 * a)
        u = clamp((t - 8) / 2.5); n = int(round(DISTINCT * (1 - (1 - u) ** 2.2)))
        text(frame, (x0 + x1) / 2, 272, f'{n:,}', 150, a, anchor='m')
        text(frame, (x0 + x1) / 2, 336, 'loads tried', 56, a, anchor='m')
    return frame

def corner_plain(frame, measure=0.0):
    text(frame, 30, 56, 'Simulation', 44)
    text(frame, 30 + width('Simulation', 44), 56, ': % hit by water', 44, measure)

# ---------------- the winner ----------------
BIG_D, SMALL_D = 120, 96
_big = [i for i, p in enumerate(_w.plates) if p['R'] > .11]
_small = [i for i in range(12) if i not in _big]
STRIP = {i: (1500 - 384 + k * 128 + 64, y + D / 2, D) for ids, D, y in ((_big, BIG_D, 493), (_small, SMALL_D, 631)) for k, i in enumerate(ids)}
DISC = {}
GRAIN = {}
def sauce_grain(N):
    if N not in GRAIN:
        rng = np.random.default_rng(9)
        up = lambda n: np.asarray(Image.fromarray(rng.normal(0, 1, (n, n)).astype(np.float32), 'F').resize((N, N), Image.BICUBIC))
        GRAIN[N] = (1 + .09 * up(14) + .05 * up(90))[..., None]
    return GRAIN[N]
def disc(i, angle):
    """plate i's dirty face at this moment, as a 4x disc, same hit times as the plate"""
    N = 480
    if i not in DISC:
        g = (np.arange(N) + .5) / N; u, v = np.meshgrid(g, g[::-1])
        inside = np.hypot(u * 2 - 1, v * 2 - 1) < 1
        DISC[i] = (_w.sample(i, u, v), (inside * 255).astype(np.uint8))
    T, a = DISC[i]
    rgb = np.where((T < angle)[..., None], np.array(PORCELAIN, np.float32), np.array(TOMATO, np.float32) * sauce_grain(N))
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255).astype(np.uint8), a]), 'RGBA')

def paste_affine(frame, d, C, U, V, alpha=1.0, lift=1.0):
    """draw disc image d so its local (x right, y up, in -1..1) lands at C + x U + y V (1080p units)"""
    C, U, V = np.array(C) * S, np.array(U) * S, np.array(V) * S
    N = d.width
    det = U[0] * V[1] - V[0] * U[1]
    if abs(det) < 4: return
    ext = np.abs(U) + np.abs(V); x0, y0 = np.floor(C - ext - 1).astype(int); x1, y1 = np.ceil(C + ext + 1).astype(int)
    size = (int(x1 - x0) * 2, int(y1 - y0) * 2)                   # 2x, then down: smooth rim
    Mi = np.linalg.inv(np.array([[U[0], V[0]], [U[1], V[1]]]))
    # output pixel -> local -> input pixel
    a, b = Mi[0] / 2; c0 = Mi[0] @ (np.array([x0, y0]) - C); c, e = Mi[1] / 2; c1 = Mi[1] @ (np.array([x0, y0]) - C)
    h = N / 2
    layer = d.transform(size, Image.AFFINE, (a * h, b * h, (c0 + 1) * h, -c * h, -e * h, (1 - c1) * h), Image.BILINEAR)
    layer = layer.resize((size[0] // 2, size[1] // 2), Image.LANCZOS)
    a = layer.getchannel('A')
    pad = px(24); big = Image.new('L', (a.width + 2 * pad, a.height + 2 * pad), 0); big.paste(a, (pad, pad))
    shade = big.filter(ImageFilter.GaussianBlur(max(1, 7 * S * lift))).point(lambda v: int(v * .65 * alpha))
    frame.paste((6, 9, 12), (int(x0) - pad + px(9 * lift), int(y0) - pad + px(14 * lift)), shade)
    edge = big.filter(ImageFilter.MaxFilter(2 * max(1, px(2)) + 1)).point(lambda v: int(v * alpha))
    frame.paste((40, 18, 14), (int(x0) - pad, int(y0) - pad), edge)
    frame.paste(layer, (int(x0), int(y0)), a.point(lambda v: int(v * alpha)))

def strip_disc(frame, i, angle, offset=0.0):
    x, y, D = STRIP[i]; d = disc(i, angle).resize((px(D), px(D)), Image.LANCZOS)
    frame.paste(d, (px(x - D / 2 + offset), px(y - D / 2)), d)

def lifted_disc(frame, i, prog, rect_on_screen, crop):
    """from where the plate's face is on screen to its place in the strip"""
    P = _w.plates[i]; cam = plan.camera(); c, u, v, R = np.array(P['c']), np.array(P['u']), np.array(P['v']), P['R']
    def screen(pt):
        q = plan.project(cam, pt, 1.0); x, y, w, h = rect_on_screen; cx, cy, cw, ch = crop
        return np.array([x + (q[0] - cx) / cw * w, y + (q[1] - cy) / ch * h])
    C0 = screen(c); U0 = screen(c + u * R) - C0; V0 = screen(c + v * R) - C0
    x, y, D = STRIP[i]; C1, U1, V1 = np.array([x, y]), np.array([D / 2, 0.0]), np.array([0.0, -D / 2])
    s = smooth(prog)
    alpha = clamp(prog / .3); lift = math.sin(math.pi * s)
    C = C0 + (C1 - C0) * s + np.array([0, -90.0]) * math.sin(math.pi * s)
    paste_affine(frame, disc(i, 0.0), C, U0 + (U1 - U0) * s, V0 + (V1 - V0) * s, alpha, max(.25, 1.6 * lift))

PANEL = None
def panel():
    global PANEL
    if PANEL is None:
        w, h = W - px(1080), H
        yy, xx = np.mgrid[0:h, 0:w] / S
        glow = np.exp(-((xx / 420) ** 2 + ((yy - 470) / 560) ** 2))[..., None] * np.array([26, 32, 36])
        PANEL = to_image(np.array(SLATE) + glow)
    return PANEL

def right_side(frame, value, a_num, punch=1.0, slide=0.0):
    text(frame, 1500 + slide, 100, NAMES['winner'], 52, a_num, anchor='m')
    n = f'{value:.0f}%'; size = 300 * punch
    text(frame, 1500 + slide + width('00%', size) / 2 - width(n, size), 342, n, size, a_num)
    text(frame, 1500 + slide, 437, 'hit by water', 84, a_num, anchor='m')
    rect(frame, (1330 + slide, 765, 1670 + slide, 768), PORCELAIN, .7 * a_num)
    text(frame, 1500 + slide, 845, PUB[BEST], 52, .85 * a_num, anchor='m')
    text(frame, 1500 + slide, 960, f'{SCORE[BEST]:.0f}%', 110, .85 * a_num, anchor='m')

def winner_left(angle, zoom, wet):
    canvas = to_image(Tile.get('winner').at(angle, wet))
    cx, cy = .5, .56
    return window(canvas, (cx - cx / zoom, cy - cy / zoom, 1 / zoom, 1 / zoom), (px(1080), px(1080)))

def grow_frame(t):
    """11 to 12 s: the tile becomes the shot; the discs lift off their plates"""
    u = clamp((t - 11) / .8)
    s = 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2                  # one small overshoot
    back = search_frame(10.99, counter=clamp(1 - (t - 11) * plan.FPS / 6))
    k = smooth((t - 11) / .6)
    back = dim(back.filter(ImageFilter.GaussianBlur(10 * S * k)), 1 - .72 * k)
    box = layout(1)[plan.WINNER_CELL]
    x, y, w, h = [a + (b - a) * s for a, b in zip(box, (0, 0, 1080, 1080))]
    r0 = tile_rect(379, 330, 1.03); r1 = (0, 0, 1, 1)
    crop = [a + (b - a) * min(1, s) for a, b in zip(r0, r1)]
    crop[3] = min(1 - crop[1], crop[2] * h / w)                  # the overshoot must not ask for more than was rendered
    size = (px(x + w) - px(x), px(y + h) - px(y))
    frame = back
    pa = smooth((t - 11.1) / .5)
    frame.paste(panel(), (px(1080), 0), Image.new('L', panel().size, int(255 * pa)))
    frame.paste(window(to_image(Tile.get('winner').at(0.0)), crop, size), (px(x), px(y)))
    for n, i in enumerate(sorted(STRIP, key=lambda i: (STRIP[i][1], STRIP[i][0]))):
        prog = clamp((t - 11.22 - n * .032) / .43)
        if prog > 0: lifted_disc(frame, i, prog, (x, y, w, h), crop)
    right_side(frame, 0, smooth((t - 11.7) / .3))
    corner_plain(frame)
    return frame

def run_frame(t):
    ang = winner_angle(t)
    zoom = 1 + .04 * smooth((t - 12) / 4)
    speed = _cross / (T_CROSS - 12) if t < T_CROSS else (K - _cross) / (16 - T_CROSS)
    frame = Image.new('RGB', (W, H), SLATE)
    frame.paste(winner_left(ang, zoom, WET(speed) if t < 16 else 0), (0, 0))
    frame.paste(panel(), (px(1080), 0))
    for i in STRIP: strip_disc(frame, i, ang)
    since = t - T_CROSS
    punch = 1 + .06 * math.exp(-since / .12) * (since >= 0)
    right_side(frame, _w.value(ang), 1, punch)
    corner_plain(frame)
    return frame

# ---------------- crane and card ----------------
CRANE = {}
def crane_img(i):
    if i not in CRANE: CRANE[i] = Image.open(f'{A.passes}/crane-{i:02d}.png').convert('RGB')
    return CRANE[i]

def card_overlay(frame, zoom, alpha, u_crane=1.0):
    end, cam = plan.crane_camera(1), plan.crane_camera(u_crane)       # drawn on the plates where the moving camera sees them; choices come from the last view
    def P(pt):
        q = plan.project(cam, pt, 1080.0); return (np.array([540, 540]) + (q - 540) * zoom)
    over = Image.new('RGBA', (px(1080) * 2, px(1080) * 2), (0, 0, 0, 0)); d = ImageDraw.Draw(over)
    X = lambda q: (q[0] * S * 2, q[1] * S * 2)
    label_at = {}
    for i, p in enumerate(_w.plates):
        c, u, v, n, R = [np.array(p[k]) if k != 'R' else p[k] for k in ('c', 'u', 'v', 'n', 'R')]
        rim = [P(c + R * (math.cos(a) * u + math.sin(a) * v)) for a in np.linspace(0, 2 * math.pi, 100)]
        flat = np.array([n[0], n[1], 0.0]) / np.hypot(n[0], n[1])
        side = P(c + flat * .02) - P(c); side = side / np.linalg.norm(side)      # screen direction the dirty side faces
        d.line([X(q) for q in rim], fill=(*PORCELAIN, int(255 * alpha)), width=px(4) * 2 or 2, joint='curve')
        # the dirty side: a red edge along the rim, top or bottom, that lies on the side it faces when seen from above
        top_px, low_px = [plan.project(end, c + k * R * v, 1080.0) for k in (1, -1)]
        k = 1 if (top_px - low_px) @ np.array([n[0], -n[1]]) > 0 else -1
        line = [P(c + R * .93 * (math.cos(a) * u + k * math.sin(a) * v)) + side * 11 for a in np.linspace(.12 * math.pi, .88 * math.pi, 40)]
        d.line([X(q) for q in line], fill=(*TOMATO, int(255 * alpha)), width=max(2, px(11) * 2), joint='curve')
    over = over.resize((px(1080), px(1080)), Image.LANCZOS)
    frame.paste(over, (0, 0), over)
    # one plate of each size, named, on a plate that shows its back from here: no label sits on a dirty face
    for size, ids in (('Large', _big), ('Small', _small)):
        backs = [i for i in ids if np.array(_w.plates[i]['n']) @ (end['pos'] - np.array(_w.plates[i]['c'])) < 0]
        assert backs, f'no {size} plate shows its back'
        q = P(_w.plates[max(backs, key=lambda i: -float(np.array(_w.plates[i]['n']) @ (end['pos'] - np.array(_w.plates[i]['c']))))]['c'])
        w = width(size, 44) + 28; bx, by = q[0] - w / 2, q[1] - 30
        if size == 'Small': bx, by = bx - 40, by + 60
        rect(frame, (bx, by, bx + w, by + 60), SLATE, .9 * alpha)
        text(frame, bx + 14, by + 45, size, 44, alpha, shadow=False)
    rect(frame, (1140, 1024, 1200, 1037), TOMATO, alpha)                # the key to the drawn edges
    text(frame, 1220, 1045, 'Red edge: dirty side', 46, alpha)
    w = width('Door', 44) + 60
    rect(frame, (540 - w / 2, 1004, 540 + w / 2, 1064), SLATE, .9 * alpha)
    text(frame, 540, 1049, 'Door', 44, alpha, anchor='m', shadow=False)

NAMES = dict(PUB, winner='Best found')
def bars(frame, grow, alpha):
    order = plan.ORDER + ['winner']
    top = max(SCORE[n] for n in order)
    for i, n in enumerate(order):
        y = 165 + i * 180; big = n == 'winner'; th = 66 if big else 44
        text(frame, 1140, y, NAMES[n], 56 if big else 46, alpha)
        length = 610 * SCORE[n] / top * grow
        rect(frame, (1140, y + 22, 1140 + length, y + 22 + th), PORCELAIN if big else GREY, alpha)
        text(frame, 1140 + length + 18, y + 22 + th / 2 + (22 if big else 18), f'{SCORE[n]:.0f}%', 64 if big else 52, alpha * smooth(grow * 2))

def crane_frame(t):
    u = clamp(t - 16); i = u * (plan.CRANE_FRAMES - 1); a = int(i); f = i - a
    left = crane_img(a) if f < 1e-3 else Image.blend(crane_img(a), crane_img(min(a + 1, plan.CRANE_FRAMES - 1)), f)
    fade = 1 - smooth((t - 16) / .34)                                  # hand over from the drawn frames without a jump
    if fade > 0:
        diff = Tile.get('winner').at(float(K)) - np.asarray(crane_img(0), np.float32)
        left = to_image(np.asarray(left, np.float32) + diff * fade)
    zoom = 1 + .04 * (1 - smooth(u * 1.6))
    left = window(left, (.5 - .5 / zoom, .56 - .56 / zoom, 1 / zoom, 1 / zoom), (px(1080), px(1080)))
    left = dim(left, 1 - .2 * smooth((t - 16.6) / .4))               # ends where the card starts
    frame = Image.new('RGB', (W, H), SLATE); frame.paste(left, (0, 0)); frame.paste(panel(), (px(1080), 0))
    out = smooth((t - 16) / .45)
    for i in STRIP: strip_disc(frame, i, float(K), offset=900 * out ** 2)
    right_side(frame, _w.score, 1 - smooth((t - 16) / .3), slide=600 * out ** 2)
    t0 = 16.4 - 4 / plan.FPS
    g = smooth((t - t0) / .6)
    if t > t0: bars(frame, g, smooth((t - t0) / .2))
    if t > 16.7: card_overlay(frame, 1.0, smooth((t - 16.7) / .3), u)
    corner_plain(frame, smooth((t - 16.6) / .4))
    return frame

def card_frame(t):
    zoom = 1 + .01 * smooth(t - 17)                                # then still for the last two seconds
    left = window(crane_img(plan.CRANE_FRAMES - 1), (.5 - .5 / zoom, .5 - .5 / zoom, 1 / zoom, 1 / zoom), (px(1080), px(1080)))
    left = dim(left, .8)
    frame = Image.new('RGB', (W, H), SLATE); frame.paste(left, (0, 0)); frame.paste(panel(), (px(1080), 0))
    bars(frame, 1, 1); card_overlay(frame, zoom, 1); corner_plain(frame, 1)
    return frame

# ---------------- frames ----------------
def render(n):
    t = n / plan.FPS
    if t < 8: f = wall_frame(t)
    elif t < 11: f = search_frame(t)
    elif t < 12: f = grow_frame(t)
    elif t < 16: f = run_frame(t)
    elif t < 17: f = crane_frame(t)
    else: f = card_frame(t)
    seed = 1000 if t >= 18 else n                                   # film grain over everything; frozen when the picture is
    noise = np.random.default_rng(seed).normal(0, 2.2, (H, W, 1)).astype(np.float32)
    to_image(np.asarray(f, np.float32) + noise).save(f'{A.out}/f{n:04d}.jpg', quality=95, subsampling=0)
    return n

if __name__ == '__main__':
    os.makedirs(A.out, exist_ok=True)
    frames = [int(x) for x in A.frames.split(',')] if A.frames else list(range(int(plan.FPS * plan.SECONDS)))
    if A.jobs == 1:
        for n in frames: render(n)
    else:
        with Pool(A.jobs) as pool:
            for _ in pool.imap_unordered(render, frames, chunksize=6): pass
    print(f'{len(frames)} frames; the winner passes {PUB[BEST]} at {T_CROSS} s')
