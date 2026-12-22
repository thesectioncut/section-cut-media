"""Parts of a Gutter: 3D scene for the "Parts of..." format (Blender as a Python module, Cycles on CPU).

A piece of house wall and roof edge on a block cut out of the ground, with a K-style gutter along
the fascia: hidden hangers inside it, an end cap at each end, a drop outlet in its floor, two elbows
back to the wall, the downspout held by two straps, a third elbow at the bottom and a concrete
splash block on the grass. The gutter falls 1/16 in per foot towards the outlet.

Usage:
  python3 scene_gutter.py <out_dir> <mode> <shots> [scale] [samples]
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

# ---------- dimensions (metres). x runs along the eave, the wall faces -y, z is up ----------
G = 0.30                               # the ground: the top of the block cut out of it
HX = 1.15                              # half the length of the piece of house
Y_GF = -1.30                           # front edge of the block of ground
T2 = 0.038                             # thickness of 2x lumber
Z_FW = G + 0.20                        # top of the foundation wall
Z_WT = Z_FW + 2.05                     # top of the wall's top plates
E = 0.137                              # siding exposure
PITCH = math.atan(6 / 12)              # a 6:12 roof
COS, SIN, TAN = math.cos(PITCH), math.sin(PITCH), math.tan(PITCH)
RD = 0.140                             # rafters: 2x6
SH = 0.011                             # roof sheathing, 7/16 in
Y_F = -0.40                            # end of the rafter tails: a 16 in overhang
FA_T, FA_D = 0.019, 0.184              # fascia, a 1x8
Y_FF = Y_F - FA_T                      # front face of the fascia
def zb(y): return Z_WT + TAN * (y - 0.100)      # underside of a rafter (it sits on the inside edge of the top plate)
def zt(y): return zb(y) + RD / COS              # top of a rafter
Z_SOF = zb(Y_F)                        # top of the soffit: level with the bottom of the rafter tails
Z_FT = zt(Y_FF)                        # top of the fascia, just under the sheathing
SG_E, SG_LO, SG_HI = 0.143, 0.0012, 0.0070      # shingles: exposure 5 5/8 in; thickness at the top of a course and at its butt edge
SG_S0, SG_N = -0.022, 9                # the first course starts 7/8 in past the fascia; 9 courses
Y_B = Y_FF + (SG_S0 + SG_N * SG_E) * COS        # the roof is cut off here
# the gutter: a 5 in K-style, outline in (u, v) = (out from the fascia, up from the gutter floor)
GX0, GX1 = -1.02, 1.02                 # its two ends
GT = 0.0015                            # sheet thickness as modelled (real aluminium is about 0.7 mm)
SLOPE = (1 / 16) / 12                  # falls 1/16 in per foot towards the outlet end
Z_GB0 = Z_FT - 0.020 - 0.092           # gutter floor at the high end
def zg(x): return Z_GB0 - SLOPE * (x - GX0)     # gutter floor at x
HANG_X = [0.96 - 0.6096 * k for k in range(4)]  # hidden hangers 24 in on centre
XD = 0.70                              # centre of the outlet and of the downspout
DW, DD = 0.076, 0.051                  # downspout: 2x3 in, its 3 in face to the wall
OU0, OU1 = 0.018, 0.069                # the outlet's hole in the gutter floor (u), 2 in
OX0, OX1 = XD - DW / 2, XD + DW / 2    # and along the gutter, 3 in
Y_SD = -0.014                          # the siding's outermost face
Y_DC = Y_SD - 0.006 - DD / 2           # centre of the downspout on the wall
ELB = math.radians(20)                 # the pieces between elbows run 20 degrees below level
SB_W, SB_Y0, SB_Y1 = 0.28, -0.085, -0.685       # splash block: 11 in wide, 24 in long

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

def wood(name, d, light=(0.70, 0.47, 0.235), dark=(0.43, 0.25, 0.105), rough=0.62):
    """sawn softwood; d is the direction of the grain. Every object gets its own tone and stretch of grain."""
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
    """oriented strand board"""
    b = NB(name, 0.68)
    d, e2, e3 = axes(d)
    u, v = b.dot(d), b.dot((0, 0, 1))
    c1, d1 = b.voronoi(b.xyz(b.math("MULTIPLY", u, 0.30), v, 0.0), 42.0)
    c2, d2 = b.voronoi(b.xyz(u, b.math("MULTIPLY", v, 0.30), 0.0), 38.0)
    pick = b.math("GREATER_THAN", b.noise(b.xyz(u, v, 0.0), 26.0, 0.0), 0.5)
    val = b.math("ADD", b.math("MULTIPLY", c1, pick), b.math("MULTIPLY", c2, b.math("SUBTRACT", 1.0, pick)))
    tone = b.math("ADD", val, b.mrange(b.noise(b.xyz(u, v, 0.0), 150.0, 1.0), 0.3, 0.7, -0.10, 0.10))
    b.color(b.lerp3(tone, (0.34, 0.20, 0.08), (0.80, 0.60, 0.32)))
    b.bump(val, 0.18, 0.001)
    return b.m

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

def siding_paint(name, rgb):
    """painted lap siding: a faint wood grain along the board shows through the paint, and each board has its own shade"""
    b = NB(name, 0.62)
    rnd = b.n.new("ShaderNodeObjectInfo").outputs["Random"]
    u, w = b.dot((1, 0, 0)), b.dot((0, 0, 1))
    grain = b.noise(b.xyz(b.math("MULTIPLY", u, 2.0), b.math("ADD", b.math("MULTIPLY", w, 90.0), b.math("MULTIPLY", rnd, 40.0)), 0.0), 3.0, 3.0, 0.6)
    shade = b.math("ADD", b.mrange(rnd, 0.0, 1.0, 0.95, 1.04), b.mrange(grain, 0.3, 0.7, -0.03, 0.03))
    rgbn = b.n.new("ShaderNodeCombineColor")
    for i in range(3): b.l.new(b.math("MULTIPLY", shade, rgb[i]), rgbn.inputs[i])
    b.color(rgbn.outputs[0])
    b.bump(grain, 0.30, 0.0012)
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

def grass_mat(name):
    """blades of grass: every blade in the mesh gets its own green"""
    b = NB(name, 0.55)
    geo = b.n.new("ShaderNodeNewGeometry")
    rnd = sock(geo, "Random Per Island", out=True)
    b.color(b.lerp3(rnd, (0.045, 0.125, 0.018), (0.150, 0.270, 0.045)))
    return b.m

def shingle(name):
    """three-tab asphalt shingles: courses up the slope from the eave, a slot every 12 in, staggered half a tab"""
    b = NB(name, 0.9)
    x = b.dot((1, 0, 0))
    s_ = b.math("SUBTRACT", b.dot((0, COS, SIN)), Y_FF * COS + (Z_FT + SH / COS) * SIN)   # distance up the slope from the eave
    q = b.math("DIVIDE", b.math("SUBTRACT", s_, SG_S0), SG_E)
    course = b.math("FLOOR", q)
    par = b.math("MULTIPLY", b.math("FRACT", b.math("MULTIPLY", course, 0.5)), 2.0)
    xx = b.math("ADD", b.math("DIVIDE", x, 0.3048), b.math("MULTIPLY", par, 0.5))
    cell = b.math("FLOOR", xx)
    slot = b.math("LESS_THAN", b.math("FRACT", xx), 0.034)
    edge = b.math("GREATER_THAN", b.math("FRACT", q), 0.955)   # the shadow line under each butt edge
    wn = b.n.new("ShaderNodeTexWhiteNoise"); wn.noise_dimensions = "3D"
    b.l.new(b.xyz(cell, course, 0.0), wn.inputs["Vector"])
    tab = b.mrange(wn.outputs["Value"], 0.0, 1.0, -0.014, 0.014)
    gran = b.mrange(b.noise(b.P, 620.0, 1.0), 0.25, 0.75, -0.025, 0.025)
    blot = b.mrange(b.noise(b.P, 7.0, 2.0), 0.3, 0.7, -0.012, 0.012)
    val = b.math("ADD", b.math("ADD", b.math("ADD", 0.060, tab), gran), blot)
    val = b.math("MULTIPLY", val, b.math("SUBTRACT", 1.0, b.math("MULTIPLY", slot, 0.82)))
    val = b.math("MULTIPLY", val, b.math("SUBTRACT", 1.0, b.math("MULTIPLY", edge, 0.35)))
    b.color(b.grey(val, (0.97, 0.99, 1)))
    b.bump(b.noise(b.P, 620.0, 1.0), 0.5, 0.0012)
    return b.m

def soffit_mat(name):
    """white vented soffit: a strip of small slots along the middle"""
    b = NB(name, 0.55)
    x = b.dot((1, 0, 0)); y = b.dot((0, 1, 0))
    band = b.math("MULTIPLY", b.math("GREATER_THAN", y, Y_F + 0.14), b.math("LESS_THAN", y, Y_F + 0.26))
    slot = b.math("MULTIPLY", band, b.math("LESS_THAN", b.math("FRACT", b.math("DIVIDE", x, 0.016)), 0.42))
    groove = b.math("LESS_THAN", b.math("FRACT", b.math("DIVIDE", x, 0.305)), 0.012)      # panel joints
    val = b.math("MULTIPLY", 0.80, b.math("SUBTRACT", 1.0, b.math("MAXIMUM", b.math("MULTIPLY", slot, 0.93), b.math("MULTIPLY", groove, 0.35))))
    b.color(b.grey(val))
    return b.m

def coated(name, rgb, rough=0.38, ribs=None):
    """factory-painted aluminium: a smooth baked coat with a faint orange-peel. ribs = (centre x, pitch) adds the
    shallow lengthwise ribs of a corrugated downspout on the faces that look along y."""
    b = NB(name, rough)
    b.bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    try: b.bsdf.inputs["Coat Weight"].default_value = 0.35; b.bsdf.inputs["Coat Roughness"].default_value = 0.22
    except Exception: pass
    h = b.math("MULTIPLY", b.noise(b.P, 700.0, 1.0), 0.10)
    if ribs:
        f = b.math("FRACT", b.math("DIVIDE", b.math("SUBTRACT", b.dot((1, 0, 0)), ribs[0]), ribs[1]))
        tri = b.math("ABSOLUTE", b.math("SUBTRACT", f, 0.5))                       # 0 at a rib's crest, 0.5 in the valley
        h = b.math("ADD", h, b.mrange(tri, 0.10, 0.32, 1.0, 0.0))
        b.bump(h, 0.55, 0.0016)
    else:
        b.bump(h, 0.10, 0.0005)
    return b.m

M_FLOOR = concrete("floor")
M_ROOM = paint("room", (0.86, 0.86, 0.86), 0.9)
M_CONC = concrete("concrete", base=0.29, rough=0.80, grain=1.0)         # the foundation wall
M_BLOCK = concrete("splash", base=0.40, rough=0.82, grain=1.0)          # the splash block: precast concrete
M_SOIL = soil("soil")
M_TOPSOIL = soil("topsoil", (0.120, 0.078, 0.045))
M_THATCH = soil("thatch", (0.050, 0.085, 0.022))
M_GRASS = grass_mat("grass")
M_PT_X = wood("pt_x", (1, 0, 0), light=(0.40, 0.37, 0.17), dark=(0.23, 0.21, 0.085), rough=0.66)
M_WOOD_X = wood("wood_x", (1, 0, 0))
M_WOOD_Z = wood("wood_z", (0, 0, 1))
M_WOOD_R = wood("wood_r", (0, COS, SIN))                                # rafters: grain up the slope
M_OSB = osb("osb", (1, 0, 0))
M_SIDING = siding_paint("siding", (0.19, 0.27, 0.34))                  # blue-grey lap siding
M_TRIM = paint("trim", (0.80, 0.80, 0.78), 0.5, grain=0.03)            # fascia and frieze: white paint
M_SOFFIT = soffit_mat("soffit")
M_SG = shingle("shingles")
M_DRIP = metal("drip", (0.74, 0.75, 0.76), 0.40, brushed=(1, 0, 0))
M_DRYWALL = paint("drywall", (0.80, 0.80, 0.78), 0.9)
BRONZE = (0.105, 0.066, 0.040)                                          # gutter and downspout: dark bronze baked enamel
M_GUT = coated("gutter", BRONZE)
M_DSP = coated("downspout", BRONZE, ribs=(XD, DW / 3))
M_ALU = metal("aluminium", (0.78, 0.79, 0.80), 0.36, brushed=(0, 1, 0))  # hangers and the outlet: bare aluminium
M_ZINC = metal("zinc", (0.70, 0.71, 0.73), 0.34)                        # screws
M_VOID = paint("void", (0.004, 0.004, 0.004), 1.0)                      # the dark inside of a pipe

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

def hexhead(name, p, d, r, length, mat):
    """a hexagonal bolt head or nut at p, standing out along d"""
    p, d = Vector(p), Vector(d).normalized()
    ob = tube(name, p, p + d * length, r, mat, 6)
    for f in ob.data.polygons: f.use_smooth = False
    return ob

def bolt_head(name, p, d, mat=None, washer=0.0175, head=0.011):
    """washer and hex head of a 1/2 in bolt or lag screw on a face at p, facing along d"""
    mat = mat or M_ZINC
    p, d = Vector(p), Vector(d).normalized()
    return [tube(name + "_washer", p, p + d * 0.003, washer, mat, 28), hexhead(name + "_head", p + d * 0.003, d, head, 0.008, mat)]

def shade_smooth(ob, angle=35):
    """smooth shading across gentle bends, sharp edges kept"""
    me = ob.data
    for p in me.polygons: p.use_smooth = True
    try: me.set_sharp_from_angle(angle=math.radians(angle))
    except Exception:
        for p in me.polygons: p.use_smooth = False
    return ob

def proxy(ob):
    """a stand-in that is only rendered in mask mode (name it px_...)"""
    ob.hide_render = True; return ob

def bez(p0, p1, p2, p3, n):
    """points along a cubic curve, without its two ends"""
    out = []
    for i in range(1, n):
        t = i / n; a = (1 - t) ** 3; b = 3 * t * (1 - t) ** 2; c = 3 * t * t * (1 - t); d = t ** 3
        out.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return out

def offset(pts, t):
    """the 2D polyline pts moved t to its left (negative: to its right), with mitred corners"""
    n = len(pts); out = []
    for i in range(n):
        p = Vector(pts[i]); n0 = n1 = None
        if i > 0:
            d = (p - Vector(pts[i - 1])).normalized(); n0 = Vector((-d.y, d.x))
        if i < n - 1:
            d = (Vector(pts[i + 1]) - p).normalized(); n1 = Vector((-d.y, d.x))
        if n0 is None: m = n1
        elif n1 is None: m = n0
        else:
            m = (n0 + n1).normalized(); m = m / max(0.35, m.dot(n1))
        out.append((p.x + m.x * t, p.y + m.y * t))
    return out

def thick(pts, t):
    """closed outline of a bent sheet: the polyline pts and the same line t to its left"""
    return list(pts) + offset(pts, t)[::-1]

# ---------- room ----------
box("floor", -9, 12, -14, 10, -0.2, 0.0, M_FLOOR)
box("wall_side", -5.25, -5.0, -14, 10, 0.0, 18.0, M_ROOM)
box("wall_back", -5.25, 14, 3.4, 3.65, 0.0, 18.0, M_ROOM)

# ---------- the block of ground in front of the house ----------
box("soil", -HX, HX, Y_GF, 0.0, 0.0, G - 0.10, M_SOIL)
box("topsoil", -HX, HX, Y_GF, 0.0, G - 0.10, G, M_TOPSOIL)
box("thatch", -HX, HX, Y_GF, 0.0, G, G + 0.004, M_THATCH)

# grass: one mesh of thin blades over the top of the block, none under the splash block
rng = np.random.default_rng(11)
NB_ = int(os.environ.get("GRASS", 60000))
gx = rng.uniform(-HX + 0.006, HX - 0.006, NB_ * 2); gy = rng.uniform(Y_GF + 0.006, -0.006, NB_ * 2)
keep = ~((np.abs(gx - XD) < SB_W / 2 + 0.004) & (gy < SB_Y0 + 0.004) & (gy > SB_Y1 - 0.004))
gx, gy = gx[keep][:NB_], gy[keep][:NB_]; n = len(gx)
ang = rng.uniform(0, 2 * math.pi, n); wd = rng.uniform(0.0035, 0.0065, n); ht = rng.uniform(0.030, 0.075, n)
lean = rng.uniform(0.0, 0.45, n) * ht; la = rng.uniform(0, 2 * math.pi, n)
dx, dy = np.cos(ang) * wd / 2, np.sin(ang) * wd / 2
V = np.empty((n, 3, 3), np.float32)
V[:, 0] = np.stack([gx - dx, gy - dy, np.full(n, G + 0.002)], 1)
V[:, 1] = np.stack([gx + dx, gy + dy, np.full(n, G + 0.002)], 1)
V[:, 2] = np.stack([gx + np.cos(la) * lean, np.minimum(gy + np.sin(la) * lean, -0.002), G + ht], 1)
me = bpy.data.meshes.new("grass"); me.vertices.add(n * 3); me.loops.add(n * 3); me.polygons.add(n)
me.vertices.foreach_set("co", V.reshape(-1))
me.loops.foreach_set("vertex_index", np.arange(n * 3, dtype=np.int32))
me.polygons.foreach_set("loop_start", np.arange(0, n * 3, 3, dtype=np.int32))
try: me.polygons.foreach_set("loop_total", np.full(n, 3, dtype=np.int32))
except Exception: pass
me.update(calc_edges=True); me.validate()
grass = bpy.data.objects.new("grass", me); col.objects.link(grass); me.materials.append(M_GRASS)

# ---------- the piece of house: foundation wall, a framed wall with lap siding, and the roof edge ----------
box("found_wall", -HX, HX, 0.0, 0.20, 0.0, Z_FW, M_CONC, 0.004)
box("sill_plate", -HX, HX, 0.011, 0.100, Z_FW, Z_FW + T2, M_PT_X, 0.002)
for k in range(2):
    box(f"top_plate_{k}", -HX, HX, 0.011, 0.100, Z_WT - (k + 1) * T2, Z_WT - k * T2, M_WOOD_X, 0.002)
for sx in (-1, 1):
    box(f"end_stud_{sx}", sx * (HX - T2), sx * HX, 0.011, 0.100, Z_FW + T2, Z_WT - 2 * T2, M_WOOD_Z, 0.002)
box("sheathing", -HX, HX, 0.0, 0.011, Z_FW, Z_WT, M_OSB)
box("drywall", -HX, HX, 0.100, 0.1127, Z_FW, Z_WT, M_DRYWALL)
Z_SD0 = Z_FW - 0.025                                   # the first course of siding laps over the foundation
Z_FR0, Z_FR1 = Z_SOF - 0.010 - 0.089, Z_SOF - 0.010    # a 1x4 frieze board under the soffit
k = 0
while Z_SD0 + k * E < Z_FR0:
    z0 = Z_SD0 + k * E; z1 = min(z0 + E, Z_FR0 + 0.010)
    prism(f"siding_{k}", [(0.0, z0), (Y_SD, z0), (Y_SD + 0.009 * (z1 - z0) / E, z1), (0.0, z1)], -HX, HX, M_SIDING, "x", 0.0012)
    k += 1
box("frieze", -HX, HX, Y_SD - 0.019, 0.0, Z_FR0, Z_FR1, M_TRIM, 0.002)

# rafters 24 in on centre, notched over the wall; then soffit, fascia, sheathing, drip edge and shingles
RAFTER = [(Y_F, zb(Y_F)), (0.0, zb(0.0)), (0.0, Z_WT), (0.100, Z_WT), (Y_B, zb(Y_B)), (Y_B, zt(Y_B)), (Y_F, zt(Y_F))]
for k, xr in enumerate([-HX + T2 / 2 + 0.6096 * k for k in range(4)] + [HX - T2 / 2]):
    prism(f"rafter_{k}", RAFTER, xr - T2 / 2, xr + T2 / 2, M_WOOD_R, "x", 0.002)
box("soffit", -HX, HX, Y_F, 0.0, Z_SOF - 0.010, Z_SOF, M_SOFFIT)
fascia = box("fascia", -HX, HX, Y_FF, Y_F, Z_FT - FA_D, Z_FT, M_TRIM, 0.002)
prism("roof_sheathing", [(Y_FF, zt(Y_FF)), (Y_B, zt(Y_B)), (Y_B, zt(Y_B) + SH / COS), (Y_FF, zt(Y_FF) + SH / COS)], -HX, HX, M_OSB, "x")
ZE = Z_FT + SH / COS                                   # top of the sheathing at the fascia's face
def sp(s, n):
    """slope coordinates to (y, z): s = distance up the slope from the fascia's face, n = height above the sheathing"""
    return (Y_FF + s * COS - n * SIN, ZE + s * SIN + n * COS)
