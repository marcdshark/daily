"""The set: one Blender scene, fed a positions file and a clip frame number.

In the open window:  exec(open(set.py).read()); build(); show(90)
Headless:            blender -b --python set.py -- --frames 0,90,366 --out DIR [--scale 50] [--samples 32] [--engine CYCLES]
Units are decimetres. The simulation's x,y,z (metres) sit at x,-z,y, at 90 % size and 0.2 to the right.
"""
import bpy, math, sys, os, time
import numpy as np
from mathutils import Vector, Quaternion, Matrix

ROOT = os.path.dirname(os.path.abspath(__file__)) + '/'   # this folder
FPS = 60
W, T = 1.5, .06                       # half box, wall thickness
SC, DX = .9, .2                       # box and lights: size and shift
BOXC = Vector((DX, 0, 0))
COLS = ['#FF1408', '#FF8A00', '#00B030', '#0A3CFF', '#FF1470']
FREEZE_PUSH = 1.085                   # 4.5 % on the tumble, then 4 % on the freeze
WIRE = '#0F3B22'                        # one green, all video; the pull changes only the light
WIRE_SUN = float(os.environ.get('WIRE_SUN', 22))
ROOM_SCALE = float(os.environ.get('ROOM', 1))
BOX_SUN = .14                           # of it, on the wire alone while boxed: enough to read as the same green
WIRE_TINT = tuple(float(v) for v in os.environ.get('WIRE_TINT', '1,.5,.72').split(','))
SLEEVE = bool(int(os.environ.get('SLEEVE', 0)))
SLEEVE_R = .040
NUDGE = float(os.environ.get('NUDGE', 1.2))

# ---------------------------------------------------------------- the run
PULL = None


def load_pull(path=ROOT + 'pull.bin'):
    global PULL
    a = np.fromfile(path, '<f4').reshape(-1, 1001, 3).astype(np.float64)
    PULL = np.empty_like(a)
    PULL[..., 0] = a[..., 0] * 10 * SC + DX
    PULL[..., 1] = -a[..., 2] * 10 * SC
    PULL[..., 2] = a[..., 1] * 10 * SC


def load_seed(path=ROOT + 'seed1.bin'):
    """The hero run, in the box's own frame, in the set's units."""
    a = np.fromfile(path, '<f4').reshape(-1, 1001, 3).astype(np.float64)
    Q = np.empty_like(a)
    Q[..., 0] = a[..., 0] * 10 * SC + DX
    Q[..., 1] = -a[..., 2] * 10 * SC
    Q[..., 2] = a[..., 1] * 10 * SC
    return Q


SEED = None


def positions(f):
    f = min(max(f, 0), len(PULL) - 1)
    i = int(f); u = f - i
    return PULL[i] if u == 0 or i == len(PULL) - 1 else PULL[i] * (1 - u) + PULL[i + 1] * u


# ---------------------------------------------------------------- materials
def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x < .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1,)


def _new(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    return m, nt, b


def flat(name, col, rough=.7):
    m, nt, b = _new(name)
    b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = rough
    return m


def _tex(nt, path, vec, data=False):
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path, check_existing=True)
    if data: t.image.colorspace_settings.name = 'Non-Color'
    t.projection = 'BOX'; t.projection_blend = .15
    nt.links.new(vec, t.inputs['Vector'])
    return t


def scanned(name, col, rough_path, normal_path, color_path=None, scale=.25, strength=1.0, mean=None, keep=.75):
    """A scan, tinted to `col`: the scan's own light and dark stay, its hue gives way."""
    m, nt, b = _new(name)
    co = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (scale,) * 3
    nt.links.new(co.outputs['Object'], mp.inputs['Vector'])
    vec = mp.outputs[0]
    if color_path:
        c = _tex(nt, color_path, vec)
        px = np.empty(len(c.image.pixels), np.float32); c.image.pixels.foreach_get(px)
        px = px.reshape(-1, 4)[::97, :3]
        avg = np.where(px < .04045, px / 12.92, ((px + .055) / 1.055) ** 2.4).mean(0)
        # the scan's light and dark, in the target colour; a third of its own hue stays, so tears still read
        lum = nt.nodes.new('ShaderNodeRGBToBW'); nt.links.new(c.outputs['Color'], lum.inputs[0])
        mul = nt.nodes.new('ShaderNodeVectorMath'); mul.operation = 'SCALE'
        nt.links.new(lum.outputs[0], mul.inputs['Scale'])
        al = .2126 * avg[0] + .7152 * avg[1] + .0722 * avg[2]
        mul.inputs[0].default_value = tuple(lin(col)[i] / al for i in range(3))
        nt.links.new(mul.outputs[0], b.inputs['Base Color'])
    else:
        nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = .35; nz.inputs['Detail'].default_value = 6
        nt.links.new(co.outputs['Object'], nz.inputs['Vector'])
        r = nt.nodes.new('ShaderNodeValToRGB')
        r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .72
        r.color_ramp.elements[0].color = tuple(v * keep for v in lin(col)[:3]) + (1,)
        r.color_ramp.elements[1].color = lin(col)
        nt.links.new(nz.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs['Base Color'])
    ro = _tex(nt, rough_path, vec, True); nt.links.new(ro.outputs['Color'], b.inputs['Roughness'])
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = strength; bump.inputs['Distance'].default_value = .04
    nt.links.new(ro.outputs['Color'], bump.inputs['Height']); nt.links.new(bump.outputs[0], b.inputs['Normal'])
    return m


def cardboard(name, col, scale=.25):
    d = ROOT + 'assets/Cardboard004/Cardboard004_2K-JPG_'
    return scanned(name, col, d + 'Roughness.jpg', d + 'NormalGL.jpg', d + 'Color.jpg', scale=scale, strength=.5)


CAM_GLOW = dict(lo=[.7, .45, .4, 1.3, .55], hi=[1.3, .8, .75, 2.2, 1.1])   # rim -> hot centre, as the camera sees it
ROOM_GLOW = [5.5, 19, 15, 19, 4]                                             # what the room gets: amber leads


