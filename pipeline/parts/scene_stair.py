"""Parts of a Stair: 3D scene for the "Parts of..." format (Blender as a Python module, Cycles on CPU).

Usage:
  python3 scene_stair.py <out_dir> <mode> <shots> [scale] [samples]
    mode   beauty | mask
    shots  comma list of shot names, or "all"
    scale  resolution scale, 1.0 = 1440x2560 (default 1.0)
    samples  Cycles samples (default 64 beauty, 8 mask)

beauty: the photoreal still for each shot (<shot>.png).
mask:   the same camera with the scene black and each part to be labelled in a pure
        colour (<shot>.mask.png): red, green, blue = the first, second, third part of that shot.
Also writes <out_dir>/shots.json with every shot's parts in order.
"""
import sys, os, json, math
import bpy, bmesh
from mathutils import Vector, Matrix

OUT = sys.argv[1]
MODE = sys.argv[2]
SHOTS = sys.argv[3]
SCALE = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else (64 if MODE == "beauty" else 8)
os.makedirs(OUT, exist_ok=True)

# ---------- stair dimensions (metres) ----------
R = 0.17        # riser (6.7 in)
G = 0.28        # going (11 in)
N = 0.025       # nosing projection (1 in)
TN = 0.045      # nosing lip thickness
W = 1.20        # stair width
NR = 9          # risers; the 9th level is the landing
L = 1.50        # landing length
TL = 0.18       # landing thickness
WAIST = 0.15    # waist slab thickness, square to the soffit
SLOPE = R / G
COS = math.cos(math.atan(SLOPE))
DROP = WAIST / COS            # vertical drop from the step corners to the soffit
TOP = NR * R                  # landing level
YL = (NR - 1) * G             # y of the last riser
XR = W - 0.07                 # railing line
HR = 0.90                     # handrail centre above the nosing line (top = 36.3 in)
EPS = 0.0015

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection

# ---------- materials ----------
def nodes_of(mat):
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    return nt, nt.nodes, nt.links

def sock(node, name, typ=None, out=False):
    for s in (node.outputs if out else node.inputs):
        if s.name == name and (typ is None or s.type == typ):
            return s
    raise KeyError(name)

def emission(name, rgb):
    m = bpy.data.materials.new(name)
    nt, n, l = nodes_of(m)
    n.clear()
    o = n.new("ShaderNodeOutputMaterial"); e = n.new("ShaderNodeEmission")
    e.inputs[0].default_value = (*rgb, 1); e.inputs[1].default_value = 1.0
    l.new(e.outputs[0], o.inputs[0])
    return m