de = sp(-0.012, 0.0)
prism("drip_edge", thick([sp(0.06, 0.0), de, (de[0], de[1] - 0.042)], -0.0012), -HX, HX, M_DRIP, "x")
prof = [sp(SG_S0, 0.0)]
for k in range(SG_N):
    prof += [sp(SG_S0 + k * SG_E, SG_HI), sp(SG_S0 + (k + 1) * SG_E, SG_LO)]
prof += [sp(SG_S0 + SG_N * SG_E, 0.0)]
prism("shingles", prof, -HX, HX, M_SG, "x")

# ---------- the gutter: a 5 in K-style trough on the fascia, falling towards the outlet ----------
def gpiece(name, outline, x0, x1, mat, smooth=False):
    """an outline in (u, v) = (out from the fascia, up from the gutter floor), pushed along x and following the gutter's fall"""
    n = len(outline)
    verts = [(x, Y_FF - u, zg(x) + v) for x in (x0, x1) for u, v in outline]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    ob = add(name, verts, faces, mat)
    return shade_smooth(ob) if smooth else ob

K_PROF = ([(0.0, 0.092), (0.0, 0.0), (0.086, 0.0), (0.086, 0.012)] + bez((0.086, 0.012), (0.086, 0.034), (0.118, 0.030), (0.118, 0.054), 10)
          + [(0.118, 0.054), (0.118, 0.058), (0.127, 0.064), (0.127, 0.084), (0.113, 0.084), (0.113, 0.078)])
