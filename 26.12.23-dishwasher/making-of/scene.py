# The set: rack, lower arm, steel tub, light and camera built once; plates and hit marks from an export.
# Headless:  blender -b -P scene.py -- jobs.json      (jobs: [{"load": export, "out": png, "w":, "h":}])
# In a live Blender: exec this file, then show('out/winner.json')
import bpy, bmesh, json, math, sys, time, os
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else SCENE_DIR)
from hits import masks

HERE = os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else SCENE_DIR
# the shared camera: high, turned 45 degrees left (same height), lens fitted by fit.py; TOP = air line in view units
AZ = math.radians(-45); LENS = 52; TOP = 0.30
EXPORTS = os.environ.get('EXPORTS') or os.path.join(HERE, 'out')   # the one setting: where the loads come from
MACHINE = json.load(open(os.path.join(EXPORTS, 'machine.json')))

def srgb(h):
    c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple([x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1.0])

def material(name, color, rough, metal=0.0, coat=0.0, bump=0.0, bump_scale=400, rough_noise=0.0, stretch=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = srgb(color); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat
    if bump or rough_noise:
        tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
        nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
        if stretch: mp.inputs['Scale'].default_value = stretch
        no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = bump_scale; no.inputs['Detail'].default_value = 4
        nt.links.new(mp.outputs['Vector'], no.inputs['Vector'])
        if bump:
            bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = 0.0015
            nt.links.new(no.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
        if rough_noise:
            mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = rough - rough_noise; mr.inputs['To Max'].default_value = rough + rough_noise
            mr.inputs['From Min'].default_value = 0.35; mr.inputs['From Max'].default_value = 0.65
            nt.links.new(no.outputs['Fac'], mr.inputs['Value']); nt.links.new(mr.outputs['Result'], b.inputs['Roughness'])
    return m

def add(obj): bpy.context.scene.collection.objects.link(obj); return obj

def mesh(name, verts, faces, mats, mat_index=None, uvs=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    for m in mats: me.materials.append(m)
    if mat_index:
        for p, i in zip(me.polygons, mat_index): p.material_index = i
    if uvs:
        lay = me.uv_layers.new()
        for p in me.polygons:
            for li in p.loop_indices: lay.data[li].uv = uvs[me.loops[li].vertex_index]
    for p in me.polygons: p.use_smooth = smooth
    return add(bpy.data.objects.new(name, me))

def tube(name, a, b, r, mat):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 4; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(1)
    sp.points[0].co = (*a, 1); sp.points[1].co = (*b, 1)
    cu.materials.append(mat)
    return add(bpy.data.objects.new(name, cu))

def box(name, lo, hi, mat, bevel=0.0):
    x0, y0, z0 = lo; x1, y1, z1 = hi
    v = [(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0),(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)]
    f = [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    o = mesh(name, v, f, [mat], smooth=False)
    if bevel:
        md = o.modifiers.new('bevel', 'BEVEL'); md.width = bevel; md.segments = 4
    return o

def arm(mat, dark):
    # outline measured along the part photo: (x, centre offset, half width) in mm
    prof = [(-230,-4,9),(-211,-11,11),(-168,-15,15),(-120,-16,19),(-75,-15,22),(-38,-6,26),(0,0,30),(30,3,26),(60,7,23),(90,9,21),(139,11,17),(190,8,13),(230,-3,9)]
    top = MACHINE['armZ']; v = []; f = []
    n = len(prof)
    for x, y, w in prof:
        v += [(x/1000, (y-w)/1000, top-0.016), (x/1000, (y+w)/1000, top-0.016), (x/1000, (y+w*0.8)/1000, top), (x/1000, (y-w*0.8)/1000, top)]
    for i in range(n-1):
        a = i*4
        for k in range(4): f.append((a+k, a+4+k, a+4+(k+1)%4, a+(k+1)%4))
    f += [(0,1,2,3), ((n-1)*4+3, (n-1)*4+2, (n-1)*4+1, (n-1)*4)]
    body = mesh('arm', v, f, [mat], smooth=False)
    md = body.modifiers.new('bevel', 'BEVEL'); md.width = 0.003; md.segments = 3
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.034, depth=0.022, location=(0,0,top-0.006))
    hub = bpy.context.object; hub.data.materials.append(mat)
    md = hub.modifiers.new('bevel', 'BEVEL'); md.width = 0.004; md.segments = 3
    for z in MACHINE['nozzles']:
        if z.get('down'): continue
        bpy.ops.mesh.primitive_torus_add(major_radius=0.0045, minor_radius=0.0016, location=(z['x']/1000, z['y']/1000, top+0.0012))
        o = bpy.context.object; o.data.materials.append(mat); o.parent = body
        bpy.ops.mesh.primitive_circle_add(vertices=16, radius=0.0036, fill_type='NGON', location=(z['x']/1000, z['y']/1000, top+0.0009))
        o = bpy.context.object; o.data.materials.append(dark); o.parent = body
    hub.parent = body
    return body

def build():
    sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.images, bpy.data.lights, bpy.data.cameras):
        for d in list(coll): coll.remove(d)
    wire = material('wire', '3A4248', 0.32, metal=0.2, coat=0.3)
    steel = material('steel', 'B9BFC3', 0.55, metal=1.0, bump=0.06, bump_scale=60, rough_noise=0.07, stretch=(1, 1, 14))
    floor = material('floorsteel', '878D92', 0.52, metal=1.0, bump=0.05, bump_scale=260, rough_noise=0.03)
    plastic = material('arm', 'B9BDBF', 0.42, bump=0.03, bump_scale=900)
    dark = material('hole', '15181A', 0.6)
    for i, w in enumerate(MACHINE['wires']):
        tube(f'wire{i}', w['a'], w['b'], w['r'], wire)
        if w['kind'] == 'tine':
            bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=6, radius=w['r']*1.25, location=w['b'])
            bpy.context.object.data.materials.append(wire)
    arm(plastic, dark)
    box('floor', (-1.6, -1.4, -0.11), (0.34, 0.32, -0.095), floor)
    box('back', (-1.6, 0.30, -0.11), (0.34, 0.34, 0.60), steel, 0.01)
    box('right', (0.318, -1.4, -0.11), (0.36, 0.34, 0.60), steel, 0.02)
    for z in (0.20, 0.215):
        tube('runner', (0.312, -1.4, z), (0.312, 0.30, z), 0.005, steel)
    w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs['Color'].default_value = srgb('B9C2C8'); bg.inputs['Strength'].default_value = 0.85
    def area(name, loc, energy, size, color, aim=(0,0,0.05)):
        l = bpy.data.lights.new(name, 'AREA'); l.energy = energy; l.size = size; l.color = color
        o = add(bpy.data.objects.new(name, l)); o.location = loc
        o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    area('key', (-0.85, -0.35, 0.85), 22, 0.28, (1.0, 0.92, 0.82))
    area('fill', (0.9, -0.8, 0.35), 3.0, 0.9, (0.75, 0.85, 1.0))
    area('top', (0.05, -0.1, 1.1), 4.5, 0.8, (1.0, 0.98, 0.96))
    area('rim', (0.25, 0.22, 0.55), 2.0, 0.2, (0.9, 0.95, 1.0))
    cam = bpy.data.cameras.new('cam'); cam.lens = LENS; cam.sensor_fit = 'HORIZONTAL'
    co = add(bpy.data.objects.new('cam', cam)); sc.camera = co
    target = Vector((0, -0.005, 0.055)); el = math.radians(50); dist = 1.20
    co.location = target + Vector((math.sin(AZ) * math.cos(el), -math.cos(AZ) * math.cos(el), math.sin(el))) * dist
    co.rotation_euler = (target - co.location).to_track_quat('-Z', 'Y').to_euler()
    cam.dof.use_dof = True; cam.dof.focus_distance = dist; cam.dof.aperture_fstop = 2.8
    sc.render.engine = 'BLENDER_EEVEE'
    sc.eevee.taa_render_samples = 64
    sc.eevee.use_raytracing = True
    sc.eevee.use_shadows = True
    sc.view_settings.view_transform = 'Khronos PBR Neutral'
    sc.view_settings.exposure = -0.25
    sc.render.film_transparent = False

def face_material(name, mask):
    img = bpy.data.images.new(name, mask.shape[1], mask.shape[0], alpha=True, float_buffer=False)
    img.colorspace_settings.name = 'Non-Color'
    px = np.ones((*mask.shape, 4), np.float32); px[..., :3] = mask[..., None]
    img.pixels.foreach_set(px.ravel()); img.pack()
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    for n in list(nt.nodes):
        if n != out: nt.nodes.remove(n)
    tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = img; tx.extension = 'EXTEND'
    tc = nt.nodes.new('ShaderNodeTexCoord')
    def noise(scale, detail=3):
        n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
        nt.links.new(tc.outputs['Object'], n.inputs['Vector']); return n
    grain, blot = noise(520), noise(38, 5)
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    el = ramp.color_ramp.elements; el[0].position = 0.34; el[0].color = srgb('B0200C'); el[1].position = 0.68; el[1].color = srgb('DA3A1C')
    el2 = ramp.color_ramp.elements.new(0.5); el2.color = srgb('C42A14')
    nt.links.new(blot.outputs['Fac'], ramp.inputs['Fac'])
    sauce = nt.nodes.new('ShaderNodeBsdfPrincipled'); sauce.inputs['Roughness'].default_value = 0.38
    nt.links.new(ramp.outputs['Color'], sauce.inputs['Base Color'])
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.45; bp.inputs['Distance'].default_value = 0.0015
    nt.links.new(grain.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], sauce.inputs['Normal'])
    china = nt.nodes.new('ShaderNodeBsdfPrincipled'); china.inputs['Base Color'].default_value = srgb('F6F1E6')
    china.inputs['Roughness'].default_value = 0.2; china.inputs['Coat Weight'].default_value = 0.4
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(tx.outputs['Color'], mix.inputs['Fac']); nt.links.new(sauce.outputs['BSDF'], mix.inputs[1]); nt.links.new(china.outputs['BSDF'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    return m

def plates(load, ms=None):
    for o in [o for o in bpy.data.objects if o.name.startswith('plate')]: bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images):
        for d in [d for d in coll if d.name.startswith('plate')]: coll.remove(d)
    back = bpy.data.materials.get('glaze') or material('glaze', '302F2F', 0.82, bump=0.05, bump_scale=600)
    rim = bpy.data.materials.get('rimchina') or material('rimchina', 'F6F1E6', 0.18, coat=0.5)
    ms = masks(load) if ms is None else ms
    SEG = 128
    for m, p in enumerate(load['plates']):
        R = p['R']; c, u, v, n = (Vector(p[k]) for k in 'cuvn')
        # (radius fraction, height along the face normal in mm): flat dirty face, rounded lip, dark back
        prof = [(0.0, 1.2), (0.62, 1.2), (0.72, 1.7), (0.93, 2.9), (0.975, 3.0), (0.995, 2.2), (1.0, 0.0), (0.985, -2.4), (0.72, -3.0), (0.55, -2.2), (0.0, -2.2)]
        kind = [0, 0, 0, 0, 1, 1, 1, 2, 2, 2]     # face, lip, back
        verts, uvs, faces, mi = [], [], [], []
        for f, h in prof:
            for s in range(SEG):
                a = s / SEG * 2 * math.pi; x, y = math.cos(a) * f, math.sin(a) * f
                verts.append(tuple(c + (u * x + v * y) * R + n * (h / 1000)))
                uvs.append(((x + 1) / 2, (y + 1) / 2))
        for r in range(len(prof) - 1):
            for s in range(SEG):
                a, b = r * SEG + s, r * SEG + (s + 1) % SEG
                faces.append((a, a + SEG, b + SEG, b)); mi.append({0: 0, 1: 1, 2: 2}[kind[r]])
        o = mesh(f'plate{m}', verts, faces, [face_material(f'plate_face{m}', ms[m]), rim, back], mi, uvs)
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    return ms

def frame(w, h):
    """same camera for every frame shape; only the window moves so the air above the plates stays"""
    width = 36 / LENS                       # view width at unit distance
    bpy.context.scene.camera.data.shift_y = (TOP - width * h / w / 2) / width

def show(path):
    load = json.load(open(os.path.join(HERE, path)))
    if 'wire0' not in bpy.data.objects: build()
    return load, plates(load)

if __name__ == '__main__' and '--' in sys.argv and sys.argv[-1].endswith('.json'):
    jobs = json.load(open(sys.argv[sys.argv.index('--') + 1]))
    build()
    for j in jobs:
        t = time.time()
        load, ms = show(j['load'])
        np.save(j['out'] + '.masks.npy', np.array(ms, np.float32))
        sc = bpy.context.scene
        sc.render.resolution_x, sc.render.resolution_y = j['w'], j['h']
        sc.render.filepath = j['out']
        sc.view_settings.exposure = j.get('exposure', -0.25)
        frame(j['w'], j['h']); sc.camera.data.dof.aperture_fstop = j.get('fstop', 2.8)
        bpy.ops.render.render(write_still=True)
        print('RENDERED', j['out'], f"{time.time() - t:.2f}s", flush=True)
