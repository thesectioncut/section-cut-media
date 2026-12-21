"""Parts of a tower with its skeleton outside: 3D scene for the "Parts of..." format (Blender as a Python module, Cycles on CPU).

Zaha Hadid Architects' One Thousand Museum in Miami (2019), as a tabletop model on a block cut out of the ground:
a 62-storey glass tower with a curving concrete exoskeleton on all four faces, a concrete core, flat floor slabs
with two columns inside, a helipad on the roof, and the foundation, a thick mat on more than 200 piles, shown by
digging a pit out of one corner of the block.

Like scene_bridge.py, everything is modelled at real size, in metres, with the textures and the room sized as if
it were a model about 1/50 of that, and pale blue walls because the exoskeleton is white. The exoskeleton's lines
are drawn to give the idea (columns at the base that lean together, then fan out to the corners); they are not
taken from drawings.

Usage:
  python3 scene_tower.py <out_dir> <mode> <shots> [scale] [samples]
    mode   beauty | mask
    shots  comma list of shot names, or "all"
    scale  resolution scale, 1.0 = 1440x2560 (default 1.0)
    samples  Cycles samples (default 64 beauty, 8 mask)

beauty: the photoreal still for each shot (<shot>.png).
mask:   the same camera with the scene black and each part to be labelled in a pure
        colour (<shot>.mask.png): red, green, blue = the first, second, third part of that shot.
Also writes <out_dir>/shots.json with every shot's parts in order.
"""
import sys, os, json, math, random
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix, Euler

OUT = sys.argv[1]
MODE = sys.argv[2]
SHOTS = sys.argv[3]
SCALE = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else (64 if MODE == "beauty" else 8)
os.makedirs(OUT, exist_ok=True)

# ---------- dimensions (metres, real size). The tower stands at x = y = 0; the camera looks at its south (-y) and east (+x) faces; z is up ----------
G = 26.0                               # the ground: the top of the block
A = 19.0                               # half the tower's width: about 38 m square (drawn; the real plan is not square)
NF, FH = 62, 3.45                      # 62 storeys
Z_ROOF = G + NF * FH                   # the roof slab
H_TOP = 216.1                          # 709 ft: the top of the crown above the ground
SLAB = 0.28                            # the floor slabs are 11 in thick
KCUT = 31                              # the "cut" shot takes the tower off above this floor, 1.3 m above its slab
Z_CUT = G + KCUT * FH + SLAB + 1.3
EXO_D, EXO_OFF = 1.4, 0.12             # the exoskeleton stands this far out from the glass
CORE = (-8.0, 8.0, -5.5, 5.5)          # the core: concrete walls round the lifts and stairs (drawn)
COLS = ((-13.0, 0.0), (13.0, 0.0))     # the only two columns inside
MAT_A, MAT_T = 22.5, 3.05              # the foundation mat: about 45 m square and 10 ft thick
PILE_R, PILE_N, PILE_S = 0.38, 15, 3.0 # 30 in piles; 15 x 15 = 225 here ("more than 200"); the real ones run far below the block
X0, X1, Y0, Y1 = -52.0, 46.0, -46.0, 48.0      # the block
XP, YP, ZP = 5.0, -5.0, 3.0            # the pit: dug out of the south-east corner, round the foundation
TEX_K = 1 / 50.0                       # textures are sized as on a model about 1/50 of full size
# the exoskeleton on each face: (height as a fraction, distance of each line from the middle of the face as a fraction of A)
CTRL = [(0.00, 0.50), (0.08, 0.43), (0.20, 0.05), (0.27, 0.05), (0.40, 0.30), (0.55, 0.72), (0.66, 0.96), (0.73, 1.01), (1.00, 1.01)]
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

# every texture below is sized in model metres: scale the coordinates down, and the bump heights up, by TEX_K
_nb_init, _nb_bump = NB.__init__, NB.bump
def _init(s, name, rough=0.8):
    _nb_init(s, name, rough)
    vm = s.n.new("ShaderNodeVectorMath"); vm.operation = "SCALE"
    s.l.new(s.P, vm.inputs[0]); vm.inputs["Scale"].default_value = TEX_K
    s.P = vm.outputs["Vector"]
def _bump(s, height, strength=0.3, dist=0.002):
    _nb_bump(s, height, strength, dist / TEX_K)
