"""Parts of a rafter roof: 3D scene (Blender as a Python module, Cycles on CPU).

A small house going up on a slab, cut out of a landscape like scene_floor.py. The house is 16 ft wide and runs
24 ft back from the cut: 2x4 stud walls 16 in apart under a double top plate, and a gable roof framed with
rafters, 8 in 12: a 2x10 ridge board, 2x8 rafters 16 in apart in opposite pairs, each notched over the top plate
(a birdsmouth with a 3 in seat cut, 1 5/8 in deep, under the quarter of the rafter the code allows) and running
16 in past the wall as a rafter tail, a 2x6 ceiling joist beside each pair, tying the two walls together,
a 2x4 collar tie on every third pair (4 ft apart) in the upper third of the attic, and a galvanized
hurricane tie from each rafter to the top plate.

The ground, the slab, the walls' plates and the ridge board are cut off on one plane (x = 0), a little in front
of the first pair of rafters: the cut shows the slab with its thickened edges in section, the sawn ends of the
plates and of the ridge board, and the soil layers below. The roof and the walls are sheathed from the back and
the sheathing stops in steps toward the camera, so the front of the frame is bare. Outdoors, in daylight
(see "Realistic outdoor render" in ../README.md): lawn, a strip of bare backfill along the slab, a pile of
lumber on the grass, a tree line and hills far off.

Usage:
  python3 scene_rafter.py <out_dir> <mode> <shots> [scale] [samples]
    mode   beauty | mask
    shots  comma list of shot names, or "all"
    scale  resolution scale, 1.0 = 1440x2560
beauty writes <shot>.png; mask writes <shot>.mask.png (red, green, blue = first, second, third part).
Also writes shots.json (each shot's parts) and points.json (named 3D points as pixels of each still at scale 1).
"""
import sys, os, json, math, random
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix, Euler
from bpy_extras.object_utils import world_to_camera_view

OUT = sys.argv[1]
MODE = sys.argv[2]
SHOTS = sys.argv[3]
SCALE = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else (64 if MODE == "beauty" else 8)
os.makedirs(OUT, exist_ok=True)

# ---------- dimensions (metres). x runs along the ridge toward the camera, y across the house (left to right in the picture), z is up ----------
T2 = 0.038                            # 1 1/2 in: the real thickness of "2 by" lumber
W4 = 0.089                            # 3 1/2 in: the real width of a 2x4
D6 = 0.140                            # 5 1/2 in: a 2x6 (ceiling joists)
D8 = 0.184                            # 7 1/4 in: a 2x8 (rafters)
D10 = 0.235                           # 9 1/4 in: a 2x10 (ridge board)
X_C = 0.0                             # everything is cut off here
BW, BL = 4.877, 7.32                  # the house: 16 ft wide, outside to outside of the framing, and 24 ft back from the cut
OC = 0.4064                           # studs, rafters and ceiling joists 16 in apart, centre to centre
X0 = -T2 / 2                          # the first pair of rafters: its near side is on the cut, so the ends of the plates fill its birdsmouth
Z_SL = 0.15                           # top of the slab: 6 in above the ground outside (the ground outside is z = 0)
SLAB_T = 0.10; Z_U = Z_SL - SLAB_T    # a 4 in slab
Z_FB = -0.45; ET = 0.30               # its edges are thickened: 12 in wide, down to 18 in below the ground
Z_ST = Z_SL + T2 + 2.353              # top of the studs (92 5/8 in studs on one bottom plate)
Z_PL = Z_ST + 2 * T2                  # top of the double top plate: 8 ft 1 1/8 in above the slab
TH = math.atan2(8, 12)                # the roof: 8 in 12
CT, SN, TT = math.cos(TH), math.sin(TH), math.tan(TH)
SEAT = 0.076                          # the birdsmouth: a 3 in level seat cut on the plate; the notch is SEAT * sin = 1 5/8 in deep, a quarter of 7 1/4 in is 1 13/16
PD = D8 / CT                          # a rafter measured plumb
OH = 0.406                            # the rafter tails run 16 in past the wall
YR = BW / 2                           # the ridge
YF = YR - T2 / 2                      # the face of the ridge board
def zb(y): return Z_PL + (y - SEAT) * TT          # underside of a left-hand rafter at y
def zt(y): return zb(y) + PD                      # and its top
Z_RT = zt(YF)                         # top of the ridge board
Z_RB = Z_RT - D10                     # its underside: lower than the cut end of the rafters, as the code asks
Z_CT = Z_PL + (Z_RT - Z_PL) * 0.70    # underside of the collar ties: in the upper third of the attic
OSB_T = 0.011                         # 7/16 in sheathing
PANEL_W, PANEL_L = 1.2192, 2.4384     # 4 x 8 ft panels
TOP_T = 0.20                          # topsoil
BARE = 0.55                           # bare backfill along the slab
Y_F, Y_BK = -45.0, BW + 45.0          # the ground runs this far to either side
XFAR, ZDEEP = -160.0, -16.0           # and this far back, and this deep
Z_L = -1.25                           # below this the cut shows clay, rock and bedrock

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection

# ---------- materials ----------
def nodes_of(mat):
    try: mat.use_nodes = True
    except Exception: pass
    nt = mat.node_tree
    return nt, nt.nodes, nt.links

def sock(node, name, typ=None, out=False):
    for s in (node.outputs if out else node.inputs):
        if s.name == name and (typ is None or s.type == typ): return s
    raise KeyError(name)

def emission(name, rgb):
    m = bpy.data.materials.new(name)
    nt, n, l = nodes_of(m); n.clear()
    o = n.new("ShaderNodeOutputMaterial"); e = n.new("ShaderNodeEmission")
    e.inputs[0].default_value = (*rgb, 1); e.inputs[1].default_value = 1.0
    l.new(e.outputs[0], o.inputs[0])
    return m