gutter = [gpiece("gutter_a", thick(K_PROF, GT), GX0, OX0, M_GUT, True), gpiece("gutter_c", thick(K_PROF, GT), OX1, GX1, M_GUT, True),
          # between them the floor is cut out for the outlet
          gpiece("gutter_b_back", thick([K_PROF[0], K_PROF[1], (OU0, 0.0)], GT), OX0, OX1, M_GUT),
          gpiece("gutter_b_front", thick([(OU1, 0.0)] + K_PROF[2:], GT), OX0, OX1, M_GUT, True)]

# end caps: a flat plate the shape of the gutter, with a lip that wraps round the outside
CAP = K_PROF[:-2]
caps = {}
for nm, xe, sx in (("l", GX0, -1), ("r", GX1, 1)):
    caps[nm] = [gpiece(f"cap_{nm}_plate", CAP, xe, xe + sx * 0.002, M_GUT),
                gpiece(f"cap_{nm}_lip", thick(CAP, -0.0012), xe - sx * 0.014, xe + sx * 0.002, M_GUT, True)]

# hidden hangers: an aluminium bar across the top of the gutter, hooked under the front lip, screwed through the back into the fascia
hangers = []
H_BAR = [(0.1115, 0.0770), (0.1070, 0.0715), (0.0042, 0.0715), (0.0042, 0.0905)]
H_RIB = [(0.104, 0.0690), (0.008, 0.0690), (0.008, 0.0560), (0.040, 0.0560), (0.104, 0.0650)]
for k, xh in enumerate(HANG_X):
    hangers.append(gpiece(f"hanger{k}_bar", thick(H_BAR, 0.0025), xh - 0.011, xh + 0.011, M_ALU))
    for sx in (-1, 1):
        hangers.append(gpiece(f"hanger{k}_rib{sx}", H_RIB, xh + sx * 0.0095, xh + sx * 0.011, M_ALU))
    z = zg(xh) + 0.0625
    hangers.append(tube(f"hanger{k}_screw", (xh, Y_FF - 0.060, z), (xh, Y_FF + 0.004, z), 0.0028, M_ZINC, 12))
    hangers.append(hexhead(f"hanger{k}_head", (xh, Y_FF - 0.060, z), (0, -1, 0), 0.0058, 0.005, M_ZINC))

