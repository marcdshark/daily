"""The rooftop, rendered as layered stills with alpha.

blender -b --factory-startup -P scene.py -- [--layers sky,far,town_far,town_near,roof,sleigh,fore]
    [--samples 160] [--percent 100] [--out out/layers] [--blend out/scene.blend] [--crop x0,y0,x1,y1]
    [--no-santa] [--no-sleigh] [--no-roof-snow]

Frame is 1920x1080; each layer is rendered 2304x1296 (margin for the push-in and drift).
Objects of other layers are hidden from the camera only, so they still cast shadows and light.
"""
import bpy, os, sys, math, random, argparse
from mathutils import Vector, Matrix, noise

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = HERE + '/../assets'
ALL = ['sky', 'ground', 'far', 'town_far', 'town_near', 'roof', 'sleigh', 'fore']
ap = argparse.ArgumentParser()
ap.add_argument('--layers', default=','.join(ALL))
ap.add_argument('--samples', type=int, default=160)
ap.add_argument('--percent', type=int, default=100)
ap.add_argument('--out', default=HERE + '/out/layers')
ap.add_argument('--blend', default='')
ap.add_argument('--gpu', action='store_true')      # faster drafts; only the CPU render repeats bit for bit
ap.add_argument('--crop', default='')
ap.add_argument('--go', action='store_true')       # he has left: bare tiles under the ridge, amber where he went
ap.add_argument('--climb', default='')             # frames a:b of the 30-frame pull from the roof to orbit
ap.add_argument('--plan', action='store_true')     # candidate for the next round: a flight plan in his hands
for f in ('santa', 'sleigh', 'roof-snow'):
    ap.add_argument('--no-' + f, action='store_true')
A = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])

if A.climb: A.go = True
if A.go: A.no_santa = A.no_sleigh = True
random.seed(25)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# ------------------------------------------------------------ helpers
COLL = {}
def coll(n):
    if n not in COLL:
        c = bpy.data.collections.new(n); sc.collection.children.link(c); COLL[n] = c
    return COLL[n]
CUR = ['roof']
def add(o, layer=None):
    coll(layer or CUR[0]).objects.link(o); return o

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]

def bsdf(m):
    return next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')

def mat(n, c, rough=.6, em=0, metal=0, sss=0, sheen=0, coat=0, bump=0, bscale=40, vary=0):
    m = bpy.data.materials.new(n); m.use_nodes = True; nt = m.node_tree; b = bsdf(m)
    I = b.inputs
    I['Base Color'].default_value = srgb(c); I['Roughness'].default_value = rough; I['Metallic'].default_value = metal
    if em:
        I['Emission Color'].default_value = srgb(c); I['Emission Strength'].default_value = em
        I['Base Color'].default_value = (0, 0, 0, 1)
    if sss:
        I['Subsurface Weight'].default_value = sss; I['Subsurface Radius'].default_value = (1, .6, .45); I['Subsurface Scale'].default_value = .03
    if sheen:
        I['Sheen Weight'].default_value = sheen; I['Sheen Roughness'].default_value = .35
        I['Sheen Tint'].default_value = srgb('#FF9C90')
    if coat:
        I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = .08
    if bump:
        t = nt.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = bscale; t.inputs['Detail'].default_value = 6
        tc = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'], t.inputs['Vector'])
        p = nt.nodes.new('ShaderNodeBump'); p.inputs['Strength'].default_value = bump; p.inputs['Distance'].default_value = .02
        nt.links.new(t.outputs[0], p.inputs['Height']); nt.links.new(p.outputs[0], I['Normal'])
    return m

def scan(n, asset, scale, tint=None, bright=1.0, rough=None, nstrength=1.0, sss=0, sheen=0, colour=None):
    """A Poly Haven scan, box-projected in object space."""
    m = mat(n, colour or '#808080', .7, sss=sss, sheen=sheen); nt = m.node_tree; b = bsdf(m)
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (scale,) * 3; nt.links.new(tc.outputs['Object'], mp.inputs[0])
    def tex(k, noncolor):
        p = f'{ASSETS}/{asset}_{k}.jpg'
        if not os.path.exists(p):
            raise SystemExit('missing texture ' + p)
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(p, check_existing=True)
        t.projection = 'BOX'; t.projection_blend = .3
        if noncolor: t.image.colorspace_settings.name = 'Non-Color'
        nt.links.new(mp.outputs[0], t.inputs[0]); return t
    if colour is None:
        d = tex('diff', False)
        hs = nt.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Value'].default_value = bright
        nt.links.new(d.outputs[0], hs.inputs['Color'])
        src = hs.outputs[0]
        if tint:
            mx = nt.nodes.new('ShaderNodeMixRGB'); mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
            mx.inputs[2].default_value = srgb(tint); nt.links.new(src, mx.inputs[1]); src = mx.outputs[0]
        nt.links.new(src, b.inputs['Base Color'])
    if rough is None:
        nt.links.new(tex('rough', True).outputs[0], b.inputs['Roughness'])
    else:
        b.inputs['Roughness'].default_value = rough
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = nstrength
    nm.space = 'OBJECT' if False else 'TANGENT'
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = min(1, nstrength); bp.inputs['Distance'].default_value = .025
    nt.links.new(tex('disp', True).outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
    return m

def mesh(n, v, f, m, smooth=True, sub=0, bev=0, layer=None):
    me = bpy.data.meshes.new(n); me.from_pydata(v, [], f); me.update()
    o = bpy.data.objects.new(n, me); add(o, layer)
    if m: me.materials.append(m)
    if bev:
        x = o.modifiers.new('b', 'BEVEL'); x.width = bev; x.segments = 3; x.limit_method = 'ANGLE'
    if sub:
        x = o.modifiers.new('s', 'SUBSURF'); x.levels = x.render_levels = sub
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o

def grid(n, fx, nx, ny, m, **k):
    v = [fx(i / nx, j / ny) for j in range(ny + 1) for i in range(nx + 1)]
    f = [(j*(nx+1)+i, j*(nx+1)+i+1, (j+1)*(nx+1)+i+1, (j+1)*(nx+1)+i) for j in range(ny) for i in range(nx)]
    return mesh(n, v, f, m, **k)

def ico_data(sub):
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    v = [p.co.copy() for p in bm.verts]; f = [[p.index for p in q.verts] for q in bm.faces]; bm.free(); return v, f
ICO = {k: ico_data(k) for k in (1, 2, 4)}

def ell(n, c, r, m, rot=(0, 0, 0), sub=4, **k):
    v, f = ICO[sub]
    R = Matrix.Rotation(rot[2], 3, 'Z') @ Matrix.Rotation(rot[1], 3, 'Y') @ Matrix.Rotation(rot[0], 3, 'X')
    return mesh(n, [Vector(c) + R @ Vector((p.x * r[0], p.y * r[1], p.z * r[2])) for p in v], f, m, **k)

def box(n, c, s, m, rot=(0, 0, 0), bev=.01, **k):
    R = Matrix.Rotation(rot[2], 3, 'Z') @ Matrix.Rotation(rot[1], 3, 'Y') @ Matrix.Rotation(rot[0], 3, 'X')
    v = [Vector(c) + R @ Vector((x * s[0] / 2, y * s[1] / 2, z * s[2] / 2)) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return mesh(n, v, f, m, smooth=False, bev=bev, **k)

def blob(n, parts, m, voxel=.014, wrinkle=0, wscale=9, smooth_it=6, layer=None):
    """Union of ellipsoids remeshed into one soft form, with cloth folds."""
    V = []; F = []
    for c, r, rot in parts:
        v, f = ICO[4]
        R = Matrix.Rotation(rot[2], 3, 'Z') @ Matrix.Rotation(rot[1], 3, 'Y') @ Matrix.Rotation(rot[0], 3, 'X')
        k = len(V)
        V += [Vector(c) + R @ Vector((p.x * r[0], p.y * r[1], p.z * r[2])) for p in v]
        F += [[i + k for i in q] for q in f]
    o = mesh(n, V, F, m, layer=layer)
    x = o.modifiers.new('r', 'REMESH'); x.mode = 'VOXEL'; x.voxel_size = voxel; x.use_smooth_shade = True
    s = o.modifiers.new('s', 'SMOOTH'); s.iterations = smooth_it; s.factor = .6
    if wrinkle:
        t = bpy.data.textures.new(n + 'w', 'CLOUDS'); t.noise_scale = 1 / wscale; t.noise_depth = 1
        d = o.modifiers.new('d', 'DISPLACE'); d.texture = t; d.strength = wrinkle; d.mid_level = .5
    return o

def tube(n, pts, radii, m, res=12, layer=None, bev=6):
    c = bpy.data.curves.new(n, 'CURVE'); c.dimensions = '3D'; c.resolution_u = res
    s = c.splines.new('NURBS'); s.points.add(len(pts) - 1)
    if not isinstance(radii, (list, tuple)): radii = [radii] * len(pts)
    for p, q, r in zip(s.points, pts, radii): p.co = (*q, 1); p.radius = r
    s.use_endpoint_u = True; s.order_u = min(4, len(pts))
    c.bevel_depth = 1.0; c.bevel_resolution = bev; c.use_fill_caps = True
    c.materials.append(m); o = bpy.data.objects.new(n, c); add(o, layer); return o

def strands(n, roots, m, rad=.0016, layer=None):
    """Hair curves: roots is a list of point lists."""
    hc = bpy.data.hair_curves.new(n)
    hc.add_curves([len(r) for r in roots])
    pos = [x for r in roots for p in r for x in p]
    hc.attributes['position'].data.foreach_set('vector', pos)
    ra = hc.attributes.get('radius') or hc.attributes.new('radius', 'FLOAT', 'POINT')
    vals = []
    for r in roots:
        L = len(r)
        vals += [rad * (1 - .8 * i / (L - 1)) for i in range(L)]
    ra.data.foreach_set('value', vals)
    hc.materials.append(m)
    o = bpy.data.objects.new(n, hc); add(o, layer); return o

def rv():
    while True:
        v = Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1)))
        if .05 < v.length <= 1: return v.normalized()

