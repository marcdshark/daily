# What is on screen and when. No Blender here: the renderer and the compositor both read this.
# The export folder is the one setting: EXPORTS=/path/to/out
import os, json, math
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); RUN = os.path.dirname(HERE)
EXPORTS = os.path.abspath(os.environ.get('EXPORTS') or os.path.join(RUN, '..', 'final-run', 'out'))
FPS, SECONDS = 30, 20.0

def load(name): return json.load(open(os.path.join(EXPORTS, name + '.json')))

PUB = {'pub-facing-the-centre': 'Facing the centre', 'pub-alternating': 'Alternating', 'pub-angled-in': 'Angled in', 'pub-in-a-circle': 'Rough circle'}      # names on screen: the one place to change them
WALL = [f'wall-{i:02d}' for i in range(1, 12)]
SCORE = {n: load(n)['score'] for n in list(PUB) + WALL + ['winner']}
ORDER = sorted(PUB, key=lambda n: SCORE[n])          # worst published first: the opening hero
BEST = ORDER[-1]
assert SCORE['winner'] > max(v for k, v in SCORE.items() if k != 'winner'), 'a load on screen beats the winner'
_places = {(1, 2): ORDER[0], (0, 4): ORDER[3], (2, 0): ORDER[2], (2, 4): ORDER[1]}
_rest = iter(WALL)
GRID = {(r, c): _places.get((r, c)) or next(_rest) for r in range(3) for c in range(5)}
WINNER_CELL = (1, 1)                                  # the tile the search stops on
HERO, SIDE = ORDER[0], [GRID[(1, 1)], GRID[(1, 3)]]
BIG = ['winner', HERO] + SIDE                          # seen large: rendered at full canvas

# ---- the shared camera (scene.py holds the same numbers) ----
AZ, EL, LENS, TOP, DIST = -45.0, 50.0, 52.0, 0.30, 1.20
TARGET = np.array([0, -0.005, 0.055])
OFF = 65 / 1080       # the canvas starts this far above a tile's top edge; the winner uses the whole canvas

def camera(az=AZ, el=EL, dist=DIST, target=TARGET, shift=None):
    a, e = math.radians(az), math.radians(el)
    pos = target + np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)]) * dist
    width = 36 / LENS
    if shift is None: shift = (TOP - width / 2) / width + OFF
    return {'pos': pos, 'az': a, 'el': e, 'shift': shift}

def project(cam, p, W):
    """world point -> pixel in a W x W canvas (same pinhole as Blender's camera)"""
    e, a = cam['el'], cam['az']
    f = np.array([-math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), -math.sin(e)])
    r = np.array([math.cos(a), math.sin(a), 0.0]); u = np.cross(r, f)
    v = np.asarray(p) - cam['pos']; z = v @ f; F = LENS / 36 * W
    return np.array([W / 2 + F * (v @ r) / z, W / 2 - F * (v @ u) / z + cam['shift'] * W])

smooth = lambda x: (lambda t: t * t * (3 - 2 * t))(min(1.0, max(0.0, x)))
clamp = lambda x: min(1.0, max(0.0, x))

def crane_camera(u):
    """16 to 17 s: up to straight overhead, turning back 45 degrees so the door lands at the bottom edge"""
    s = smooth(u); start = camera()
    return camera(AZ * (1 - s), EL + (90 - EL) * s, DIST + (1.08 - DIST) * s, TARGET * (1 - s), start['shift'] * (1 - s))
CRANE_FRAMES = 31        # one render per video frame, 16.0 to 17.0 s: nothing is blended

# ---- the flips, 8 to 10.5 s ----
def flips():
    """{cell: [(time, sample index or 'winner')]} - staggered, 4 a second, slowing before they stop together"""
    n = len(json.load(open(os.path.join(EXPORTS, 'sample.json')))['loads'])
    rng = np.random.default_rng(5); out = {}
    cells = [c for c in GRID if GRID[c] not in PUB]
    pick = iter(rng.permutation(n))
    for j, cell in enumerate(cells):
        t = 8.0 + 0.25 * ((j * 4) % 11) / 11; seq = []
        while t < 10.3:
            seq.append((t, int(next(pick)))); t += 0.25 if t < 9.5 else 0.25 + 0.4 * (t - 9.5)
        if cell == WINNER_CELL: seq.append((10.5, 'winner'))
        out[cell] = seq
    return out