# the outlet: a flanged tube set in a hole in the gutter floor
outlet = []
ZO = zg(XD)
def obox(name, u0, u1, x0, x1, v0, v1, mat):
    return box(name, x0, x1, Y_FF - u1, Y_FF - u0, ZO + v0, ZO + v1, mat)
FL = 0.011
for nm, u0, u1, x0, x1 in (("b", OU0 - FL, OU0, OX0 - FL, OX1 + FL), ("f", OU1, OU1 + FL, OX0 - FL, OX1 + FL),
                           ("l", OU0, OU1, OX0 - FL, OX0), ("r", OU0, OU1, OX1, OX1 + FL)):
    outlet.append(obox(f"outlet_flange_{nm}", u0, u1, x0, x1, GT, GT + 0.0015, M_ALU))
for nm, u0, u1, x0, x1 in (("b", OU0, OU0 + 0.0015, OX0, OX1), ("f", OU1 - 0.0015, OU1, OX0, OX1),
                           ("l", OU0, OU1, OX0, OX0 + 0.0015), ("r", OU0, OU1, OX1 - 0.0015, OX1)):
    outlet.append(obox(f"outlet_tube_{nm}", u0, u1, x0, x1, -0.075, GT + 0.0015, M_ALU))
obox("outlet_void", OU0 + 0.0015, OU1 - 0.0015, OX0 + 0.0015, OX1 - 0.0015, -0.075, -0.040, M_VOID)
px_outlet = [proxy(obox("px_outlet", OU0 - FL, OU1 + FL, OX0 - FL, OX1 + FL, GT + 0.0016, GT + 0.0020, BLACK))]   # the hole and its flange as one patch