class NB:
    """small node builder for one procedural material"""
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
    def voronoi(s, vec, scale, rnd=1.0):
        v = s.n.new("ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value = scale
        try: v.inputs["Randomness"].default_value = rnd
        except Exception: pass
        s.l.new(vec, v.inputs["Vector"])
        sep = s.n.new("ShaderNodeSeparateXYZ"); s.l.new(v.outputs["Color"], sep.inputs[0])
        return sep.outputs[0], v.outputs["Distance"]
    def mrange(s, src, a, b, c, d):
        r = s.n.new("ShaderNodeMapRange")
        r.inputs[1].default_value = a; r.inputs[2].default_value = b
        r.inputs[3].default_value = c; r.inputs[4].default_value = d
        s.l.new(src, r.inputs[0]); return r.outputs[0]
    def lerp3(s, fac, c1, c2):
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

def paint(name, rgb, rough=0.6, grain=0.0, coat=0.0):
    b = NB(name, rough)
    b.bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    if grain:
        b.bump(b.math("ADD", b.math("MULTIPLY", b.noise(b.P, 900.0, 1.0), 0.6), b.math("MULTIPLY", b.noise(b.P, 60.0, 2.0), 0.4)), grain, 0.0006)
    if coat:
        try: b.bsdf.inputs["Coat Weight"].default_value = coat; b.bsdf.inputs["Coat Roughness"].default_value = 0.25
        except Exception: pass
    return b.m

def concrete(name, base=0.34, rough=0.62, grain=0.6, pores=0.0):
    """cast concrete. pores adds the small air holes left against a form."""
    b = NB(name, rough)
    cloud = b.mrange(b.noise(b.P, 1.6, 3.0), 0.30, 0.72, -0.055, 0.055)
    mid = b.mrange(b.noise(b.P, 9.0, 3.0), 0.30, 0.70, -0.035, 0.035)
    fine = b.mrange(b.noise(b.P, 260.0, 1.0), 0.25, 0.75, -0.028 * grain, 0.028 * grain)
    val = b.math("ADD", b.math("ADD", b.math("ADD", base, cloud), mid), fine)
    h = b.math("ADD", b.math("MULTIPLY", b.noise(b.P, 120.0, 1.0), 0.25), b.math("MULTIPLY", b.noise(b.P, 14.0, 2.0), 0.35))
    if pores:
        _, d = b.voronoi(b.P, 85.0)
        few = b.math("GREATER_THAN", b.noise(b.P, 30.0, 1.0), 0.52)          # pores come in patches
        hole = b.math("MULTIPLY", b.math("LESS_THAN", d, 0.13), few)
        val = b.math("SUBTRACT", val, b.math("MULTIPLY", hole, 0.16 * pores))
        h = b.math("SUBTRACT", h, b.math("MULTIPLY", hole, 0.9 * pores))
    b.color(b.grey(val, (1.0, 0.985, 0.96)))
    b.bump(h, 0.55, 0.006)
    return b.m

def cut_concrete(name):
    """sawn concrete: stones of many greys and browns in a grey paste"""
    b = NB(name, 0.72)
    c1, d1 = b.voronoi(b.P, 62.0)                 # coarse aggregate, up to about 3/4 in
    c2, d2 = b.voronoi(b.P, 170.0)                # small stones
    big = b.math("LESS_THAN", d1, 0.36)
    small = b.math("MULTIPLY", b.math("LESS_THAN", d2, 0.30), b.math("SUBTRACT", 1.0, big))
    paste = b.math("ADD", 0.36, b.mrange(b.noise(b.P, 300.0, 2.0), 0.3, 0.7, -0.05, 0.05))
    stone1 = b.mrange(c1, 0.0, 1.0, 0.10, 0.62)
    stone2 = b.mrange(c2, 0.0, 1.0, 0.14, 0.55)
    val = b.math("ADD", b.math("ADD", b.math("MULTIPLY", paste, b.math("SUBTRACT", 1.0, b.math("ADD", big, small))),
                               b.math("MULTIPLY", stone1, big)), b.math("MULTIPLY", stone2, small))
    warm = b.math("MULTIPLY", b.math("GREATER_THAN", c1, 0.62), big)       # some stones are brown
    rgb = b.n.new("ShaderNodeCombineColor")
    b.l.new(b.math("MULTIPLY", val, b.math("MULTIPLY_ADD", warm, 0.16, 1.0)), rgb.inputs[0])
    b.l.new(val, rgb.inputs[1])
    b.l.new(b.math("MULTIPLY", val, b.math("MULTIPLY_ADD", warm, -0.22, 0.97)), rgb.inputs[2])
    b.color(rgb.outputs[0])
    b.bump(b.math("ADD", b.math("MULTIPLY", big, 0.5), b.math("MULTIPLY", b.noise(b.P, 400.0, 2.0), 0.5)), 0.25, 0.0012)
    return b.m

def rebar_mat(name):
    """mill-scale steel with a light rust and the raised ribs of deformed bar. A bar runs along its own z."""
    b = NB(name, 0.50)
    b.bsdf.inputs["Metallic"].default_value = 0.65
    x, y, z = b.dot((1, 0, 0)), b.dot((0, 1, 0)), b.dot((0, 0, 1))
    rnd = b.n.new("ShaderNodeObjectInfo").outputs["Random"]
    sh = b.xyz(b.math("MULTIPLY", rnd, 9.0), b.math("MULTIPLY", rnd, 5.0), b.math("ADD", z, b.math("MULTIPLY", rnd, 31.0)))
    rust = b.mrange(b.noise(sh, 17.0, 4.0, 0.62), 0.42, 0.74, 0.0, 1.0)
    ribs = b.math("SINE", b.math("MULTIPLY", b.math("ADD", z, b.math("MULTIPLY", x, 0.45)), 2 * math.pi / 0.0105))
    rib = b.mrange(ribs, 0.05, 0.75, 0.0, 1.0)                              # a rib with sloping sides
    spine = b.mrange(b.math("ABSOLUTE", y), 0.0010, 0.0026, 1.0, 0.0)      # the two long ribs
    h = b.math("MAXIMUM", rib, spine)
    worn = b.math("MULTIPLY_ADD", h, 0.75, 0.80)                            # the ribs are rubbed a little brighter, the valleys darker
    c1, c2 = (0.060, 0.062, 0.068), (0.235, 0.105, 0.052)
    rgb = b.n.new("ShaderNodeCombineColor")
    for i in range(3):
        b.l.new(b.math("MULTIPLY", b.math("MULTIPLY_ADD", rust, c2[i] - c1[i], c1[i]), worn), rgb.inputs[i])
    b.color(rgb.outputs[0])
    b.bump(h, 1.0, 0.0020)
    return b.m

def steel_mat(name):
    """thin bar (ties, spiral): dark mill scale with a light rust, no ribs to speak of at this size"""
    b = NB(name, 0.48)
    b.bsdf.inputs["Metallic"].default_value = 0.7
    rust = b.mrange(b.noise(b.P, 23.0, 4.0, 0.62), 0.40, 0.72, 0.0, 1.0)
    b.color(b.lerp3(rust, (0.070, 0.072, 0.080), (0.26, 0.115, 0.055)))
    b.bump(b.noise(b.P, 700.0, 2.0), 0.3, 0.0006)
    return b.m


def soil(name, base=(0.215, 0.135, 0.075)):
    b = NB(name, 0.95)
    big = b.noise(b.P, 5.0, 3.0); mid = b.noise(b.P, 40.0, 3.0); fine = b.noise(b.P, 400.0, 2.0)
    f = b.math("ADD", b.math("ADD", b.mrange(big, 0.3, 0.7, 0.72, 1.12), b.mrange(mid, 0.3, 0.7, -0.14, 0.14)), b.mrange(fine, 0.3, 0.7, -0.10, 0.10))
    rgb = b.n.new("ShaderNodeCombineColor")
    for i in range(3): b.l.new(b.math("MULTIPLY", f, base[i]), rgb.inputs[i])
    b.color(rgb.outputs[0])
    b.bump(b.math("ADD", b.math("ADD", b.math("MULTIPLY", mid, 0.6), b.math("MULTIPLY", fine, 0.3)), b.math("MULTIPLY", b.noise(b.P, 130.0, 2.0), 0.5)), 0.9, 0.012)
    return b.m

def stone(name):
    """crushed stone: every stone in the mesh gets its own grey"""
    b = NB(name, 0.85)
    geo = b.n.new("ShaderNodeNewGeometry")
    rnd = sock(geo, "Random Per Island", out=True)
    v = b.math("ADD", b.mrange(rnd, 0.0, 1.0, 0.20, 0.56), b.mrange(b.noise(b.P, 300.0, 2.0), 0.3, 0.7, -0.03, 0.03))
    b.color(b.grey(v, (1.0, 0.96, 0.90)))
    b.bump(b.noise(b.P, 500.0, 2.0), 0.4, 0.001)
    return b.m

def grass_mat(name):
    """blades of grass: every blade in the mesh gets its own green"""
    b = NB(name, 0.55)
    geo = b.n.new("ShaderNodeNewGeometry")
    rnd = sock(geo, "Random Per Island", out=True)
    b.color(b.lerp3(rnd, (0.045, 0.125, 0.018), (0.150, 0.270, 0.045)))
    return b.m

BLACK = emission("black", (0, 0, 0))
KEY = [emission("key_r", (1, 0, 0)), emission("key_g", (0, 1, 0)), emission("key_b", (0, 0, 1))]

M_CONC = concrete("concrete", base=0.30, rough=0.78, grain=1.0, pores=1.0)
M_CUT = cut_concrete("cut")
M_SOIL = soil("soil")
M_TOPSOIL = soil("topsoil", (0.120, 0.078, 0.045))
M_THATCH = soil("thatch", (0.120, 0.225, 0.038))
M_GRASS = grass_mat("grass")
M_STONE = stone("stone")
M_STONE_BED = paint("stone_bed", (0.06, 0.06, 0.055), 0.95)
M_FABRIC = paint("fabric", (0.025, 0.025, 0.028), 0.9, grain=0.8)          # filter fabric between the gravel and the soil
M_REBAR = rebar_mat("rebar")
M_BEND = steel_mat("bend")
M_PVC = paint("pvc", (0.80, 0.80, 0.77), 0.38)
M_HOLE = paint("hole", (0.012, 0.012, 0.012), 0.9)

# ---------- outdoors: materials ----------
HAZE = (0.60, 0.71, 0.86)                 # the colour that distance fades to (the sky near the horizon)
HAZE_E = float(os.environ.get("HAZE_E", 0.42))

def bsdf_of(mat):
    nt, n, l = nodes_of(mat)
    return n, l, [x for x in n if x.type == "BSDF_PRINCIPLED"][0]

def mul_color(mat, fac, dark):
    """darken the colour where fac (a socket, 0 to 1) is high"""
    n, l, bs = bsdf_of(mat)
    mx = n.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"
    l.new(fac, mx.inputs[0])
    if bs.inputs["Base Color"].links: l.new(bs.inputs["Base Color"].links[0].from_socket, mx.inputs[6])
    else: mx.inputs[6].default_value = bs.inputs["Base Color"].default_value
    mx.inputs[7].default_value = dark if isinstance(dark, tuple) else (dark, dark, dark, 1)
    l.new(mx.outputs[2], bs.inputs["Base Color"])

def pos_noise(mat, scale, lo, hi, stretch=(1, 1, 1), detail=3.0):
    """a 0 to 1 patchiness in world space: noise between lo and hi"""
    n, l, bs = bsdf_of(mat)
    g = n.new("ShaderNodeNewGeometry"); mp = n.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = stretch
    l.new(g.outputs["Position"], mp.inputs["Vector"])
    nz = n.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = scale; nz.inputs["Detail"].default_value = detail
    l.new(mp.outputs[0], nz.inputs["Vector"])
    mr = n.new("ShaderNodeMapRange"); mr.inputs[1].default_value = lo; mr.inputs[2].default_value = hi
    l.new(nz.outputs[0], mr.inputs[0])
    return mr.outputs[0]

def _math(n, l, op, a, b=None):
    m = n.new("ShaderNodeMath"); m.operation = op
    for i, v in enumerate((a, b)):
        if v is None: continue
        if isinstance(v, (int, float)): m.inputs[i].default_value = v
        else: l.new(v, m.inputs[i])
    return m.outputs[0]

def grid_lines(mat, spacing, width, axes="xy", offset=0.0):
    """1 on thin lines every `spacing` metres along the given world axes (joints, form seams)"""
    n, l, bs = bsdf_of(mat)
    g = n.new("ShaderNodeNewGeometry"); sp = n.new("ShaderNodeSeparateXYZ"); l.new(g.outputs["Position"], sp.inputs[0])
    out = None
    for ax in axes:
        v = _math(n, l, "DIVIDE", _math(n, l, "SUBTRACT", sp.outputs["xyz".index(ax)], offset), spacing)
        d = _math(n, l, "ABSOLUTE", _math(n, l, "SUBTRACT", _math(n, l, "FRACT", _math(n, l, "ADD", v, 0.5)), 0.5))
        ln = _math(n, l, "LESS_THAN", d, width / 2 / spacing)
        out = ln if out is None else _math(n, l, "MAXIMUM", out, ln)
    return out

def rough_by(mat, fac, r0, r1):
    n, l, bs = bsdf_of(mat)
    mr = n.new("ShaderNodeMapRange"); mr.inputs[3].default_value = r0; mr.inputs[4].default_value = r1
    l.new(fac, mr.inputs[0]); l.new(mr.outputs[0], bs.inputs["Roughness"])

def hazed(mat, dist=160.0):
    """far things fade toward the sky colour with distance from the camera"""
    n, l, bs = bsdf_of(mat)
    out = [x for x in n if x.type == "OUTPUT_MATERIAL"][0]
    cd = n.new("ShaderNodeCameraData")
    f = _math(n, l, "MINIMUM", _math(n, l, "DIVIDE", cd.outputs["View Distance"], dist), 0.93)
    em = n.new("ShaderNodeEmission"); em.inputs[0].default_value = (*HAZE, 1); em.inputs[1].default_value = HAZE_E
    mix = n.new("ShaderNodeMixShader"); l.new(f, mix.inputs[0]); l.new(bs.outputs[0], mix.inputs[1]); l.new(em.outputs[0], mix.inputs[2])
    l.new(mix.outputs[0], out.inputs[0])
    return mat

def island_mat(name, c0, c1, rough=0.85):
    """every separate piece of the mesh gets its own shade between two colours (trees, blades)"""
    b = NB(name, rough)
    geo = b.n.new("ShaderNodeNewGeometry")
    b.color(b.lerp3(sock(geo, "Random Per Island", out=True), c0, c1))
    return b.m

def weathered(mat, streak=0.80, blotch=0.86):
    """rain streaks running down and broad uneven patches, as on concrete that has stood outside"""
    mul_color(mat, pos_noise(mat, 1.0, 0.46, 0.74, stretch=(13, 13, 0.8)), streak)
    mul_color(mat, pos_noise(mat, 0.9, 0.38, 0.70), blotch)
    return mat

weathered(M_CONC)
mul_color(M_CONC, grid_lines(M_CONC, 2.44, 0.006, "x", 0.35), 0.66)           # a form joint every 8 ft along the walls
M_CLAY = soil("clay", (0.31, 0.215, 0.125))
M_ROCK = soil("rock", (0.21, 0.195, 0.175))
mul_color(M_ROCK, pos_noise(M_ROCK, 1.0, 0.44, 0.60, stretch=(0.22, 0.22, 7.0)), 0.58)   # bedding: flat darker bands
M_BED = soil("bedrock", (0.105, 0.105, 0.112))
mul_color(M_BED, pos_noise(M_BED, 1.0, 0.44, 0.60, stretch=(0.15, 0.15, 4.0)), 0.6)
hazed(M_THATCH, 300)
M_FIELD = hazed(soil("field", (0.120, 0.225, 0.038)), 300)
M_TREE = hazed(island_mat("tree", (0.016, 0.050, 0.012), (0.050, 0.105, 0.030)), 900)
M_FIR = hazed(island_mat("fir", (0.010, 0.030, 0.012), (0.028, 0.062, 0.024)), 900)
M_TRUNK = hazed(paint("trunk", (0.06, 0.04, 0.03), 0.9), 900)
M_HILL = hazed(paint("hill", (0.050, 0.095, 0.040), 0.95, grain=0.9), 1150)

# ---------- geometry helpers ----------
GROUP = {}
def reg(ob, group):
    GROUP.setdefault(group, []).append(ob); return ob

def add(name, verts, faces, mat, group, bevel=0.0):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob)
    me.materials.append(mat)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    if bevel:
        bv = ob.modifiers.new("bevel", "BEVEL"); bv.width = bevel; bv.segments = 2; bv.limit_method = "ANGLE"
    return reg(ob, group)

