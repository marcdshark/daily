"""The three musts of the full cut, try 1.  python -I -c "import sys; sys.path.insert(0,'.'); import check_musts; check_musts.main()"
text: every dark pixel the closing lines add, against the planet's edge (frame 899, from the page)
sea:  colour of open ocean on every frame of the rise, from the planet renderer
santa: sharpness of him from frame 215 to the cut, against the unblurred frame 0 of the roof"""
import warnings; warnings.filterwarnings('ignore')
import numpy as np, rasterio
import earth as E, timeline as T

def img(p): return rasterio.open(p).read()[:3].astype('f4').transpose(1, 2, 0)

def text_distance():
    page = img('../film/out/frames/f_0899.png'); planet = img('out/frames/e_0899.png')
    c = E.camera(899 / 30); hit, mu, miss, depth = E.body(c)
    ys, xs = np.nonzero(hit)
    cx, cy = (xs.min() + xs.max()) / 2, 540 + c['sy']
    r = (xs.max() - xs.min()) / 2
    ink = (planet.mean(2) - page.mean(2) > 60)
    ink[:, :100] = False; ink[950:] = False          # the closing lines only, not the credit
    y, x = np.nonzero(ink)
    inside = r - np.sqrt((x - cx) ** 2 + (y - cy) ** 2)
    print('planet radius %.0f px; closing lines %d dark px, x %d-%d, y %d-%d; nearest to the edge: %.0f px inside (need 40)'
          % (r, len(x), x.min(), x.max(), y.min(), y.max(), inside.min()))

def sea():
    worst = []
    spots = [(18, -40), (30, -50), (0, -25), (38, -35), (8, -35)]          # open Atlantic
    print('frame  s     sea colour (mean of five spots)   lowest saturation   mean brightness')
    prev = 0; drops = []
    for n in range(720, 796):
        c = E.camera(n / 30); a = img('out/frames/e_%04d.png' % n)
        px = []
        for la, lo in spots:
            x, y, z = E.project(E.xyz(np.array([la]), np.array([lo])), c)
            x, y = int(x[0]), int(y[0])
            if 8 < x < 1912 and 8 < y < 1072: px.append(a[y - 6:y + 7, x - 6:x + 7].reshape(-1, 3).mean(0))
        px = np.array(px); luma = px @ [.2126, .7152, .0722]; sat = (px.max(1) - px.min(1)) / np.maximum(px.max(1), 1)
        grey = (sat < .22) & (luma > 40) & (luma < 215)
        if grey.any(): worst.append(n)
        if luma.mean() < prev - 1: drops.append(n)
        prev = luma.mean()
        if n % 6 == 0: m = px.mean(0); print('%5d %5.2f   #%02X%02X%02X %28.2f %18.0f' % (n, n / 30, *m.astype(int), sat.min(), luma.mean()))
    print('frames with a grey sea spot (saturation < 0.22 at middle brightness):', worst or 'none')
    print('frames where the sea gets darker:', drops or 'none')

def santa():
    def box(n):
        """where film.js has him: the push round (960, 600) and the sleigh layer's drift"""
        t = n / 30
        if t <= 3: push, d = .02 * (t / 3) ** 1.15, 0.0
        else:
            u = min(1, (t - 3) / 5); u2, u3 = u * u, u * u * u
            push = (2*u3-3*u2+1) * .02 + (u3-2*u2+u) * .00767 * 5 + (-2*u3+3*u2) * .05 + (u3-u2) * .004 * 5
            v = min(1, max(0, (t - 3) / 5.3)); d = v * v * (3 - 2 * v)
        k = 1 + push
        f = lambda x, y: (int(960 + (x - 960) * k - 80 * d), int(600 + (y - 600) * k))
        return f(670, 520) + f(1010, 780)
    def sharp(n):
        x0, y0, x1, y1 = box(n)
        a = img('../film/out/frames/f_%04d.png' % n)[y0:y1, x0:x1].mean(2)
        return float(np.abs(np.diff(a, axis=1)).mean() + np.abs(np.diff(a, axis=0)).mean())
    ref = sharp(90)
    v = {n: sharp(n) / ref for n in [150, 180, 200] + list(range(215, 241))}
    print('Santa sharpness, 1.00 = frame 90: at 150 %.2f, 180 %.2f, 200 %.2f; frames 215-240 lowest %.2f, highest %.2f'
          % (v[150], v[180], v[200], min(v[n] for n in range(215, 241)), max(v[n] for n in range(215, 241))))

def main():
    text_distance(); sea(); santa()