# ---------- the downspout: down from the outlet, back to the wall through two elbows, down the wall, and out through a third ----------
y_out = Y_FF - (OU0 + OU1) / 2
P0 = Vector((y_out, ZO - 0.045)); P1 = Vector((y_out, ZO - 0.155))
dgn = Vector((math.cos(ELB), -math.sin(ELB)))           # towards the wall and down
P2 = P1 + dgn * ((Y_DC - y_out) / dgn.x)
P3 = Vector((Y_DC, G + 0.23))
kick = Vector((-math.cos(ELB), -math.sin(ELB)))         # away from the wall and down
P4 = P3 + kick * 0.21
LEG = 0.085                                             # how far an elbow reaches along each pipe
down = Vector((0.0, -1.0))
PATH = [tuple(p) for p in (P0, P1, P1 + dgn * LEG, P2 - dgn * LEG, P2, P2 + down * LEG, P3 - down * LEG, P3, P4)]
SLV = 0.0015                                            # an elbow is a sleeve this much bigger than the pipe
def dpiece(name, i0, i1, elbow):
    h = DD / 2 + (SLV if elbow else 0.0); w = DW / 2 + (SLV if elbow else 0.0)
    L, R = offset(PATH, h), offset(PATH, -h)
    return prism(name, L[i0:i1 + 1] + R[i0:i1 + 1][::-1], XD - w, XD + w, M_DSP, "x")