def box(name, x0, x1, y0, y1, z0, z1, mat, group, bevel=0.0):
    x0, x1 = min(x0, x1), max(x0, x1); y0, y1 = min(y0, y1), max(y0, y1); z0, z1 = min(z0, z1), max(z0, z1)
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return add(name, v, f, mat, group, bevel)

def prism_y(name, prof, y0, y1, mat, group, bevel=0.0):
    """an outline drawn in (x, z), pushed from y = y0 to y1"""
    n = len(prof)
    verts = [(p[0], y0, p[1]) for p in prof] + [(p[0], y1, p[1]) for p in prof]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return add(name, verts, faces, mat, group, bevel)

def tube(name, a, b, r, mat, group, seg=24):
    a, b = Vector(a), Vector(b); d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=d.length)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); me.materials.append(mat)
    for p in me.polygons: p.use_smooth = len(p.vertices) == 4
    ob.matrix_world = Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    return reg(ob, group)

def ring(bm, c, normal, R, r, seg=14, tseg=6):
    """a small torus (a loop of tie wire) added to a bmesh: centre c, axis normal"""
    n = Vector(normal).normalized()
    a = n.cross(Vector((0, 0, 1)))
    if a.length < 0.1: a = n.cross(Vector((1, 0, 0)))
    a.normalize(); b_ = n.cross(a)
    vs = []
    for i in range(seg):
        t = 2 * math.pi * i / seg
        d = a * math.cos(t) + b_ * math.sin(t)
        row = []
        for j in range(tseg):
            u = 2 * math.pi * j / tseg
            row.append(bm.verts.new(Vector(c) + d * (R + r * math.cos(u)) + n * (r * math.sin(u))))
        vs.append(row)
    for i in range(seg):
        for j in range(tseg):
            f = bm.faces.new((vs[i][j], vs[(i + 1) % seg][j], vs[(i + 1) % seg][(j + 1) % tseg], vs[i][(j + 1) % tseg]))
            f.smooth = True