NB.__init__, NB.bump = _init, _bump

def paint(name, rgb, rough=0.6, grain=0.0, coat=0.0):
    """a painted surface. grain adds the faint orange-peel of a rolled or sprayed coat."""
    b = NB(name, rough)
    b.bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    if grain:
        b.bump(b.math("ADD", b.math("MULTIPLY", b.noise(b.P, 900.0, 1.0), 0.6), b.math("MULTIPLY", b.noise(b.P, 60.0, 2.0), 0.4)), grain, 0.0006)
    if coat:
        try: b.bsdf.inputs["Coat Weight"].default_value = coat; b.bsdf.inputs["Coat Roughness"].default_value = 0.25
        except Exception: pass
    return b.m

def metal(name, rgb=(0.62, 0.63, 0.65), rough=0.35, brushed=None):
    b = NB(name, rough)
    b.bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    b.bsdf.inputs["Metallic"].default_value = 1.0
    if brushed:                               # fine scratches along one direction
        d, e2, e3 = axes(brushed)
        b.bump(b.noise(b.xyz(b.math("MULTIPLY", b.dot(d), 3.0), b.math("MULTIPLY", b.dot(e2), 900.0), b.math("MULTIPLY", b.dot(e3), 900.0)), 3.0, 1.0), 0.12, 0.0004)
    return b.m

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

def soil(name, base=(0.215, 0.135, 0.075)):
    b = NB(name, 0.95)
    big = b.noise(b.P, 5.0, 3.0); mid = b.noise(b.P, 40.0, 3.0); fine = b.noise(b.P, 400.0, 2.0)
    f = b.math("ADD", b.math("ADD", b.mrange(big, 0.3, 0.7, 0.72, 1.12), b.mrange(mid, 0.3, 0.7, -0.14, 0.14)), b.mrange(fine, 0.3, 0.7, -0.10, 0.10))
    rgb = b.n.new("ShaderNodeCombineColor")
    for i in range(3): b.l.new(b.math("MULTIPLY", f, base[i]), rgb.inputs[i])
    b.color(rgb.outputs[0])
    b.bump(b.math("ADD", b.math("ADD", b.math("MULTIPLY", mid, 0.6), b.math("MULTIPLY", fine, 0.3)), b.math("MULTIPLY", b.noise(b.P, 130.0, 2.0), 0.5)), 0.9, 0.012)
    return b.m

def glass(name, rgb=(0.016, 0.040, 0.062)):
    """the tower's glass, as the dark glossy plastic of a model"""
    b = NB(name, 0.06)
    b.bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    try: b.bsdf.inputs["Coat Weight"].default_value = 0.3
    except Exception: pass
    return b.m

M_FLOOR = concrete("floor")
M_ROOM = paint("room", (0.36, 0.56, 0.80), 0.9)                          # sky blue, so the white exoskeleton stands out
M_GFRC = paint("gfrc", (0.86, 0.86, 0.84), 0.50)                          # the exoskeleton's white glass-fibre concrete shell
M_GLASS = glass("glass")
M_EDGE = paint("slab_edge", (0.50, 0.52, 0.54), 0.5)
M_CONC = concrete("concrete", base=0.13, rough=0.80, grain=1.0)          # the concrete inside the shell, the core, the columns
M_FLOORTOP = concrete("floor_top", base=0.27, rough=0.70, grain=0.6)
M_MAT = concrete("mat", base=0.34, rough=0.80, grain=1.0)
M_PILE = concrete("pile", base=0.46, rough=0.78, grain=1.0)
M_PAVE = concrete("paving", base=0.50, rough=0.75, grain=0.8)
M_PODIUM = paint("podium", (0.60, 0.61, 0.62), 0.6, grain=0.03)
M_LOUVRE = paint("louvre", (0.30, 0.31, 0.33), 0.5)
M_SOIL = soil("soil")
M_GRASS = soil("grass", (0.080, 0.185, 0.032))
M_POOL = glass("pool", (0.02, 0.20, 0.28))
M_ASPH = paint("asphalt", (0.050, 0.050, 0.055), 0.85, grain=0.03)
M_LINE = paint("line", (0.82, 0.82, 0.78), 0.6)
M_STEEL = metal("rebar", (0.25, 0.20, 0.17), 0.6)
M_GLASSCAR = paint("car_glass", (0.02, 0.03, 0.04), 0.08)
M_TYRE = paint("tyre", (0.015, 0.015, 0.015), 0.8)
M_TRUNK = paint("trunk", (0.16, 0.10, 0.06), 0.9)
M_LEAF = [soil(f"leaf{i}", c) for i, c in enumerate(((0.045, 0.14, 0.028), (0.065, 0.18, 0.035), (0.035, 0.11, 0.025)))]
M_CAR = [paint(f"car{i}", c, 0.3, coat=0.5) for i, c in enumerate(((0.80, 0.80, 0.80), (0.42, 0.44, 0.46), (0.08, 0.08, 0.09), (0.55, 0.05, 0.04), (0.05, 0.16, 0.42), (0.75, 0.72, 0.62)))]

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
    x0, x1 = min(x0, x1), max(x0, x1); y0, y1 = min(y0, y1), max(y0, y1); z0, z1 = min(z0, z1), max(z0, z1)
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return add(name, v, f, mat, bevel)