elbows = [dpiece("elbow_top", 0, 2, True), dpiece("elbow_wall", 3, 5, True), dpiece("elbow_foot", 6, 8, True)]
downspout = [dpiece("downspout", 5, 6, False), dpiece("offset_pipe", 2, 3, False)]
nrm = Vector((-kick.y, kick.x)); hv = DD / 2 - 0.003     # the open end of the bottom elbow: dark inside
q = [P4 + nrm * hv, P4 - nrm * hv, P4 - nrm * hv + kick * 0.0008, P4 + nrm * hv + kick * 0.0008]
prism("foot_void", [tuple(p) for p in q], XD - DW / 2 + 0.003, XD + DW / 2 - 0.003, M_VOID, "x")

# straps: a band round the downspout with an ear screwed to the wall on each side, each set just above a lap of the siding
straps = []
for k, zs in enumerate((Z_SD0 + 10 * E + 0.004, Z_SD0 + 3 * E + 0.004)):
    yf = Y_DC - DD / 2
    straps.append(box(f"strap{k}_front", XD - DW / 2 - 0.0016, XD + DW / 2 + 0.0016, yf - 0.0016, yf, zs, zs + 0.024, M_GUT))
    for sx in (-1, 1):
        xs = XD + sx * DW / 2
        straps.append(box(f"strap{k}_side{sx}", xs, xs + sx * 0.0016, yf - 0.0016, Y_SD - 0.0016, zs, zs + 0.024, M_GUT))
        straps.append(box(f"strap{k}_ear{sx}", xs, xs + sx * 0.040, Y_SD - 0.0032, Y_SD - 0.0016, zs, zs + 0.024, M_GUT))
        p = (xs + sx * 0.024, Y_SD - 0.0032, zs + 0.012)
        straps.append(tube(f"strap{k}_washer{sx}", p, (p[0], p[1] - 0.0012, p[2]), 0.0065, M_ZINC, 20))
        straps.append(hexhead(f"strap{k}_screw{sx}", (p[0], p[1] - 0.0012, p[2]), (0, -1, 0), 0.0042, 0.0035, M_ZINC))

