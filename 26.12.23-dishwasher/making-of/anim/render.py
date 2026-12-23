# The few renders everything is composited from. Skips what already exists, so it can be stopped and resumed.
#   EXPORTS=... blender -b --factory-startup -P anim/render.py -- <passes dir> <scale>
# per load: red (all sauce), white (all porcelain), wet (glossy porcelain), uv (which spot of which plate each pixel is)
import bpy, os, sys, json, math, time
import numpy as np
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); RUN = os.path.dirname(HERE); sys.path[:0] = [HERE, RUN]
import plan
os.environ['EXPORTS'] = plan.EXPORTS
S = {'__name__': 'set', '__file__': os.path.join(RUN, 'scene.py')}
exec(open(os.path.join(RUN, 'scene.py')).read(), S)

OUT, SCALE = sys.argv[sys.argv.index('--') + 1], float(sys.argv[-1])
os.makedirs(OUT, exist_ok=True)
BIG, SMALL = int(round(1080 * SCALE)), int(round(720 * SCALE))
S['build']()
sc = bpy.context.scene
cam = sc.camera
cam.data.dof.aperture_fstop = 8
FAKE = [np.zeros((4, 4), np.float32)] * 12
arm_objects = lambda: [o for o in bpy.data.objects if o.name == 'arm' or (o.parent and o.parent.name == 'arm')]
def arm_visible(v):
    for o in arm_objects(): o.hide_render = not v

def aim(c):
    cam.location = Vector(c['pos'].tolist())
    cam.rotation_euler = (math.pi / 2 - c['el'], 0, c['az'])
    cam.data.shift_y = c['shift']

def render(path, W, samples=48):
    sc.render.resolution_x = sc.render.resolution_y = W
    sc.eevee.taa_render_samples = samples
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)

def face_state(white, rough):
    for m in bpy.data.materials:
        if m.name.startswith('plate_face'):
            nt = m.node_tree
            mix = next(n for n in nt.nodes if n.type == 'MIX_SHADER')
            for l in list(mix.inputs['Fac'].links): nt.links.remove(l)
            mix.inputs['Fac'].default_value = white
            china = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED' and not n.inputs['Base Color'].links)
            china.inputs['Roughness'].default_value = rough

def emission(name, color=None, plate=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    for n in list(nt.nodes):
        if n != out: nt.nodes.remove(n)
    e = nt.nodes.new('ShaderNodeEmission'); nt.links.new(e.outputs['Emission'], out.inputs['Surface'])
    if plate is None: e.inputs['Color'].default_value = (0, 0, 0, 1)
    else:
        uv = nt.nodes.new('ShaderNodeUVMap'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); com = nt.nodes.new('ShaderNodeCombineXYZ')
        nt.links.new(uv.outputs['UV'], sep.inputs['Vector'])
        nt.links.new(sep.outputs['X'], com.inputs['X']); nt.links.new(sep.outputs['Y'], com.inputs['Y'])
        com.inputs['Z'].default_value = (plate + 1) / 16
        nt.links.new(com.outputs['Vector'], e.inputs['Color'])
    return m

def uv_pass(path, W):
    """plate number and face coordinates for every subpixel, wires and rims black"""
    black = bpy.data.materials.get('uvblack') or emission('uvblack')
    saved = []
    for o in bpy.data.objects:
        if o.type not in ('MESH', 'CURVE'): continue
        for i, slot in enumerate(o.data.materials):
            saved.append((o.data, i, slot))
            face = o.name.startswith('plate') and slot.name.startswith('plate_face')
            o.data.materials[i] = emission('uvface', plate=int(o.name[5:])) if face else black
    bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND'); strength = bg.inputs['Strength'].default_value
    bg.inputs['Strength'].default_value = 0
    keep = (sc.view_settings.view_transform, sc.view_settings.exposure, sc.render.filter_size, sc.eevee.use_raytracing, cam.data.dof.use_dof, sc.render.dither_intensity)
    sc.view_settings.view_transform = 'Raw'; sc.view_settings.exposure = 0; sc.render.filter_size = 0.01; sc.eevee.use_raytracing = False; cam.data.dof.use_dof = False; sc.render.dither_intensity = 0
    sc.render.resolution_x = sc.render.resolution_y = W * 2; sc.eevee.taa_render_samples = 1
    sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'
    sc.render.filepath = path + '.exr'; bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path + '.exr'); img.colorspace_settings.name = 'Non-Color'
    px = np.empty(W * W * 16, np.float32); img.pixels.foreach_get(px); px = px.reshape(W * 2, W * 2, 4)[::-1]
    bpy.data.images.remove(img); os.remove(path + '.exr')
    ids = np.round(px[..., 2] * 16).astype(np.int8) - 1
    np.savez_compressed(path, id=ids, u=(np.clip(px[..., 0], 0, 1) * 65535).astype(np.uint16), v=(np.clip(px[..., 1], 0, 1) * 65535).astype(np.uint16))
    sc.view_settings.view_transform, sc.view_settings.exposure, sc.render.filter_size, sc.eevee.use_raytracing, cam.data.dof.use_dof, sc.render.dither_intensity = keep
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_depth = '8'
    bg.inputs['Strength'].default_value = strength
    for data, i, m in saved: data.materials[i] = m

