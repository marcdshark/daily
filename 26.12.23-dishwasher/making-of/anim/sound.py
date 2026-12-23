# The soundtrack, from the same clock and export as the picture. Nothing is a recording.
#   python3 anim/sound.py <out.wav>      (numpy; fixed seed)
import sys, wave
import numpy as np
import plan
SR, T = 48000, plan.SECONDS
N = int(SR * T); t = np.arange(N) / SR; rng = np.random.default_rng(11)

def band(x, lo, hi, soft=.25):
    """noise shaped in frequency with rounded edges"""
    F = np.fft.rfft(x); f = np.maximum(np.fft.rfftfreq(len(x), 1 / SR), 1e-3)
    g = 1 / (1 + (lo / f) ** (2 / soft)) ** .5 / (1 + (f / hi) ** (2 / soft)) ** .5
    return np.fft.irfft(F * g, len(x))
def unit(x): return x / np.sqrt(np.mean(x ** 2))
def ramp(a, b): return np.clip((t - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((t - a) / (b - a), 0, 1))
def on(a, b, up=.25, down=.35): return ramp(a, a + up) * (1 - ramp(b, b + down)) if a > 0 else 1 - ramp(b, b + down)

# ---- how much is being hit at each moment, from the export ----
def hits(name, angle):
    """share of the faces turning white per video frame, on the picture's clock, smoothed over about 0.1 s"""
    L = plan.load(name); a = np.concatenate([np.array(c, float).ravel() for c in L['hit']]); a = np.sort(a[a >= 0])
    edge = np.searchsorted(a, [angle(k / 60, L['K']) for k in range(int(T * 60) + 1)])
    r = np.convolve(np.diff(edge), np.hanning(9) / np.hanning(9).sum(), 'same').astype(float)
    return np.interp(t, (np.arange(len(r)) + .5) / 60, r / max(r.max(), 1))
wall_angle = lambda s, K: K / 6 + 5 * K / 6 * min(s, 7.5) / 7.5
W = plan.load('winner'); KW = W['K']; R2 = [p['R'] ** 2 for p in W['plates']]
tm = np.concatenate([np.array(c, float).ravel() for c in W['hit']]); w = np.concatenate([np.full(np.size(c), r) for c, r in zip(W['hit'], R2)])
o = np.argsort(tm[tm >= 0]); cum = np.cumsum(w[tm >= 0][o]); cum = cum / cum[-1] * W['score']
cross = tm[tm >= 0][o][np.searchsorted(cum, round(plan.SCORE[plan.BEST]) + .5)] + 1
TC = min(15.5, max(12.5, round((12 + 4 * cross / KW) * 2) / 2))             # the beat the winner passes, as in video.py
def win_angle(s, K): return 0 if s <= 12 else K if s >= 16 else cross * (s - 12) / (TC - 12) if s < TC else cross + (K - cross) * (s - TC) / (16 - TC)
wall = np.mean([hits(n, wall_angle) for n in plan.PUB], 0); win = hits('winner', win_angle)

# ---- the machine, heard through a closed door ----
run = on(0, 7.4) + on(11.9, 15.9)
hum = sum(a * np.sin(2 * np.pi * f * t + p) for f, a, p in ((50, .5, 0), (100, 1, 1), (150, .35, 2), (200, .4, .5), (300, .15, 1.5)))
hum *= 1 + .06 * np.sin(2 * np.pi * .7 * t)
out = np.zeros((N, 2)); wet = [np.stack([unit(band(rng.normal(size=N), lo, hi)) for _ in (0, 1)], 1) for lo, hi in ((90, 420), (350, 1500))]
level = .25 + .75 * np.where(t < 10, wall, win)
out += (.024 * unit(hum) * run)[:, None] + .040 * wet[0] * (run * (.3 + .7 * level))[:, None] + .085 * wet[1] * (run * level ** 1.6)[:, None]
out += .0016 * np.stack([unit(band(rng.normal(size=N), 60, 700)) for _ in (0, 1)], 1)             # room tone, always there

# ---- porcelain ----
def clack(at, size, gain, pan=0.0, ring=.05):
    """a plate set down: a few inharmonic modes and a tiny knock"""
    n = int(SR * min(1.6, ring * 9)); s = np.arange(n) / SR; f0 = 1500 / size * (1 + rng.uniform(-.05, .05)); y = 0
    for m, a, d in ((1, 1, 1), (2.32, .55, .7), (3.91, .3, .45), (5.6, .15, .3)):
        y = y + a * np.sin(2 * np.pi * f0 * m * s + rng.uniform(0, 6.3)) * np.exp(-s / (ring * d))
    y = y + 1.1 * band(rng.normal(size=n), 500, 3500) * np.exp(-s / .004)
    y *= np.minimum(1, s / .0006); i = int(at * SR); y = y[:N - i]
    out[i:i + len(y)] += gain * y[:, None] * np.sqrt([(1 - pan) / 2, (1 + pan) / 2])
FLIPS = plan.flips()
for (r, c), seq in FLIPS.items():
    for at, what in seq:
        if what != 'winner': clack(at, rng.choice([1.0, 1.25]), .10 * rng.uniform(.6, 1.15), (c - 2) * .3, .022)
clack(10.5, 1.25, .24, -.2, .07)                                                                 # the search stops
s = t - 11; whoosh = np.where((s > 0) & (s < .8), np.sin(np.pi * np.clip(s / .8, 0, 1)) ** 2, 0)
out += .05 * (whoosh * unit(band(rng.normal(size=N), 120, 600)))[:, None]
for k in range(12): clack(11.65 + k * .032, 1.0 if k > 5 else 1.25, .05, .1 + k % 6 * .1, .02)     # the discs land
clack(TC, 1.0, .20, 0, .22)                                                                      # it passes the best published load
clack(17.0, 1.25, .13, -.2, .10)                                                                 # the card lands
out *= (np.minimum(1, t / .02) * np.clip((T - t) / .25, 0, 1))[:, None]
pk = np.abs(out).max(); print('beat', TC, 'flip clicks', sum(len(v) for v in FLIPS.values()) - 1, 'peak', round(20 * np.log10(pk), 1), 'dBFS')
x = (np.clip(out / pk * .5, -1, 1) * 32767).astype('<i2')
with wave.open(sys.argv[1], 'wb') as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes(x.tobytes())