def sweep(name, pts, r, mat, group, closed=False, seg=10):
    """a round bar along a line of points (a tie, a spiral, a buckled bar)"""
    P = [Vector(p) for p in pts]; n = len(P)
    T = []
    for i in range(n):
        a = P[i - 1] if (i > 0 or closed) else P[i]
        b_ = P[(i + 1) % n] if (i < n - 1 or closed) else P[i]
        T.append((b_ - a).normalized())
    nrm = T[0].cross(Vector((0, 0, 1)))
    if nrm.length < 1e-3: nrm = T[0].cross(Vector((1, 0, 0)))
    bm = bmesh.new(); rings = []
    for i in range(n):
        nrm = nrm - T[i] * nrm.dot(T[i]); nrm.normalize()
        bn = T[i].cross(nrm)
        rings.append([bm.verts.new(P[i] + (nrm * math.cos(2 * math.pi * k / seg) + bn * math.sin(2 * math.pi * k / seg)) * r) for k in range(seg)])
    for i in range(n if closed else n - 1):
        A, B = rings[i], rings[(i + 1) % n]
        for k in range(seg):
            f = bm.faces.new((A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k])); f.smooth = True
    if not closed:
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); me.materials.append(mat)
    return reg(ob, group)


# ---------- more geometry helpers ----------
def prism_x(name, prof, x0, x1, mat, group, bevel=0.0):
    """an outline drawn in (y, z), pushed from x = x0 to x1"""
    n = len(prof)
    verts = [(x0, p[0], p[1]) for p in prof] + [(x1, p[0], p[1]) for p in prof]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return add(name, verts, faces, mat, group, bevel)

def grass(name, x0, x1, y0, y1, z, per_m2=26000, seed=11, scale=1.0):
    rng = np.random.default_rng(seed)
    n = int((x1 - x0) * (y1 - y0) * per_m2 * float(os.environ.get("GRASS", 1.0)))
    gx = rng.uniform(x0 + 0.006, x1 - 0.006, n); gy = rng.uniform(y0 + 0.006, y1 - 0.006, n)
    ang = rng.uniform(0, 2 * math.pi, n); wd = rng.uniform(0.0035, 0.0065, n) * scale; ht = rng.uniform(0.030, 0.075, n) * scale
    lean = rng.uniform(0.0, 0.45, n) * ht; la = rng.uniform(0, 2 * math.pi, n)
    dx, dy = np.cos(ang) * wd / 2, np.sin(ang) * wd / 2
    V = np.empty((n, 3, 3), np.float32)
    V[:, 0] = np.stack([gx - dx, gy - dy, np.full(n, z + 0.002)], 1)
    V[:, 1] = np.stack([gx + dx, gy + dy, np.full(n, z + 0.002)], 1)
    V[:, 2] = np.stack([gx + np.cos(la) * lean, gy + np.sin(la) * lean, z + ht], 1)
    me = bpy.data.meshes.new(name); me.vertices.add(n * 3); me.loops.add(n * 3); me.polygons.add(n)
    me.vertices.foreach_set("co", V.reshape(-1))
    me.loops.foreach_set("vertex_index", np.arange(n * 3, dtype=np.int32))
    me.polygons.foreach_set("loop_start", np.arange(0, n * 3, 3, dtype=np.int32))
    try: me.polygons.foreach_set("loop_total", np.full(n, 3, dtype=np.int32))
    except Exception: pass
    me.update(calc_edges=True); me.validate()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); me.materials.append(M_GRASS)
    return reg(ob, "common")

# ---------- outdoors: builders ----------
def boxes(name, items, mat, group="common"):
    """many plain boxes in one mesh: (x0, x1, y0, y1, z0, z1) each"""
    verts, faces = [], []
    for (x0, x1, y0, y1, z0, z1) in items:
        i = len(verts)
        verts += [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        faces += [(i, i + 3, i + 2, i + 1), (i + 4, i + 5, i + 6, i + 7), (i, i + 1, i + 5, i + 4), (i + 1, i + 2, i + 6, i + 5), (i + 2, i + 3, i + 7, i + 6), (i + 3, i, i + 4, i + 7)]
    return add(name, verts, faces, mat, group)

def bars(name, segs, r, mat, group="common", sides=6):
    """many straight round bars in one mesh: (a, b) end points each"""
    bm = bmesh.new()
    for a, b_ in segs:
        a, b_ = Vector(a), Vector(b_); d = b_ - a
        M = Matrix.Translation((a + b_) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r, radius2=r, depth=d.length, matrix=M)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); me.materials.append(mat)
    return reg(ob, group)

def conifers(name, n, xr, yr, mat, trunk, seed=3, h=(7.0, 15.0), z=0.0):
    """a stand of simple fir trees: a trunk and a stack of cones each"""
    random.seed(seed); bm = bmesh.new(); tr = []
    for _ in range(n):
        x, y = random.uniform(*xr), random.uniform(*yr); H = random.uniform(*h); R = H * random.uniform(0.16, 0.22)
        tr.append(((x, y, z), (x, y, z + H * 0.3)))
        k = random.randint(10, 13)
        for i in range(k):
            f = i / k
            M = Matrix.Translation((x, y, z + H * (0.20 + 0.80 * f) + H * 0.16)) @ Matrix.Rotation(random.uniform(0, 6.3), 4, "Z") \
                @ Euler((random.uniform(-0.12, 0.12), random.uniform(-0.12, 0.12), 0.0)).to_matrix().to_4x4()
            bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=R * (1.0 - 0.86 * f) * random.uniform(0.80, 1.18), radius2=R * 0.03, depth=H * 0.22, matrix=M)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); me.materials.append(mat); reg(ob, "common")
    bars(name + "_trunks", tr, 0.16, trunk)

def broadleaf(name, n, xr, yr, mat, trunk, seed=4, h=(5.0, 9.0), z=0.0):
    """round-headed trees: a trunk and a cloud of leaf masses each. One ball is made once and copied, which is quick."""
    random.seed(seed); tr = []
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    tv = [v.co.copy() for v in bm.verts]; tf = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
    verts, faces = [], []
    for _ in range(n):
        x, y = random.uniform(*xr), random.uniform(*yr); H = random.uniform(*h)
        tr.append(((x, y, z), (x, y, z + H * 0.55)))
        for i in range(random.randint(14, 20)):
            r = H * random.uniform(0.09, 0.17); rz = r * random.uniform(0.7, 0.95)
            cx, cy, cz = x + random.uniform(-1, 1) * H * 0.30, y + random.uniform(-1, 1) * H * 0.30, z + H * random.uniform(0.42, 0.95)
            o = len(verts)
            verts += [(cx + v.x * r, cy + v.y * r, cz + v.z * rz) for v in tv]
            faces += [[o + k for k in f] for f in tf]
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); me.materials.append(mat); reg(ob, "common")
    bars(name + "_trunks", tr, 0.14, trunk)

def hills(name, items, mat):
    """far hills: big flattened domes, (x, y, radius, height) each"""
    bm = bmesh.new()
    for (x, y, r, hgt) in items:
        bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0, matrix=Matrix.Translation((x, y, -hgt * 0.15)) @ Matrix.Diagonal((r, r, hgt, 1.0)))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); me.materials.append(mat)
    return reg(ob, "common")

def stencil(name, text, size, loc, rot, mat, group="common"):
    """lettering as a thin mesh (Blender's own font), centred on loc"""
    cu = bpy.data.curves.new(name, "FONT"); cu.body = text; cu.size = size; cu.extrude = 0.0015; cu.align_x = "CENTER"; cu.align_y = "CENTER"
    tmp = bpy.data.objects.new(name + "_c", cu); col.objects.link(tmp)
    tmp.location = loc; tmp.rotation_euler = rot
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); ob.matrix_world = tmp.matrix_world.copy(); me.materials.append(mat)
    bpy.data.objects.remove(tmp)
    return reg(ob, group)