sc.view_settings.exposure = -0.4
arm = bpy.data.objects['arm']
t0 = time.time()

for name in list(plan.PUB) + plan.WALL + ['winner']:
    W = BIG if name in plan.BIG else SMALL
    if os.path.exists(f'{OUT}/{name}-uv.npz'): continue
    L = plan.load(name); aim(plan.camera()); arm_visible(False)
    S['plates'](L, FAKE)
    for suffix, white, rough in (('red', 0, 0.2), ('white', 1, 0.2), ('wet', 1, 0.03)):
        face_state(white, rough); render(f'{OUT}/{name}-{suffix}.png', W)
    arm_visible(False); uv_pass(f'{OUT}/{name}-uv', W)
    print('LOAD', name, W, flush=True)

def solid_pass(path, W):
    """white wherever any part of a plate is, everything else not rendered: the arm shows only outside it"""
    white = bpy.data.materials.get('solidwhite') or emission('solidwhite')
    next(n for n in white.node_tree.nodes if n.type == 'EMISSION').inputs['Color'].default_value = (1, 1, 1, 1)
    hidden, saved = [], []
    for o in bpy.data.objects:
        if o.type not in ('MESH', 'CURVE'): continue
        if o.name.startswith('plate'):
            for i, slot in enumerate(o.data.materials): saved.append((o.data, i, slot)); o.data.materials[i] = white
        elif not o.hide_render: o.hide_render = True; hidden.append(o)
    bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND'); strength = bg.inputs['Strength'].default_value
    bg.inputs['Strength'].default_value = 0
    keep = (sc.view_settings.view_transform, sc.view_settings.exposure, sc.eevee.use_raytracing, cam.data.dof.use_dof)
    sc.view_settings.view_transform = 'Raw'; sc.view_settings.exposure = 0; sc.eevee.use_raytracing = False; cam.data.dof.use_dof = False
    render(path, W, 32)
    sc.view_settings.view_transform, sc.view_settings.exposure, sc.eevee.use_raytracing, cam.data.dof.use_dof = keep
    bg.inputs['Strength'].default_value = strength
    for data, i, m in saved: data.materials[i] = m
    for o in hidden: o.hide_render = False

for name in list(plan.PUB) + plan.WALL + ['winner']:
    if os.path.exists(f'{OUT}/{name}-solid.png'): continue
    aim(plan.camera()); arm_visible(False); S['plates'](plan.load(name), FAKE)
    solid_pass(f'{OUT}/{name}-solid.png', BIG if name in plan.BIG else SMALL)
print('SOLID', flush=True)

# the arm alone under the empty rack, every 5 degrees
if not os.path.exists(f'{OUT}/arm-none.png'):
    for o in [o for o in bpy.data.objects if o.name.startswith('plate')]: bpy.data.objects.remove(o, do_unlink=True)
    aim(plan.camera()); arm_visible(True)
    for i in range(72):
        arm.rotation_euler.z = math.radians(i * 5); render(f'{OUT}/arm-{i:02d}.png', BIG, 16)
    arm_visible(False); render(f'{OUT}/arm-none.png', BIG, 16)
    arm.rotation_euler.z = 0
    print('ARM', flush=True)

# the flips: saved standing loads, fully dirty
sample = json.load(open(os.path.join(plan.EXPORTS, 'sample.json')))['loads']
arm.rotation_euler.z = 0
for cell, seq in plan.flips().items():
    for t, i in seq:
        if i == 'winner' or os.path.exists(f'{OUT}/flip-{i}.png'): continue
        aim(plan.camera()); arm_visible(True)
        S['plates']({'plates': sample[i]['plates']}, FAKE); face_state(0, 0.2)
        render(f'{OUT}/flip-{i}.png', SMALL, 24)
print('FLIPS', flush=True)

# the crane, winner washed to its end
if not os.path.exists(f'{OUT}/crane-{plan.CRANE_FRAMES - 1:02d}.png'):
    L = plan.load('winner'); S['plates'](L); arm_visible(True); arm.rotation_euler.z = 0
    for i in range(plan.CRANE_FRAMES):
        aim(plan.crane_camera(i / (plan.CRANE_FRAMES - 1))); render(f'{OUT}/crane-{i:02d}.png', BIG)
    print('CRANE', flush=True)
print(f'DONE {time.time() - t0:.0f} s', flush=True)