# ---------- the splash block: a precast concrete tray on the ground, falling away from the house and open at the far end ----------
SZ0, SZ1 = G + 0.045, G + 0.020                         # the channel's floor at the house end and at the far end
splash = [prism("splash_base", [(SB_Y0, G), (SB_Y1, G), (SB_Y1, SZ1), (SB_Y0, SZ0)], XD - SB_W / 2, XD + SB_W / 2, M_BLOCK, "x", 0.003)]
for sx in (-1, 1):
    splash.append(prism(f"splash_rim{sx}", [(SB_Y0, SZ0 - 0.002), (SB_Y1, SZ1 - 0.002), (SB_Y1, SZ1 + 0.024), (SB_Y0, SZ0 + 0.032)],
                        XD + sx * (SB_W / 2 - 0.032), XD + sx * SB_W / 2, M_BLOCK, "x", 0.004))
splash.append(box("splash_back", XD - SB_W / 2, XD + SB_W / 2, SB_Y0 - 0.032, SB_Y0, SZ0 - 0.002, SZ0 + 0.032, M_BLOCK, 0.004))

PARTS = {
    "gutter": gutter + caps["l"] + caps["r"] + hangers + outlet,
    "hangers": hangers,
    "endcap": caps["r"],
    "outlet": outlet + px_outlet,
    "downspout": downspout,
    "elbows": elbows,
    "straps": straps,
    "splash": splash,
}