# ---------- wood, panels and hardware ----------
def axes(d):
    d = Vector(d).normalized()
    e2 = d.cross(Vector((0, 0, 1)))
    if e2.length < 0.1: e2 = d.cross(Vector((1, 0, 0)))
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

def endgrain(name, cy, cz, light, dark, ring=0.0046):
    """the sawn end of a board: arcs of growth rings around a centre (cy, cz) that lies outside the board"""
    b = NB(name, 0.72)
    y, z = b.dot((0, 1, 0)), b.dot((0, 0, 1))
    dy, dz = b.math("SUBTRACT", y, cy), b.math("SUBTRACT", z, cz)
    r = b.math("SQRT", b.math("ADD", b.math("MULTIPLY", dy, dy), b.math("MULTIPLY", dz, dz)))
    wob = b.mrange(b.noise(b.P, 22.0, 2.0), 0.3, 0.7, -0.005, 0.005)
    s = b.math("SINE", b.math("MULTIPLY", b.math("ADD", r, wob), 2 * math.pi / ring))
    f = b.math("ADD", b.mrange(s, 0.25, 1.0, 0.04, 0.78), b.mrange(b.noise(b.P, 500.0, 2.0), 0.3, 0.7, -0.07, 0.07))
    b.color(b.lerp3(f, light, dark))
    b.bump(s, 0.12, 0.0006)
    return b.m

def osb(name):
    """oriented strand board lying flat: strands in the (x, y) plane, and every panel its own patch of them"""
    b = NB(name, 0.66)
    rnd = b.n.new("ShaderNodeObjectInfo").outputs["Random"]
    u = b.math("ADD", b.dot((1, 0, 0)), b.math("MULTIPLY", rnd, 11.0)); v = b.math("ADD", b.dot((0, 1, 0)), b.math("MULTIPLY", rnd, 7.0))
    c1, d1 = b.voronoi(b.xyz(b.math("MULTIPLY", u, 0.30), v, 0.0), 42.0)
    c2, d2 = b.voronoi(b.xyz(u, b.math("MULTIPLY", v, 0.30), 0.0), 38.0)
    pick = b.math("GREATER_THAN", b.noise(b.xyz(u, v, 0.0), 26.0, 0.0), 0.5)
    val = b.math("ADD", b.math("MULTIPLY", c1, pick), b.math("MULTIPLY", c2, b.math("SUBTRACT", 1.0, pick)))
    tone = b.math("ADD", b.math("ADD", val, b.mrange(b.noise(b.xyz(u, v, 0.0), 150.0, 1.0), 0.3, 0.7, -0.10, 0.10)), b.mrange(rnd, 0.0, 1.0, -0.06, 0.06))
    b.color(b.lerp3(tone, (0.36, 0.22, 0.09), (0.80, 0.61, 0.33)))
    b.bump(val, 0.18, 0.001)
    return b.m

def metal(name, rgb=(0.62, 0.63, 0.65), rough=0.35):
    b = NB(name, rough)
    b.bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    b.bsdf.inputs["Metallic"].default_value = 1.0
    b.bump(b.noise(b.P, 40.0, 2.0), 0.08, 0.0005)                          # the faint spangle of a zinc coat
    return b.m

def sheet(name):
    """grey plastic sheet lying on the ground: glossy, with wrinkles"""
    b = NB(name, 0.28)
    b.bsdf.inputs["Base Color"].default_value = (0.17, 0.18, 0.20, 1)
    b.bump(b.math("ADD", b.noise(b.P, 5.0, 4.0, 0.6), b.math("MULTIPLY", b.noise(b.P, 23.0, 3.0), 0.4)), 0.8, 0.03)
    return b.m

WD_L, WD_D = (0.72, 0.50, 0.26), (0.45, 0.27, 0.115)                       # framing lumber
PT_L, PT_D = (0.40, 0.37, 0.17), (0.23, 0.21, 0.085)                       # pressure-treated: a green-brown tint
M_WOOD_X = wood("wood_x", (1, 0, 0), WD_L, WD_D)
M_WOOD_Y = wood("wood_y", (0, 1, 0), WD_L, WD_D)
M_PT_X = wood("pt_x", (1, 0, 0), light=PT_L, dark=PT_D, rough=0.66)
M_PT_Y = wood("pt_y", (0, 1, 0), light=PT_L, dark=PT_D, rough=0.66)
M_PT_Z = wood("pt_z", (0, 0, 1), light=PT_L, dark=PT_D, rough=0.66)
M_OSB = osb("osb")
M_GALV = metal("galv", (0.66, 0.68, 0.70), 0.42)                           # post bases and caps: galvanized steel
M_ZINC = metal("zinc", (0.70, 0.71, 0.73), 0.34)                           # anchor bolts, nuts and washers
M_PIER = concrete("pier", base=0.37, rough=0.78, grain=1.0, pores=0.5)     # the pads under the posts: newer, lighter concrete
M_SEALER = paint("sealer", (0.16, 0.36, 0.62), 0.75)                       # the foam gasket under the sill plate
M_POLY = sheet("poly")

def osb_dir(name, du, dv):
    """oriented strand board in any plane: strands lie in the plane of the two directions du and dv, and every panel has its own patch of them"""
    b = NB(name, 0.66)
    rnd = b.n.new("ShaderNodeObjectInfo").outputs["Random"]
    u = b.math("ADD", b.dot(du), b.math("MULTIPLY", rnd, 11.0)); v = b.math("ADD", b.dot(dv), b.math("MULTIPLY", rnd, 7.0))
    c1, d1 = b.voronoi(b.xyz(b.math("MULTIPLY", u, 0.30), v, 0.0), 42.0)
    c2, d2 = b.voronoi(b.xyz(u, b.math("MULTIPLY", v, 0.30), 0.0), 38.0)
    pick = b.math("GREATER_THAN", b.noise(b.xyz(u, v, 0.0), 26.0, 0.0), 0.5)
    val = b.math("ADD", b.math("MULTIPLY", c1, pick), b.math("MULTIPLY", c2, b.math("SUBTRACT", 1.0, pick)))
    tone = b.math("ADD", b.math("ADD", val, b.mrange(b.noise(b.xyz(u, v, 0.0), 150.0, 1.0), 0.3, 0.7, -0.10, 0.10)), b.mrange(rnd, 0.0, 1.0, -0.06, 0.06))
    b.color(b.lerp3(tone, (0.36, 0.22, 0.09), (0.80, 0.61, 0.33)))
    b.bump(val, 0.18, 0.001)
    return b.m

M_WOOD_Z = wood("wood_z", (0, 0, 1), WD_L, WD_D)                            # studs
M_WOOD_RL = wood("wood_rl", (0, CT, SN), WD_L, WD_D)                        # rafters: the grain runs up the slope
M_WOOD_RR = wood("wood_rr", (0, -CT, SN), WD_L, WD_D)
M_OSB_L = osb_dir("osb_l", (1, 0, 0), (0, CT, SN))                          # roof sheathing on each slope
M_OSB_R = osb_dir("osb_r", (1, 0, 0), (0, -CT, SN))
M_OSB_V = osb_dir("osb_v", (1, 0, 0), (0, 0, 1))                            # wall sheathing on the side walls
M_OSB_B = osb_dir("osb_b", (0, 1, 0), (0, 0, 1))                            # and on the back wall
M_SLAB = weathered(concrete("slab", base=0.36, rough=0.70, grain=1.0, pores=0.4), 0.90, 0.88)
mul_color(M_SLAB, grid_lines(M_SLAB, 2.44, 0.005, "xy", 0.0), 0.62)          # saw-cut joints every 8 ft
M_BASE = soil("base", (0.27, 0.26, 0.245))                                  # crushed stone under the slab
M_NAIL = metal("nail", (0.50, 0.51, 0.53), 0.45)

