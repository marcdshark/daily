"""The sound, made from nothing: wind, one small bell, silence at take-off, a low tone over the Earth.
python -I sound.py  ->  out/sound.wav   (48 kHz stereo, 30 s, the same every run)"""
import os, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SR, DUR = 48000, 30.0
t = np.arange(int(SR * DUR)) / SR

def ramp(points):
    """level over time: [(second, level), ...]"""
    s, v = zip(*points)
    return np.interp(t, s, v)

def smoothnoise(rng, per_second):
    n = int(DUR * per_second) + 3
    return np.interp(t, np.arange(n) / per_second, rng.standard_normal(n))

def band(rng, centre, width):
    """noise shaped in the frequency domain"""
    spec = np.fft.rfft(rng.standard_normal(len(t)))
    f = np.fft.rfftfreq(len(t), 1 / SR)
    spec *= np.exp(-.5 * (np.log(np.maximum(f, 1) / centre) / width) ** 2) * (f > 30)
    x = np.fft.irfft(spec, len(t))
    return x / x.std()

def wind(seed):
    rng = np.random.default_rng(seed)
    gust = np.clip(1 + .34 * smoothnoise(rng, .6), .35, 1.8)
    lift = np.clip(.5 + .3 * smoothnoise(rng, .35), 0, 1)
    return (band(rng, 260, .8) * (1 - lift) + band(rng, 520, .6) * lift) * gust + .12 * band(rng, 2400, .5) * gust ** 2

def bell(at):
    """one small sleigh bell: a few inharmonic partials, struck twice close together"""
    out = np.zeros_like(t)
    for hit, level in ((at, 1.0), (at + .11, .55)):
        a = t - hit; on = a >= 0
        for f, amp, decay in ((2093, 1.0, .55), (3136, .6, .38), (4435, .42, .26), (5274, .25, .2), (6645, .16, .13)):
            out[on] += level * amp * np.exp(-a[on] / decay) * np.sin(2 * np.pi * f * a[on]) * np.minimum(a[on] / .002, 1)
    return out

# the air: on the roof, gone for a full second at take-off, back low, alone again on the white planet
air = ramp([(0, 0), (.25, 1), (7.5, 1), (8.0, .8), (8.0001, 0), (9.0, 0), (9.6, .55), (11, .35), (12, .16), (24.0, .16), (26.5, .8), (29.2, .8), (30, 0)])
# the low tone: rises over the Earth, stops dead at 06:00 for half a second, leaves as the planet whitens
f = ramp([(0, 48), (10, 48), (21.5, 82), (22.0, 82), (25.5, 98), (30, 98)])
ph = 2 * np.pi * np.cumsum(f) / SR
tone = np.sin(ph) + .6 * np.sin(2 * ph + .6) + .4 * np.sin(3 * ph + 1.1) + .22 * np.sin(4.01 * ph) + .12 * np.sin(6 * ph + .4)   # the upper ones carry on small speakers
tone *= 1 + .08 * np.sin(2 * np.pi * 2.0 * t)          # 120 to the minute
level = ramp([(0, 0), (9.8, 0), (11.5, .3), (19.5, .72), (21.47, 1.0), (21.5, 0), (22.0, 0), (22.25, .8), (24.0, .85), (26.0, 0), (30, 0)])

out = np.zeros((len(t), 2))
for ch in (0, 1):
    out[:, ch] = wind(11 + ch) * air * .045 + tone * level * .16 + bell(1.5) * .07 * (1.0 if ch else .8)
# silence means silence
quiet = (t >= 8.0) & (t < 9.0)
out[quiet] = 0
peak = np.abs(out).max()
out *= .5 / peak
os.makedirs(HERE + '/out', exist_ok=True)
with wave.open(HERE + '/out/sound.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.round(out * 32767)).astype('<i2').tobytes())
for a, b in ((0, 7.9), (8, 9), (11, 21.4), (21.55, 21.95), (22.3, 24), (26.5, 29)):
    s = out[int(a * SR):int(b * SR)]
    print(f'{a:5}-{b:<5} rms {20 * np.log10(np.sqrt((s ** 2).mean()) + 1e-9):7.1f} dB  peak {np.abs(s).max():.3f}')
