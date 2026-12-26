"""The spec's number tests, on the data every frame is drawn from.
python -I -c "import sys; sys.path.insert(0,'.'); import tests; tests.main()"  """
import json, numpy as np
import earth as E, timeline as T

def shown(utc, zone=0):     # the same rule as film.js hhmm()
    m = int(np.floor(utc * 60 + 1e-3)) + zone * 60 if zone else int(np.floor(utc * 60 + .5))
    return '%02d:%02d' % (m // 60 % 24, m % 60)

def main():
    s = open('out/timeline.js').read(); TL = json.loads(s[s.index('['):s.rindex(']') + 1])
    E.load(); D = E.D
    ok = True
    def check(name, cond, extra=''):
        nonlocal ok; ok &= bool(cond); print(('pass ' if cond else 'FAIL ') + name, extra)
    look = [(11, '13:00', 20), (13.5, '16:21', 190), (14.5, '18:14', 300), (17, '21:38', 480), (19.5, '02:43', 710), (21.5, '05:00', 810), (24, '08:47', 970)]
    for sec, clock, m in look:
        f = int(sec * 30); u, h = TL[f]
        check(f'{sec:>4} s reads {clock}, {m} million', shown(u) == clock and round(h / 1e7) * 10 == m, f'got {shown(u)}, {round(h/1e7)*10}')
    check('last frame: 970 million, 08:47', round(TL[899][1] / 1e7) * 10 == 970 and shown(TL[899][0]) == '08:47', shown(TL[899][0]))
    z1 = D['off'] == 1
    first = next(f for f in range(585, 660) if shown(TL[f][0], 1) == '06:00')
    cold = lambda f: int((D['done'][z1] > T.utc_at(f / 30) + 1e-9).sum())
    check('first 06:00 frame: every home in the zone amber; the frame before not all', cold(first) == 0 and cold(first - 1) > 0, f'frame {first}, cold {cold(first)}, before {cold(first-1)}')
    check('05:59 shows on frames 630-644 only', [f for f in range(585, 660) if shown(TL[f][0], 1) == '05:59'] == list(range(630, 645)))
    starts = {z['off']: z['start'] for z in json.load(open('out/timeline.json'))['zones']}
    early = 0
    for o, st in starts.items():
        sel = D['off'] == o
        if sel.any(): early += int((D['done'][sel] < st - 1e-6).sum())
    check('no home amber before its zone starts in the timetable', early == 0, f'{early} early cells')
    check('counter never goes down', all(TL[f + 1][1] >= TL[f][1] for f in range(330, 899)))
    check('every home is reached by the end', (D['done'] <= TL[899][0] + 1e-6).all(), f"{int((D['done'] > TL[899][0] + 1e-6).sum())} cells left")
    print('ALL PASS' if ok else 'SOMETHING FAILS')