# ---------- the land: fields to the horizon, a tree line and hills where the cameras look ----------
box("field_l", -3000, X_C, -3000, Y_F, ZDEEP, -0.02, M_FIELD, "common")
box("field_r", -3000, X_C, Y_BK, 3000, ZDEEP, -0.02, M_FIELD, "common")
box("field_b", -3000, XFAR, Y_F, Y_BK, ZDEEP, -0.02, M_FIELD, "common")
conifers("firs", 260, (-420, -260), (-520, 330), M_FIR, M_TRUNK, seed=3, h=(11.0, 19.0), z=0.0)
broadleaf("oaks", 120, (-400, -240), (-500, 320), M_TREE, M_TRUNK, seed=4, h=(9.0, 14.0))
hills("hills", [(-900, 300, 520, 70), (-1100, -500, 600, 95), (-700, -1100, 480, 55), (-560, 1050, 500, 60), (-1500, -80, 800, 120)], M_HILL)

# ---------- the ground, cut off at x = X_C. The pieces fit around the concrete: nothing overlaps on the cut face ----------
def ground(name, y0, y1, z0, z1, mat=None, x0=XFAR, x1=X_C):
    return box(name, x0, x1, y0, y1, z0, z1, mat or M_SOIL, "common")
YS = ET + 0.15                                                              # where the thickened edge has thinned to the slab
YG = ET + 0.15 * (Z_U - 0.10 - Z_FB) / (Z_U - Z_FB)                         # and where the stone under the slab meets it
SLAB = [(0.0, Z_FB), (ET, Z_FB), (YS, Z_U), (BW - YS, Z_U), (BW - ET, Z_FB), (BW, Z_FB), (BW, Z_SL), (0.0, Z_SL)]
prism_x("slab", SLAB, -BL, X_C, M_SLAB, "common")
prism_x("slab_skin", [(y + (0.0006 if y < YR else -0.0006), z + (0.0006 if z < 0.1 else -0.0006)) for y, z in SLAB], X_C, X_C + 0.0015, M_CUT, "common")
prism_x("base", [(YG, Z_U - 0.10), (BW - YG, Z_U - 0.10), (BW - YS, Z_U), (YS, Z_U)], -BL, X_C, M_BASE, "common")
prism_x("s_under", [(0.0, Z_L), (BW, Z_L), (BW, Z_FB), (BW - ET, Z_FB), (BW - YG, Z_U - 0.10), (YG, Z_U - 0.10), (ET, Z_FB), (0.0, Z_FB)], -BL, X_C, M_SOIL, "common")
ground("s_out_l", Y_F, 0.0, Z_L, -TOP_T)
ground("t_out_l", Y_F, 0.0, -TOP_T, 0.0, M_TOPSOIL)
ground("s_out_r", BW, Y_BK, Z_L, -TOP_T)
ground("t_out_r", BW, Y_BK, -TOP_T, 0.0, M_TOPSOIL)
ground("s_back", 0.0, BW, Z_L, -TOP_T, x1=-BL)
ground("t_back", 0.0, BW, -TOP_T, 0.0, M_TOPSOIL, x1=-BL)
box("thatch_l", XFAR, X_C, Y_F, -BARE, 0.0, 0.004, M_THATCH, "common")             # lawn, with a strip of bare backfill along the slab
box("thatch_r", XFAR, X_C, BW + BARE, Y_BK, 0.0, 0.004, M_THATCH, "common")
box("thatch_b", XFAR, -BL - BARE, -BARE, BW + BARE, 0.0, 0.004, M_THATCH, "common")
grass("grass_l1", -4.0, X_C, -4.2, -BARE, 0.0, seed=11)                             # thick near the cut, thinner and coarser further off
grass("grass_l2", -14.0, -4.0, -4.2, -BARE, 0.0, per_m2=8000, seed=13, scale=1.25)
grass("grass_l3", -20.0, X_C, -14.0, -4.2, 0.0, per_m2=1500, seed=14, scale=2.0)
grass("grass_b", -22.0, -BL - BARE, -4.2, BW + 4.0, 0.0, per_m2=1500, seed=15, scale=2.0)
grass("grass_r", -16.0, X_C, BW + BARE, BW + 7.0, 0.0, per_m2=1500, seed=16, scale=2.0)

# below: a stony clay, weathered rock and bedrock, with uneven boundaries between them
def wavy(base, a, ph):
    return [(Y_F + i * 0.5, base + a * math.sin((Y_F + i * 0.5) * 0.55 + ph) + a * 0.5 * math.sin((Y_F + i * 0.5) * 1.7 + ph * 2.1)) for i in range(int((Y_BK - Y_F) / 0.5) + 1)]
LY1 = [(Y_F, Z_L), (Y_BK, Z_L)]; LY2 = wavy(-2.9, 0.16, 1.7); LY3 = wavy(-6.0, 0.22, 2.9); LY4 = [(Y_F, ZDEEP), (Y_BK, ZDEEP)]
for nm, top, bot, mat in (("lay_b", LY1, LY2, M_CLAY), ("lay_c", LY2, LY3, M_ROCK), ("lay_d", LY3, LY4, M_BED)):
    prism_x(nm, top + bot[::-1], XFAR, X_C, mat, "common")
random.seed(17); bm = bmesh.new()                  # stones showing in the cut face of the clay
def stone_at(x, y, z, r):
    M = Matrix.Translation((x, y, z)) @ Euler((random.uniform(0, 6.3), random.uniform(0, 6.3), random.uniform(0, 6.3))).to_matrix().to_4x4() \
        @ Matrix.Diagonal((random.uniform(0.75, 1.25), random.uniform(0.75, 1.25), random.uniform(0.55, 0.9), 1.0))
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r, matrix=M)
for _ in range(700):
    r = random.uniform(0.018, 0.065)
    stone_at(X_C - r * 0.45, random.uniform(-8.0, BW + 8.0), random.uniform(-2.6, Z_L - 0.08), r)
for _ in range(60):
    r = random.uniform(0.07, 0.16)
    stone_at(X_C - r * 0.35, random.uniform(-8.0, BW + 8.0), random.uniform(-5.4, -3.2), r)
for _ in range(900):                               # and the crushed stone under the slab
    r = random.uniform(0.008, 0.019)
    stone_at(X_C - r * 0.5, random.uniform(YS + 0.02, BW - YS - 0.02), random.uniform(Z_U - 0.09, Z_U - 0.012), r)
me = bpy.data.meshes.new("cobbles"); bm.to_mesh(me); bm.free()
cb = bpy.data.objects.new("cobbles", me); col.objects.link(cb); me.materials.append(M_STONE); reg(cb, "common")

# ---------- the walls: 2x4 studs 16 in apart, a treated bottom plate, a double top plate ----------
def end_skin(name, y0, y1, z0, z1, cy, cz, light, dark, x=X_C):
    """the sawn end of a board that stops at x"""
    return box(name, x, x + 0.0012, y0 + 0.001, y1 - 0.001, z0 + 0.001, z1 - 0.001, endgrain("eg_" + name, cy, cz, light, dark), "common")

RX = [X0 - k * OC for k in range(int((BL - 0.17) / OC) + 1)]              # rafter pairs, with a stud under each one
plate = []
for side, y0 in (("l", 0.0), ("r", BW - W4)):
    box("sole_" + side, -BL, X_C, y0, y0 + W4, Z_SL, Z_SL + T2, M_PT_X, "common", 0.002)
    end_skin("sole_end_" + side, y0, y0 + W4, Z_SL, Z_SL + T2, y0 + 0.03, Z_SL - 0.09, PT_L, PT_D)
    for k, x in enumerate(RX + [-BL + W4 + T2 / 2]):
        box(f"stud_{side}_{k}", x - T2 / 2, x + T2 / 2, y0, y0 + W4, Z_SL + T2, Z_ST, M_WOOD_Z, "common", 0.002)
    for i in range(2):
        a = box(f"plate_{side}_{i}", -BL, X_C, y0, y0 + W4, Z_ST + i * T2, Z_ST + (i + 1) * T2, M_WOOD_X, "common", 0.002)
        b_ = end_skin(f"plate_end_{side}_{i}", y0, y0 + W4, Z_ST + i * T2, Z_ST + (i + 1) * T2, y0 + (0.16, -0.07)[i], Z_ST + (-0.11, 0.21)[i], WD_L, WD_D)
        plate += [a, b_]