def prism(name, prof, a0, a1, mat, axis="x", bevel=0.0):
    """extrude a 2D outline. axis "x": the outline is (y, z), pushed from x = a0 to a1."""
    n = len(prof)
    if axis == "y": verts = [(p[0], a0, p[1]) for p in prof] + [(p[0], a1, p[1]) for p in prof]
    else: verts = [(a0, p[0], p[1]) for p in prof] + [(a1, p[0], p[1]) for p in prof]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return add(name, verts, faces, mat, bevel)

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
    ob.matrix_world = Matrix.Translation(Vector(c))
    return ob

def prism_z(name, outline, z0, z1, mat, bevel=0.0):
    """extrude a flat outline (x, y) from z0 up to z1"""
    n = len(outline)
    verts = [(x, y, z0) for x, y in outline] + [(x, y, z1) for x, y in outline]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return add(name, verts, faces, mat, bevel)

rng = random.Random(5)
above, parts_exo, parts_core, parts_slab = [], [], [], []      # "above": everything the cut shot takes off

# ---------- room: a concrete floor and two sky-blue walls ----------
box("floor", -1500, 3000, -3000, 500, -8.0, 0.0, M_FLOOR)
box("wall_side", -1500, -1490, -3000, 500, 0.0, 1400.0, M_ROOM)
box("wall_back", -1500, 3000, Y1 + 150, Y1 + 160, 0.0, 1400.0, M_ROOM)

# ---------- the block of ground, with a pit dug out of its south-east corner ----------
LSHAPE = [(X0, Y0), (XP, Y0), (XP, YP), (X1, YP), (X1, Y1), (X0, Y1)]
prism_z("soil", LSHAPE, 0.0, G - 0.3, M_SOIL)
prism_z("paving", LSHAPE, G - 0.3, G, M_PAVE)
box("pit_floor", XP, X1, Y0, YP, 0.0, ZP, M_SOIL)

# ---------- the foundation: a concrete mat on piles ----------
mat = box("mat", -MAT_A, MAT_A, -MAT_A, MAT_A, G - MAT_T, G - 0.02, M_MAT, 0.08)
half = (PILE_N - 1) / 2 * PILE_S
piles = [tube(f"pile_{i}_{j}", (-half + PILE_S * i, -half + PILE_S * j, 1.0), (-half + PILE_S * i, -half + PILE_S * j, G - MAT_T + 0.1), PILE_R, M_PILE, 20)
         for i in range(PILE_N) for j in range(PILE_N)]

# ---------- the tower: a floor slab and a storey of glass, 62 times ----------
def zf(k): return G + k * FH
for k in range(NF + 1):
    s = box(f"slab_{k}", -A - 0.06, A + 0.06, -A - 0.06, A + 0.06, zf(k), zf(k) + SLAB, M_FLOORTOP if k == KCUT else M_EDGE)
    if k == KCUT: parts_slab.append(s)
    if k > KCUT: above.append(s)
    if k == NF: break
    if k == KCUT:                       # the cut floor: four low walls of glass, so the floor inside shows
        for nm, x0, x1, y0, y1 in (("s", -A, A, -A, -A + 0.2), ("n", -A, A, A - 0.2, A), ("w", -A, -A + 0.2, -A, A), ("e", A - 0.2, A, -A, A)):
            box(f"glass_cut_{nm}", x0, x1, y0, y1, zf(k) + SLAB, Z_CUT, M_GLASS)
        above.append(box(f"glass_{k}", -A, A, -A, A, Z_CUT, zf(k + 1), M_GLASS))
    else:
        gl = box(f"glass_{k}", -A, A, -A, A, zf(k) + SLAB, zf(k + 1), M_GLASS)
        if k > KCUT: above.append(gl)