def bulb_mat(i, col):
    """A lamp: glowing coloured glass, white-hot towards the middle. Two strengths per colour: one the camera sees,
    held back so the hue survives, and a much higher one that lights the room."""
    m, nt, b = _new('bulb%d' % i)
    nt.nodes.remove(b)
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    lp = nt.nodes.new('ShaderNodeLightPath'); lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = .5
    hot = nt.nodes.new('ShaderNodeMapRange'); hot.inputs['From Min'].default_value = .02; hot.inputs['From Max'].default_value = .45
    hot.inputs['To Min'].default_value = 1; hot.inputs['To Max'].default_value = 0; hot.interpolation_type = 'SMOOTHSTEP'
    nt.links.new(lw.outputs['Facing'], hot.inputs['Value'])
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    c = lin(col); mix.inputs[6].default_value = c
    mix.inputs[7].default_value = tuple(min(1, .9 * v + .04) for v in c[:3]) + (1,)
    nt.links.new(hot.outputs[0], mix.inputs[0])
    cam = nt.nodes.new('ShaderNodeMapRange')
    cam.inputs['To Min'].default_value = CAM_GLOW['lo'][i]; cam.inputs['To Max'].default_value = CAM_GLOW['hi'][i]
    nt.links.new(hot.outputs[0], cam.inputs['Value'])
    st = nt.nodes.new('ShaderNodeMix'); st.data_type = 'FLOAT'
    st.inputs[2].default_value = ROOM_GLOW[i] * ROOM_SCALE
    nt.links.new(lp.outputs['Is Camera Ray'], st.inputs[0]); nt.links.new(cam.outputs[0], st.inputs[3])
    col_mix = nt.nodes.new('ShaderNodeMix'); col_mix.data_type = 'RGBA'          # the room gets the pure colour
    col_mix.inputs[6].default_value = c
    nt.links.new(lp.outputs['Is Camera Ray'], col_mix.inputs[0]); nt.links.new(mix.outputs[2], col_mix.inputs[7])
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(col_mix.outputs[2], em.inputs['Color']); nt.links.new(st.outputs[0], em.inputs['Strength'])
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')                              # glass: the filament shows through
    tr.inputs['Color'].default_value = tuple(.45 * (.3 + .7 * v) for v in c[:3]) + (1,)
    add = nt.nodes.new('ShaderNodeAddShader')
    nt.links.new(tr.outputs[0], add.inputs[0]); nt.links.new(em.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs['Surface'])
    return m


def filament_mat(i, col):
    """The white-hot wire seen in the glass."""
    m, nt, b = _new('filament%d' % i)
    nt.nodes.remove(b)
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = tuple(.75 + .25 * v for v in lin(col)[:3]) + (1,)
    em.inputs['Strength'].default_value = 40
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    return m



def wire_mat():
    """Dark green wire, until the pull: then it is the subject. Lighter, bright where it faces the camera and near
    black at both edges, so a strand on top cuts a dark gap into the one below. 'beat' goes 0 to 1."""
    m, nt, b = _new('wire')
    beat = nt.nodes.new('ShaderNodeValue'); beat.name = 'beat'
    # how far round from the middle of the strand, as seen from the camera: the view, flattened across the wire's
    # own direction, against the surface normal. A strand running into depth keeps its bright middle too.
    geo = nt.nodes.new('ShaderNodeNewGeometry'); tg = nt.nodes.new('ShaderNodeAttribute'); tg.attribute_name = 'tang'

    def vec(op, x, y=None):
        n = nt.nodes.new('ShaderNodeVectorMath'); n.operation = op
        nt.links.new(x, n.inputs[0])
        if y is not None: nt.links.new(y, n.inputs['Scale'] if op == 'SCALE' else n.inputs[1])
        return n.outputs['Value'] if op in ('DOT_PRODUCT', 'LENGTH') else n.outputs['Vector']
    T_ = vec('NORMALIZE', tg.outputs['Vector'])
    across = vec('SUBTRACT', geo.outputs['Incoming'], vec('SCALE', T_, vec('DOT_PRODUCT', geo.outputs['Incoming'], T_)))
    mid = vec('DOT_PRODUCT', geo.outputs['Normal'], vec('NORMALIZE', across))
    edge = nt.nodes.new('ShaderNodeMapRange'); edge.interpolation_type = 'SMOOTHSTEP'
    edge.inputs['From Min'].default_value = .44; edge.inputs['From Max'].default_value = .70
    edge.inputs['To Min'].default_value = 0; edge.inputs['To Max'].default_value = 1
    nt.links.new(mid, edge.inputs['Value'])
    shade = nt.nodes.new('ShaderNodeMix'); shade.data_type = 'FLOAT'            # 1 until the pull, then the edge
    shade.inputs[2].default_value = 1
    nt.links.new(beat.outputs[0], shade.inputs[0]); nt.links.new(edge.outputs[0], shade.inputs[3])
    col = nt.nodes.new('ShaderNodeVectorMath'); col.operation = 'SCALE'
    col.inputs[0].default_value = lin(WIRE)[:3]; nt.links.new(shade.outputs[0], col.inputs['Scale'])
    nt.links.new(col.outputs[0], b.inputs['Base Color'])
    b.inputs['Specular IOR Level'].default_value = .22; b.inputs['Roughness'].default_value = .5    # soft plastic highlight
    b.inputs['Specular Tint'].default_value = (.45, 1., .65, 1.)                                   # green, under a pink light
    return m


def sleeve_mat():
    """A thin black tube round the wire, seen from inside only: an outline made of real geometry."""
    m = bpy.data.materials.new('sleeve'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); beat = nt.nodes.new('ShaderNodeValue'); beat.name = 'beat'
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'
    nt.links.new(geo.outputs['Backfacing'], mul.inputs[0]); nt.links.new(beat.outputs[0], mul.inputs[1])
    tr = nt.nodes.new('ShaderNodeBsdfTransparent'); black = nt.nodes.new('ShaderNodeEmission')
    black.inputs['Color'].default_value = (0, 0, 0, 1)
    mx = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(mul.outputs[0], mx.inputs[0])
    nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(black.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs[0])
    return m