def concrete(name, base=0.40, pits=True, rough=0.86, grain=1.0):
    m = bpy.data.materials.new(name)
    nt, n, l = nodes_of(m)
    n.clear()
    out = n.new("ShaderNodeOutputMaterial"); bsdf = n.new("ShaderNodeBsdfPrincipled")
    l.new(bsdf.outputs[0], out.inputs[0])
    tc = n.new("ShaderNodeTexCoord")
    P = tc.outputs["Object"]

    def noise(scale, detail, rough_=0.55):
        t = n.new("ShaderNodeTexNoise")
        t.inputs["Scale"].default_value = scale; t.inputs["Detail"].default_value = detail
        t.inputs["Roughness"].default_value = rough_
        l.new(P, t.inputs["Vector"]); return t.outputs[0]

    def mrange(src, a, b, c, d):
        r = n.new("ShaderNodeMapRange")
        r.inputs[1].default_value = a; r.inputs[2].default_value = b
        r.inputs[3].default_value = c; r.inputs[4].default_value = d
        l.new(src, r.inputs[0]); return r.outputs[0]

    def math_(op, a, b=None):
        mnode = n.new("ShaderNodeMath"); mnode.operation = op
        for i, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): mnode.inputs[i].default_value = v
            else: l.new(v, mnode.inputs[i])
        return mnode.outputs[0]

    cloud = mrange(noise(1.6, 3), 0.30, 0.72, -0.055, 0.055)     # big blotches
    mid = mrange(noise(9, 3), 0.30, 0.70, -0.035, 0.035)          # trowel marks
    fine = mrange(noise(260, 1), 0.25, 0.75, -0.028 * grain, 0.028 * grain)
    val = math_("ADD", math_("ADD", math_("ADD", base, cloud), mid), fine)
    height = math_("ADD", math_("MULTIPLY", noise(120, 1), 0.25), math_("MULTIPLY", noise(14, 2), 0.35))
    if pits:
        def pit(scale, size, gate_scale, gate):
            v = n.new("ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value = scale
            l.new(P, v.inputs["Vector"])
            hole = mrange(v.outputs["Distance"], size * 0.55, size, 1.0, 0.0)   # 1 in the pit
            g = mrange(noise(gate_scale, 0), gate, gate + 0.04, 0.0, 1.0)        # only in patches
            return math_("MULTIPLY", hole, g)
        p = math_("MAXIMUM", pit(45, 0.16, 30.0, 0.58), pit(16, 0.10, 11.0, 0.60))
        dark = math_("MAXIMUM", pit(60, 0.22, 38.0, 0.56), p)       # dark aggregate specks + pits
        val = math_("SUBTRACT", val, math_("MULTIPLY", dark, 0.13))
        height = math_("SUBTRACT", height, math_("MULTIPLY", p, 2.0))
    rgb = n.new("ShaderNodeCombineColor")
    for i in range(3): l.new(val, rgb.inputs[i])
    l.new(rgb.outputs[0], sock(bsdf, "Base Color"))
    bsdf.inputs["Roughness"].default_value = rough
    bump = n.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.55; bump.inputs["Distance"].default_value = 0.006
    l.new(height, bump.inputs["Height"]); l.new(bump.outputs[0], sock(bsdf, "Normal"))
    return m

def steel(name):
    m = bpy.data.materials.new(name)
    nt, n, l = nodes_of(m)
    b = [x for x in n if x.type == "BSDF_PRINCIPLED"][0]
    b.inputs["Base Color"].default_value = (0.42, 0.43, 0.45, 1)
    b.inputs["Metallic"].default_value = 1.0; b.inputs["Roughness"].default_value = 0.38
    return m

def paint(name, v=0.86, rough=0.9):
    m = bpy.data.materials.new(name)
    nt, n, l = nodes_of(m)
    b = [x for x in n if x.type == "BSDF_PRINCIPLED"][0]
    b.inputs["Base Color"].default_value = (v, v, v, 1); b.inputs["Roughness"].default_value = rough
    return m

BLACK = emission("black", (0, 0, 0))
KEY = [emission("key_r", (1, 0, 0)), emission("key_g", (0, 1, 0)), emission("key_b", (0, 0, 1))]
M_CONC = concrete("concrete", base=0.25)
M_FLOOR = concrete("floor", base=0.34, pits=False, rough=0.62, grain=0.6)
M_STEEL = steel("steel")
M_WALL = paint("wall")

# ---------- geometry helpers ----------
def add(name, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob)
    me.materials.append(mat)
    if smooth:
        for p in me.polygons: p.use_smooth = len(p.vertices) == 4
    return ob

def box(name, x0, x1, y0, y1, z0, z1, mat):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return add(name, v, f, mat)

def tube(name, a, b, r, mat, seg=28):
    a, b = Vector(a), Vector(b); d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=d.length)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); me.materials.append(mat)
    for p in me.polygons: p.use_smooth = len(p.vertices) == 4
    ob.matrix_world = Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    return ob

def ball(name, c, r, mat):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=r)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); me.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    ob.location = c
    return ob

def znose(y):      # the nosing line
    return R + (y + N) * SLOPE

# ---------- the concrete stair: one side profile, extruded across the width ----------
prof = [(0.0, 0.0)]
for i in range(NR):
    top = (i + 1) * R
    prof += [(i * G, top - TN), (i * G - N, top - TN), (i * G - N, top)]
    if i < NR - 1:
        prof.append(((i + 1) * G, top))
ysoff = (TOP - TL + DROP) / SLOPE       # where the soffit meets the landing underside
prof += [(YL + L, TOP), (YL + L, TOP - TL), (ysoff, TOP - TL), (DROP / SLOPE, 0.0)]
nprof = len(prof)
verts = [(0.0, y, z) for y, z in prof] + [(W, y, z) for y, z in prof]
faces = [tuple(reversed(range(nprof))), tuple(range(nprof, 2 * nprof))]
for i in range(nprof):
    j = (i + 1) % nprof
    faces.append((i, j, j + nprof, i + nprof))