def tuft(n, c, r, count, length, m, flow=(0, 0, -.3), curl=.35, rad=.0016, keep=None, layer=None):
    """Fur or beard growing from the surface of an ellipsoid."""
    out = []; c = Vector(c); r = Vector(r); flow = Vector(flow)
    while len(out) < count:
        d = rv()
        if keep and not keep(d): continue
        p = c + Vector((d.x * r.x, d.y * r.y, d.z * r.z))
        nrm = Vector((d.x / r.x, d.y / r.y, d.z / r.z)).normalized()
        L = length * random.uniform(.65, 1.25); ph = random.uniform(0, 7)
        side = nrm.orthogonal().normalized(); side2 = nrm.cross(side)
        pts = [p]
        q = p.copy()
        for i in range(1, 6):
            t = i / 5
            dr = (nrm * (1 - t * .7) + flow * (t * 1.8)).normalized()
            q = q + dr * (L / 5) + (side * math.sin(ph + t * 7) + side2 * math.cos(ph + t * 7)) * (L / 5 * curl)
            pts.append(q.copy())
        out.append(pts)
    return strands(n, out, m, rad, layer)

def furline(n, path, r, count, length, m, rad=.0016):
    """A fur trim: a soft core along a path with strands all round."""
    tube(n + 'core', path, r * .8, m)
    P = [Vector(p) for p in path]; out = []
    for i in range(count):
        u = random.random() * (len(P) - 1); k = min(int(u), len(P) - 2)
        a = P[k]; b = P[k + 1]; p = a.lerp(b, u - k); t = (b - a).normalized()
        d = t.orthogonal().normalized(); d = Matrix.Rotation(random.uniform(0, 6.283), 3, t) @ d
        q = p + d * r * .7; pts = [q]; L = length * random.uniform(.6, 1.3); j = rv() * .7
        for s in range(1, 4):
            q = q + (d + j * (s / 3) + Vector((0, 0, -.25 * s / 3))).normalized() * (L / 3); pts.append(q.copy())
        out.append(pts)
    strands(n, out, m, rad)

# ------------------------------------------------------------ materials
snow = scan('snow', 'snow_02', .45, nstrength=.35, sss=.3, colour='#D3DDF2')
softsnow = mat('softsnow', '#E9EEF8', .55, sss=.5, bump=.35, bscale=28)
brick = scan('brick', 'red_brick_03', .8, bright=.8, tint='#B0A0A8')
velvet = scan('velvet', 'velour_velvet', 3.0, colour='#B81218', rough=.78, nstrength=.35, sheen=.7)
velvet_dk = scan('velvet_dk', 'velour_velvet', 3.0, colour='#8E0D14', rough=.8, nstrength=.35, sheen=.6)
burlap = scan('burlap', 'hessian_230', .8, bright=1.6, tint='#D8AC78', nstrength=.12, rough=.9)
# the scan's open weave reads as netting at this size: keep a quarter of its contrast over a solid cloth colour
_nt = burlap.node_tree; _in = bsdf(burlap).inputs['Base Color']; _src = _in.links[0].from_socket
_mx = _nt.nodes.new('ShaderNodeMixRGB'); _mx.inputs[0].default_value = .18; _mx.inputs[1].default_value = srgb('#8A6238')
_nt.links.new(_src, _mx.inputs[2]); _nt.links.new(_mx.outputs[0], _in)
lacquer = mat('lacquer', '#C4140C', .28, coat=1.0, bump=.04, bscale=5)
brass = mat('brass', '#C99A45', .24, metal=1, bump=.08, bscale=90)
leather = mat('leather', '#3A2012', .42, coat=.3, bump=.5, bscale=120)
skin = mat('skin', '#C98868', .5, sss=1.0, bump=.15, bscale=110)
rosy = mat('rosy', '#B9604C', .45, sss=1.0, bump=.15, bscale=130)
dark = mat('dark', '#0E0A09', .35)
hair = mat('hair', '#EDE9E2', .55, sheen=.2)
bsdf(hair).inputs['Sheen Tint'].default_value = (1, 1, 1, 1)
bsdf(hair).inputs['Emission Color'].default_value = srgb('#9FB0CC')
bsdf(hair).inputs['Emission Strength'].default_value = .03
glove = mat('glove', '#14261C', .55, bump=.4, bscale=80, coat=.15)
wood = mat('wood', '#2B1C17', .7, bump=.7, bscale=14)
trimw = mat('trimw', '#4A332A', .6, bump=.5, bscale=20)
ice = mat('ice', '#DDEBFF', .06); bsdf(ice).inputs['Transmission Weight'].default_value = .92; bsdf(ice).inputs['IOR'].default_value = 1.31
under = mat('under', '#1B1D26', .8, bump=.3, bscale=10)

# ------------------------------------------------------------ roof
CUR[0] = 'roof'
SL = math.tan(math.radians(33))
def ridge_z(x, y):
    z = -math.sqrt(y * y + .55) * SL + math.sqrt(.55) * SL
    z += .05 * noise.noise(Vector((x * .7, y * .7, 1))) + .02 * noise.noise(Vector((x * 1.3 - y * 2, y * 2.6, 4))) 
    if not A.no_sleigh and -1.75 < x < 1.45:
        fade = min(1, (x + 1.75) * 3, (1.45 - x) * 3)
        for ry in (-.38, .38):
            d = (y - ry) / .065
            z += fade * (-.035 * math.exp(-d * d) + .010 * math.exp(-(abs(d) - 1.6) ** 2 * 3))
    return z
grid('under', lambda u, v: (-9 + 18 * u, -7 + 9 * v, -math.sqrt((-7 + 9 * v) ** 2 + .55) * SL + math.sqrt(.55) * SL - .14), 4, 90, under)
if A.go:
    def roof_z(y): return -math.sqrt(y * y + .55) * SL + math.sqrt(.55) * SL
    tile_mats = [mat('tile%d' % i, c, .55, coat=.05, bump=.25, bscale=35) for i, c in enumerate(('#262A36', '#2F2A30', '#1F2531'))]
    w_, h_ = .17, .19
    base = []
    for m_ in tile_mats:
        me = bpy.data.meshes.new('tile'); n_ = 6
        v = [((i / n_ - .5) * w_ * .96, j * h_, .018 * math.cos((i / n_ - .5) * 3.0) - .02 * j) for j in (0, 1) for i in range(n_ + 1)]
        v += [(x, y, z - .022) for x, y, z in v]
        k_ = n_ + 1; f = []
        for i in range(n_):
            f += [(i, i + 1, k_ + i + 1, k_ + i), (2 * k_ + i, 3 * k_ + i, 3 * k_ + i + 1, 2 * k_ + i + 1), (i, 2 * k_ + i, 2 * k_ + i + 1, i + 1)]
        me.from_pydata(v, [], f); me.materials.append(m_); base.append(me)
    for r_ in range(26):
        y = -.02 - r_ * .135
        ang = math.atan2(roof_z(y + .1) - roof_z(y - .03), .13)
        for c_ in range(-34, 24):
            o = bpy.data.objects.new('t', random.choice(base)); add(o, 'roof')
            o.location = (c_ * w_ + (r_ % 2) * w_ / 2 + random.uniform(-.004, .004), y - .11, roof_z(y - .11) + .012)
            o.rotation_euler = (ang + .09 + random.uniform(-.02, .02), 0, random.uniform(-.012, .012))
    for c_ in range(-26, 18):     # ridge caps
        tube('cap', [(c_ * .23, 0, .012 + .006 * (c_ % 2)), (c_ * .23 + .235, 0, .012)], [.062, .055], tile_mats[1], bev=8)
    for i in range(34):           # a little snow left at the edges only
        x = random.choice((random.uniform(-5.5, -3.0), random.uniform(1.15, 1.6)))
        y = -random.random() ** 2 * 1.2
        ell('rest', (x, y, roof_z(y) + .02), (random.uniform(.05, .18), random.uniform(.04, .10), .014), softsnow, sub=2)
elif not A.no_roof_snow:
    grid('roofsnow', lambda u, v: (-9 + 18 * u, -7 + 9 * v, ridge_z(-9 + 18 * u, -7 + 9 * v)), 640, 320, snow)