# ---------------------------------------------------------------- geometry
def link(o, parent=None):
    bpy.context.scene.collection.objects.link(o)
    if parent: o.parent = parent
    return o


def mesh(name, verts, faces, m, parent=None, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    if smooth:
        for p in me.polygons: p.use_smooth = True
    me.materials.append(m)
    return link(bpy.data.objects.new(name, me), parent)


def slab(name, size, loc, m, bev=.015, parent=None):
    x, y, z = (s / 2 for s in size)
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    o = mesh(name, v, f, m, parent); o.location = loc
    if bev:
        d = o.modifiers.new('b', 'BEVEL'); d.width = bev; d.segments = 2
    return o


NS = 16
FINE = 4                                # drawn points per 1 cm step of the run
ANG = np.arange(NS) * 2 * np.pi / NS


def smooth_line(P):
    """Catmull-Rom through every point of the run: the same line, without corners when the camera is close."""
    A = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    p0, p1, p2, p3 = (A[i:len(P) - 1 + i] for i in range(4))
    u = (np.arange(FINE) / FINE)[None, :, None]
    p0, p1, p2, p3 = (p[:, None, :] for p in (p0, p1, p2, p3))
    Q = .5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3)
    return np.vstack([Q.reshape(-1, 3), P[-1:]])


def tube(P, r=.025):
    """Ring vertices round a polyline, frames carried along it so the tube never twists or flips."""
    P = smooth_line(P)
    t = np.empty_like(P); t[1:-1] = P[2:] - P[:-2]; t[0] = P[1] - P[0]; t[-1] = P[-1] - P[-2]
    t /= np.linalg.norm(t, axis=1)[:, None] + 1e-12
    n = np.empty_like(P)
    a = np.array((0., 1., 0.)) if abs(t[0, 1]) < .9 else np.array((1., 0., 0.))
    cur = a - t[0] * a.dot(t[0]); cur /= np.linalg.norm(cur)
    for i in range(len(P)):
        cur = cur - t[i] * cur.dot(t[i]); cur /= math.sqrt(cur.dot(cur)) + 1e-12; n[i] = cur
    b = np.cross(t, n)
    return (P[:, None, :] + r * (n[:, None, :] * np.cos(ANG)[None, :, None] + b[:, None, :] * np.sin(ANG)[None, :, None])).reshape(-1, 3), t, n, b


def lathe(name, profile, m, seg=20):
    v, f = [], []
    for r, z in profile:
        v += [(r * math.cos(k * 2 * math.pi / seg), r * math.sin(k * 2 * math.pi / seg), z) for k in range(seg)]
    for i in range(len(profile) - 1):
        for k in range(seg):
            a = i * seg + k; b = i * seg + (k + 1) % seg
            f.append((a, b, b + seg, a + seg))
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update()
    for p in me.polygons: p.use_smooth = True
    me.materials.append(m)
    return me


def zigzag(name, m):
    """A lamp filament: two thin leads and a small coil between them."""
    coil = [(-.008 + .002 * i, .002 + .0022 * (-1) ** i) for i in range(9)]
    pts = [(x, 0, .040 + z) for x, z in [(-.011, -.012), (-.0095, .001)] + coil + [(.0095, .001), (.011, -.012)]]
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .0015; cu.bevel_resolution = 1
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts): p.co = (*q, 1)
    cu.materials.append(m)
    return cu


# ---------------------------------------------------------------- the set
S = {}