# the core and the two columns, one storey of them: only the cut floor shows them, standing a full storey high above the cut
cx0, cx1, cy0, cy1 = CORE
for tag, z0, z1 in (("lo", zf(KCUT) + SLAB, Z_CUT), ("hi", Z_CUT, zf(KCUT + 1))):
    made = []
    for nm, x0, x1, y0, y1 in (("s", cx0, cx1, cy0, cy0 + 0.6), ("n", cx0, cx1, cy1 - 0.6, cy1),            # no two walls overlap: overlapping faces render black
                               ("w", cx0, cx0 + 0.6, cy0 + 0.6, cy1 - 0.6), ("e", cx1 - 0.6, cx1, cy0 + 0.6, cy1 - 0.6),
                               ("m1", cx0 + 5.0, cx0 + 5.45, cy0 + 0.6, cy1 - 0.6), ("m2", cx1 - 5.45, cx1 - 5.0, cy0 + 0.6, cy1 - 0.6),
                               ("m3a", cx0 + 0.6, cx0 + 5.0, -0.22, 0.22), ("m3b", cx0 + 5.45, cx1 - 5.45, -0.22, 0.22), ("m3c", cx1 - 5.0, cx1 - 0.6, -0.22, 0.22)):
        made.append(box(f"core_{tag}_{nm}", x0, x1, y0, y1, z0, z1, M_CONC))
    for i, (x, y) in enumerate(COLS):
        box(f"col_{tag}_{i}", x - 0.5, x + 0.5, y - 0.5, y + 0.5, z0, z1, M_CONC)
    parts_core += made
for i, (x0, x1) in enumerate(((cx0 + 0.6, cx0 + 5.0), (cx1 - 5.0, cx1 - 0.6))):          # lift shafts: dark openings in the floor
    for j, (y0, y1) in enumerate(((cy0 + 0.6, -0.22), (0.22, cy1 - 0.6))):
        box(f"shaft_{i}_{j}", x0 + 0.25, x1 - 0.25, y0 + 0.25, y1 - 0.25, zf(KCUT) + SLAB, zf(KCUT) + SLAB + 0.02, M_ASPH)

# ---------- the exoskeleton: two curving lines on each face, each a white GFRC shell filled with reinforced concrete ----------
H_EXO = Z_ROOF - G
def g_of(t):
    """how far each line is from the middle of its face at height fraction t (a smooth curve through CTRL)"""
    xs = [c[0] for c in CTRL]; ys = [c[1] for c in CTRL]
    i = max(0, min(len(xs) - 2, int(np.searchsorted(xs, t, side="right")) - 1))
    def slope(j):
        if j == 0: return (ys[1] - ys[0]) / (xs[1] - xs[0])
        if j == len(xs) - 1: return (ys[-1] - ys[-2]) / (xs[-1] - xs[-2])
        return (ys[j + 1] - ys[j - 1]) / (xs[j + 1] - xs[j - 1])
    h = xs[i + 1] - xs[i]; s = (t - xs[i]) / h
    v = (2 * s ** 3 - 3 * s ** 2 + 1) * ys[i] + (s ** 3 - 2 * s ** 2 + s) * h * slope(i) + (-2 * s ** 3 + 3 * s ** 2) * ys[i + 1] + (s ** 3 - s ** 2) * h * slope(i + 1)
    return float(min(1.01, max(0.05, v)))

def exo_w(t): return 2.6 - 0.8 * t                                       # the members get thinner towards the top
FACES = {"s": (Vector((1, 0, 0)), Vector((0, -1, 0))), "e": (Vector((0, 1, 0)), Vector((1, 0, 0))),
         "n": (Vector((-1, 0, 0)), Vector((0, 1, 0))), "w": (Vector((0, -1, 0)), Vector((-1, 0, 0)))}

