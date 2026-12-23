# hit cells -> drawn masks. Shared by the Blender scene and the compositor.
import numpy as np

def masks(load):
    """hit cells -> one smooth mask per plate, 512 px; an edge moves by half a scoring cell at most"""
    G = load['G']; N = 1024; out = []
    yy, xx = np.mgrid[0:G, 0:G]
    inside = np.hypot((xx + .5) / G * 2 - 1, (yy + .5) / G * 2 - 1) < 1
    for m, cells in enumerate(load['hit']):
        a = (np.array(cells).reshape(G, G).T >= 0).astype(float)   # rows: v, columns: u
        known = inside.copy()
        for _ in range(G // 24):    # carry the marks past the rim so the edge of the plate is not cut
            p = np.pad(a * known, 1); k = np.pad(known.astype(float), 1)
            s = p[:-2,1:-1] + p[2:,1:-1] + p[1:-1,:-2] + p[1:-1,2:]; c = k[:-2,1:-1] + k[2:,1:-1] + k[1:-1,:-2] + k[1:-1,2:]
            new = (~known) & (c > 0); a[new] = s[new] / c[new]; known |= new
        for _ in range(2):          # 1-2-1 blur: takes the teeth off diagonal edges, leaves straight edges where they are
            q = np.pad(a, 1, mode='edge'); q = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4; a = (q[:, :-2] + 2 * q[:, 1:-1] + q[:, 2:]) / 4
        # cubic B-spline upsample, then cut at half: smooth edges, no staircase
        t = np.clip((np.arange(N) + .5) / N * G - .5, 0, G - 1); i = np.floor(t).astype(int); f = t - i
        w = np.stack([(1 - f) ** 3, 3 * f**3 - 6 * f**2 + 4, -3 * f**3 + 3 * f**2 + 3 * f + 1, f**3], 1) / 6
        idx = np.clip(np.stack([i - 1, i, i + 1, i + 2], 1), 0, G - 1)
        rows = (a[idx] * w[:, :, None]).sum(1)
        up = (rows[:, idx] * w[None, :, :]).sum(2)
        out.append(np.clip((up - 0.5) * 6 + 0.5, 0, 1))
    return out