def build(engine='CYCLES', samples=32):
    if PULL is None: load_pull()
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for col in (bpy.data.meshes, bpy.data.materials, bpy.data.curves, bpy.data.lights, bpy.data.cameras):
        for x in list(col): col.remove(x)
    sc = bpy.context.scene

    # the box
    piv = link(bpy.data.objects.new('box', None)); piv.location = BOXC; piv.scale = (SC,) * 3; S['box'] = piv
    card = cardboard('card', '#B98550')
    slab('back', (3 + 2 * T, T, 3 + 2 * T), (0, W + T / 2, 0), card, parent=piv)
    for x in (-1, 1):
        slab('side', (T, 3, 3 + 2 * T), (x * (W + T / 2), 0, 0), card, parent=piv)
        slab('topbottom', (3, 3, T), (0, 0, x * (W + T / 2)), card, parent=piv)
    rim = cardboard('rimcard', '#B98550', scale=.6)
    E = W + T
    for x in (-1, 1):
        slab('rim_v', (.08, .025, 2 * E), (x * (E - .04), -W - .0125, 0), rim, .006, piv)
        slab('rim_h', (2 * E - .16, .025, .08), (0, -W - .0125, x * (E - .04)), rim, .006, piv)
    ink = flat('ink', '#3A2414', .9)
    for x in (-.62, .62):
        v = [(-.11, .55), (.11, .55), (.11, 1.0), (.3, 1.0), (0, 1.36), (-.3, 1.0), (-.11, 1.0)]
        mesh('arrow', [(x + p, W - .012, q) for p, q in v], [list(range(7))], ink, piv)
    tape = flat('tape', '#8A6A3C', .28)
    slab('tape_top', (.45, 3.02, .008), (0, -.0, W + T + .005), tape, 0, piv)
    slab('tape_l', (.008, 3.02, .45), (-W - T - .005, 0, .1), tape, 0, piv)

    # the wire
    wire = wire_mat()
    V, *_ = tube(PULL[0])
    M = 1000 * FINE
    faces = [(i * NS + k, i * NS + (k + 1) % NS, (i + 1) * NS + (k + 1) % NS, (i + 1) * NS + k) for i in range(M) for k in range(NS)]
    faces += [tuple(range(NS))[::-1], tuple(range(M * NS, (M + 1) * NS))]
    S['wire'] = mesh('wire', V.tolist(), faces, wire, smooth=True)
    S['wire'].data.attributes.new('tang', 'FLOAT_VECTOR', 'POINT')
    wave = S['wire'].modifiers.new('still', 'WAVE'); wave.height = 0   # does nothing, but marks the mesh as one that
                                                                      # moves, so the renderer blurs its motion
    S['sleeve'] = None
    if SLEEVE:
        o = mesh('sleeve', tube(PULL[0], SLEEVE_R)[0].tolist(), faces, sleeve_mat(), smooth=True)
        o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False
        S['sleeve'] = o

    # 100 bulbs, the data's own 6 mm radius (not the box's 90 %): a full 12 mm of glowing glass round the wire, and a
    # thin dark green collar where the wire goes in and out. Local x runs along the wire.
    sock = flat('socket', '#0F3B22', .5)
    sb = next(n for n in sock.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    sb.inputs['Specular IOR Level'].default_value = .15; sb.inputs['Specular Tint'].default_value = (.45, 1., .65, 1.)
    bulbs = []
    A, C = .049, .0595                      # half length along the wire, radius across it
    ball = [(C * math.sin(math.pi * k / 24), -A * math.cos(math.pi * k / 24)) for k in range(25)]
    ball[0] = (.0005, -A); ball[-1] = (.0005, A)
    glass = [lathe('glass%d' % i, ball, bulb_mat(i, c), 32) for i, c in enumerate(COLS)]
    for g in glass: g.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))
    hot = [zigzag('filament%d' % i, filament_mat(i, c)) for i, c in enumerate(COLS)]
    ring = [(.0245, .0405), (.0305, .0415), (.0315, .046), (.0305, .0505), (.0245, .0515)]
    collar = lathe('collar', ring, sock, 32)
    other = lathe('collar2', [(r, -z) for r, z in ring][::-1], sock, 32)
    for c in (collar, other): c.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))
    for k in range(100):
        o = link(bpy.data.objects.new('bulb', glass[k % 5])); o.rotation_mode = 'QUATERNION'
        link(bpy.data.objects.new('neck', collar), o)
        link(bpy.data.objects.new('neck2', other), o)
        for q in range(1):                              # one small filament, off to one side of the wire
            h = link(bpy.data.objects.new('filament', hot[k % 5]), o)
            h.rotation_euler = (.9, 0, 0)
        bulbs.append(o)
    S['bulbs'] = bulbs

    # the wall
    wd = ROOT + 'assets/wall/'
    wall = scanned('wall', '#1F5A4C', wd + 'rough.jpg', wd + 'nor_gl.jpg', scale=.09, strength=.8, keep=.72)
    slab('wall', (90, .2, 60), (0, 3.4, 0), wall, 0)

    # letters, cut from cardboard, each with its own warm lamp
    font = bpy.data.fonts.load(ROOT + 'fonts/Anton-Regular.ttf', check_existing=True)
    lc = cardboard('letters', '#E9C58E', scale=.3)

    def text(s, size, loc, ext, m=lc):
        cu = bpy.data.curves.new(s, 'FONT'); cu.body = s; cu.font = font; cu.size = size; cu.extrude = ext
        cu.bevel_depth = .012; cu.bevel_resolution = 1; cu.materials.append(m)
        o = link(bpy.data.objects.new(s, cu)); o.location = loc; o.rotation_euler = (math.pi / 2, 0, 0)
        return o
    X = 3.0
    text('NO', 4.05, (X - .12, 2.95, .38), .16)
    S['knot'] = text('KNOT', 4.05, (X - .12, 2.95, -3.22), .16)
    # the timer: one object for every digit a slot can show, so nothing shifts as it counts
    def centred(ch, x):
        o = text(ch, .98, (x, 2.95, .38), .08); o.data.align_x = 'CENTER'; return o
    probe = centred('0', 0); bpy.context.view_layer.update(); wd0 = probe.dimensions.x + .045
    bpy.data.objects.remove(probe)
    x0 = X + 3.08
    S['secs'] = [centred(str(i), x0 + wd0 / 2) for i in range(7)]
    centred('.', x0 + wd0 + .09)
    S['tenths'] = [centred(str(i), x0 + wd0 + .18 + wd0 / 2) for i in range(10)]
    centred('s', x0 + 2 * wd0 + .18 + .30)
    timer_set(60)

    def area(name, loc, at, energy, color, size):
        l = bpy.data.lights.new(name, 'AREA'); l.energy = energy; l.size = size; l.color = color
        o = link(bpy.data.objects.new(name, l)); o.location = loc
        o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        return o

    def spot(x, z, e):
        l = bpy.data.lights.new('spot', 'SPOT'); l.energy = e * .42; l.color = (1, .80, .55)
        l.spot_size = math.radians(50); l.spot_blend = .7; l.shadow_soft_size = .12
        o = link(bpy.data.objects.new('spot', l)); o.location = (x + 3.2, -1.6, z + 3.6)
        o.rotation_euler = (Vector((x, 3.2, z)) - o.location).to_track_quat('-Z', 'Y').to_euler()
        return o
    S['knot_lamp'] = spot(X + 3.0, -1.7, 1900)       # KNOT
    S['timer_lamp'] = spot(X + 5.2, 1.2, 700)
    S['no_lamp'] = spot(X + 3.0, 1.9, 1900)           # NO's own: an old bulb, driven by the data
    S['no_lamp'].data.energy = 0                      # (off all through the pull)
    area('moon', (-7, -5, 7), (0, 0, 0), 260, (.55, .7, 1), 3)

    end = positions(min(HANG, len(PULL) - 1))           # the open loops, hanging under KNOT
    S['end'] = end
    k = knot_centre(end)
    # cool rim: behind and above the string, so the wire gets an edge against the wall
    S['rim'] = area('rim_hi', (k.x - 1.0, 1.4, k.z + 2.2), (k.x, k.y, k.z), 0, (.55, .78, 1), 2.5)
    S['rim2'] = area('rim_lo', (k.x + 2.5, 1.2, k.z - 2.2), (k.x, k.y, k.z), 0, (.55, .78, 1), 1.5)

    # the wire's own soft light, from the camera's side; light-linked, so wall and letters never see it
    sun = bpy.data.lights.new('wire_light', 'SUN'); sun.color = WIRE_TINT; sun.angle = math.radians(40); sun.energy = 0
    so = link(bpy.data.objects.new('wire_light', sun))
    so.rotation_euler = Vector((.18, 1, -.3)).to_track_quat('-Z', 'Y').to_euler()
    lit = bpy.data.collections.new('lit_by_wire_light')
    lit.objects.link(S['wire'])
    for k in S['bulbs']:                                        # the sockets are moulded in the wire's own plastic
        lit.objects.link(k)
        for c in k.children:
            if c.name.startswith('neck'): lit.objects.link(c)
    so.light_linking.receiver_collection = lit
    S['wire_light'] = so
    rest = bpy.data.collections.new('all_but_the_wire')        # the blue rim lamps greyed the green as they came up
    for o in bpy.context.scene.collection.objects:
        if o.name not in lit.objects and o.type in ('MESH', 'FONT', 'CURVE'): rest.objects.link(o)
    for l in (S['rim'], S['rim2']): l.light_linking.receiver_collection = rest
    for o in [S['box']] + list(S['box'].children):   # the rim lamps blew the box's lid white as it fell
        if o.name in rest.objects: rest.objects.unlink(o)

    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (.10, .16, .3, 1); bg.inputs[1].default_value = .05

    cd = bpy.data.cameras.new('cam'); cam = link(bpy.data.objects.new('cam', cd)); sc.camera = cam
    cd.lens = 50; cd.sensor_width = 36; cam.rotation_mode = 'QUATERNION'
    cd.dof.use_dof = True; cd.dof.aperture_fstop = 1.2
    S['cam'] = cam
    solve_hang()
    solve_push()

    r = sc.render
    r.resolution_x, r.resolution_y = 1920, 1080; r.fps = FPS
    sc.frame_start, sc.frame_end = 0, len(PULL) - 1
    set_engine(engine, samples)
    sc.view_settings.view_transform = 'AgX'
    try: sc.view_settings.look = 'AgX - Medium High Contrast'
    except TypeError as e: print(e)
    sc.view_settings.exposure = .3
    r.image_settings.file_format = 'PNG'
    bpy.app.handlers.frame_change_post.clear()
    bpy.app.handlers.frame_change_post.append(_on_frame)
    show(0)