def section(face, sg, z, inset=0.0):
    """the four corners of a member's level cut at height z: (left, right) x (against the glass, outside)"""
    tan, nrm = FACES[face]
    t = (z - G) / H_EXO
    u = sg * g_of(t) * A
    du = sg * (g_of(min(1.0, t + 0.004)) - g_of(max(0.0, t - 0.004))) * A / (0.008 * H_EXO)
    wh = exo_w(t) / 2 * math.sqrt(1 + du * du) - inset
    base = nrm * (A + EXO_OFF)
    return [base + tan * (u - wh) + nrm * inset, base + tan * (u + wh) + nrm * inset, base + tan * (u + wh) + nrm * (EXO_D - inset), base + tan * (u - wh) + nrm * (EXO_D - inset)]

def member(name, face, sg, z0, z1, mat, inset=0.0, bevel=0.0):
    n = max(2, int(round((z1 - z0) / 1.0)) + 1)
    verts = []
    for i in range(n):
        z = z0 + (z1 - z0) * i / (n - 1)
        verts += [(p.x, p.y, z) for p in section(face, sg, z, inset)]
    faces = [(0, 1, 2, 3), tuple(4 * (n - 1) + j for j in (3, 2, 1, 0))]
    for i in range(n - 1):
        for j in range(4):
            a, b = 4 * i + j, 4 * i + (j + 1) % 4
            faces.append((a, b, b + 4, a + 4))
    return add(name, verts, faces, mat, bevel)

shells_lo = []
for face in FACES:
    for sg in (-1, 1):
        nm = f"{face}{'a' if sg < 0 else 'b'}"
        lo = member(f"exo_lo_{nm}", face, sg, G, Z_CUT, M_GFRC, bevel=0.22); parts_exo.append(lo); shells_lo.append(lo)
        member(f"exo_fill_{nm}", face, sg, G + 0.5, Z_CUT + 0.03, M_CONC, inset=0.12)           # the concrete inside: seen where the member is cut
        up = member(f"exo_hi_{nm}", face, sg, Z_CUT, Z_ROOF, M_GFRC, bevel=0.22)
        parts_exo.append(up); above.append(up)
        o = section(face, sg, Z_CUT)
        tan, nrm = FACES[face]                                                                    # a few bars of rebar standing out of the cut concrete
        c = (o[0] + o[2]) / 2; wh = (o[1] - o[0]).length / 2 - 0.5
        for a_ in (-1, -0.5, 0, 0.5, 1):
            for b_ in (-1, 1):
                p = c + tan * (a_ * wh) + nrm * (b_ * 0.40)
                tube(f"rebar_{nm}_{a_}_{b_}", (p.x, p.y, Z_CUT - 0.3), (p.x, p.y, Z_CUT + 0.55), 0.035, M_STEEL, 10)

# the crown: a ring beam that ties the corners together at the top
for nm, x0, x1, y0, y1 in (("s", -A - 1.6, A + 1.6, -A - EXO_OFF - EXO_D, -A - EXO_OFF), ("n", -A - 1.6, A + 1.6, A + EXO_OFF, A + EXO_OFF + EXO_D),
                           ("w", -A - EXO_OFF - EXO_D, -A - EXO_OFF, -A - 1.6, A + 1.6), ("e", A + EXO_OFF, A + EXO_OFF + EXO_D, -A - 1.6, A + 1.6)):
    cr = box(f"crown_{nm}", x0, x1, y0, y1, Z_ROOF - 0.6, G + H_TOP, M_GFRC, 0.2); parts_exo.append(cr); above.append(cr)

# terraces that stick out at the corners of the lower floors, where the exoskeleton is still near the middle of each face
for k in range(1, NF):
    if 0.10 < k * FH / H_EXO < 0.43:
        for sx in (-1, 1):
            for sy in (-1, 1):
                out = [(sx * (A - 9.5), sy * A), (sx * (A - 9.5), sy * (A + 1.3)), (sx * (A + 1.2), sy * (A + 3.0)), (sx * (A + 3.0), sy * (A + 1.2)), (sx * (A + 1.3), sy * (A - 9.5)), (sx * A, sy * (A - 9.5)), (sx * A, sy * A)]
                b = prism_z(f"terrace_{k}_{sx}_{sy}", out, zf(k), zf(k) + 0.26, M_GFRC)
                if k > KCUT: above.append(b)

