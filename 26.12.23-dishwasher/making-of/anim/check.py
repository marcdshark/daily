# What the video claims, against the export it was made from: python3 anim/check.py <passes dir>
import sys, numpy as np
from PIL import Image
sys.argv = ['check', sys.argv[1], '/dev/null', '1.0']
import video as V, plan
from video import Load, SCORE, K
fail = []
def ok(c, what):
    if not c: fail.append(what)
names = list(SCORE)
for n in names:
    L = Load.get(n)
    ok(abs(L.value(K) - plan.load(n)['score']) < 1e-6, f'{n}: ends on {L.value(K)} not {L.score}')
    ok(L.value(K / 6) <= L.value(K), n)
    ok(n == 'winner' or SCORE[n] < SCORE['winner'], f'{n} beats the winner')
print('on screen:', ', '.join(f"{V.PUB.get(n, 'winner')} {SCORE[n]:.0f}%" for n in list(plan.ORDER) + ['winner']), f'; counter {V.DISTINCT:,}')
# the white area of the strip discs, as drawn, against the number beside them
for turn in (0, .25, .5, .75, 1):
    ang = turn * K; white = total = 0.0
    for i, p in enumerate(V._w.plates):
        a = np.asarray(V.disc(i, ang)); inside = a[..., 3] > 0
        share = (a[..., 2][inside] > 150).mean()
        white += share * p['R'] ** 2; total += p['R'] ** 2
    area, number = 100 * white / total, V._w.value(ang)
    print(f'turn {turn:4.2f}: strip white {area:6.2f}%  number {number:6.2f}%')
    ok(abs(area - number) < .5, f'strip {area} vs {number} at turn {turn}')
# every number shown rises or holds, frame by frame
shown = [V.winner_angle(n / 30) for n in range(12 * 30, 16 * 30 + 1)]
ok(all(b >= a for a, b in zip(shown, shown[1:])) and shown[0] == 0 and shown[-1] == K, 'winner turn not monotonic 0..K')
# nothing turns white where the export has no hit: a cell more than half a cell from any edge keeps its value
changed = cells_tested = 0
for n in names:
    L = Load.get(n); E = plan.load(n); G = E['G']
    yy, xx = np.mgrid[0:G, 0:G]; inside = np.hypot((xx + .5) / G * 2 - 1, (yy + .5) / G * 2 - 1) < 1 - 4 / G
    for m, cells in enumerate(E['hit']):
        hit = np.array(cells).reshape(G, G).T >= 0; q = np.pad(hit, 1, mode='edge')
        around = sum(q[1+i:G+1+i, 1+j:G+1+j].astype(int) for i in (-1, 0, 1) for j in (-1, 0, 1))
        uniform = ((around == 0) | (around == 9)) & inside
        at = ((np.arange(G) + .5) / G * L.final[m].shape[0]).astype(int)
        changed += int((uniform & (L.final[m][np.ix_(at, at)] != hit)).sum()); cells_tested += int(uniform.sum())
print(f'hit edges: {changed} of {cells_tested} cells away from an edge changed by smoothing')
ok(changed == 0, 'smoothing moved an edge by more than half a cell')
# the same while the edge is moving: at any angle, a cell away from every edge is white only if the export says hit by then
changed = tested = 0
for n in names:
    L = Load.get(n); E = plan.load(n); G = E['G']
    yy, xx = np.mgrid[0:G, 0:G]; inside = np.hypot((xx + .5) / G * 2 - 1, (yy + .5) / G * 2 - 1) < 1 - 4 / G
    u, v = (xx + .5) / G, (yy + .5) / G
    for m, cells in enumerate(E['hit']):
        t = np.array(cells).reshape(G, G).T; drawn_t = L.sample(m, u, v)
        for turn in (.1, .2, 1/3, .5, .7, .9, 1):
            hit = (t >= 0) & (t < turn * K); q = np.pad(hit, 1, mode='edge')
            around = sum(q[1+i:G+1+i, 1+j:G+1+j].astype(int) for i in (-1, 0, 1) for j in (-1, 0, 1))
            uniform = ((around == 0) | (around == 9)) & inside
            changed += int((uniform & ((drawn_t < turn * K) != hit)).sum()); tested += int(uniform.sum())
print(f'moving edges: {changed} of {tested} cell tests away from an edge differ from the export, at 7 angles')
ok(changed == 0, 'a moving edge is more than half a cell off')
print(f'{len(names)} loads checked,', 'all passed' if not fail else f'{len(fail)} FAILED: {fail[:8]}')