box("sole_b", -BL, -BL + W4, W4, BW - W4, Z_SL, Z_SL + T2, M_PT_Y, "common", 0.002)       # the back wall
for i in range(2):
    box(f"plate_b_{i}", -BL, -BL + W4, W4, BW - W4, Z_ST + i * T2, Z_ST + (i + 1) * T2, M_WOOD_Y, "common", 0.002)
y = W4 + OC
while y < BW - W4 - 0.1:
    box(f"stud_b_{y:.2f}", -BL, -BL + W4, y - T2 / 2, y + T2 / 2, Z_SL + T2, Z_ST, M_WOOD_Z, "common", 0.002)
    if abs(y - YR) > 0.25:                                                 # and the studs of the gable above it
        box(f"gstud_{y:.2f}", -BL + T2, -BL + W4, y - T2 / 2, y + T2 / 2, Z_PL, zb(min(y, BW - y)) - 0.03, M_WOOD_Z, "common", 0.002)
    y += OC

# ---------- the roof frame ----------
RAF = [(-OH, zb(-OH)), (0.0, zb(0.0)), (0.0, Z_PL), (SEAT, Z_PL), (YF, zb(YF)), (YF, Z_RT), (-OH, zt(-OH))]   # a left-hand rafter: tail, heel cut, seat cut, and the plumb cut at the ridge
def mirror(prof): return [(BW - y, z) for (y, z) in prof][::-1]

ridge = [box("ridge", -BL, X_C, YF, YF + T2, Z_RB, Z_RT, M_WOOD_X, "common", 0.002),
         end_skin("ridge_end", YF, YF + T2, Z_RB, Z_RT, YF + 0.21, Z_RB - 0.16, WD_L, WD_D)]

rafters, joists, collars, ties, nails_l, nails_r = [], [], [], [], [], []
TK = 0.0016                                                               # 18 gauge steel, about 1/16 in with its zinc
for k, x in enumerate(RX + [-BL + T2 / 2]):
    rafters.append(prism_x(f"raf_l_{k}", RAF, x - T2 / 2, x + T2 / 2, M_WOOD_RL, "common", 0.002))
    rafters.append(prism_x(f"raf_r_{k}", mirror(RAF), x - T2 / 2, x + T2 / 2, M_WOOD_RR, "common", 0.002))
    if k == len(RX): break                                                # the gable pair sits on the back wall
    joists.append(box(f"cj_{k}", x - 3 * T2 / 2, x - T2 / 2, 0.0, BW, Z_PL, Z_PL + D6, M_WOOD_Y, "common", 0.002))   # a ceiling joist beside each pair, from wall to wall
    if k % 3 == 0:                                                        # a collar tie on every third pair: 4 ft apart
        ya = SEAT + (Z_CT - PD - Z_PL) / TT + 0.012; yb = SEAT + (Z_CT + W4 - PD - Z_PL) / TT + 0.012
        collars.append(prism_x(f"collar_{k}", [(ya, Z_CT), (BW - ya, Z_CT), (BW - yb, Z_CT + W4), (yb, Z_CT + W4)], x + T2 / 2, x + 3 * T2 / 2, M_WOOD_Y, "common", 0.002))
    xf = x + T2 / 2                                                       # a hurricane tie on each rafter: up the side of the rafter, over the plate and down its outside face
    for side, f in (("l", lambda y: y), ("r", lambda y: BW - y)):
        if k == 0 and side == "l": continue                              # not on yet on the first rafter, so its birdsmouth shows
        grp = []
        grp.append(box(f"tie_a_{side}_{k}", xf, xf + TK, f(0.006), f(0.050), Z_PL + 0.004, Z_PL + 0.120, M_GALV, "common"))
        grp.append(box(f"tie_c_{side}_{k}", xf, xf + 0.046, f(-TK), f(0.050), Z_PL, Z_PL + TK, M_GALV, "common"))
        grp.append(box(f"tie_b_{side}_{k}", xf, xf + 0.046, f(-TK), f(0.0), Z_PL - 0.072, Z_PL + TK, M_GALV, "common"))
        if side == "l": ties += grp
        nl = nails_l if side == "l" else nails_r
        for (yy, zz) in ((0.017, 0.028), (0.039, 0.050), (0.017, 0.072), (0.039, 0.094), (0.028, 0.110)):
            nl.append(((xf + TK - 0.0003, f(yy), Z_PL + zz), (xf + TK + 0.0012, f(yy), Z_PL + zz)))
        for (xx, zz) in ((0.012, -0.014), (0.034, -0.026), (0.012, -0.046), (0.034, -0.060)):
            nl.append(((xf + xx, f(-TK + 0.0003), Z_PL + zz), (xf + xx, f(-TK - 0.0012), Z_PL + zz)))
ties.append(bars("tie_nails_l", nails_l, 0.0036, M_NAIL, sides=10))
bars("tie_nails_r", nails_r, 0.0036, M_NAIL, sides=10)

# ---------- sheathing: on from the back, stopped in steps toward the camera ----------
def slope_pt(s, side):
    """a point on top of the rafters, s metres up the slope from the end of the tails"""
    y = -OH + s * CT
    return ((y if side == "l" else BW - y), zt(-OH) + s * SN)
SLEN = (YF + OH) / CT + 0.012
ROWS = [(0.0, PANEL_W), (PANEL_W, 2 * PANEL_W), (2 * PANEL_W, SLEN)]
NEAR = {"l": [7, 9, 11], "r": [2, 3, 5]}                                   # the pair each row is cut back to
for side in "lr":
    ny = -SN if side == "l" else SN
    for r, (s0, s1) in enumerate(ROWS):
        (y0, z0), (y1, z1) = slope_pt(s0 + 0.0015, side), slope_pt(s1 - 0.0015, side)
        prof = [(y0, z0), (y1, z1), (y1 + ny * OSB_T, z1 + CT * OSB_T), (y0 + ny * OSB_T, z0 + CT * OSB_T)]
        if side == "r": prof = prof[::-1]
        xs = RX[NEAR[side][r]] + T2 / 2; i = 0
        while xs > -BL + 0.05:
            xe = max(xs - (PANEL_L if (i or r % 2 == 0) else PANEL_L / 2), -BL - OSB_T)
            prism_x(f"roof_{side}_{r}_{i}", prof, xe + 0.0015, xs - (0.0015 if i else 0.0), M_OSB_L if side == "l" else M_OSB_R, "common", 0.001)
            xs = xe; i += 1
for side, ya, yb, xs in (("l", -OSB_T, 0.0, RX[4] + T2 / 2), ("r", BW, BW + OSB_T, RX[1] + T2 / 2)):      # the side walls
    i = 0
    while xs > -BL + 0.05:
        xe = max(xs - PANEL_W, -BL - OSB_T)
        box(f"wsh_{side}_{i}", xe + 0.0015, xs - (0.0015 if i else 0.0), ya, yb, Z_SL - 0.04, Z_PL, M_OSB_V, "common", 0.001)
        xs = xe; i += 1
y = 0.0; i = 0
while y < BW - 0.01:                                                       # the back wall and its gable
    ye = min(y + PANEL_W, BW)
    box(f"wsh_b_{i}", -BL - OSB_T, -BL, y + 0.0015, ye - 0.0015, Z_SL - 0.04, Z_PL, M_OSB_B, "common", 0.001)
    y = ye; i += 1
prism_x("gable_b", [(0.0, Z_PL + 0.002), (BW, Z_PL + 0.002), (BW, zt(0.0)), (YR, zt(YR)), (0.0, zt(0.0))], -BL - OSB_T, -BL, M_OSB_B, "common")

# ---------- things left about: panels on the slab, a pile of rafter stock on the lawn ----------
random.seed(5)
for i in range(7):
    dx, dy = random.uniform(-0.02, 0.02), random.uniform(-0.02, 0.02)
    box(f"stack_{i}", -5.9 + dx, -5.9 + PANEL_L + dx, 2.9 + dy, 2.9 + PANEL_W + dy, Z_SL + 0.089 + i * 0.012, Z_SL + 0.089 + i * 0.012 + OSB_T, M_OSB, "common", 0.001)