# ------------------------------------------------------------ sleigh, profile, facing -X
CUR[0] = 'sleigh'
X0 = .02; Z0 = .115; W = .44
def V3(x, y, z): return (X0 + x, y, Z0 + z)
def catmull(pts, per=8, closed=True):
    P = [Vector((p[0], p[1])) for p in pts]; n = len(P); out = []
    for i in range(n if closed else n - 1):
        a, b, c, d = P[(i - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]
        for s in range(per):
            t = s / per
            out.append(.5 * ((2*b) + (-a + c)*t + (2*a - 5*b + 4*c - d)*t*t + (-a + 3*b - 3*c + d)*t*t*t))
    return out
top = [(-1.22, .98), (-1.10, 1.07), (-.99, .93), (-.82, .74), (-.45, .64), (.0, .63), (.38, .76), (.72, 1.02), (1.02, 1.21), (1.19, 1.18)]
bot = [(1.14, .92), (.96, .52), (.70, .30), (.0, .24), (-.66, .28), (-1.02, .45), (-1.20, .72)]
prof = catmull(top + bot, 6)
if not A.no_sleigh:
    def side(y0, y1, name):
        n = len(prof)
        v = [V3(p.x, y0, p.y) for p in prof] + [V3(p.x, y1, p.y) for p in prof]
        f = [tuple(range(n)), tuple(range(2*n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
        mesh(name, v, f, lacquer, smooth=False, bev=.018)
    side(-W, -W + .07, 'side_near'); side(W - .07, W, 'side_far')
    box('floor', V3(-.02, 0, .35), (1.2, W * 2 - .1, .07), lacquer)
    box('front', V3(-1.06, 0, .66), (.07, W * 2 - .1, .62), lacquer, rot=(0, -.45, 0), bev=.02)
    box('seatback', V3(.93, 0, .76), (.09, W * 2 - .1, .80), lacquer, rot=(0, .42, 0), bev=.03)
    box('cushion', V3(.30, 0, .46), (.75, W * 2 - .14, .20), velvet_dk, bev=.08)
    yf = -W - .012
    edge = [V3(p.x, yf, p.y) for p in prof]
    tube('rim', edge + edge[:3], .020, brass)
    tube('rim_far', [(x, W + .012, z) for x, y, z in edge] + [(x, W + .012, z) for x, y, z in edge[:3]], .020, brass)
    cx = sum(p.x for p in prof) / len(prof)
    ins = catmull([(-.98, .74), (-.80, .62), (-.45, .53), (.0, .51), (.40, .61), (.74, .84), (1.01, 1.04), (.99, .82), (.82, .54), (.60, .40), (.0, .34), (-.62, .37), (-.90, .52)], 6)
    tube('inset', [V3(p.x, -W - .006, p.y) for p in ins + ins[:3]], .0065, brass)
    def scroll(cxz, r0, turns, a0, d, name):
        pts = []
        for i in range(40):
            t = i / 39; a = a0 + d * t * turns * 6.283; r = r0 * (1 - .82 * t)
            pts.append(V3(cxz[0] + math.cos(a) * r, -W - .008, cxz[1] + math.sin(a) * r))
        tube(name, pts, [.008 * (1 - .6 * i / 39) for i in range(40)], brass)
        return pts[0]
    a = scroll((-.62, .46), .085, 1.6, 1.3, 1, 's1'); b = scroll((.50, .50), .105, 1.6, 2.2, -1, 's2')
    tube('vine', [a, V3(-.38, -W - .008, .47), V3(-.05, -W - .008, .40), V3(.22, -W - .008, .45), b], .0065, brass)
    for x, z in ((-.20, .436), (-.12, .42), (.06, .415)):
        ell('leaf', V3(x, -W - .008, z + .035), (.045, .006, .016), brass, rot=(0, -.6, 0), sub=2)
    ell('stud', V3(.93, -W - .01, .96), (.030, .016, .030), brass, sub=2)
    for y in (-.38, .38):
        run = [(1.30, .0), (.95, -.035), (.3, -.04), (-.6, -.04), (-1.15, -.03), (-1.50, .05), (-1.74, .28), (-1.72, .54), (-1.52, .66), (-1.36, .56), (-1.38, .42), (-1.50, .40), (-1.54, .48)]
        tube('run', [V3(x, y, z) for x, z in run], [.036] * 10 + [.030, .024, .018], brass)
        ell('knob', V3(-1.54, y, .48), (.035, .035, .035), brass, sub=2)
        for x in (-.66, .58):
            tube('st', [V3(x - .05, y, -.03), V3(x, y, .08), V3(x + .02, y, .17), V3(x + .02, y, .30)], .024, brass)
            ell('collar', V3(x + .0, y, .08), (.034, .034, .02), brass, sub=2)
        tube('brace', [V3(-1.30, y, .02), V3(-1.22, y, .22), V3(-1.04, y, .40), V3(-.9, y, .36)], .018, brass)
    # a small brass bell at the prow
    ell('bell', V3(-1.19, -W - .03, .90), (.052, .052, .056), brass, sub=4)
    box('bellslot', V3(-1.19, -W - .082, .875), (.06, .004, .012), dark, bev=0)
    ell('bellring', V3(-1.19, -W - .025, .962), (.018, .018, .02), brass, sub=2)

    # sack and parcels
    sk = [((X0+.66, .06, Z0+.86), (.40, .34, .40), (0, 0, 0)), ((X0+.70, .06, Z0+1.14), (.36, .32, .38), (0, .35, 0)),
          ((X0+.52, .02, Z0+.80), (.28, .30, .30), (0, 0, 0)), ((X0+.90, .08, Z0+1.02), (.24, .26, .30), (0, .5, 0)),
          ((X0+.66, .06, Z0+1.46), (.15, .15, .22), (0, .12, 0))]
    blob('sack', sk, burlap, voxel=.014, wrinkle=.10, wscale=4.0, smooth_it=3)
    for dx, dz, ln in ((-.10, .0, .28), (.16, -.04, .24)):
        tube('gather', [(X0+.66+dx*.25, -.07, Z0+1.54), (X0+.66+dx*.8, -.24, Z0+1.38+dz), (X0+.66+dx*1.15, -.29, Z0+1.38+dz-ln)], [.006, .014, .002], burlap)
    box('patch', (X0+.74, -.305, Z0+1.04), (.17, .03, .15), scan('patchm', 'hessian_230', 1.0, bright=1.5, tint='#A87E62'), rot=(0, .25, 0), bev=.012)
    for k in range(5):
        for zz in (1.115, .965):
            box('stitch', (X0+.67+.035*k + (.018 if zz < 1 else 0), -.325, Z0+zz - .006*k), (.008, .008, .04), leather, rot=(0, .25, 0), bev=0)
    tube('rope', [(X0+.66+.135*math.cos(a), .06+.135*math.sin(a), Z0+1.565+.012*math.sin(3*a)) for a in [i*.45 for i in range(16)]], .015, leather)
    tube('ropetail', [(X0+.54, -.07, Z0+1.56), (X0+.46, -.14, Z0+1.47), (X0+.49, -.2, Z0+1.34)], [.012, .012, .008], leather)
    blob('neck', [((X0+.67, .06, Z0+1.66), (.17, .15, .08), (0, .1, 0)), ((X0+.66, .06, Z0+1.59), (.085, .085, .1), (0, 0, 0))], burlap, voxel=.012, wrinkle=.06, wscale=12, smooth_it=2)
    def gift(c, s, col, rot):
        m = mat('gift' + col, col, .38, coat=.4)
        box('gift', c, s, m, rot=rot, bev=.015)
        box('rib', c, (s[0] * .16, s[1] * 1.03, s[2] * 1.03), brass, rot=rot, bev=.004)
        box('rib2', c, (s[0] * 1.03, s[1] * 1.03, s[2] * .14), brass, rot=rot, bev=.004)
    gift((X0+1.00, -.14, Z0+1.20), (.26, .24, .24), '#1D4A3A', (0, .35, .35))
    gift((X0+.34, .16, Z0+1.02), (.22, .22, .30), '#22406A', (0, -.25, -.2))

# ------------------------------------------------------------ Santa: seated, leaning into the reins, head turned a sliver to us
if not A.no_santa:
    hipx = X0 - .12
    def lean(z): return -.17 * max(0, min(1, (z - .55) / .75))
    def P(x, y, z): return (hipx + x + lean(z + Z0), y, Z0 + z)
    blob('coat', [(P(.02, 0, .70), (.34, .31, .27), (0, 0, 0)), (P(.04, 0, .93), (.31, .29, .31), (0, -.2, 0)),
                  (P(.06, 0, 1.12), (.26, .27, .21), (0, -.35, 0)), (P(.13, .0, 1.06), (.20, .25, .24), (0, -.3, 0))],
         velvet, voxel=.012, wrinkle=.038, wscale=7, smooth_it=8)
    blob('legs', [(P(-.22, -.12, .60), (.30, .14, .13), (0, -.15, 0)), (P(-.22, .12, .60), (.30, .14, .13), (0, -.15, 0))], velvet_dk, voxel=.012, wrinkle=.02, smooth_it=4)
    furline('hem', [P(-.34, -.24, .70), P(-.16, -.315, .655), P(.06, -.33, .65), P(.28, -.27, .69), P(.37, -.14, .72)], .040, 1500, .045, hair)
    tube('belt', [P(-.30, -.20, .80), P(-.12, -.305, .775), P(.08, -.32, .78), P(.26, -.26, .81), P(.34, -.12, .85)], .030, leather)
    box('buckle', P(-.235, -.285, .785), (.09, .03, .085), brass, rot=(0, 0, -.55), bev=.012)
    # head
    hx, hz = -.035, 1.385
    H = Vector(P(hx, -.02, hz))
    ell('head', H, (.150, .140, .160), skin)
    yaw = math.radians(44)                      # turned from profile toward the camera
    F = Vector((-math.cos(yaw), -math.sin(yaw), 0)); R_ = Vector((math.sin(yaw), -math.cos(yaw), 0)); U = Vector((0, 0, 1))
    def face(f, r, u): return H + F * f + R_ * r + U * u
    ell('nose', face(.160, -.004, -.014), (.046, .040, .040), rosy)
    ell('bridge', face(.138, -.004, .022), (.030, .022, .040), skin, rot=(0, -.35, 0))
    ell('cheek', face(.112, -.074, -.030), (.040, .040, .032), rosy)
    ell('cheek2', face(.112, .068, -.030), (.040, .040, .032), rosy)
    ell('brow_ridge', face(.108, -.052, .040), (.050, .048, .024), skin)
    for s in (-1, 1):
        e = face(.142, .050 * s - .004, .022)
        ell('eyew', e, (.019, .019, .014), mat('eyew', '#D8D4CE', .2), sub=4)
        ell('eye', e + (F * .7 + R_ * .7).normalized() * .017 - U * .001, (.0105, .0105, .0105), dark, sub=4)
        ell('glint', e + (F * .7 + R_ * .7).normalized() * .027 + U * .004, (.0026, .0026, .0026), mat('glint', '#FFFFFF', .2, em=4), sub=1)
        tube('lid', [face(.150, .050 * s - .030, .036), face(.164, .050 * s - .004, .046), face(.148, .050 * s + .024, .036)], .0052, skin)
        tube('spec', [e + F * .030 + R_ * (.030 * math.cos(a)) + U * (.028 * math.sin(a) - .010) for a in [i * .42 for i in range(17)]], .0036, brass)
        tuft('brow', face(.140, .050 * s - .004, .070), (.034, .028, .007), 80, .024, hair, flow=(.25 * F.x, .25 * F.y, -.15), curl=.25, rad=.0011)
    tube('specbridge', [face(.170, -.030, .012), face(.190, -.004, .024), face(.170, .022, .012)], .0036, brass)
    tube('temple', [face(.150, -.082, .012), face(.06, -.135, .022), face(-.03, -.148, .0)], .0032, brass)
    # moustache and beard
    for s in (-1, 1):
        path = [face(.150, .006 * s, -.056), face(.150, .048 * s, -.070), face(.118, .090 * s, -.095), face(.085, .118 * s, -.078)]
        tube('mcore', path, [.024, .024, .016, .006], hair)
        out = []
        for i in range(520):
            u = random.random() ** 1.2
            k = min(int(u * 3), 2); w = u * 3 - k
            p = path[k].lerp(path[k + 1], w) + rv() * .020 * (1 - u * .5)
            tan = (path[k + 1] - path[k]).normalized(); pts = [p]; q = p.copy()
            for j in range(1, 5):
                q = q + (tan + Vector((0, 0, -.45 + j * .12)) + rv() * .2).normalized() * .017; pts.append(q.copy())
            out.append(pts)
        strands('must', out, hair, .0013)
    jaw = face(.052, -.006, -.125)
    bc = [(jaw, (.115, .125, .085)), (jaw + F * .045 + Vector((-.01, 0, -.075)), (.105, .12, .09)),
          (jaw + F * .045 + Vector((-.035, 0, -.165)), (.075, .095, .085)), (jaw + F * .025 + Vector((-.07, 0, -.235)), (.042, .06, .06))]
    blob('beardcore', [(c, tuple(x * .86 for x in r), (0, 0, 0)) for c, r in bc], hair, voxel=.012, wrinkle=.03, wscale=18, smooth_it=3)
    for c, r in bc:
        tuft('beard', c, tuple(x * .88 for x in r), 1500, .095, hair, flow=(-.22, -.05, -.85), curl=.16, rad=.0012,
             keep=lambda d: d.z < .55)
    tuft('sideburn', face(.015, -.112, -.075), (.055, .030, .085), 700, .065, hair, flow=(.05, -.1, -.7), curl=.25, rad=.0012)
    tuft('backhair', H + Vector((.095, 0, -.055)), (.085, .130, .085), 2200, .085, hair, flow=(.3, 0, -.8), curl=.3, rad=.0012,
         keep=lambda d: d.x > -.3)
    # hat: band, soft cone falling back, pompom
    band = [face(.130 * math.cos(a), .140 * math.sin(a), .108 + .034 * math.cos(a)) for a in [i * .5236 for i in range(14)]]
    furline('band', band, .034, 2600, .034, hair)
    hat = [H + Vector(v) for v in ((-.01, 0, .09), (.0, 0, .20), (.06, -.01, .255), (.155, -.02, .255), (.235, -.03, .20), (.29, -.04, .125), (.31, -.045, .075))]
    tube('hat', hat, [.138, .122, .104, .084, .060, .040, .024], velvet, res=24, bev=12)
    pom = H + Vector((.315, -.05, .035))
    ell('pom', pom, (.05, .05, .05), hair)
    tuft('pomf', pom, (.05, .05, .05), 1100, .034, hair, flow=(0, 0, -.15), rad=.0012)
    # collar
    furline('collar', [face(-.02, -.150, -.175), Vector(P(-.11, -.205, 1.185)), Vector(P(.02, -.245, 1.215)), Vector(P(.14, -.205, 1.255)), Vector(P(.21, -.09, 1.285))], .036, 1400, .038, hair)
    # arms forward to the reins
    for s, m in ((-1, velvet), (1, velvet_dk)):
        sh = Vector(P(.06, .235 * s, 1.11)); el = Vector(P(-.17, .355 * s, .86)); ha = Vector(V3(-.775, .395 * s, .845))
        parts = []
        for a_, b_, r0, r1 in ((sh, el, .112, .090), (el, ha, .090, .062)):
            for i in range(12):
                u = i / 11; r = r0 + (r1 - r0) * u
                parts.append((a_.lerp(b_, u), (r, r, r), (0, 0, 0)))
        # cloth gathers at the elbow
        for k in (-1, 0, 1):
            c = el.lerp(sh if k < 0 else ha, abs(k) * .22)
            parts.append((c, (.103 - abs(k) * .012,) * 3, (0, 0, 0)))
        blob('arm', parts, m, voxel=.008, wrinkle=.022, wscale=13, smooth_it=4)
        d = (ha - el).normalized()
        o = d.orthogonal().normalized()
        furline('cuff', [ha + (Matrix.Rotation(a, 3, d) @ o) * .058 for a in [i * .63 for i in range(11)]], .024, 650, .028, hair)
        g = Vector(V3(-.855, .415 * s, .838))
        blob('mitt', [(g, (.085, .066, .048), (0, -.5, 0)), (g + Vector((-.060, .004 * s, -.012)), (.052, .056, .040), (0, -.7, 0)),
                      (g + Vector((-.004, .058 * s, -.040)), (.028, .028, .052), (0, .5, 0))], glove, voxel=.008, smooth_it=3)

if A.plan and not A.no_santa and not A.no_sleigh:
    CUR[0] = 'sleigh'
    paper = mat('paper', '#E4DCC6', .8, bump=.25, bscale=25)
    b = bsdf(paper); b.inputs['Emission Color'].default_value = srgb('#E4DCC6'); b.inputs['Emission Strength'].default_value = .22
    ink = mat('ink', '#3A4256', .9)
    def sheet(u, v, lift=0):          # u across, v down from the mittens to the runners
        x = -.93 - .16 * v * v + (u - .5) * (.40 + .03 * v) + .025 * math.sin(v * 7) * v
        z = .845 - .80 * v
        y = -W - .085 - .03 * math.sin(v * 5.5) - .012 * math.sin(u * 9) - lift
        return V3(x, y, z)
    grid('plan', sheet, 24, 60, paper)
    for k in range(13):
        v = .085 + k * .068; u1 = .9 if k % 3 else .62
        tube('rule', [sheet(.1 + (u1 - .1) * i / 12, v, .004) for i in range(13)], .0034 if k else .008, ink, bev=2)
    tube('column', [sheet(.27, .06 + .9 * i / 20, .005) for i in range(21)], .0028, ink, bev=2)
    for v, r in ((.0, .032), (1.0, .045)):
        tube('roll', [sheet(-.04 + 1.08 * i / 8, v, -.002) for i in range(9)], r, paper)
CUR[0] = 'fore'

# ------------------------------------------------------------ foreground: the warm dormer and the chimney
CUR[0] = 'fore'
CX = 3.84
box('chim', (CX, .15, .50), (.82, .72, 2.1), brick, bev=.02)
box('chimcap', (CX, .15, 1.60), (1.0, .88, .12), mat('stone', '#3A3A44', .8, bump=.8, bscale=18), bev=.025)
for x in (CX - .2, CX + .22):
    tube('pot', [(x, .15, 1.62), (x, .15, 1.86)], [.11, .095], dark)
if not A.no_roof_snow:
    blob('capsnow', [((CX - .2, .12, 1.69), (.34, .40, .11), (0, 0, 0)), ((CX + .2, .15, 1.70), (.36, .42, .13), (0, 0, 0)), ((CX - .38, .1, 1.665), (.15, .34, .08), (0, .2, 0))], softsnow, voxel=.022, wrinkle=.05, wscale=6)
DX = 2.42; DY = -1.55; z0 = -.44
box('dwall_l', (DX - .50, DY + .9, z0 + .36), (.16, 1.8, 1.12), wood)
box('dwall_r', (DX + .50, DY + .9, z0 + .36), (.16, 1.8, 1.12), wood)
box('dwall_b', (DX, DY + 1.0, z0 + .36), (1.1, .2, 1.12), wood)
box('lintel', (DX, DY + .02, z0 + .94), (1.0, .08, .22), wood)
box('sill', (DX, DY - .07, z0 + .0), (.96, .18, .075), trimw, bev=.02)
for x in (-.41, .41):
    box('jamb', (DX + x, DY - .04, z0 + .43), (.075, .10, .84), trimw, bev=.014)
box('head_t', (DX, DY - .04, z0 + .84), (.90, .11, .075), trimw, bev=.014)
box('mull_v', (DX, DY - .03, z0 + .43), (.038, .05, .80), trimw, bev=.008)
box('mull_h', (DX, DY - .032, z0 + .50), (.76, .045, .036), trimw, bev=.008)
# the room behind the glass: one lamp, brighter low and to the left, so the pane is never a flat fill
glow = mat('glow', '#FF8A1E', .9, em=1.0)
nt = glow.node_tree; b = bsdf(glow)
geo = nt.nodes.new('ShaderNodeNewGeometry')
sub_ = nt.nodes.new('ShaderNodeVectorMath'); sub_.operation = 'DISTANCE'; nt.links.new(geo.outputs['Position'], sub_.inputs[0]); sub_.inputs[1].default_value = (DX - .17, DY + .06, z0 + .26)
rmp = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(sub_.outputs['Value'], rmp.inputs[0])
e = rmp.color_ramp.elements; e[0].position = .03; e[0].color = srgb('#FFD890'); e[1].position = .78; e[1].color = srgb('#8A3808')
k = e.new(.28); k.color = srgb('#FF9A2E')
nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 7; nt.links.new(geo.outputs['Position'], nz.inputs['Vector'])
mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = .3; mr.inputs[2].default_value = .7; mr.inputs[3].default_value = 1.1; mr.inputs[4].default_value = 2.5
nt.links.new(nz.outputs[0], mr.inputs[0])
nt.links.new(rmp.outputs[0], b.inputs['Emission Color']); nt.links.new(mr.outputs[0], b.inputs['Emission Strength'])
box('pane', (DX, DY + .07, z0 + .42), (.80, .02, .82), glow, bev=0)
curtain = mat('curtain', '#5A1608', .9); bsdf(curtain).inputs['Emission Color'].default_value = srgb('#7A2606'); bsdf(curtain).inputs['Emission Strength'].default_value = .55
for s in (-1, 1):
    def cur(u, v, s=s):
        x = s * (.40 - u * (.17 - .10 * math.sin(min(1, v * 1.5) * 3.14159) * .0 - .11 * v))
        return (DX + x, DY + .045 + .016 * math.sin(u * 17), z0 + .04 + .80 * v)
    grid('curt', cur, 40, 16, curtain)
def droofz(x, y):
    return z0 + 1.43 - math.sqrt(x * x + .012) * .74
grid('deck', lambda u, v: (DX - .80 + 1.6 * u, DY - .24 + 2.3 * v, droofz(-.80 + 1.6 * u, 0) - .06), 40, 4, wood)
for s in (-1, 1):
    tube('barge', [(DX, DY - .255, droofz(0, 0) - .06), (DX + s * .41, DY - .255, droofz(.41, 0) - .075), (DX + s * .82, DY - .255, droofz(.82, 0) - .075)], .042, trimw)
if not A.no_roof_snow:
    def dsn(u, v):
        x = -.87 + 1.74 * u; y = DY - .31 + 2.4 * v
        lip = min(1, v * 14); edge = min(1, (1 - abs(2 * u - 1)) * 9)
        z = droofz(x, y) + .02 + .14 * (.35 + .65 * lip) * (.3 + .7 * edge) + .03 * noise.noise(Vector((x * 2.4, y * 2.4, 9))) + .012 * noise.noise(Vector((x * 8, y * 8, 2)))
        return (DX + x, y, z)
    grid('dsnow', dsn, 150, 120, snow)
    grid('dsnow_face', lambda u, v: (lambda a, b: (a[0], a[1], (droofz(a[0] - DX, 0) - .03) * (1 - v) + a[2] * v))(dsn(u, 0), None), 150, 3, softsnow)
    for i in range(34):
        u = random.uniform(.02, .98); x = -.82 + 1.64 * u
        if abs(x) < .05: continue
        z = droofz(x, 0) - .09; L = random.uniform(.03, .15) * (1.3 if abs(x) > .55 else .8)
        tube('icicle', [(DX + x, DY - .285, z + .02), (DX + x, DY - .287, z - L * .5), (DX + x + .002, DY - .287, z - L)], [.012, .007, .0008], ice, bev=3)
    blob('sillsnow', [((DX - .25, DY - .09, z0 + .055), (.22, .09, .030), (0, 0, 0)), ((DX + .18, DY - .09, z0 + .05), (.28, .09, .025), (0, 0, 0))], softsnow, voxel=.012)

if not A.no_roof_snow:
    for x_ in (DX - .615, DX + .615):     # a drift along each line where a dormer wall leaves the roof
        parts = []
        for i in range(26):
            y = -1.5 + 1.5 * i / 25; x = x_ + (-.03 if x_ < DX else .03) + .05 * noise.noise(Vector((y * 4, x_, 2)))
            r = .085 + .07 * abs(noise.noise(Vector((y * 5, x_, 6))))
            parts.append(((x, y, ridge_z(x, y) - .03), (r * 1.5, r * 1.3, r * .75), (0, 0, 0)))
        blob('bank', parts, softsnow, voxel=.014, wrinkle=.045, wscale=9, smooth_it=4, layer='fore')

# ------------------------------------------------------------ the town
G = -26
def hazed(m, far=1500, amount=.93, col='#35486F'):
    nt = m.node_tree; out = next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'); src = out.inputs[0].links[0].from_socket
    c = nt.nodes.new('ShaderNodeCameraData'); mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs[1].default_value = 70; mr.inputs[2].default_value = far; mr.inputs[3].default_value = 0; mr.inputs[4].default_value = amount
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = srgb(col); mx = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(c.outputs['View Distance'], mr.inputs[0]); nt.links.new(mr.outputs[0], mx.inputs[0]); nt.links.new(src, mx.inputs[1]); nt.links.new(em.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs[0])
    return m
hw = [hazed(mat('hwall%d' % i, c, .95, bump=.6, bscale=3)) for i, c in enumerate(('#121A2E', '#171627', '#11202A'))]
def snowroof(n, c, glow, bscale):
    m = mat(n, c, .8, bump=.5, bscale=bscale); b = bsdf(m)
    # moonlight held in the snow, so a roof never falls to the value of its wall
    b.inputs['Emission Color'].default_value = srgb(c); b.inputs['Emission Strength'].default_value = glow
    nt = m.node_tree; oi = nt.nodes.new('ShaderNodeObjectInfo'); mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs[3].default_value = glow * .45; mr.inputs[4].default_value = glow * 1.45
    nt.links.new(oi.outputs['Random'], mr.inputs[0]); nt.links.new(mr.outputs[0], b.inputs['Emission Strength'])
    return hazed(m)
hr = snowroof('hroof', '#AFBEDF', .36, 1.2)
hr2 = snowroof('hroof2', '#94A6CF', .34, 1.6)
hd = hazed(mat('hdark', '#10131D', .9))
def neardim(m):
    nt = m.node_tree; b = bsdf(m); k = b.inputs['Emission Strength'].default_value
    c = nt.nodes.new('ShaderNodeCameraData'); mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs[1].default_value = 140; mr.inputs[2].default_value = 260; mr.inputs[3].default_value = k * .62; mr.inputs[4].default_value = k
    nt.links.new(c.outputs['View Distance'], mr.inputs[0]); nt.links.new(mr.outputs[0], b.inputs['Emission Strength'])
    return m
win = [hazed(neardim(mat('win%d' % i, c, .5, em=e_)), 2600, .7) for i, (c, e_) in enumerate((('#C3D6F5', 10.0), ('#8FA8D8', 2.2), ('#DDE8FF', 15.0)))]
pine = hazed(mat('pine', '#142028', .95, bump=.8, bscale=4))
pinesnow = hazed(mat('pinesnow', '#BFCBE2', .8, bump=.6, bscale=3))

class M:
    def __init__(s): s.v = []; s.f = []; s.m = []
    def quad(s, pts, mi):
        k = len(s.v); s.v += pts; s.f.append(tuple(range(k, k + len(pts)))); s.m.append(mi)
    def box(s, x0, y0, z0_, x1, y1, z1, mi):
        p = [(x, y, z) for z in (z0_, z1) for y in (y0, y1) for x in (x0, x1)]
        for q in ((0, 1, 5, 4), (1, 3, 7, 5), (3, 2, 6, 7), (2, 0, 4, 6), (4, 5, 7, 6)):
            s.quad([p[i] for i in q], mi)
# material slots: 0 wall, 1 roof snow, 2.. windows, 5 dark
def gable(m, x0, x1, D, h, rise, skew=0, ov=.5):
    for y, s in ((-D, -1), (D, 1)):
        m.quad([(x0, y, 0), (x1, y, 0), (x1, y, h), (x0, y, h)][::-s], 0)
    ym = skew * D
    for x, s in ((x0, -1), (x1, 1)):
        m.quad([(x, -D, 0), (x, D, 0), (x, D, h), (x, ym, h + rise), (x, -D, h)][::s], 0)
    for ye, s in ((-D - ov, 1), (D + ov, -1)):
        a = [(x0 - ov, ye, h - .25), (x1 + ov, ye, h - .25), (x1 + ov, ym, h + rise + .3), (x0 - ov, ym, h + rise + .3)]
        m.quad(a[::s], 1)
        b = [(p[0], p[1], p[2] - .65) for p in a]
        m.quad(b[::-s], 5)
        m.quad([a[0], a[1], b[1], b[0]][::-s], 1)
def hipped(m, a, D, h, rise, ov=.5):
    for q in (((-a, -D), (a, -D)), ((a, -D), (a, D)), ((a, D), (-a, D)), ((-a, D), (-a, -D))):
        (x0, y0), (x1, y1) = q
        m.quad([(x0, y0, 0), (x1, y1, 0), (x1, y1, h), (x0, y0, h)], 0)
    r = max(.2, a - D)
    A_, B_, C_, D_ = (-a - ov, -D - ov, h - .2), (a + ov, -D - ov, h - .2), (a + ov, D + ov, h - .2), (-a - ov, D + ov, h - .2)
    R0, R1 = (-r, 0, h + rise), (r, 0, h + rise)
    m.quad([A_, B_, R1, R0], 1); m.quad([C_, D_, R0, R1], 1); m.quad([B_, C_, R1], 1); m.quad([D_, A_, R0], 1)
def windows(m, a, D, zs, n, prob, size=1.08):
    """One lit window on every face (two on some fronts), so each house shows one or two whichever way it stands."""
    for face, half in (('f', a), ('b', a), ('l', D), ('r', D)):
        k = 2 if (face in 'fb' and half > 3.4 and random.random() < .45) else 1
        slots = [-half * .5, half * .5] if half > 2.6 else [0]
        for u in random.sample(slots, min(k, len(slots))):
            z = random.choice(zs); s = min(size, half * .44)
            mi = random.choice((2, 2, 2, 4, 4, 3, 3, 5)) if face != 'f' else random.choice((2, 2, 4, 3))
            if face in 'fb':
                y, out = (-D - .08, -1) if face == 'f' else (D + .08, 1)
                m.quad([(u - s, y, z - s), (u + s, y, z - s), (u + s, y, z + s), (u - s, y, z + s)][::-out], mi)
                m.box(u - .09, min(y, y + .08 * out), z - s, u + .09, max(y, y + .08 * out), z + s, 5)
                m.box(u - s, min(y, y + .08 * out), z - .08, u + s, max(y, y + .08 * out), z + .08, 5)
            else:
                x, out = (-a - .08, -1) if face == 'l' else (a + .08, 1)
                m.quad([(x, u - s, z - s), (x, u + s, z - s), (x, u + s, z + s), (x, u - s, z + s)][::out], mi)
def chimney(m, x, y, z):
    m.box(x - .35, y - .35, z - 1.6, x + .35, y + .35, z + .9, 0); m.box(x - .5, y - .5, z + .9, x + .5, y + .5, z + 1.2, 1)

def house(kind, variant):
    random.seed(1000 + kind * 10 + variant)
    m = M(); lit = random.choice((1, 2, 2, 3))
    if kind == 0:    # low cottage
        gable(m, -5, 5, 3.4, 3.2, 3.0); windows(m, 5, 3.4, (1.8,), 3, lit); chimney(m, 2.8, 0, 6.0)
    elif kind == 1:  # two storeys, dormers
        gable(m, -4.5, 4.5, 3.6, 6.0, 3.2); windows(m, 4.5, 3.6, (1.7, 4.3), 3, lit + 1); chimney(m, -2.6, .4, 8.6)
        for x in (-2, 2):
            m.box(x - .9, -3.2, 6.4, x + .9, -1.2, 7.9, 0); m.box(x - 1.1, -3.45, 7.9, x + 1.1, -1.0, 8.35, 1)
            m.quad([(x - .45, -3.22, 6.7), (x + .45, -3.22, 6.7), (x + .45, -3.22, 7.6), (x - .45, -3.22, 7.6)], random.choice((5, 2)))
    elif kind == 2:  # hipped
        hipped(m, 4.6, 4.0, 4.2, 3.4); windows(m, 4.6, 4.0, (1.8, 3.2) if variant else (2.2,), 3, lit, .5); chimney(m, 1.5, 0, 7.0)
    elif kind == 3:  # L plan
        gable(m, -6, 4, 3.0, 4.2, 2.8); windows(m, 4, 3.0, (2.1,), 3, lit)
        n0 = len(m.v)
        gable(m, -3.6, 3.6, 2.6, 4.0, 2.6)
        for i in range(n0, len(m.v)):
            x, y, z = m.v[i]; m.v[i] = (-y + 2.8, x - 4.2, z)
        m.quad([(1.9, -7.88, 1.3), (3.7, -7.88, 1.3), (3.7, -7.88, 2.7), (1.9, -7.88, 2.7)], 2); chimney(m, -4, 0, 6.6)
    elif kind == 4:  # tall narrow townhouse, front gable
        gable(m, -3.6, 3.6, 2.7, 8.4, 3.8); n = len(m.v)
        m.v = [(-y, x, z) for x, y, z in m.v]
        windows(m, 2.7, 3.6, (1.8, 4.4, 7.0), 2, lit + 1, .5); chimney(m, 1.2, 1.5, 11.4)
    elif kind == 5:  # saltbox: one long slope
        gable(m, -4.8, 4.8, 3.8, 3.6, 3.6, skew=.5); windows(m, 4.8, 3.8, (1.9,), 4, lit); chimney(m, -2.0, 1.9, 6.8)
    elif kind == 6:  # flat-roofed block with a parapet
        m.box(-5.5, -3.5, 0, 5.5, 3.5, 7.4, 0); m.box(-5.8, -3.8, 7.4, 5.8, 3.8, 8.0, 1)
        m.box(1.2, -1.5, 8.0, 3.8, 1.2, 9.6, 0); m.box(1.0, -1.7, 9.6, 4.0, 1.4, 10.0, 1)
        windows(m, 5.5, 3.5, (1.8, 4.0, 6.0), 4, lit + 1, .5)
    else:            # chapel with a steeple
        gable(m, -3.5, 7, 3.4, 5.0, 4.0); windows(m, 7, 3.4, (2.4,), 4, 2, .45)
        m.box(-7.2, -2.0, 0, -3.3, 2.0, 11, 0)
        tip = (-5.25, 0, 19)
        c = [(-7.6, -2.4, 11), (-2.9, -2.4, 11), (-2.9, 2.4, 11), (-7.6, 2.4, 11)]
        for i in range(4): m.quad([c[i], c[(i + 1) % 4], tip], 1)
        m.quad([(-5.8, -2.05, 7.4), (-4.7, -2.05, 7.4), (-4.7, -2.05, 9.2), (-5.8, -2.05, 9.2)], 2)
    me = bpy.data.meshes.new('house%d_%d' % (kind, variant)); me.from_pydata(m.v, [], m.f); me.update()
    for x in (hw[(kind + variant) % 3], (hr, hr, hr2, hr, hr2, hr)[(kind * 3 + variant) % 6], win[0], win[1], win[2], hd):
        me.materials.append(x)
    me.polygons.foreach_set('material_index', m.m)
    return me

def fir(v):
    random.seed(77 + v)
    m = M(); n = 14
    for k in range(5):
        r = 3.4 * (1 - k * .16); z = 1.0 + k * 1.7; top_ = z + 3.0
        ring = [(r * random.uniform(.75, 1.15) * math.cos(i * 6.283 / n), r * random.uniform(.75, 1.15) * math.sin(i * 6.283 / n), z + random.uniform(-.35, .35)) for i in range(n)]
        for i in range(n):
            m.quad([ring[i], ring[(i + 1) % n], (0, 0, top_)], 1 if (i + k + v) % 3 == 0 else 0)
    me = bpy.data.meshes.new('fir%d' % v); me.from_pydata(m.v, [], m.f); me.update()
    me.materials.append(pine); me.materials.append(pinesnow); me.polygons.foreach_set('material_index', m.m)
    return me

HOUSES = [[house(k, v) for v in range(4)] for k in range(8)]
FIRS = [fir(v) for v in range(3)]
random.seed(512)
def inst(me, loc, rz, s, layer):
    o = bpy.data.objects.new('h', me); o.location = loc; o.rotation_euler = (0, 0, rz); o.scale = s; add(o, layer); return o
# loose, winding streets
seen = set()
for k in range(22000):
    y = math.exp(random.uniform(math.log(70), math.log(1150))); x = random.uniform(-.52, .52) * (y * 1.0 + 20)
    u = x + 9 * math.sin(y / 61) + 14 * noise.noise(Vector((x * .006, y * .006, 1)))
    w = y + 16 * noise.noise(Vector((x * .012, y * .004, 5))) + 7 * math.sin(x / 47)
    ci = round(u / 19); cj = round(w / 37)
    if (ci, cj) in seen or ci % 6 == 0: continue
    seen.add((ci, cj)); x += random.uniform(-2, 2); y += random.uniform(-3, 3)
    dens = noise.noise(Vector((x * .008, y * .006, 3)))
    layer = 'town_near' if y < 260 else 'town_far'
    if (dens < -.52 or random.random() < .02) and not (x < 0 and y < 330):
        for t in range(random.randint(1, 2)):
            s = random.uniform(.45, .75)
            inst(random.choice(FIRS), (x + random.uniform(-6, 6), y + random.uniform(-6, 6), G), random.uniform(0, 6.3), (s, s, s * random.uniform(.9, 1.35)), layer)
        continue
    kind = random.choices(range(8), weights=(22, 18, 14, 11, 9, 14, 6, 1))[0]
    s = random.uniform(.74, 1.22)
    a = random.choice((0, 0, 0, math.pi, math.pi, math.pi / 2, -math.pi / 2)) + random.uniform(-.2, .2) + .25 * math.sin(y / 90 + x / 70)
    inst(random.choice(HOUSES[kind]), (x, y, G), a, (s, s, s * random.uniform(.88, 1.18)), layer)

def hill(x, y):
    k = max(0, min(1, (y - 1700) / 2600))
    return k * max(0, 26 + 44 * noise.noise(Vector((x / 850, y / 1900, 8))) + 18 * noise.noise(Vector((x / 260, y / 700, 3))))
def corridor(x, y):
    cx = -31 - .227 * (y - 285); return abs(x - cx) / (16 + .055 * y)
AMBER = {}
if A.go:
    def amber_mat(n, c, e_, far=2600, amount=.6):
        return hazed(mat(n, c, .6, em=e_), far, amount, '#7A5A50')
    a_roof = hazed(mat('a_roof', '#FFB25A', .7), 2400, .8, '#8A6448'); b_ = bsdf(a_roof)
    b_.inputs['Emission Color'].default_value = srgb('#C96A12'); b_.inputs['Emission Strength'].default_value = .5
    a_wall = hazed(mat('a_wall', '#5A3018', .9), 2400, .8, '#8A6448')
    a_win = amber_mat('a_win', '#FF8A1E', 9.0)
    def amberize(me):
        if me.name not in AMBER:
            c = me.copy(); AMBER[me.name] = c
            for i, m_ in enumerate((a_wall, a_roof, a_win, a_win, a_win)):
                if me.name.startswith('house'): c.materials[i] = m_
        return AMBER[me.name]
    for n_ in ('town_near', 'town_far'):
        for o in coll(n_).objects:
            if o.data.name.startswith('house') and corridor(o.location.x, o.location.y) < 1: o.data = amberize(o.data)
# far homes: cold points in clusters and along roads, thinning into haze
CUR[0] = 'far'
random.seed(99)
pmats = [hazed(mat('pt%d' % i, '#C3D6F5', .5, em=e_), 11000, .66) for i, e_ in enumerate((.9, 2.2, 7.0))]
buckets = [([], []) for _ in pmats]
def pt(x, y, z, s, b):
    pv, pf = buckets[b]; i = len(pv)
    pv.extend([(x - s, y, z), (x, y, z + s * .8), (x + s, y, z), (x, y, z - s * .8)]); pf.append((i, i + 1, i + 2, i + 3))
def rq(): return math.exp(random.uniform(math.log(900), math.log(8000)))
towns = [(random.uniform(-1, 1), rq()) for _ in range(120)]
count = 0
def far_pt(x, q):
    global count
    if q < 900: return
    s = q * .00036 * random.choice((.55, .7, .9, 1.1, 1.5))
    pt(x, q, G + hill(x, q) + random.uniform(0, 3), s, random.choices((0, 1, 2), (62, 31, 7))[0]); count += 1
while count < 17000:
    r = random.random()
    if r < .16:
        q = rq(); far_pt(random.uniform(-.55, .55) * q, q)
    elif r < .175:           # a road
        q = rq(); x = random.uniform(-.55, .55) * q; dx = random.uniform(-.25, .25) * q; dq = random.uniform(-.2, .2) * q
        for i in range(26):
            far_pt(x + dx * i / 26, q + dq * i / 26)
    else:
        tx, ty = random.choice(towns); far_pt(tx * .55 * ty + random.gauss(0, .035) * ty, ty * (1 + random.gauss(0, .09)))
if A.go:
    apts = hazed(mat('apt', '#FF8A1E', .5, em=6.0), 11000, .55, '#8A6448')
    cold_, warm_ = [([], []) for _ in pmats], ([], [])
    for i, (pv, pf) in enumerate(buckets):
        for q in pf:
            x = pv[q[0]][0] + pv[q[0]][2] * 0; y = pv[q[0]][1]
            tgt = warm_ if corridor(x, y) < .8 else cold_[i]
            n_ = len(tgt[0]); tgt[0].extend([pv[j] for j in q]); tgt[1].append((n_, n_ + 1, n_ + 2, n_ + 3))
    buckets = cold_
    mesh('points_warm', warm_[0], warm_[1], apts, smooth=False)
for i, (pv, pf) in enumerate(buckets):
    mesh('points%d' % i, pv, pf, pmats[i], smooth=False)
gm = mat('ground', '#65769F', 1, bump=.4, bscale=.05)
hazed(gm, 1900, .97)
grid('ground', lambda u, v: ((-1 + 2 * u) * 9000, 30 + 9000 * v, G - .02 + hill((-1 + 2 * u) * 9000, 30 + 9000 * v)), 360, 220, gm, layer='ground')
if A.go:
    # warm light lying on the snow of the streets
    nt = gm.node_tree; b_ = bsdf(gm); geo = nt.nodes.new('ShaderNodeNewGeometry'); sx_ = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(geo.outputs['Position'], sx_.inputs[0])
    def math_(op, a, b=None):
        nd = nt.nodes.new('ShaderNodeMath'); nd.operation = op
        for i, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): nd.inputs[i].default_value = v
            else: nt.links.new(v, nd.inputs[i])
        return nd.outputs[0]
    cx_ = math_('ADD', math_('MULTIPLY', math_('SUBTRACT', sx_.outputs['Y'], 285), -.227), -31)
    d_ = math_('DIVIDE', math_('ABSOLUTE', math_('SUBTRACT', sx_.outputs['X'], cx_)), math_('ADD', math_('MULTIPLY', sx_.outputs['Y'], .055), 16))
    fall = math_('MAXIMUM', math_('SUBTRACT', 1.0, math_('MULTIPLY', d_, .65)), 0.0)
    b_.inputs['Emission Color'].default_value = srgb('#FF8A1E'); nt.links.new(math_('MULTIPLY', math_('POWER', fall, 2.0), .55), b_.inputs['Emission Strength'])

# ------------------------------------------------------------ light
CUR[0] = 'roof'
def light(n, k, loc, e, c, rot=None, aim=None, only=None, **kw):
    l = bpy.data.lights.new(n, k); l.energy = e; l.color = srgb(c)[:3]
    for a, b in kw.items(): setattr(l, a, b)
    o = bpy.data.objects.new(n, l); o.location = loc
    if rot: o.rotation_euler = rot
    if aim: o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    add(o, 'lights'); o.visible_camera = False
    if only:
        c_ = bpy.data.collections.new(n + '_link')
        for name in only:
            if name in COLL: c_.children.link(COLL[name])
        o.light_linking.receiver_collection = c_
    return o
light('moon', 'SUN', (0, 0, 9), 3.0, '#AFC3EA', rot=(math.radians(-58), math.radians(-34), 0), angle=.03)
light('window', 'AREA', (DX, DY - .2, z0 + .42), 45, '#FF9A3C', rot=(math.radians(90), 0, 0), size=.8)
light('spill', 'POINT', (1.45, -1.80, .16), 24, '#FF9A3C', shadow_soft_size=.15)
light('fill', 'AREA', (-6, -8, 5), 150, '#5E82C8', aim=(0, 0, .5), size=5)
light('key', 'AREA', (-3.2, -3.6, 3.4), 65, '#C9D6F2', aim=(-.3, 0, 1), size=1.2)
light('face', 'AREA', (-3.0, -3.0, 1.9), 62, '#DCE4F8', aim=(-.3, 0, 1.4), size=1.4, only=['sleigh'])
light('face2', 'AREA', (-1.7, -1.9, 1.75), 7, '#E6ECFA', aim=(-.55, -.1, 1.42), size=.5, only=['sleigh'])
light('rim', 'AREA', (-2.4, 1.7, 3.0), 105, '#A9C4FF', aim=(-.2, 0, 1.2), size=1.6, only=['sleigh'])
light('chimfill', 'AREA', (5.4, -3.5, 2.6), 28, '#6E8CCB', aim=(3.7, 0, .8), size=1.5, only=['fore'])
light('chimedge', 'AREA', (CX - 1.0, -.75, 1.05), 3, '#FF9A3C', aim=(CX - .35, -.1, .95), size=.25, only=['fore'])
if A.go:
    light('left', 'AREA', (-.3, -.35, .75), 62, '#FF8A1E', rot=(0, 0, 0), size=1.4, only=['roof'])
light('rim_r', 'AREA', (2.3, 1.2, 2.5), 34, '#8FAEF0', aim=(.4, 0, 1.2), size=1.8, only=['sleigh'])
light('warm_rim', 'AREA', (2.3, -1.2, .65), 24, '#FF8A1E', aim=(.1, -.3, .75), size=.5, only=['sleigh'])

# ------------------------------------------------------------ sky, camera, render
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; nt = wd.node_tree
bg = next(x for x in nt.nodes if x.type == 'BACKGROUND')
tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); r = nt.nodes.new('ShaderNodeValToRGB')
nt.links.new(tc.outputs['Generated'], sp.inputs[0])
cl = nt.nodes.new('ShaderNodeTexNoise'); cl.inputs['Scale'].default_value = 2.2; cl.inputs['Detail'].default_value = 7
cmap = nt.nodes.new('ShaderNodeMapping'); cmap.inputs['Scale'].default_value = (1, 1, 6); nt.links.new(tc.outputs['Generated'], cmap.inputs[0]); nt.links.new(cmap.outputs[0], cl.inputs['Vector'])
off = nt.nodes.new('ShaderNodeMapRange'); off.inputs[1].default_value = 0; off.inputs[2].default_value = 1; off.inputs[3].default_value = -.035; off.inputs[4].default_value = .035
nt.links.new(cl.outputs[0], off.inputs[0])
ad = nt.nodes.new('ShaderNodeMath'); nt.links.new(sp.outputs['Z'], ad.inputs[0]); nt.links.new(off.outputs[0], ad.inputs[1]); nt.links.new(ad.outputs[0], r.inputs[0])
nt.links.new(r.outputs[0], bg.inputs[0])
e = r.color_ramp.elements; e[0].position = 0; e[0].color = srgb('#46598A'); e[1].position = .34; e[1].color = srgb('#070A14')
for p, c in ((.035, '#34456D'), (.10, '#1A2542'), (.19, '#0E1529')):
    k = e.new(p); k.color = srgb(c)
bg.inputs[1].default_value = .9

cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); add(co, 'lights'); sc.camera = co
co.location = (0, -10.2, 2.05); co.rotation_euler = (math.radians(88.3), 0, 0)
cd.sensor_width = 36; cd.lens = 44 * 1920 / 2304
cd.dof.use_dof = True; cd.dof.focus_distance = 10.1; cd.dof.aperture_fstop = 2.8; cd.clip_end = 30000
sc.render.engine = 'CYCLES'; prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'; prefs.get_devices()
for d in prefs.devices: d.use = True
sc.cycles.device = 'GPU' if A.gpu else 'CPU'
sc.cycles.denoising_use_gpu = False
sc.cycles.samples = A.samples; sc.cycles.use_denoising = True; sc.cycles.seed = 25; sc.cycles.use_animated_seed = False
sc.render.resolution_x = 2304; sc.render.resolution_y = 1296; sc.render.resolution_percentage = A.percent
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
sc.cycles_curves.shape = 'RIBBONS'
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
sc.render.use_persistent_data = True

if A.blend:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(A.blend))
os.makedirs(A.out, exist_ok=True)
if A.crop:
    x0, y0, x1, y1 = [float(v) for v in A.crop.split(',')]   # in frame pixels, top-left origin
    sc.render.use_border = True; sc.render.use_crop_to_border = True
    sc.render.border_min_x = (x0 + 192) / 2304; sc.render.border_max_x = (x1 + 192) / 2304
    sc.render.border_min_y = 1 - (y1 + 108) / 1296; sc.render.border_max_y = 1 - (y0 + 108) / 1296

