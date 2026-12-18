"""Parts of a Roof: 3D scene for the "Parts of..." format (Blender as a Python module, Cycles on CPU).

A small gable-roof mock-up on a low wall, framed with rafters and a ridge board. The roofing is
cut back in steps from the front: bare rafters, then sheathing, then underlayment, then shingles.

Usage:
  python3 scene_roof.py <out_dir> <mode> <shots> [scale] [samples]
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

# ---------- roof dimensions (metres) ----------
PITCH = 8 / 12                      # 8:12 roof
TH = math.atan(PITCH); COS = math.cos(TH); SIN = math.sin(TH); TAN = PITCH
HS = 1.22            # half the building width, to the outside of the wall framing (8 ft wide)
HW = 1.50            # top of the wall plates (a low mock-up wall)
PW = 0.089           # plate width (2x4 wall)
OH = 0.40            # eave overhang, measured level (16 in)
RT, RD = 0.038, 0.140               # rafter, a 2x6
SEAT = 0.075                        # bird's-mouth seat cut
OC = 0.4064                         # 16 in on centre
NRAF = 9
LEN = (NRAF - 1) * OC + RT          # 3.29 m along the ridge
RB_T, RB_D = 0.038, 0.184           # ridge board, a 2x8: deeper than the rafters' cut ends (IRC R802.3)
SH_T = 0.011                        # 7/16 in OSB sheathing
UL_T = 0.002                        # underlayment
SG_E = 0.143                        # shingle exposure, 5 5/8 in
SG_LO, SG_HI = 0.0012, 0.0070       # shingle surface above the underlayment: top of a course, butt edge
FA_T, FA_D = 0.019, 0.184           # fascia, a 1x8
Z_APEX = HW + TAN * (HS - SEAT) + RD / COS      # where the two rafter-top planes meet
Y_SH = 2 * OC + RT / 2              # sheathing starts here (front part is bare rafters)
Y_UL = Y_SH + 0.61                  # underlayment starts
Y_SG = Y_UL + 0.61                  # shingles start
EPS = 0.0015

def zt(x): return Z_APEX - TAN * abs(x)          # top of rafter
def zb(x): return zt(x) - RD / COS               # underside of rafter
XT = HS + OH                                     # rafter tail (plumb cut)
S_SHE = (XT + FA_T) / COS                        # sheathing edge, down the slope from the apex
S_SGE = S_SHE + 0.018                            # shingle edge (overhangs a little)
N_UL = SH_T + UL_T                               # top of the underlayment above the rafters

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

def wood(name, d, light=(0.72, 0.50, 0.27), dark=(0.47, 0.28, 0.12), rough=0.62):
    """sawn softwood; d is the direction of the grain (the length of the board)"""
    b = NB(name, rough)
    d, e2, e3 = axes(d)
    u, v, w = b.dot(d), b.dot(e2), b.dot(e3)
    streak = b.noise(b.xyz(b.math("MULTIPLY", u, 0.55), b.math("MULTIPLY", v, 17.0), b.math("MULTIPLY", w, 17.0)), 3.0, 4.0, 0.6)
    fine = b.noise(b.xyz(b.math("MULTIPLY", u, 3.0), b.math("MULTIPLY", v, 150.0), b.math("MULTIPLY", w, 150.0)), 3.0, 2.0, 0.5)
    board = b.noise(b.xyz(b.math("MULTIPLY", u, 0.05), b.math("MULTIPLY", v, 2.0), b.math("MULTIPLY", w, 2.0)), 6.0, 0.0)   # board to board
    f = b.math("ADD", b.math("ADD", b.mrange(streak, 0.36, 0.72, 0.0, 0.62), b.mrange(fine, 0.30, 0.72, 0.0, 0.26)),
               b.mrange(board, 0.3, 0.7, -0.10, 0.16))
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

def felt(name, d):
    """roofing underlayment: a dark rolled sheet with printed lay lines"""
    b = NB(name, 0.82)
    s_ = b.dot(d)
    line = b.math("LESS_THAN", b.math("FRACT", b.math("DIVIDE", s_, 0.1016)), 0.035)
    cloud = b.mrange(b.noise(b.P, 5.0, 3.0), 0.3, 0.7, -0.012, 0.012)
    val = b.math("ADD", b.math("ADD", 0.045, cloud), b.math("MULTIPLY", line, 0.16))
    b.color(b.grey(val, (0.96, 0.98, 1)))
    b.bump(b.noise(b.P, 9.0, 3.0), 0.25, 0.004)
    return b.m

def shingle(name, d, cap=False):
    """three-tab asphalt shingles: courses down the slope, a slot every 12 in, staggered half a tab"""
    b = NB(name, 0.9)
    y = b.dot((0, 1, 0))
    if cap:                                      # ridge caps lap along the ridge
        q = b.math("DIVIDE", y, SG_E)
        course = b.math("FLOOR", q); cell = 0.0
        slot = b.math("LESS_THAN", b.math("FRACT", q), 0.06)
        edge = slot
    else:
        s_ = b.math("ADD", b.dot(d), Z_APEX * SIN)           # distance down the slope from the apex
        q = b.math("DIVIDE", b.math("SUBTRACT", S_SGE, s_), SG_E)
        course = b.math("FLOOR", q)
        par = b.math("MULTIPLY", b.math("FRACT", b.math("MULTIPLY", course, 0.5)), 2.0)
        yy = b.math("ADD", b.math("DIVIDE", y, 0.3048), b.math("MULTIPLY", par, 0.5))
        cell = b.math("FLOOR", yy)
        slot = b.math("LESS_THAN", b.math("FRACT", yy), 0.034)
        edge = b.math("LESS_THAN", b.math("FRACT", q), 0.045)   # the shadow line under each butt edge
    tab = b.mrange(b.white(b.xyz(cell, course, 0.0)), 0.0, 1.0, -0.014, 0.014)
    gran = b.mrange(b.noise(b.P, 620.0, 1.0), 0.25, 0.75, -0.025, 0.025)
    blot = b.mrange(b.noise(b.P, 7.0, 2.0), 0.3, 0.7, -0.012, 0.012)
    val = b.math("ADD", b.math("ADD", b.math("ADD", 0.060, tab), gran), blot)
    val = b.math("MULTIPLY", val, b.math("SUBTRACT", 1.0, b.math("MULTIPLY", slot, 0.82)))
    val = b.math("MULTIPLY", val, b.math("SUBTRACT", 1.0, b.math("MULTIPLY", edge, 0.35)))
    b.color(b.grey(val, (0.97, 0.99, 1)))
    b.bump(b.noise(b.P, 620.0, 1.0), 0.5, 0.0012)
    return b.m

def soffit_mat(name):
    """white vented soffit: a strip of small slots down the middle"""
    b = NB(name, 0.55)
    x = b.math("ABSOLUTE", b.dot((1, 0, 0))); y = b.dot((0, 1, 0))
    band = b.math("MULTIPLY", b.math("GREATER_THAN", x, HS + 0.15), b.math("LESS_THAN", x, HS + 0.27))
    slot = b.math("MULTIPLY", band, b.math("LESS_THAN", b.math("FRACT", b.math("DIVIDE", y, 0.016)), 0.42))
    groove = b.math("LESS_THAN", b.math("FRACT", b.math("DIVIDE", y, 0.305)), 0.012)      # panel joints
    val = b.math("MULTIPLY", 0.80, b.math("SUBTRACT", 1.0, b.math("MAXIMUM", b.math("MULTIPLY", slot, 0.93), b.math("MULTIPLY", groove, 0.35))))
    b.color(b.grey(val))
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
D_R, D_L = (COS, 0, -SIN), (-COS, 0, -SIN)       # down the right and the left slope
M_FLOOR = concrete("floor")
M_WALL = paint("wall", (0.86, 0.86, 0.86), 0.9)
M_WOOD = {1: wood("wood_r", D_R), -1: wood("wood_l", D_L)}
M_WOOD_Y = wood("wood_y", (0, 1, 0))
M_WOOD_X = wood("wood_x", (1, 0, 0))
M_FASCIA = wood("fascia", (0, 1, 0), light=(0.36, 0.17, 0.07), dark=(0.17, 0.075, 0.03), rough=0.5)
M_OSB = {1: osb("osb_r", D_R), -1: osb("osb_l", D_L)}
M_FELT = {1: felt("felt_r", D_R), -1: felt("felt_l", D_L)}
M_SG = {1: shingle("sg_r", D_R), -1: shingle("sg_l", D_L)}
M_CAP = shingle("cap", D_R, cap=True)
M_SOFFIT = soffit_mat("soffit")
M_SIDING = paint("siding", (0.30, 0.36, 0.42), 0.55)
M_TRIM = paint("trim", (0.80, 0.80, 0.78), 0.5)
M_CEIL = paint("ceiling", (0.62, 0.60, 0.56), 0.9)
M_DRIP = metal("drip")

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

def sp(side, s, n):
    """slope coordinates to (x, z): s = distance down the slope from the apex, n = height above the rafters"""
    return (side * (s * COS + n * SIN), Z_APEX - s * SIN + n * COS)

def slab(name, side, s0, s1, n0, n1, y0, y1, mat, bevel=0.0):
    return prism(name, [sp(side, s0, n0), sp(side, s1, n0), sp(side, s1, n1), sp(side, s0, n1)], y0, y1, mat, bevel=bevel)

def proxy(ob):
    ob.hide_render = True; return ob

# ---------- room ----------
box("floor", -9, 12, -14, 10, -0.2, 0.0, M_FLOOR)
box("wall_side", -5.25, -5.0, -14, 10, 0.0, 18.0, M_WALL)
box("wall_back", -5.25, 14, LEN + 3.2, LEN + 3.45, 0.0, 18.0, M_WALL)

# ---------- the low wall the roof sits on ----------
ZP = HW - 2 * 0.038                       # underside of the double top plate
box("core", -HS, HS, 0.0, LEN, 0.0, ZP, M_SIDING)
box("ceiling", -HS + PW, HS - PW, PW, LEN, ZP, HW - 0.004, M_CEIL)
for k in range(2):                        # double top plate, all round
    z0 = ZP + k * 0.038
    for side in (1, -1):
        box(f"plate_{side}_{k}", side * (HS - PW), side * HS, 0.0, LEN, z0, z0 + 0.038, M_WOOD_Y, 0.002)
    box(f"plate_f_{k}", -HS + PW, HS - PW, 0.0, PW, z0, z0 + 0.038, M_WOOD_X, 0.002)
z, i = 0.0, 0                             # lap siding, each board tipped out at the bottom
while z < ZP - 1e-6:
    z1 = min(z + 0.15, ZP)
    for side in (1, -1):
        x0 = side * HS
        prism(f"sid_{side}_{i}", [(x0, z), (x0 + side * 0.014, z), (x0 + side * 0.004, z1), (x0, z1)], 0.0, LEN, M_SIDING)
    prism(f"sid_f_{i}", [(0.0, z), (-0.014, z), (-0.004, z1), (0.0, z1)], -HS - 0.014, HS + 0.014, M_SIDING, axis="x")
    z = z1; i += 1
for side in (1, -1):                      # corner boards
    box(f"corner_a_{side}", side * (HS - 0.07), side * HS, -0.022, 0.0, 0.0, ZP, M_TRIM)
    box(f"corner_b_{side}", side * HS, side * (HS + 0.022), -0.022, 0.08, 0.0, ZP, M_TRIM)

# ---------- framing: rafters, ridge board, ceiling joists ----------
YR = [k * OC for k in range(NRAF)]
XRB = RB_T / 2
rafters = {1: [], -1: []}
for side in (1, -1):
    for k, y in enumerate(YR):
        prof = [(XRB, zt(XRB)), (XT, zt(XT)), (XT, zb(XT)), (HS, zb(HS)), (HS, HW), (HS - SEAT, HW), (XRB, zb(XRB))]
        rafters[side].append(prism(f"rafter_{side}_{k}", [(side * x, zz) for x, zz in prof], y, y + RT, M_WOOD[side], bevel=0.002))
ridge_board = box("ridge_board", -XRB, XRB, 0.0, LEN, zt(XRB) - RB_D, zt(XRB), M_WOOD_Y, 0.002)
XJ = (Z_APEX - 0.004 - HW - RD) / TAN     # where a joist's top corner is clipped to stay under the roof
for k, y in enumerate(YR):
    y0 = y + RT if k < NRAF - 1 else y - RT
    prof = [(-HS, HW), (HS, HW), (HS, zt(HS) - 0.004), (XJ, HW + RD), (-XJ, HW + RD), (-HS, zt(HS) - 0.004)]
    prism(f"joist_{k}", prof, y0, y0 + RT, M_WOOD_X, bevel=0.002)

# ---------- eave: lookouts, soffit, fascia ----------
Z_SOF = zb(XT)                            # the soffit is level with the bottom of the rafter tails
Z_FAS = zt(XT + FA_T)                     # top of the fascia, just under the sheathing
fascia, soffit = {}, {}
for side in (1, -1):
    for k, y in enumerate(YR):
        y0 = y + RT if k < NRAF - 1 else y - RT
        box(f"lookout_{side}_{k}", side * (HS + 0.014), side * XT, y0, y0 + RT, Z_SOF, Z_SOF + 0.089, M_WOOD_X)
    soffit[side] = box(f"soffit_{side}", side * (HS + 0.006), side * XT, 0.0, LEN, Z_SOF - 0.010, Z_SOF, M_SOFFIT)
    fascia[side] = box(f"fascia_{side}", side * XT, side * (XT + FA_T), 0.0, LEN, Z_FAS - FA_D, Z_FAS, M_FASCIA, 0.002)

# ---------- roofing, cut back in steps: sheathing, underlayment, shingles, ridge cap ----------
sheath, under, shing, caps = {}, {}, {}, {}
NC = int(math.ceil((S_SGE - 0.03) / SG_E))
for side in (1, -1):
    sheath[side] = slab(f"sheath_{side}", side, -SH_T * TAN, S_SHE, 0.0, SH_T, Y_SH, LEN, M_OSB[side])
    # metal drip edge along the eave, on the sheathing and under the underlayment
    slab(f"drip_{side}", side, S_SHE - 0.07, S_SHE + 0.012, SH_T, SH_T + 0.0013, Y_SH, LEN, M_DRIP)
    xe, ze = sp(side, S_SHE + 0.012, SH_T)
    box(f"drip_lip_{side}", xe, xe + side * 0.0013, Y_SH, LEN, ze - 0.042, ze + 0.001, M_DRIP)
    under[side] = slab(f"under_{side}", side, -N_UL * TAN, S_SHE + 0.006, SH_T, N_UL, Y_UL, LEN, M_FELT[side])
    # shingles: a saw-tooth outline, one tooth per course, from the eave up to the ridge
    prof = []
    for c in range(NC):
        s_lo = S_SGE - c * SG_E; s_up = max(0.03, S_SGE - (c + 1) * SG_E)
        prof += [sp(side, s_lo, N_UL + SG_HI), sp(side, s_up, N_UL + SG_LO + (SG_HI - SG_LO) * (1 - (s_lo - s_up) / SG_E))]
    prof += [sp(side, 0.03, N_UL), sp(side, S_SGE, N_UL)]
    shing[side] = prism(f"shingles_{side}", prof, Y_SG, LEN, M_SG[side])
    n0 = N_UL + SG_HI + 0.0005
    caps[side] = slab(f"cap_{side}", side, -(n0 + 0.005) * TAN, 0.135, n0, n0 + 0.005, Y_SG, LEN, M_CAP)

# ---------- parts to label (thin proxies just off the real surfaces; only seen in mask mode) ----------
px_ridge = []
for (y0, y1, n) in ((Y_SH, Y_UL, SH_T), (Y_UL, Y_SG, N_UL)):
    for side in (1, -1):
        px_ridge.append(proxy(slab(f"px_ridge_{side}_{n}", side, -(n + 2 * EPS) * TAN, 0.11, n + EPS, n + 2 * EPS, y0 + EPS, y1 - EPS, BLACK)))
S_WALL = (HS + 0.014) / COS               # the wall line, measured down the slope
px_eave = []
for k, y in enumerate(YR):
    if y + RT / 2 < Y_SH:                 # bare rafter tails
        e = EPS
        px_eave.append(proxy(prism(f"px_eave_tail_{k}", [(HS + 0.014, zt(HS + 0.014) + e), (XT, zt(XT) + e), (XT, zb(XT) - e), (HS + 0.014, zb(HS + 0.014) - e)], y - e, y + RT + e, BLACK)))
px_eave.append(proxy(slab("px_eave_sh", 1, S_WALL, S_SHE + 0.013, SH_T + 0.0013 + EPS, SH_T + 0.0013 + 2 * EPS, Y_SH, Y_UL, BLACK)))
px_eave.append(proxy(slab("px_eave_ul", 1, S_WALL, S_SHE + 0.007, N_UL + EPS, N_UL + 2 * EPS, Y_UL, Y_SG, BLACK)))
px_eave.append(proxy(slab("px_eave_sg", 1, S_WALL, S_SGE + 0.001, N_UL + SG_HI + EPS, N_UL + SG_HI + 2 * EPS, Y_SG, LEN, BLACK)))

PARTS = {
    "rafters": rafters[1] + rafters[-1],
    "ridge": [ridge_board, caps[1], caps[-1]] + px_ridge,
    "sheathing": [sheath[1]],
    "underlayment": [under[1]],
    "shingles": [shing[1], caps[1], caps[-1]],
    "eave": px_eave + [fascia[1], soffit[1]],
    "fascia": [fascia[1]],
    "soffit": [soffit[1]],
}

# ---------- shots: camera position, target, lens, parts in order (max 3) ----------
SHOT = {
    "hero":   dict(pos=(3.5, -6.1, 3.5), look=(0.0, 1.3, 2.2), lens=20.5, parts=[]),
    "top":    dict(pos=(2.3, -3.9, 4.6), look=(0.0, 1.2, 2.0), lens=28, parts=["rafters", "ridge"]),
    "layers": dict(pos=(5.0, -0.7, 4.3), look=(0.9, 1.8, 1.95), lens=28, parts=["sheathing", "underlayment", "shingles"]),
    "eave":   dict(pos=(4.6, -2.6, 2.3), look=(1.3, 1.4, 1.55), lens=30, parts=["eave"]),
    "under":  dict(pos=(2.75, -1.2, 0.28), look=(1.42, 1.3, 1.25), lens=28, parts=["fascia", "soffit"]),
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