stair = add("stair", verts, faces, M_CONC)
bm = bmesh.new(); bm.from_mesh(stair.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(stair.data); bm.free()
bev = stair.modifiers.new("bevel", "BEVEL"); bev.width = 0.004; bev.segments = 2; bev.limit_method = "ANGLE"

# ---------- room ----------
box("floor", -6, 12, -12, 9, -0.2, 0.0, M_FLOOR)
box("wall_side", -0.25, 0.0, -12, 9, 0.0, 6.0, M_WALL)
box("wall_back", -0.25, 12, YL + L, YL + L + 0.25, 0.0, 6.0, M_WALL)

# ---------- steel railing ----------
RH, RB, RP = 0.021, 0.008, 0.032        # handrail, baluster and post radius
y_n0, y_n1 = -0.14, YL + 0.05           # bottom and top newel posts
zh = lambda y: znose(y) + HR
z_land = TOP + HR + 0.035
newel = tube("newel", (XR, y_n0, 0.0), (XR, y_n0, zh(y_n0) + 0.07), RP, M_STEEL)
newel_cap = ball("newel_cap", (XR, y_n0, zh(y_n0) + 0.07), RP * 1.25, M_STEEL)
newel_base = tube("newel_base", (XR, y_n0, 0.0), (XR, y_n0, 0.012), RP * 1.9, M_STEEL)
newel2 = tube("newel2", (XR, y_n1, TOP), (XR, y_n1, z_land + 0.07), RP, M_STEEL)
newel2_cap = ball("newel2_cap", (XR, y_n1, z_land + 0.07), RP * 1.25, M_STEEL)
newel3 = tube("newel3", (XR, YL + L - 0.09, TOP), (XR, YL + L - 0.09, z_land + 0.07), RP, M_STEEL)
newel3_cap = ball("newel3_cap", (XR, YL + L - 0.09, z_land + 0.07), RP * 1.25, M_STEEL)
handrail = tube("handrail", (XR, y_n0, zh(y_n0)), (XR, y_n1, zh(y_n1)), RH, M_STEEL)
rail_land = tube("rail_land", (XR, y_n1, z_land), (XR, YL + L - 0.09, z_land), RH, M_STEEL)
balusters = []
for i in range(NR - 1):
    for k in range(3):
        y = i * G + 0.047 + k * G / 3
        balusters.append(tube(f"bal_{i}_{k}", (XR, y, (i + 1) * R), (XR, y, zh(y)), RB, M_STEEL, seg=16))
yy = y_n1 + 0.0933
while yy < YL + L - 0.15:
    tube("bal_land", (XR, yy, TOP), (XR, yy, z_land), RB, M_STEEL, seg=16); yy += 0.0933

# ---------- parts to label (thin proxies just off the real surfaces; only seen in mask mode) ----------
def quad(name, pts):
    ob = add(name, pts, [(0, 1, 2, 3), (3, 2, 1, 0)], BLACK); ob.hide_render = True; return ob

def tread_px(i):
    z = (i + 1) * R + EPS
    return quad(f"px_tread{i}", [(0, i * G - N, z), (W, i * G - N, z), (W, (i + 1) * G, z), (0, (i + 1) * G, z)])

def riser_px(i):
    y = i * G - EPS
    return quad(f"px_riser{i}", [(0, y, i * R), (W, y, i * R), (W, y, (i + 1) * R - TN), (0, y, (i + 1) * R - TN)])

def nosing_px(i):
    z1 = (i + 1) * R
    ob = box(f"px_nosing{i}", 0, W, i * G - N - EPS, i * G + 0.012, z1 - TN - EPS, z1 + EPS, BLACK)
    ob.hide_render = True; return ob

PARTS = {
    "tread": [tread_px(2)],
    "riser": [riser_px(3)],
    "nosing": [nosing_px(2)],
    "landing": [quad("px_landing", [(0, YL - N, TOP + EPS), (W, YL - N, TOP + EPS), (W, YL + L, TOP + EPS), (0, YL + L, TOP + EPS)])],
    "handrail": [handrail],
    "balusters": balusters[3:15],
    "newel": [newel, newel_cap, newel_base],
    "waist": [quad("px_waist", [(W + EPS, 0.0, 0.0), (W + EPS, DROP / SLOPE, 0.0), (W + EPS, ysoff, TOP - TL), (W + EPS, YL, YL * SLOPE)])],
}

# ---------- shots: camera position, target, lens, parts in order (max 3) ----------
SHOT = {
    "hero":    dict(pos=(2.45, -2.95, 1.50), look=(0.62, 1.25, 1.12), lens=30, parts=[]),
    "steps":   dict(pos=(0.30, -1.05, 1.25), look=(0.85, 1.05, 0.75), lens=30, parts=["tread", "riser"], fstop=8.0),
    "nosing":  dict(pos=(1.00, 0.08, 0.83), look=(0.12, 0.62, 0.49), lens=42, parts=["nosing"], fstop=5.6),
    "landing": dict(pos=(0.80, 0.35, 3.35), look=(0.62, 2.75, 1.50), lens=28, parts=["landing"]),
    "railing": dict(pos=(2.55, -1.85, 1.18), look=(1.02, 0.42, 0.88), lens=36, parts=["handrail", "balusters", "newel"], fstop=8.0),
    "side":    dict(pos=(3.75, 0.35, 0.50), look=(1.2, 1.18, 0.66), lens=30, parts=["waist"]),
}

# ---------- light and render settings ----------
world = bpy.data.worlds.new("w"); scene.world = world
wnt, wn, wl = nodes_of(world)
bg = [x for x in wn if x.type == "BACKGROUND"]
bg = bg[0] if bg else wn.new("ShaderNodeBackground")
if not [x for x in wn if x.type == "OUTPUT_WORLD"]:
    wo = wn.new("ShaderNodeOutputWorld"); wl.new(bg.outputs[0], wo.inputs[0])

def light(name, kind, loc, look, energy, size=None, angle=None):
    ld = bpy.data.lights.new(name, kind); ld.energy = energy
    if size: ld.size = size
    if angle: ld.angle = angle
    ob = bpy.data.objects.new(name, ld); col.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return ob

if MODE == "beauty":
    bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 0.75
    light("sun", "SUN", (3.5, -2.2, 9.0), (0.6, 1.2, 0.8), 3.0, angle=math.radians(16))
else:
    bg.inputs[0].default_value = (0, 0, 0, 1); bg.inputs[1].default_value = 0.0

r = scene.render
r.engine = "CYCLES"
r.resolution_x = int(1440 * SCALE) // 2 * 2; r.resolution_y = int(2560 * SCALE) // 2 * 2; r.resolution_percentage = 100
r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGB"; r.image_settings.compression = 15
c = scene.cycles
c.device = "CPU"; c.samples = SAMPLES; c.use_adaptive_sampling = MODE == "beauty"; c.adaptive_threshold = 0.02
c.use_denoising = MODE == "beauty"
if MODE == "beauty":
    c.denoiser = "OPENIMAGEDENOISE"
    try: c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    except Exception: pass
c.max_bounces = 5; c.diffuse_bounces = 2; c.glossy_bounces = 3; c.caustics_reflective = False; c.caustics_refractive = False
vs = scene.view_settings
if MODE == "beauty":
    vs.view_transform = "AgX"
    for lk in ("AgX - Medium High Contrast", "Medium High Contrast"):
        try: vs.look = lk; break
        except Exception: pass
    vs.exposure = 0.0
else:
    vs.view_transform = "Standard"
    try: vs.look = "None"
    except Exception: pass
    r.filter_size = 1.0

if os.environ.get("BORDER"):
    bx = [float(v) for v in os.environ["BORDER"].split(",")]
    r.use_border = True; r.use_crop_to_border = True
    r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = bx
cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); col.objects.link(cam); scene.camera = cam
cam_d.sensor_fit = "VERTICAL"; cam_d.sensor_height = 36; cam_d.clip_start = 0.05; cam_d.clip_end = 100