# ---------- the roof: the helipad ----------
ZH = Z_ROOF + SLAB
above.append(tube("heli_drum", (0, 0, ZH), (0, 0, ZH + 1.3), 6.0, M_CONC, 48))
pad = tube("heli_deck", (0, 0, ZH + 1.3), (0, 0, ZH + 1.6), 8.5, M_ASPH, 64); above.append(pad)
ring = tube("heli_ring", (0, 0, ZH + 1.6), (0, 0, ZH + 1.62), 6.6, M_LINE, 64); above.append(ring)
ring_in = tube("heli_ring_in", (0, 0, ZH + 1.6), (0, 0, ZH + 1.63), 6.1, M_ASPH, 64); above.append(ring_in)
for nm, x0, x1, y0, y1 in (("l", -1.9, -1.2, -2.6, 2.6), ("r", 1.2, 1.9, -2.6, 2.6), ("m", -1.9, 1.9, -0.35, 0.35)):
    above.append(box(f"heli_H_{nm}", x0, x1, y0, y1, ZH + 1.63, ZH + 1.65, M_LINE))
for nm, x0, x1, y0, y1 in (("a", -15.5, -10.5, -15.5, -9.0), ("b", 10.0, 15.5, 9.0, 15.5)):                     # plant on the roof
    above.append(box(f"roof_plant_{nm}", x0, x1, y0, y1, ZH, ZH + 1.6, M_PODIUM, 0.1))

# ---------- the podium behind the tower (parking and amenities), with a pool deck on top ----------
ZPOD = zf(9)
box("podium", -34.0, A - 0.4, -A + 0.4, 34.0, G, ZPOD, M_PODIUM)
for k in range(1, 9):
    box(f"louvre_s_{k}", -34.05, -A, -A + 0.35, -A + 0.45, zf(k) + 0.9, zf(k) + 2.6, M_LOUVRE)
    box(f"louvre_e_{k}", A - 0.45, A - 0.35, A, 34.05, zf(k) + 0.9, zf(k) + 2.6, M_LOUVRE)
box("pod_deck", -33.0, -A - 1.0, -A + 1.4, 33.0, ZPOD, ZPOD + 0.15, M_PAVE)
box("pod_pool", -31.0, -23.0, -12.0, 8.0, ZPOD + 0.15, ZPOD + 0.2, M_POOL)
box("pod_lawn", -31.0, -22.0, 12.0, 30.0, ZPOD + 0.15, ZPOD + 0.3, M_GRASS)

# ---------- the street in front, a few cars and trees for scale ----------
box("street", X0, XP, Y0 + 2.0, Y0 + 14.0, G, G + 0.05, M_ASPH)
for xx in range(int(X0) + 2, int(XP) - 3, 8):
    box(f"dash_{xx}", xx, xx + 3.0, Y0 + 7.9, Y0 + 8.1, G + 0.05, G + 0.07, M_LINE)
box("lawn_e", A + 6.0, X1 - 2.0, 2.0, Y1 - 3.0, G, G + 0.25, M_GRASS)

def car(k, x, y, heading, mat):
    L, Wd = 4.4, 1.8
    box(f"car{k}_body", x - L / 2, x + L / 2, y - Wd / 2, y + Wd / 2, G + 0.33, G + 0.91, mat, 0.10)
    box(f"car{k}_cab", x - 1.25 - 0.2 * heading, x + 1.05 - 0.2 * heading, y - 0.80, y + 0.80, G + 0.89, G + 1.45, M_GLASSCAR, 0.12)
    box(f"car{k}_roof", x - 1.05 - 0.2 * heading, x + 0.85 - 0.2 * heading, y - 0.74, y + 0.74, G + 1.42, G + 1.50, mat, 0.03)
    for dx in (-1.4, 1.4):
        for dy in (-0.80, 0.80):
            tube(f"car{k}_wheel", (x + dx, y + dy - 0.11, G + 0.38), (x + dx, y + dy + 0.11, G + 0.38), 0.33, M_TYRE, 16)

k = 0
for lane, hd in ((Y0 + 5.0, 1), (Y0 + 11.0, -1)):
    x = X0 + rng.uniform(4, 12)
    while x < XP - 5:
        car(k, x, lane, hd, M_CAR[rng.randrange(len(M_CAR))]); k += 1; x += rng.uniform(9, 20)