def set_engine(engine, samples):
    sc = bpy.context.scene; r = sc.render
    r.engine = engine
    if engine == 'CYCLES':
        c = sc.cycles; c.samples = samples; c.use_denoising = True; c.max_bounces = 5
        c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.transparent_max_bounces = 48
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
        for d in p.devices: d.use = True
        c.device = 'GPU'
    else:
        sc.eevee.taa_render_samples = samples
        sc.eevee.use_raytracing = True
    r.use_persistent_data = True


# ---------------------------------------------------------------- camera
def knot_centre(P):
    """Middle of the wire that still touches itself far along the string."""
    Q = P[::2]
    d = np.sqrt(((Q[:, None] - Q[None]) ** 2).sum(-1))
    i = np.arange(len(Q)); hit = ((d < .14) & (np.abs(i[:, None] - i[None]) > 3)).any(1)
    idx = np.where(hit)[0]
    K = Q[idx.min():idx.max() + 1]
    S['klo'], S['khi'] = idx.min() * 2, idx.max() * 2
    return Vector(((K.min(0) + K.max(0)) / 2).tolist())


def solve_camera():
    """Freeze camera as the look frames it, pushed in; end camera level, framed on the knot under KNOT."""
    sk_pos = Vector((2.35 - .6, -13.2, 1.3)); sk_tgt = Vector((2.35, 0, -.02))
    S['q0'] = (sk_tgt - sk_pos).to_track_quat('-Z', 'Y')
    S['p0'] = BOXC + (sk_pos - BOXC) / FREEZE_PUSH
    end = S['end']; k = knot_centre(end)
    seg = end[max(S['klo'] - 40, 0):S['khi'] + 40]
    line = (seg[0, 2] + seg[-1, 2]) / 2
    zmin, zmax = seg[:, 2].min(), seg[:, 2].max()
    bpy.context.view_layer.update()
    bb = [S['knot'].matrix_world @ Vector(c) for c in S['knot'].bound_box]
    kx0, kx1 = min(v.x for v in bb), max(v.x for v in bb)
    kz0, kz1 = min(v.z for v in bb), max(v.z for v in bb)
    yk = min(v.y for v in bb)
    f = 50 / 36 * 1920
    D = float(os.environ.get('CAM_D', 11.0))
    D2 = yk - (k.y - D)
    # rows on screen: KNOT's foot, then a gap, then the knot's top; the knot's foot stays in frame
    gap = float(os.environ.get('GAP', 55))
    top_row = float(os.environ.get('TOP', 70))
    # v(z) = 540 - f (z - cz) / depth + s ; two equations: KNOT's top at top_row, knot's top `gap` px under KNOT's foot
    kfoot = top_row + f * (kz1 - kz0) / D2
    ktop = kfoot + gap
    # f (kz1 - cz)/D2 = 540 + s - top_row ; f (zmax - cz)/D = 540 + s - ktop
    cz = (kz1 / D2 - zmax / D - (ktop - top_row) / f) / (1 / D2 - 1 / D)
    s = f * (kz1 - cz) / D2 - 540 + top_row
    # sideways: knot and KNOT either side of the middle by the same amount
    kmid = (kx0 + kx1) / 2
    cx = (k.x / D + kmid / D2) / (1 / D + 1 / D2)
    cx -= NUDGE                                              # parallax brings the knot under KNOT's middle
    S['shift_x'] = f * ((k.x - cx) / D + (kmid - cx) / D2) / 2 / 1920
    S['p1'] = Vector((cx, k.y - D, cz))
    S['q1'] = Vector((0, 1, 0)).to_track_quat('-Z', 'Y')
    S['shift_y'] = s / 1920
    S['D'] = D; S['k'] = k
    S['layout'] = dict(knot_top_row=ktop, knot_bottom_row=540 - f * (zmin - cz) / D + s, KNOT_rows=(top_row, kfoot),
                       knot_px=f * (seg[40:-40, 0].max() - seg[40:-40, 0].min()) / D, cam=tuple(S['p1']), shift_y=s / 1920,
                       KNOT_cols=(960 + f * (kx0 - cx) / D2 - S['shift_x'] * 1920, 960 + f * (kx1 - cx) / D2 - S['shift_x'] * 1920),
                       knot_col=960 + f * (k.x - cx) / D - S['shift_x'] * 1920)