# ---------- shots: camera position, target, lens, parts in order (max 3) ----------
SHOT = {
    "hero":   dict(pos=(4.27, -7.64, 4.26), look=(0.05, -0.35, 2.09), lens=30, parts=[]),
    "run":    dict(pos=(3.0, -4.3, 4.2), look=(0.22, -0.45, 2.25), lens=30, parts=["gutter"]),
    "cap":    dict(pos=(1.85, -1.0, 2.80), look=(0.93, -0.46, 2.31), lens=34, parts=["endcap"]),
    "down":   dict(pos=(1.35, -1.25, 3.55), look=(0.64, -0.47, 2.30), lens=34, parts=["hangers", "outlet"]),
    "pipe":   dict(pos=(3.6, -4.4, 2.0), look=(0.55, -0.1, 1.40), lens=30, parts=["downspout"]),
    "top":    dict(pos=(2.3, -2.2, 2.25), look=(0.70, -0.25, 2.02), lens=34, parts=["elbows", "straps"]),
    "splash": dict(pos=(2.5, -2.7, 1.5), look=(0.70, -0.35, 0.45), lens=32, parts=["splash"]),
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
    sun = [float(v) for v in os.environ.get("SUN", "6.5,-6.5,6.5").split(",")]
    light("sun", "SUN", tuple(sun), (0.9, 0.0, 0.5), 3.0, angle=math.radians(16))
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
        if s.get("mask_only"): continue
        r.filepath = os.path.join(OUT, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", name, MODE, flush=True)
json.dump({k: v["parts"] for k, v in SHOT.items()}, open(os.path.join(OUT, "shots.json"), "w"), indent=1)