boxes("stack_dunnage", [(x, x + 0.089, 2.85, 2.95 + PANEL_W, Z_SL, Z_SL + 0.089) for x in (-5.7, -4.7, -3.8)], M_WOOD_Y)
for lay in range(3):
    for j in range(6):
        y0 = -3.5 + j * (D8 + 0.012) + random.uniform(-0.004, 0.004)
        x0 = -7.4 + random.uniform(-0.06, 0.06)
        box(f"pile_{lay}_{j}", x0, x0 + 3.66, y0, y0 + D8, 0.10 + lay * (T2 + 0.002), 0.10 + lay * (T2 + 0.002) + T2, M_WOOD_X, "common", 0.002)
boxes("pile_dunnage", [(x, x + 0.089, -3.6, -2.25, 0.004, 0.10) for x in (-7.0, -5.6, -4.3)], M_WOOD_Y)

# ---------- stand-ins for the parts that are a place on a board and not a board: only rendered in mask mode ----------
PX = 0.0025
bird, tails = [], []
for k in range(3):                                                        # the birdsmouth: a band along the heel cut and the seat cut, on the near side of the rafter
    xf = RX[k] + T2 / 2
    band = [(-0.030, zb(-0.030)), (0.0, zb(0.0)), (0.0, Z_PL), (SEAT, Z_PL), (SEAT + 0.026, zb(SEAT + 0.026)), (SEAT + 0.026, Z_PL + 0.046), (-0.030, Z_PL + 0.046)]
    bird.append(prism_x(f"px_bird_{k}", band, xf + PX + 0.0005, xf + PX + 0.002, KEY[0], "proxy"))
for k in range(len(RX)):                                                  # the rafter tails: a shell around the part of each rafter past the wall
    x = RX[k]
    shell = [(-OH - PX, zb(-OH) - PX), (-0.001, zb(0.0) - PX), (-0.001, zt(0.0) + PX), (-OH - PX, zt(-OH) + PX)]
    tails.append(prism_x(f"px_tail_{k}", shell, x - T2 / 2 - PX, x + T2 / 2 + PX, KEY[0], "proxy"))

PARTS = {
    "ridge": ridge, "rafters": rafters, "collar": collars, "joists": joists,
    "plate": plate, "birdsmouth": bird, "tail": tails, "tie": ties,
}
POINTS = {"ridge_end": (X_C, YR, (Z_RB + Z_RT) / 2), "seat": (RX[0] + T2 / 2, SEAT / 2, Z_PL), "plate_end": (X_C, W4 / 2, Z_PL - T2),
          "collar": (RX[0] + 3 * T2 / 2, YR, Z_CT + W4 / 2), "tail": (RX[0] + T2 / 2, -OH / 2, zb(-OH / 2) + PD / 2)}

# ---------- shots ----------
ALL = ("common",)
SHOT = {
    "hero":  dict(pos=(6.6, -2.4, 5.0), look=(-1.0, 1.9, 4.25), lens=25, fstop=2.8, parts=[]),
    "peak":  dict(pos=(2.27, 1.2, 4.78), look=(-0.43, 2.44, 4.2), lens=36, fstop=4.0, parts=["ridge", "rafters", "collar"]),
    "attic": dict(pos=(1.9, 1.7, 4.1), look=(-1.4, 2.5, 2.8), lens=26, fstop=4.0, parts=["joists"]),
    "eave":  dict(pos=(1.80, -0.50, 2.74), look=(0.0, 0.0, 2.58), lens=44, fstop=8.0, parts=["plate", "birdsmouth", "tail"]),
    "tie":   dict(pos=(0.69, -0.95, 3.30), look=(-0.33, 0.03, 2.63), lens=50, fstop=8.0, parts=["tie"]),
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

def sky_world(elev, rot, strength):
    """a clear daytime sky that lights the scene; thin high cloud is painted in for the camera only"""
    for x in list(wn): wn.remove(x)
    sky = wn.new("ShaderNodeTexSky")
    for t in ("MULTIPLE_SCATTERING", "NISHITA"):
        try: sky.sky_type = t; break
        except Exception: pass
    for k, v in (("sun_disc", False), ("sun_elevation", math.radians(elev)), ("sun_rotation", math.radians(rot)), ("aerosol_density", 1.3), ("dust_density", 1.3)):
        try: setattr(sky, k, v)
        except Exception: pass
    tc = wn.new("ShaderNodeTexCoord"); mp = wn.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.0, 1.0, 5.0)
    wl.new(tc.outputs["Generated"], mp.inputs["Vector"])
    nz = wn.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 2.4; nz.inputs["Detail"].default_value = 7.0
    wl.new(mp.outputs[0], nz.inputs["Vector"])
    mr = wn.new("ShaderNodeMapRange"); mr.inputs[1].default_value = 0.52; mr.inputs[2].default_value = 0.78; mr.inputs[4].default_value = 0.55
    wl.new(nz.outputs[0], mr.inputs[0])
    lp = wn.new("ShaderNodeLightPath"); cam_only = wn.new("ShaderNodeMath"); cam_only.operation = "MULTIPLY"
    wl.new(mr.outputs[0], cam_only.inputs[0]); wl.new(lp.outputs["Is Camera Ray"], cam_only.inputs[1])
    mx = wn.new("ShaderNodeMix"); mx.data_type = "RGBA"
    wl.new(cam_only.outputs[0], mx.inputs[0]); wl.new(sky.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (float(os.environ.get("CLOUD", 6.0)),) * 3 + (1,)
    bg2 = wn.new("ShaderNodeBackground"); bg2.inputs[1].default_value = strength
    wl.new(mx.outputs[2], bg2.inputs[0])
    wo = wn.new("ShaderNodeOutputWorld"); wl.new(bg2.outputs[0], wo.inputs[0])

if MODE == "beauty":
    sky_world(41.0, 137.0, float(os.environ.get("SKY", 0.11)))
    sun = [float(v) for v in os.environ.get("SUN", "6.0,-5.2,8.0").split(",")]
    sl = light("sun", "SUN", tuple(sun), (0.6, 0.6, 1.0), float(os.environ.get("SUNE", 3.9)), angle=math.radians(1.2))
    sl.data.color = (1.0, 0.95, 0.88)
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

cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); col.objects.link(cam); scene.camera = cam
cam_d.sensor_fit = "VERTICAL"; cam_d.sensor_height = 36; cam_d.clip_start = 0.05; cam_d.clip_end = 4000   # the cameras see to the tree line and the hills

real = [o for o in col.objects if o.type == "MESH"]
keep = {id(o): [s.material for s in o.material_slots] for o in real}
in_group = {}
for g, obs in GROUP.items():
    for o in obs: in_group[id(o)] = g

names = list(SHOT) if SHOTS == "all" else SHOTS.split(",")
points = {}
if os.path.exists(os.path.join(OUT, "points.json")): points = json.load(open(os.path.join(OUT, "points.json")))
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
    bpy.context.view_layer.update()
    pts = {}
    for k, p in POINTS.items():
        v = world_to_camera_view(scene, cam, Vector(p))
        pts[k] = [round(v.x * 1440, 1), round((1 - v.y) * 2560, 1)]
    points[name] = pts
    keyed = set()
    for part in s["parts"]:
        for o in PARTS[part]: keyed.add(id(o))
    for o in real:
        g = in_group.get(id(o))
        if g == "proxy": o.hide_render = not (MODE == "mask" and id(o) in keyed)
        else: o.hide_render = g not in s.get("show", ALL)
        for i, sl in enumerate(o.material_slots): sl.material = BLACK if MODE == "mask" else keep[id(o)][i]
    if MODE == "mask":
        if not s["parts"]: continue
        for k, part in enumerate(s["parts"]):
            for o in PARTS[part]:
                for sl in o.material_slots: sl.material = KEY[k]
        r.filepath = os.path.join(OUT, f"{name}.mask.png")
    else:
        if s.get("mask_only"): continue
        r.filepath = os.path.join(OUT, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", name, MODE, flush=True)
json.dump({k: v["parts"] for k, v in SHOT.items()}, open(os.path.join(OUT, "shots.json"), "w"), indent=1)
json.dump(points, open(os.path.join(OUT, "points.json"), "w"), indent=1)