def smooth(x):
    x = min(max(x, 0.), 1.); return x * x * (3 - 2 * x)


def move_ease(u):
    """Quick away, brakes hard."""
    u = min(max(u, 0.), 1.)
    a = smooth(u / .3)
    n = 400
    t = (np.arange(n) + .5) / n
    v = np.clip(t / .3, 0, 1) ** 2 * (3 - 2 * np.clip(t / .3, 0, 1)) * (1 - t) ** 2.2
    c = np.concatenate([[0], np.cumsum(v)]); c /= c[-1]
    return float(np.interp(u, np.arange(n + 1) / n, c))


def camera_at(t):
    f_ = t * FPS
    cam = S['cam']; cd = cam.data
    m = move_ease((t - 1.0) / 1.35)                            # the one move, as the loops gather: quick, brakes hard
    p0, p1 = S['p0'], S['p1']
    creep = 1 - (1 - min(max((t - 1.5) / (PUSH0 - 1.5), 0), 1)) ** 2   # then creeps in, at rest when the push starts
    back = Vector((0, -.8, 0))                                 # arrives this far out, creeps the rest
    p = p0.lerp(p1 + back * (1 - creep), m)
    cam.location = p
    cam.rotation_quaternion = S['q0'].slerp(S['q1'], m)
    cd.shift_y = S['shift_y'] * m
    cd.shift_x = S['shift_x'] * m
    boxd = (BOXC - S['p0']).length
    cd.dof.focus_distance = boxd * (1 - m) + (S['D'] + .8 * (1 - creep)) * m
    u = push_at(t)
    cd.dof.aperture_fstop = 5.6                                # the letters stay sharp from the moment NO goes out
    if u > 0:
        # One move from the hang's camera to the end camera. The distance to the knot closes by a constant ratio and
        # the knot's place on screen travels from where the hang saw it to the middle; each on the same ease, with its
        # own bias, chosen (try5/search.py) so the three crossings stay in frame and KNOT leaves before the catch.
        k2, D2, h2 = S['k2'], S['D2'], S['h2']
        p1 = S['p1']; D1 = k2.y - p1.y
        f = 50 / 36 * 1920
        col1 = 960 + f * (k2.x - p1.x) / D1 - S['shift_x'] * 1920
        row1 = 540 - f * (k2.z - p1.z) / D1 + S['shift_y'] * 1920
        D = D1 * (D2 / D1) ** (u ** BIAS['dist'])
        cx = p1.x + (k2.x - p1.x) * u ** BIAS['x']
        cz = p1.z + (k2.z + h2 - p1.z) * u ** BIAS['z']
        col = col1 + (960 - col1) * u ** BIAS['col']
        row = row1 + (540 - row1) * u ** BIAS['row']
        cam.location = (cx, k2.y - D, cz)
        cd.shift_x = (960 + f * (k2.x - cx) / D - col) / 1920
        cd.shift_y = (row - 540 + f * (k2.z - cz) / D) / 1920
        cd.dof.focus_distance = S['D'] * (1 - u) + D * u
    for l, (at, rot), off in zip((S['rim'], S['rim2']), S['rim_from'], ((-1.0, 3.0, 2.2), (2.5, 2.8, -2.2))):
        l.location = at.lerp(S['k2'] + Vector(off), u)
        l.rotation_euler = rot.slerp((-Vector(off)).to_track_quat('-Z', 'Y'), u).to_euler()


# ---------------------------------------------------------------- the push-in
HANG = 312                              # the last clip frame before the ends move again
PUSH0, PUSH1 = 5.3, 6.83               # seconds: one move from the hang's camera to the end camera
BIAS = dict(dist=1.77, x=.71, z=2.74, col=1.34, row=.45)
WIDTH = 1.4                             # dm across the frame at the knot, at the end


def loop_box(P):
    """The wire from the first crossing to the last: what the camera keeps in frame."""
    knot_centre(P)
    K = P[S['klo']:S['khi'] + 1]
    return K.min(0), K.max(0)


def solve_hang():
    """The camera for the hang: the open loop under KNOT, both whole."""
    sk_pos = Vector((2.35 - .6, -13.2, 1.3)); sk_tgt = Vector((2.35, 0, -.02))
    S['q0'] = (sk_tgt - sk_pos).to_track_quat('-Z', 'Y')
    S['p0'] = BOXC + (sk_pos - BOXC) / FREEZE_PUSH
    S['q1'] = Vector((0, 1, 0)).to_track_quat('-Z', 'Y')
    lo, hi = loop_box(S['end']); k = Vector(((lo + hi) / 2).tolist())
    o = S['knot']; bpy.context.view_layer.update()
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    kmid = (min(v.x for v in bb) + max(v.x for v in bb)) / 2
    top, yk = max(v.z for v in bb), min(v.y for v in bb)
    f = 50 / 36 * 1920; D = 12.
    D2 = yk - (k.y - D)
    cx = (450 / f - kmid / D2 + k.x / D) / (1 / D - 1 / D2)          # the loop 450 px left of KNOT's middle
    sx = 960 + f * (k.x - cx) / D - 735
    cz = (top / D2 - lo[2] / D - (985 - 60) / f) / (1 / D2 - 1 / D)     # KNOT's top at row 60, the loop's foot clear of the edge
    sy = f * (top - cz) / D2 - 540 + 60
    S['p1'] = Vector((cx, k.y - D, cz)); S['shift_x'] = sx / 1920; S['shift_y'] = sy / 1920; S['D'] = D; S['k'] = k
    S['layout'] = dict(cam=tuple(S['p1']), loop=(lo.tolist(), hi.tolist()), shift=(sx, sy))


