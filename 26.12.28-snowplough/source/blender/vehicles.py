# The plough and the dryer, built from nothing and exported as GLB. blender -b --python vehicles.py
# Forward is +Y here, which is -Z (up the street) in the page. Metres, origin on the ground.
import bpy, bmesh, math, os
from mathutils import Vector
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'public', 'models')

def mat(name, col):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.diffuse_color = (*col, 1)
    return m

def add(name, verts, faces, m, smooth=True, bevel=0, sub=0):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = smooth
    me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if bevel:
        b = ob.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = 4; b.limit_method = 'ANGLE'
    if sub:
        s = ob.modifiers.new('sub', 'SUBSURF'); s.levels = s.render_levels = sub
    return ob

def lathe(name, profile, m, centre=(0, 0, 0), n=64, cap=True):
    # profile: (y along the axis, radius); axis runs forward
    verts, faces = [], []
    for y, r in profile:
        for i in range(n):
            a = 2 * math.pi * i / n
            verts.append((centre[0] + math.cos(a) * r, centre[1] + y, centre[2] + math.sin(a) * r))
    for k in range(len(profile) - 1):
        for i in range(n):
            a, b = k * n + i, k * n + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    return add(name, verts, faces, m)

def tube(name, points, radii, m, n=20, caps=True):
    verts, faces = [], []
    pts = [Vector(p) for p in points]
    side = Vector((1, 0, 0))
    for k, p in enumerate(pts):
        d = (pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]).normalized()
        u = side - d * side.dot(d)
        if u.length < 1e-3: u = Vector((0, 0, 1)) - d * d.z
        u.normalize(); v = d.cross(u)
        for i in range(n):
            a = 2 * math.pi * i / n
            verts.append(tuple(p + (u * math.cos(a) + v * math.sin(a)) * radii[k]))
    for k in range(len(pts) - 1):
        for i in range(n):
            a, b = k * n + i, k * n + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    if caps:
        faces.append(tuple(range(n))[::-1]); faces.append(tuple((len(pts) - 1) * n + i for i in range(n)))
    return add(name, verts, faces, m)

def torus(name, centre, R, r, m, axis='Y', n=64, k=16):
    verts, faces = [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        for j in range(k):
            b = 2 * math.pi * j / k
            x, z, y = (R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)
            p = (x, y, z) if axis == 'Y' else (x, z, y) if axis == 'Z' else (y, x, z)
            verts.append(tuple(Vector(p) + Vector(centre)))
    for i in range(n):
        for j in range(k):
            a, b, c, d = i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + (j + 1) % k, i * k + (j + 1) % k
            faces.append((a, b, c, d))
    return add(name, verts, faces, m)

def box(name, size, at, m, bevel=0.1, taper=1.0, smooth=True):
    x, y, z = (s / 2 for s in size)
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x * taper, -y * taper, z), (x * taper, -y * taper, z), (x * taper, y * taper, z), (-x * taper, y * taper, z)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return add(name, [tuple(Vector(p) + Vector(at)) for p in v], f, m, smooth, bevel)

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def export(name):
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', export_apply=True,
                              export_yup=True, export_materials='EXPORT', export_texcoords=False, export_normals=True)

# ---------------- the dryer: 31 m long, 18 m across, a classic salon hair dryer. Origin on the body's axis,
# so the page can stand it on its handle or lay it on its side. Its outline is the joke: keep it simple.
clear()
red, chrome, black, coil, dark = mat('red', (0.75, 0.03, 0.01)), mat('chrome', (0.8, 0.8, 0.85)), mat('black', (0.01, 0.01, 0.012)), mat('coil', (0.12, 0.05, 0.03)), mat('dark', (0.03, 0.01, 0.01))
body = [(-13.0, 7.4), (-12.0, 8.5), (-9.5, 9.0), (-3, 9.0), (1, 8.5), (3.5, 7.3), (5.5, 6.0), (8, 5.3), (11.5, 5.0), (14.6, 5.3)]
lathe('shell', body, red)
lathe('throat', [(14.6, 4.9), (11, 4.6), (7, 4.7), (6.9, 0.05)], dark)  # inside of the nozzle
torus('ring', (0, 14.7, 0), 5.25, 0.75, chrome)
torus('band', (0, 8.2, 0), 5.32, 0.3, chrome)
for i, R in enumerate((4.3, 3.25, 2.2, 1.15)):
    torus('coil%d' % i, (0, 13.6, 0), R, 0.36, coil)
for a in range(3):
    c, s = math.cos(a * math.pi / 3 + math.pi / 2), math.sin(a * math.pi / 3 + math.pi / 2)
    tube('spoke%d' % a, [(c * 5.1, 14.55, s * 5.1), (-c * 5.1, 14.55, -s * 5.1)], [0.2, 0.2], chrome, 12)
lathe('nose', [(14.25, 0.75), (14.7, 0.7), (15.0, 0.45), (15.12, 0.05)], chrome, (0, 0, 0), 32)
# the fat grille at the back: a domed cage that shows in profile
dome = [(-13.0, 7.9), (-15.0, 7.3), (-16.6, 5.8), (-17.7, 3.4), (-18.1, 0.05)]
lathe('back', dome, dark)
for i, (y, R, r) in enumerate(((-13.0, 8.0, 0.75), (-15.3, 7.45, 0.36), (-16.9, 5.75, 0.34), (-17.85, 3.3, 0.32))):
    torus('grille%d' % i, (0, y, 0), R, r, chrome)