def tree(k, x, y, h):
    tube(f"tree{k}_trunk", (x, y, G), (x, y, G + 0.5 * h), 0.03 * h, M_TRUNK, 8)
    for j in range(3):
        a = rng.uniform(0, 6.283); r = h * rng.uniform(0.26, 0.34)
        ball(f"tree{k}_crown{j}", (x + 0.16 * h * math.cos(a), y + 0.16 * h * math.sin(a), G + h * (0.55 + 0.13 * j)), r, M_LEAF[(k + j) % 3])

k = 0
for x in range(int(X0) + 6, int(XP) - 4, 9):
    tree(k, x, Y0 + 17.5, rng.uniform(7.0, 9.0)); k += 1
for x, y in ((30, 8), (38, 14), (31, 22), (39, 30), (30, 36), (38, 42)):
    tree(k, x, y, rng.uniform(8.0, 11.0)); k += 1

PARTS = {
    "exo": parts_exo,
    "shell": shells_lo,
    "core": parts_core,
    "slab": parts_slab,
    "helipad": [pad, ring, ring_in],
    "foundation": [mat] + piles,
}
GROUPS = {"above": above}     # things a shot can leave out: "hide" (still and mask) or "mask_hide" (mask only)

# ---------- shots: camera position, target, lens, parts in order (max 3). "shift" and "shift_x": a level camera with the view slid up/down or sideways, so walls stay upright ----------
XS = g_of((Z_CUT - G) / H_EXO) * A        # where the east line on the south face is cut
SHOT = {
    "hero":  dict(pos=(640.0, -640.0, 70.0), look=(0.0, 0.0, 70.0), lens=35.4, shift=0.15, parts=[]),
    "tower": dict(pos=(300.0, -300.0, 90.0), look=(0.0, 0.0, 90.0), lens=30, shift=0.132, shift_x=0.068, parts=["exo"]),
    "cut":   dict(pos=(92.0, -100.0, Z_CUT + 78.0), look=(-2.0, 2.0, Z_CUT - 10.0), lens=30, parts=["core", "slab"], hide=["above"]),
    "shell": dict(pos=(XS + 6.0, -A - 9.0, Z_CUT + 6.6), look=(XS - 0.2, -A - 0.7, Z_CUT - 1.0), lens=34, parts=["shell"], hide=["above"]),
    "top":   dict(pos=(105.0, -115.0, Z_ROOF + 95.0), look=(0.0, 0.0, Z_ROOF - 4.0), lens=42, parts=["helipad"]),
    "found": dict(pos=(98.0, -112.0, 34.0), look=(14.0, -14.0, 22.0), lens=28, parts=["foundation"]),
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
    bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = float(os.environ.get("WORLD", 0.75))
    sun = [float(v) for v in os.environ.get("SUN", "0.55,-1.0,1.15").split(",")]      # the direction the sun is in
    light("sun", "SUN", tuple(sun), (0.0, 0.0, 0.0), float(os.environ.get("SUN_E", 3.0)), angle=math.radians(16))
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
    vs.exposure = float(os.environ.get("EXPOSURE", 0.0))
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
cam_d.sensor_fit = "VERTICAL"; cam_d.sensor_height = 36; cam_d.clip_start = 1.0; cam_d.clip_end = 9000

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
    cam_d.dof.use_dof = False
    cam_d.shift_y = s.get("shift", 0.0); cam_d.shift_x = s.get("shift_x", 0.0)
    for o in real: o.hide_render = o.name.startswith("px_")           # stand-ins show only in a mask, when their part is asked for
    gone = set()
    for g in s.get("hide", []) + (s.get("mask_hide", []) if MODE == "mask" else []):   # "mask_hide": thin things in front of a part that would cut its outline up
        for o in GROUPS[g]: o.hide_render = True; gone.add(o.name)
    if MODE == "mask":
        if not s["parts"]: continue
        set_all_black()
        for k, part in enumerate(s["parts"]):
            for o in PARTS[part]:
                if o.name not in gone: o.hide_render = False
                for sl in o.material_slots: sl.material = KEY[k]
        r.filepath = os.path.join(OUT, f"{name}.mask.png")
    else:
        if s.get("mask_only"): continue
        r.filepath = os.path.join(OUT, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", name, MODE, flush=True)
json.dump({k: v["parts"] for k, v in SHOT.items()}, open(os.path.join(OUT, "shots.json"), "w"), indent=1)