def solve_push():
    """The end camera: level, `WIDTH` across at the knot, raised just far enough that all of KNOT is above the frame."""
    end = positions(len(PULL) - 1)[448:463]
    k = Vector(((end.min(0) + end.max(0)) / 2).tolist())
    o = S['knot']; ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    V = np.array([ev.matrix_world @ v.co for v in ev.to_mesh().vertices])
    f = 50 / 36 * 1920; D = WIDTH * 50 / 36
    h = 0.
    while (540 - f * (V[:, 2] - (k.z + h)) / (V[:, 1] - (k.y - D)) - f * h / D).max() > -14: h += .005
    S['k2'], S['D2'], S['h2'], S['knot_verts'] = k, D, h, V
    S['rim_from'] = [(l.location.copy(), l.rotation_euler.to_quaternion()) for l in (S['rim'], S['rim2'])]


def push_at(t):
    x = min(max((t - PUSH0) / (PUSH1 - PUSH0), 0.), 1.)
    return x * x * x * (x * (6 * x - 15) + 10)            # from standstill, to standstill


def close_on(centre, width, lamp=.07):
    """Frame `width` dm across at the knot, level, square on. Everything else as at the end of the pull."""
    bpy.app.handlers.frame_change_post.clear()
    cam = S['cam']; cd = cam.data
    D = width * cd.lens / cd.sensor_width
    cam.location = Vector(centre) + Vector((0, -D, 0)); cam.rotation_quaternion = S['q1']
    cd.shift_x = cd.shift_y = 0
    cd.dof.focus_distance = D; cd.dof.aperture_fstop = 5.6
    k = Vector(centre)
    for l, off in ((S['rim'], (-1.0, 3.0, 2.2)), (S['rim2'], (2.5, 2.8, -2.2))):
        l.location = k + Vector(off); l.rotation_euler = (-Vector(off)).to_track_quat('-Z', 'Y').to_euler()
    S['knot_lamp'].data.energy = 1900 * .42 * lamp
    for o in bpy.context.scene.objects:                 # the other lamp on the letters eases down with it
        if o.type == 'LIGHT' and o.data.type == 'SPOT' and o != S['knot_lamp']:
            o.data.energy = 700 * .42 * lamp


# ---------------------------------------------------------------- one frame
def pose(P, place=None, R=None):
    """The wire and its bulbs along P (box frame). `place` and `R` carry the finished shapes round with the box."""
    V, tg, n, b = tube(P)
    if place is not None:
        V, P = place(V), place(P); tg, n, b = tg @ R.T, n @ R.T, b @ R.T
    me = S['wire'].data
    me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    me.attributes['tang'].data.foreach_set('vector', np.repeat(tg, NS, 0).astype(np.float32).ravel()); me.update()
    for k, o in enumerate(S['bulbs']):
        i = 5 + 10 * k
        a = k * 2.4 + 5.6                                   # phase picked so the last frame sees its bulbs side-on
        d = n[i * FINE] * math.cos(a) + b[i * FINE] * math.sin(a)            # bulb's own axis, across the wire
        z = Vector(d.tolist()); x = Vector(tg[i * FINE].tolist()); x = (x - z * x.dot(z)).normalized()
        o.location = P[i].tolist()
        o.rotation_quaternion = Matrix((x, z.cross(x), z)).transposed().to_quaternion()


def show(f):
    """Pose everything at clip frame f (may be fractional, for motion blur)."""
    t = f / FPS
    P = positions(f)
    pose(P)
    # the box falls out of frame in 0.4 s
    drop = 10.5 * (min(t, .5) / .42) ** 2
    S['box'].location = BOXC + Vector((0, 0, -drop))
    for o in [S['box']] + list(S['box'].children):
        o.hide_render = o.hide_viewport = t >= .45
    r = smooth((t - .05) / .5)
    # the wire becomes the subject as the box leaves; KNOT's lamp eases down 1.5 stops over the last two seconds
    beat = smooth((t - .1) / .8)
    for o in (S['wire'], S['sleeve']):
        if o: o.data.materials[0].node_tree.nodes['beat'].outputs[0].default_value = beat
    S['wire_light'].data.energy = WIRE_SUN * (BOX_SUN + (1 - BOX_SUN) * beat)
    u = push_at(t)
    lamp = (1 - .65 * smooth((t - 4.0) / 1.2)) * (.07 / .35) ** u     # down as the loops settle, then out with KNOT
    S['knot_lamp'].data.energy = 1900 * .42 * lamp
    S['timer_lamp'].data.energy = 700 * .42 * (.07) ** u
    if S['sleeve']:
        S['sleeve'].data.vertices.foreach_set('co', tube(P, SLEEVE_R)[0].astype(np.float32).ravel()); S['sleeve'].data.update()
    S['rim'].data.energy = 260 * r
    S['rim2'].data.energy = 130 * r
    camera_at(t)


def timer_set(tenths):
    for i, o in enumerate(S['secs']): o.hide_render = o.hide_viewport = i != tenths // 10
    for i, o in enumerate(S['tenths']): o.hide_render = o.hide_viewport = i != tenths % 10