for a in range(8):
    c, s = math.cos(a * math.pi / 4 + 0.2), math.sin(a * math.pi / 4 + 0.2)
    tube('rib%d' % a, [(c * (R + 0.2), y, s * (R + 0.2)) for y, R in dome[:-1]] + [(0, -18.3, 0)], [0.28] * 5, chrome, 8)
lathe('hub', [(-19.0, 0.05), (-18.85, 0.9), (-18.4, 1.3), (-17.9, 1.2)], red, (0, 0, 0), 32)
# the black handle: thick, angled back, well clear of the body
tube('collar', [(0, -2.6, -7.9), (0, -3.2, -10.2)], [4.0, 3.6], chrome, 32)
grip = [(0, -2.4, -7.0), (0, -3.6, -11.5), (0, -5.2, -17), (0, -6.6, -22), (0, -7.2, -24), (0, -7.4, -24.8)]
tube('grip', grip, [3.3, 3.1, 2.75, 2.75, 2.95, 2.3], black, 32)
box('switch', (1.6, 1.1, 3.0), (0, -1.7, -14.0), chrome, 0.35)
tube('relief', [(0, -7.4, -24.7), (0, -8.0, -26.2), (0, -8.6, -27)], [1.0, 0.7, 0.45], black, 16)
export('dryer')

# ---------------- the plough: 5 m, egg-yolk yellow, chunky, round cab, orange beacon
clear()
yellow, black, glass, chrome, beacon = mat('yellow', (1.0, 0.54, 0.01)), mat('black', (0.015, 0.014, 0.018)), mat('glass', (0.04, 0.09, 0.18)), mat('chrome', (0.75, 0.75, 0.8)), mat('beacon', (1.0, 0.23, 0.01))
for s in (-1, 1):
    box('track%d' % s, (0.62, 3.5, 0.85), (s * 1.02, -0.35, 0.46), black, 0.4)
    for i, y in enumerate((-1.55, -0.35, 0.85)):
        tube('wheel%d_%d' % (s, i), [(s * 1.30, y, 0.45), (s * 1.40, y, 0.45)], [0.3, 0.27], chrome, 24)
box('chassis', (1.9, 3.5, 0.6), (0, -0.3, 0.95), yellow, 0.2)
box('hood', (1.7, 1.35, 0.7), (0, 0.72, 1.5), yellow, 0.32, 0.86)
lathe('lamp_l', [(0, 0.17), (0.08, 0.16), (0.12, 0.05)], beacon, (-0.5, 1.37, 1.55), 20)
lathe('lamp_r', [(0, 0.17), (0.08, 0.16), (0.12, 0.05)], beacon, (0.5, 1.37, 1.55), 20)
# the round cab: a drum of glass under a domed yellow roof
def drum(name, rings, m, at, n=40):
    verts, faces = [], []
    for z, r in rings:
        for i in range(n):
            a = 2 * math.pi * i / n
            verts.append((at[0] + math.cos(a) * r, at[1] + math.sin(a) * r, at[2] + z))
    for k in range(len(rings) - 1):
        for i in range(n):
            a, b = k * n + i, k * n + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    faces.append(tuple((len(rings) - 1) * n + i for i in range(n)))
    return add(name, verts, faces, m)
C = (0, -0.75, 1.2)
drum('cab_base', [(0, 0.98), (0.35, 1.0)], yellow, C)
drum('cab_glass', [(0.35, 0.93), (1.05, 0.86), (1.25, 0.8)], glass, C)
drum('cab_roof', [(1.22, 0.96), (1.34, 0.99), (1.5, 0.84), (1.62, 0.5), (1.66, 0.12)], yellow, C)
for a in (0.55, 2.59, 3.9, 5.5):
    tube('post%d' % int(a * 10), [(C[0] + math.cos(a) * 0.95, C[1] + math.sin(a) * 0.95, C[2] + 0.3), (C[0] + math.cos(a) * 0.82, C[1] + math.sin(a) * 0.82, C[2] + 1.3)], [0.08, 0.08], yellow, 10)
drum('beacon_base', [(1.62, 0.26), (1.74, 0.24)], black, C, 20)
drum('beacon_top', [(1.72, 0.2), (1.98, 0.18), (2.08, 0.1)], beacon, C, 20)
tube('pipe', [(0.72, -0.05, 1.5), (0.78, -0.05, 2.5), (0.78, -0.2, 2.75)], [0.12, 0.11, 0.11], black, 12)
# the blade: a curved wall of yellow with a dark cutting edge
verts, faces, NX, NZ = [], [], 24, 8
for j in range(NZ + 1):
    t = j / NZ
    for i in range(NX + 1):
        x = -1.75 + 3.5 * i / NX
        y = 2.15 - 0.42 * (abs(x) / 1.75) ** 2 - 0.34 * math.sin(math.pi * t) + 0.16 * t * t
        verts.append((x, y, 0.12 + 1.15 * t))
for j in range(NZ):
    for i in range(NX):
        a = j * (NX + 1) + i
        faces.append((a, a + 1, a + NX + 2, a + NX + 1))
ob = add('blade', verts, faces, yellow)
s = ob.modifiers.new('solid', 'SOLIDIFY'); s.thickness = 0.16; s.offset = 0
tube('edge', [(-1.75 + 3.5 * i / 16, 2.15 - 0.42 * (abs(-1.75 + 3.5 * i / 16) / 1.75) ** 2, 0.14) for i in range(17)], [0.09] * 17, black, 10)
for s in (-1, 1):
    tube('arm%d' % s, [(s * 0.8, 1.1, 0.9), (s * 0.9, 1.75, 0.6)], [0.13, 0.13], black, 10)
tube('hitch', [(0, -2.0, 0.95), (0, -2.55, 0.9)], [0.14, 0.14], black, 10)
export('plough')