real = [o for o in col.objects if o.type == "MESH"]
orig = {o.name: [s.material for s in o.material_slots] for o in real}

def set_all_black():
    for o in real:
        for s in o.material_slots: s.material = BLACK

names = list(SHOT) if SHOTS == "all" else SHOTS.split(",")
meta = {}
for name in names:
    s = SHOT[name]
    cam.location = s["pos"]
    cam.rotation_euler = (Vector(s["look"]) - Vector(s["pos"])).to_track_quat("-Z", "Y").to_euler()
    cam_d.lens = s["lens"] * 36 / 24      # lens given as for a 24 mm-wide vertical frame
    if MODE == "beauty" and s.get("fstop"):
        cam_d.dof.use_dof = True; cam_d.dof.aperture_fstop = s["fstop"]
        cam_d.dof.focus_distance = (Vector(s["look"]) - Vector(s["pos"])).length
    else:
        cam_d.dof.use_dof = False
    if MODE == "mask":
        if not s["parts"]: continue
        set_all_black()
        for o in col.objects:
            if o.name.startswith("px_"): o.hide_render = True
        for k, part in enumerate(s["parts"]):
            for o in PARTS[part]:
                o.hide_render = False
                for sl in o.material_slots: sl.material = KEY[k]
        r.filepath = os.path.join(OUT, f"{name}.mask.png")
    else:
        r.filepath = os.path.join(OUT, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    meta[name] = s["parts"]
    print("RENDERED", name, MODE, flush=True)
json.dump({k: v["parts"] for k, v in SHOT.items()}, open(os.path.join(OUT, "shots.json"), "w"), indent=1)