# ---------------------------------------------------------------- the video: the box, then the pull
FIRST, FREEZE, PULL_AT = 6, 375, 489    # data frame of the first picture and of the freeze; video frame the pull starts
OFF = {184, 186, 187, 188, 190, 238, 245} | set(range(361, 1200))     # NO's lamp in the data (source/lamp_frames.txt)
LEVEL = [1.0]                           # NO's bulb: it dims and warms up, 22 % of the way each frame
for d in range(FIRST + 1, FIRST + PULL_AT + 200):
    LEVEL.append(LEVEL[-1] + ((0.0 if d in OFF else 1.0) - LEVEL[-1]) * .22)
NV = None


def turn(d):
    """How far the box has turned at data frame d, anticlockwise on screen: 2 pi min(t / .5, 1), integrated."""
    t = d / FPS
    return 2 * math.pi * (t * t if t < .5 else t - .25)


def box_push(t):
    """4.5 % over the tumble, then 4 % more on the freeze, coming to rest where the pull starts."""
    a, b, rate = 6.15, 8.15, .045 / 6.15
    if t <= a: return 1 + rate * t
    u = min((t - a) / (b - a), 1.); h = b - a
    return 1.045 + rate * h * (u ** 3 - 2 * u ** 2 + u) + (.04) * (3 * u ** 2 - 2 * u ** 3)


def show_video(v):
    """Pose everything at video frame v (may be fractional, for motion blur)."""
    d = min(FIRST + v, FREEZE)
    i = max(0, min(int(FIRST + v) - FIRST, len(LEVEL) - 2)); w = min(max(v - i, 0.), 1.)
    level = LEVEL[i] * (1 - w) + LEVEL[i + 1] * w
    timer_set(min(int(min(FIRST + v, 361) + 1e-6) // 6, 60))
    if v >= PULL_AT:
        S['box'].rotation_euler = (0, 0, 0)
        show(v - PULL_AT)
        S['no_lamp'].data.energy = 1900 * .42 * level * (S['knot_lamp'].data.energy / (1900 * .42))
        return
    al = turn(d); ca, sa = math.cos(al), math.sin(al)
    j = min(int(d), FREEZE - 1); u = d - j
    P = SEED[j] * (1 - u) + SEED[j + 1] * u
    R = np.array(((ca, 0, -sa), (0, 1, 0), (sa, 0, ca)))           # about the line of sight
    c = np.array(BOXC)
    pose(P, lambda X: (X - c) @ R.T + c, R)
    S['box'].location = BOXC; S['box'].rotation_euler = (0, -al, 0)
    for o in [S['box']] + list(S['box'].children): o.hide_render = o.hide_viewport = False
    for o in (S['wire'], S['sleeve']):
        if o: o.data.materials[0].node_tree.nodes['beat'].outputs[0].default_value = 0
    S['wire_light'].data.energy = WIRE_SUN * BOX_SUN
    S['knot_lamp'].data.energy = 1900 * .42
    S['timer_lamp'].data.energy = 700 * .42
    S['no_lamp'].data.energy = 1900 * .42 * level
    S['rim'].data.energy = S['rim2'].data.energy = 0
    cam = S['cam']; cd = cam.data
    sk = BOXC + (S['p0'] - BOXC) * FREEZE_PUSH                    # the first frame's camera
    cam.location = BOXC + (sk - BOXC) / box_push(v / FPS)
    cam.rotation_quaternion = S['q0']
    cd.shift_x = cd.shift_y = 0
    cd.dof.focus_distance = (BOXC - cam.location).length
    sharp = smooth((FIRST + v - 361) / 6)                         # the letters come sharp in 6 frames as NO goes out
    cd.dof.aperture_fstop = .6 * (5.6 / .6) ** sharp


def _on_frame(scene, *a):
    f = scene.frame_current + scene.frame_subframe
    (show_video if S.get('video') else show)(f)


def render(frames, out, scale=100, blur=True):
    sc = bpy.context.scene; r = sc.render
    r.resolution_percentage = scale
    os.makedirs(out, exist_ok=True)
    for f in frames:
        path = os.path.join(out, 'f%04d.png' % f)
        t0 = time.time()
        # 180 degrees on the tumble, 90 on the pull. The first picture is the still people see before it plays: no blur,
        # and the shutter opens over the first 10 frames. The motion itself is the same.
        shut = .25 if (not S.get('video') or f >= PULL_AT) else .5 * min(f / 10, 1)
        r.use_motion_blur = blur and shut > 0; r.motion_blur_shutter = shut
        sc.frame_set(f); r.filepath = path
        bpy.ops.render.render(write_still=True)
        from bpy_extras.object_utils import world_to_camera_view as w2c
        P = positions(f - PULL_AT if S.get('video') else f); cam = sc.camera.location      # (box frames: unused)
        px = np.array([[v.x * 1920, (1 - v.y) * 1080, v.z] for v in (w2c(sc, sc.camera, Vector(q.tolist())) for q in P)])
        np.save(os.path.join(out, 'f%04d.npy' % f), px)
        print('FRAME %d %.2f s' % (f, time.time() - t0), flush=True)


if __name__ == '__main__' and '--' in sys.argv:
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('--frames', default='0'); ap.add_argument('--out', required=True)
    ap.add_argument('--scale', type=int, default=100); ap.add_argument('--samples', type=int, default=32)
    ap.add_argument('--engine', default='CYCLES'); ap.add_argument('--pull', default=ROOT + 'pull.bin')
    ap.add_argument('--no-blur', action='store_true')
    ap.add_argument('--video', action='store_true', help='frames are video frames: the box, then the pull')
    a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:])
    load_pull(a.pull)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build(a.engine, a.samples)
    if a.video:
        SEED = load_seed(); S['video'] = True
        bpy.context.scene.frame_end = PULL_AT + len(PULL) - 1
    print('LAYOUT', S['layout'])
    if ':' in a.frames:
        lo, hi = (int(x) for x in a.frames.split(':')); fr = range(lo, hi)
    else:
        fr = [int(x) for x in a.frames.split(',')]
    render(fr, a.out, a.scale, not a.no_blur)
