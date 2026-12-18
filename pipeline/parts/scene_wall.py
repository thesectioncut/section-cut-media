"""Parts of a Wall Frame: 3D scene for the "Parts of..." format (Blender as a Python module, Cycles on CPU).

An 8-foot stud wall with a window opening, standing on the edge of a framed floor: bottom plate,
studs at 16 in on centre, a double top plate, and around the opening the king studs, jack studs,
header, rough sill and cripple studs.

Usage:
  python3 scene_wall.py <out_dir> <mode> <shots> [scale] [samples]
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

# ---------- wall dimensions (metres) ----------
T, D = 0.038, 0.089                 # a 2x4 is 1 1/2 in by 3 1/2 in
OC = 0.4064                         # 16 in on centre
WL = 6 * OC + T                     # wall length: 8 ft plus one stud
SL = 2.353                          # stud length, 92 5/8 in: with three plates the wall is 97 1/8 in tall
ZT = T + SL                         # underside of the top plates
RO_W = 0.80                         # rough opening width
X0 = WL / 2 - RO_W / 2; X1 = WL / 2 + RO_W / 2
Z_HB = 2.05                         # underside of the header
HD = 0.184                          # header depth: two 2x8s on edge
Z_S = 0.90                          # underside of the rough sill
FLOOR = -(0.018 + 0.235)            # the room floor: the wall stands on a subfloor over 2x10 joists
PF = 0.70                           # how far the floor platform comes forward of the wall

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

class NB:
    """small node builder for one procedural material (object coordinates = world metres)"""
    def __init__(s, name, rough=0.8):
        s.m = bpy.data.materials.new(name)
        s.nt, s.n, s.l = nodes_of(s.m); s.n.clear()
        out = s.n.new("ShaderNodeOutputMaterial"); s.bsdf = s.n.new("ShaderNodeBsdfPrincipled")
        s.l.new(s.bsdf.outputs[0], out.inputs[0])
        s.P = s.n.new("ShaderNodeTexCoord").outputs["Object"]
        s.bsdf.inputs["Roughness"].default_value = rough
    def math(s, op, a, b=None, c=None):
        m = s.n.new("ShaderNodeMath"); m.operation = op
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): m.inputs[i].default_value = v
            else: s.l.new(v, m.inputs[i])
        return m.outputs[0]
    def dot(s, d, vec=None):
        vm = s.n.new("ShaderNodeVectorMath"); vm.operation = "DOT_PRODUCT"
        s.l.new(vec or s.P, vm.inputs[0]); vm.inputs[1].default_value = tuple(d)
        return sock(vm, "Value", out=True)
    def xyz(s, x, y, z):
        cmb = s.n.new("ShaderNodeCombineXYZ")
        for i, v in enumerate((x, y, z)):
            if isinstance(v, (int, float)): cmb.inputs[i].default_value = v
            else: s.l.new(v, cmb.inputs[i])
        return cmb.outputs[0]
    def noise(s, vec, scale, detail=2.0, rough=0.55):
        t = s.n.new("ShaderNodeTexNoise")
        t.inputs["Scale"].default_value = scale; t.inputs["Detail"].default_value = detail
        t.inputs["Roughness"].default_value = rough
        s.l.new(vec, t.inputs["Vector"]); return t.outputs[0]
    def voronoi(s, vec, scale):
        v = s.n.new("ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value = scale
        s.l.new(vec, v.inputs["Vector"])
        sep = s.n.new("ShaderNodeSeparateXYZ"); s.l.new(v.outputs["Color"], sep.inputs[0])
        return sep.outputs[0], v.outputs["Distance"]
    def white(s, vec):
        w = s.n.new("ShaderNodeTexWhiteNoise"); w.noise_dimensions = "3D"
        s.l.new(vec, w.inputs["Vector"]); return w.outputs["Value"]
    def mrange(s, src, a, b, c, d):
        r = s.n.new("ShaderNodeMapRange")
        r.inputs[1].default_value = a; r.inputs[2].default_value = b
        r.inputs[3].default_value = c; r.inputs[4].default_value = d
        s.l.new(src, r.inputs[0]); return r.outputs[0]
    def lerp3(s, fac, c1, c2):
        """colour c1 where fac = 0, c2 where fac = 1"""
        rgb = s.n.new("ShaderNodeCombineColor")
        for i in range(3):
            s.l.new(s.math("MULTIPLY_ADD", fac, c2[i] - c1[i], c1[i]), rgb.inputs[i])
        return rgb.outputs[0]
    def grey(s, val, tint=(1, 1, 1)):
        rgb = s.n.new("ShaderNodeCombineColor")
        for i in range(3):
            s.l.new(val if tint[i] == 1 else s.math("MULTIPLY", val, tint[i]), rgb.inputs[i])
        return rgb.outputs[0]
    def color(s, c): s.l.new(c, sock(s.bsdf, "Base Color"))
    def bump(s, height, strength=0.3, dist=0.002):
        b = s.n.new("ShaderNodeBump")
        b.inputs["Strength"].default_value = strength; b.inputs["Distance"].default_value = dist
        s.l.new(height, b.inputs["Height"]); s.l.new(b.outputs[0], sock(s.bsdf, "Normal"))

def axes(d):
    d = Vector(d).normalized()
    e2 = d.cross(Vector((0, 1, 0)))
    if e2.length < 0.1: e2 = d.cross(Vector((0, 0, 1)))
    e2.normalize()
    return d, e2, d.cross(e2)

def wood(name, d, light=(0.70, 0.47, 0.235), dark=(0.43, 0.25, 0.105), rough=0.62):
    """sawn softwood; d is the direction of the grain (the length of the board).
    Every object gets its own tone and its own stretch of grain, so two boards nailed together read as two."""
    b = NB(name, rough)
    d, e2, e3 = axes(d)
    rnd = b.n.new("ShaderNodeObjectInfo").outputs["Random"]
    sh = b.n.new("ShaderNodeVectorMath"); sh.operation = "ADD"
    b.l.new(b.P, sh.inputs[0]); b.l.new(b.xyz(b.math("MULTIPLY", rnd, 7.0), b.math("MULTIPLY", rnd, 13.0), b.math("MULTIPLY", rnd, 5.0)), sh.inputs[1])
    Q = sh.outputs[0]
    u, v, w = b.dot(d, Q), b.dot(e2, Q), b.dot(e3, Q)
    streak = b.noise(b.xyz(b.math("MULTIPLY", u, 0.55), b.math("MULTIPLY", v, 17.0), b.math("MULTIPLY", w, 17.0)), 3.0, 4.0, 0.6)
    fine = b.noise(b.xyz(b.math("MULTIPLY", u, 3.0), b.math("MULTIPLY", v, 150.0), b.math("MULTIPLY", w, 150.0)), 3.0, 2.0, 0.5)
    f = b.math("ADD", b.math("ADD", b.mrange(streak, 0.36, 0.72, 0.0, 0.62), b.mrange(fine, 0.30, 0.72, 0.0, 0.26)),
               b.mrange(rnd, 0.0, 1.0, -0.14, 0.20))
    b.color(b.lerp3(f, light, dark))
    b.bump(b.math("ADD", b.math("MULTIPLY", fine, 0.5), b.math("MULTIPLY", streak, 0.3)), 0.22, 0.0015)
    return b.m

def osb(name, d):
    """oriented strand board: flakes a few centimetres long, pressed flat in two directions"""
    b = NB(name, 0.68)
    d, e2, e3 = axes(d)
    u, v = b.dot(d), b.dot((0, 1, 0))
    c1, d1 = b.voronoi(b.xyz(b.math("MULTIPLY", u, 0.30), v, 0.0), 42.0)
    c2, d2 = b.voronoi(b.xyz(u, b.math("MULTIPLY", v, 0.30), 0.0), 38.0)
    pick = b.math("GREATER_THAN", b.noise(b.xyz(u, v, 0.0), 26.0, 0.0), 0.5)
    val = b.math("ADD", b.math("MULTIPLY", c1, pick), b.math("MULTIPLY", c2, b.math("SUBTRACT", 1.0, pick)))
    tone = b.math("ADD", val, b.mrange(b.noise(b.xyz(u, v, 0.0), 150.0, 1.0), 0.3, 0.7, -0.10, 0.10))
    b.color(b.lerp3(tone, (0.34, 0.20, 0.08), (0.80, 0.60, 0.32)))
    b.bump(val, 0.18, 0.001)
    return b.m

def paint(name, rgb, rough=0.6):
    m = bpy.data.materials.new(name)
    nt, n, l = nodes_of(m)
    b = [x for x in n if x.type == "BSDF_PRINCIPLED"][0]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough
    return m

def metal(name, rgb=(0.62, 0.63, 0.65), rough=0.35):
    m = paint(name, rgb, rough)
    [x for x in m.node_tree.nodes if x.type == "BSDF_PRINCIPLED"][0].inputs["Metallic"].default_value = 1.0
    return m

def concrete(name, base=0.34, rough=0.62, grain=0.6):
    b = NB(name, rough)
    cloud = b.mrange(b.noise(b.P, 1.6, 3.0), 0.30, 0.72, -0.055, 0.055)
    mid = b.mrange(b.noise(b.P, 9.0, 3.0), 0.30, 0.70, -0.035, 0.035)
    fine = b.mrange(b.noise(b.P, 260.0, 1.0), 0.25, 0.75, -0.028 * grain, 0.028 * grain)
    b.color(b.grey(b.math("ADD", b.math("ADD", b.math("ADD", base, cloud), mid), fine)))
    b.bump(b.math("ADD", b.math("MULTIPLY", b.noise(b.P, 120.0, 1.0), 0.25), b.math("MULTIPLY", b.noise(b.P, 14.0, 2.0), 0.35)), 0.55, 0.006)
    return b.m

BLACK = emission("black", (0, 0, 0))
KEY = [emission("key_r", (1, 0, 0)), emission("key_g", (0, 1, 0)), emission("key_b", (0, 0, 1))]
M_FLOOR = concrete("floor")
M_WALL = paint("wall", (0.86, 0.86, 0.86), 0.9)
M_WOOD_Z = wood("wood_z", (0, 0, 1))
M_WOOD_X = wood("wood_x", (1, 0, 0))
M_WOOD_Y = wood("wood_y", (0, 1, 0))
M_RIM_X = wood("rim_x", (1, 0, 0), light=(0.66, 0.46, 0.25), dark=(0.42, 0.25, 0.11))
M_RIM_Y = wood("rim_y", (0, 1, 0), light=(0.66, 0.46, 0.25), dark=(0.42, 0.25, 0.11))
M_OSB = osb("osb", (1, 0, 0))

# ---------- geometry helpers ----------
def add(name, verts, faces, mat, bevel=0.0):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob)
    me.materials.append(mat)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    if bevel:
        bv = ob.modifiers.new("bevel", "BEVEL"); bv.width = bevel; bv.segments = 2; bv.limit_method = "ANGLE"
    return ob

def box(name, x0, x1, y0, y1, z0, z1, mat, bevel=0.0):
    x0, x1 = min(x0, x1), max(x0, x1)
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return add(name, v, f, mat, bevel)

def prism(name, prof, a0, a1, mat, axis="y", bevel=0.0):
    """extrude a 2D outline. axis "y": the outline is (x, z), pushed from y = a0 to a1.
    axis "x": the outline is (y, z), pushed from x = a0 to a1."""
    n = len(prof)
    if axis == "y": verts = [(p[0], a0, p[1]) for p in prof] + [(p[0], a1, p[1]) for p in prof]
    else: verts = [(a0, p[0], p[1]) for p in prof] + [(a1, p[0], p[1]) for p in prof]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return add(name, verts, faces, mat, bevel)

def proxy(ob):
    ob.hide_render = True; return ob

# ---------- room ----------
box("floor", -9, 12, -14, 10, FLOOR - 0.2, FLOOR, M_FLOOR)
box("wall_side", -5.25, -5.0, -14, 10, FLOOR, 18.0, M_WALL)
box("wall_back", -5.25, 14, 3.4, 3.65, FLOOR, 18.0, M_WALL)

# ---------- the floor the wall stands on: subfloor panels over joists, with a rim board all round ----------
PX0, PX1 = -0.30, WL + 0.30
box("subfloor", PX0, PX1, -PF, D, -0.018, 0.0, M_OSB)
box("rim_front", PX0, PX1, -PF, -PF + T, FLOOR, -0.018, M_RIM_X, 0.002)
box("rim_back", PX0, PX1, D - T, D, FLOOR, -0.018, M_RIM_X, 0.002)
xs = [PX0 + k * OC for k in range(int((PX1 - T - PX0) / OC) + 1)]
if PX1 - T - xs[-1] > 0.06: xs.append(PX1 - T)
for k, x in enumerate(xs):
    box(f"fjoist_{k}", x, x + T, -PF + T, D - T, FLOOR, -0.018, M_RIM_Y, 0.002)

# ---------- the wall ----------
def stud(name, x, z0, z1):
    return box(name, x, x + T, 0.0, D, z0, z1, M_WOOD_Z, 0.002)

bottom_plate = box("bottom_plate", 0.0, WL, 0.0, D, 0.0, T, M_WOOD_X, 0.002)
top_plates = [box(f"top_plate_{k}", 0.0, WL, 0.0, D, ZT + k * T, ZT + (k + 1) * T, M_WOOD_X, 0.002) for k in range(2)]
studs = [stud("stud_0", 0.0, T, ZT), stud("stud_1", OC - T / 2, T, ZT), stud("stud_5", 5 * OC - T / 2, T, ZT), stud("stud_6", WL - T, T, ZT)]
kings = [stud("king_l", X0 - 2 * T, T, ZT), stud("king_r", X1 + T, T, ZT)]
jacks = [stud("jack_l", X0 - T, T, Z_HB), stud("jack_r", X1, T, Z_HB)]
header = [box("header_a", X0 - T, X1 + T, 0.0, T, Z_HB, Z_HB + HD, M_WOOD_X, 0.002),
          box("header_b", X0 - T, X1 + T, D - T, D, Z_HB, Z_HB + HD, M_WOOD_X, 0.002),
          box("header_spacer", X0 - T, X1 + T, T, D - T, Z_HB + 0.002, Z_HB + HD - 0.002, M_OSB)]
sill = box("sill", X0, X1, 0.0, D, Z_S, Z_S + T, M_WOOD_X, 0.002)
XC = [X0, 3 * OC - T / 2, X1 - T]         # cripples: one under each end of the sill and one on the 16 in layout
cripples = [stud(f"cripple_lo_{k}", x, T, Z_S) for k, x in enumerate(XC)] + \
           [stud(f"cripple_hi_{k}", x, Z_HB + HD, ZT) for k, x in enumerate(XC)]

PARTS = {
    "bottom_plate": [bottom_plate],
    "studs": studs,
    "top_plate": top_plates,
    "king": kings,
    "jack": jacks,
    "header": header,
    "sill": [sill],
    "cripples": cripples,
}

# ---------- shots: camera position, target, lens, parts in order (max 3) ----------
SHOT = {
    "hero":   dict(pos=(4.88, -7.8, 1.7), look=(1.24, 0.0, 1.985), lens=30, parts=[]),
    "low":    dict(pos=(-0.9, -2.4, 0.75), look=(1.0, 0.0, 0.25), lens=28, parts=["bottom_plate"]),
    "wide_l": dict(pos=(-1.5, -6.8, 1.5), look=(1.24, 0.045, 1.55), lens=34, parts=["studs", "cripples"]),
    "high":   dict(pos=(3.5, -2.5, 1.5), look=(1.35, 0.0, 2.35), lens=30, parts=["top_plate"]),
    "open":   dict(pos=(3.75, -6.85, 1.5), look=(1.24, 0.045, 1.55), lens=34, parts=["king", "jack"]),
    "head":   dict(pos=(2.7, -2.3, 1.5), look=(1.3, 0.0, 2.12), lens=30, parts=["header"]),
    "sill":   dict(pos=(0.0, -2.4, 1.6), look=(1.24, 0.0, 0.85), lens=30, parts=["sill"]),
}
if os.environ.get("SHOTS_JSON"):          # try camera angles without editing this file
    for k_, v_ in json.loads(os.environ["SHOTS_JSON"]).items():
        SHOT.setdefault(k_, dict(parts=[])).update(v_)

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
    light("sun", "SUN", (5.5, -4.2, 9.0), (0.4, 1.4, 0.8), 3.0, angle=math.radians(16))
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

def set_all_black():
    for o in real:
        for s in o.material_slots: s.material = BLACK

names = list(SHOT) if SHOTS == "all" else SHOTS.split(",")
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
    print("RENDERED", name, MODE, flush=True)
json.dump({k: v["parts"] for k, v in SHOT.items()}, open(os.path.join(OUT, "shots.json"), "w"), indent=1)