if A.climb:
    N_ = 30
    def pose(f):
        u = min(1.0, max(0.0, f / (N_ - 1)))
        p = u ** 2.2 / (u ** 2.2 + (1 - u) ** 3.6)
        z = 2.05 * math.exp(p * math.log(700 / 2.05))
        y = -10.2 + 480 * p ** 1.6
        x = -.227 * (y + 10.2) * min(1.0, p * 1.6)
        return (x, y, z), (math.radians(88.3 - 44 * p ** 1.3), 0, math.radians(12.8 * min(1.0, p * 2)))
    for f in range(-1, N_ + 1):
        co.location, co.rotation_euler = pose(f)
        co.keyframe_insert('location', frame=f); co.keyframe_insert('rotation_euler', frame=f)
    cd.lens = 44; cd.dof.use_dof = False
    sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
    sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = .9
    sc.render.film_transparent = False
    # from height a home is a point of light: dots on every roof and across the country round the town
    import numpy as np
    rr = np.random.default_rng(7)
    homes = [(o.location.x, o.location.y, o.location.z + 11) for n_ in ('town_near', 'town_far') for o in coll(n_).objects if o.data.name.startswith('house')]
    cen = np.c_[rr.uniform(-2600, 2600, 260), rr.uniform(-300, 4200, 260)]
    pick = rr.integers(0, 260, 26000)
    xy = cen[pick] + rr.normal(0, 1, (26000, 2)) * rr.uniform(25, 130, 260)[pick][:, None]
    xy = np.vstack([xy, np.c_[rr.uniform(-2600, 2600, 9000), rr.uniform(-300, 4200, 9000)]])
    xy = xy[~((np.abs(xy[:, 0]) < .5 * np.maximum(xy[:, 1], 0) + 120) & (xy[:, 1] < 850))]
    cloud = np.array([(x, y, G + hill(x, y) + 3) for x, y in xy])
    all_ = np.vstack([np.array(homes), cloud])
    warm = np.array([corridor(x, y) < .8 and y > 0 for x, y, _ in all_])
    octa = np.array([(1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], float)
    faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)]
    dots = []
    for name, sel, col, em_ in (('dcold', ~warm, '#C3D6F5', 9.0), ('dwarm', warm, '#FF8A1E', 11.0)):
        P_ = all_[sel]; size = rr.uniform(.6, 1.5, len(P_))[:, None, None]
        me = bpy.data.meshes.new(name)
        me.from_pydata([(0, 0, 0)] * (6 * len(P_)), [], [tuple(6 * i + v for v in f_) for i in range(len(P_)) for f_ in faces])
        me.materials.append(mat(name, col, .5, em=em_))
        o = bpy.data.objects.new(name, me); add(o, 'far'); dots.append((me, P_, size))
    gb = bsdf(gm); gcol = tuple(gb.inputs['Base Color'].default_value)
    glow = gb.inputs['Emission Strength'].links[0].from_node
    def grow(f):
        x, y, z = pose(f)[0]
        r = .0015 * max(0.0, z - 14) * min(1.0, max(0.0, z - 14) / 90)
        u = min(1.0, max(0.0, (z - 25) / 300)); u = u * u * (3 - 2 * u)
        gb.inputs['Base Color'].default_value = [c_ * (1 - .9 * u) for c_ in gcol[:3]] + [1]
        glow.inputs[1].default_value = .55 * (1 - .72 * u)
        for me, P_, size in dots:
            me.vertices.foreach_set('co', (P_[:, None, :] + octa[None] * size * r).astype('f4').ravel()); me.update()
    bpy.app.handlers.frame_change_post.append(lambda sc_, *a: grow(sc_.frame_current))
    sc.render.use_persistent_data = False
    a_, b__ = [int(v) for v in A.climb.split(':')]
    for f in range(a_, b__):
        sc.frame_set(f); grow(f); sc.cycles.seed = 7
        # fast in the middle, then the streaks draw in to points before the planet shows
        u_ = min(1.0, max(0.0, (f - 13) / 7.0)); sc.render.motion_blur_shutter = .9 - .87 * u_ * u_ * (3 - 2 * u_); sc.render.filepath = f'{A.out}/c_{f:04d}.png'
        bpy.ops.render.render(write_still=True)
        print(f'CLIMB {f}', flush=True)
    sys.exit(0)

objs = {n: list(c.objects) for n, c in COLL.items()}
import time
for layer in A.layers.split(',') if A.layers else []:
    t = time.time()
    for n, os_ in objs.items():
        if n == 'lights': continue
        for o in os_:
            o.visible_camera = (n == layer) or layer == 'all'
    sc.render.film_transparent = layer not in ('sky', 'all')
    # distant lights stay crisp points: no lens blur or denoiser on them
    cd.dof.aperture_fstop = {'far': 22, 'town_far': 9, 'town_near': 5.6}.get(layer, 2.8)
    sc.cycles.use_denoising = layer != 'far'
    for o in objs.get('ground', []): o.visible_camera = layer == 'ground'
    sc.cycles.use_adaptive_sampling = layer != 'far'
    sc.render.filepath = f'{A.out}/{layer}.png'
    bpy.ops.render.render(write_still=True)
    print(f'LAYER {layer} {time.time() - t:.1f}s', flush=True)
