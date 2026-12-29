"""What holds a deck to the house: 3D scene (Blender as a Python module, Cycles on CPU).

A "why" explainer, wrong and right. A piece of a house (concrete foundation wall on a strip footing, a treated sill
plate, a 2x10 band joist, floor joists, subfloor, and a wall with sheathing, lap siding and a sliding door) with a
wood deck on it: a 2x8 ledger against the sheathing, 2x8 joists on galvanized hangers, 16 in apart, spanning 11 ft
to a beam of two 2x10s on 6x6 posts, and 5/4 x 6 decking. The ground, the house and the deck are all cut off on one
plane (x = 0), so the cut shows the connection in section: band joist, sheathing, ledger. The decking is cut back in
steps so the face of the ledger shows too. Outdoors, in daylight, on the land of scene_floor.py.

Three versions share the cameras, picked with `show` on a shot:
  wrong  the ledger is held by pairs of 16d nails; one pair lies on the cut plane, so the nails show for their whole length
  fail   the same, after it let go (`move="fail"`): ledger, joists and decking have turned down about the top of the beam,
         the ledger is on the ground a little way out from the wall, the nails stand out of its back, and their holes are left in the wall.
         `move="pull"` is the moment before: the ledger a little way off the wall, the nails half drawn
  right  1/2 in lag screws with washers in two staggered rows, 15 in apart, each tip out past the inside face of the
         band joist, and metal flashing up the wall behind the siding, over the top of the ledger and down its face

Usage:
  python3 scene_ledger.py <out_dir> <mode> <shots> [scale] [samples]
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

# ---------- dimensions (metres). x runs toward the camera (everything is cut off at x = 0), y from the house (y < 0) out across the deck, z is up ----------
T2 = 0.038                            # 1 1/2 in: the real thickness of "2 by" lumber
D8, D10 = 0.184, 0.235                # the real depth of a 2x8 (7 1/4 in) and of a 2x10 (9 1/4 in)
W4, W6 = 0.089, 0.140                 # the real width of a 2x4 and of a 2x6 (and of a 6x6 post)
X_C = 0.0                             # everything is cut off here
HW, HL = 3.66, 6.10                   # the piece of house: 12 ft across and 20 ft back from the cut
WALL_H = 5.4                          # its walls run out of the top of the picture
WT = 0.203                            # foundation walls: 8 in of concrete
Z_WT = 0.95                           # top of the foundation: a little over 3 ft above the ground outside (z = 0)
Z_FT = -0.85; FT_W, FT_T = 0.406, 0.203          # strip footings: 16 in wide, 8 in thick
Z_FB = Z_FT - FT_T
Z_CR = -0.60                          # the ground inside the crawl space
Z_S0 = Z_WT + 0.006                   # the sill plate sits on a 1/4 in foam gasket
Z_SILL = Z_S0 + T2                    # top of the sill plate
Z_J = Z_SILL + D10                    # top of the house's 2x10 floor joists and band joist
SUB_T = 0.018; Z_SUB = Z_J + SUB_T    # subfloor
SH_T = 0.011                          # wall sheathing: 7/16 in. The ledger goes against it (no more than 1/2 in is allowed between ledger and band joist)
Y_L0, Y_L1 = SH_T, SH_T + T2          # back and face of the ledger
Z_DJ = Z_J - 0.044                    # top of the ledger and of the deck joists: the deck is a step below the floor inside, about 4 ft above the ground
Z_LB = Z_DJ - D8                      # their underside
DK_T = 0.025                          # 5/4 decking
SPAN = 3.35                           # the deck joists span 11 ft from the ledger to the beam
Y_BM = Y_L1 + SPAN                    # the middle of the beam
OVER = 0.30                           # the joists run 12 in past it
DW = 3.66                             # the deck: 12 ft along the house
OC = 0.4064                           # joists 16 in apart, centre to centre
TOP_T = 0.20                          # topsoil
BARE = 0.32                           # bare backfill along the foundation
Y_F, Y_BK = -45.0, 45.0               # the ground runs this far to either side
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


def osb_v(name):
    """oriented strand board standing up in a wall: strands in the (x, z) plane"""
    b = NB(name, 0.66)
    u = b.dot((1, 0, 0)); v = b.dot((0, 0, 1))
    c1, d1 = b.voronoi(b.xyz(b.math("MULTIPLY", u, 0.30), v, 0.0), 42.0)
    c2, d2 = b.voronoi(b.xyz(u, b.math("MULTIPLY", v, 0.30), 0.0), 38.0)
    pick = b.math("GREATER_THAN", b.noise(b.xyz(u, v, 0.0), 26.0, 0.0), 0.5)
    val = b.math("ADD", b.math("MULTIPLY", c1, pick), b.math("MULTIPLY", c2, b.math("SUBTRACT", 1.0, pick)))
    tone = b.math("ADD", val, b.mrange(b.noise(b.xyz(u, v, 0.0), 150.0, 1.0), 0.3, 0.7, -0.10, 0.10))
    b.color(b.lerp3(tone, (0.36, 0.22, 0.09), (0.80, 0.61, 0.33)))
    b.bump(val, 0.18, 0.001)
    return b.m
M_OSB_V = osb_v("osb_v")
M_DECK = wood("decking", (1, 0, 0), light=(0.50, 0.39, 0.21), dark=(0.31, 0.22, 0.105), rough=0.66)
ALL = ("common",)

# ---------- more materials for the house and the deck ----------
M_WOOD_Z = wood("wood_z", (0, 0, 1), WD_L, WD_D)
M_FLOORING = wood("flooring", (1, 0, 0), light=(0.60, 0.40, 0.20), dark=(0.40, 0.24, 0.11), rough=0.38)
M_DRYWALL = paint("drywall", (0.80, 0.79, 0.76), 0.85, grain=0.3)
M_SIDING = paint("siding", (0.62, 0.66, 0.68), 0.55, grain=0.5)          # painted lap siding
M_TRIM = paint("trim", (0.86, 0.86, 0.84), 0.5, grain=0.3)
M_GLASS = paint("glass", (0.020, 0.028, 0.034), 0.06, coat=1.0)          # a dark, shiny pane: the room behind it is dim
M_FLASH = metal("flash", (0.74, 0.76, 0.79), 0.30)                       # metal flashing over the ledger
M_NAIL = metal("nail", (0.55, 0.56, 0.58), 0.38)
M_HOLEW = paint("hole_w", (0.03, 0.02, 0.012), 0.9)                      # a nail hole left in the wall

def lag_mat(name):
    """a galvanized lag screw: a coarse thread along the piece's own z"""
    b = NB(name, 0.40)
    b.bsdf.inputs["Base Color"].default_value = (0.66, 0.67, 0.69, 1); b.bsdf.inputs["Metallic"].default_value = 1.0
    rib = b.math("SINE", b.math("MULTIPLY", b.dot((0, 0, 1)), 2 * math.pi / 0.0042))
    b.bump(rib, 1.0, 0.0016)
    return b.m
M_LAG = lag_mat("lag")

def eg(name, y0, y1, z0, z1, cy, cz, light, dark, group="common", x=X_C):
    """the sawn end of a board that stops at x"""
    ob = box(name, x, x + 0.0012, y0 + 0.001, y1 - 0.001, z0 + 0.001, z1 - 0.001, endgrain("eg_" + name, cy, cz, light, dark), group)
    return ob

# ---------- the land ----------
box("field_l", -3000, X_C, -3000, Y_F, ZDEEP, -0.02, M_FIELD, "common")
box("field_r", -3000, X_C, Y_BK, 3000, ZDEEP, -0.02, M_FIELD, "common")
box("field_b", -3000, XFAR, Y_F, Y_BK, ZDEEP, -0.02, M_FIELD, "common")
conifers("firs", 260, (-420, -260), (-520, 330), M_FIR, M_TRUNK, seed=3, h=(11.0, 19.0), z=0.0)
broadleaf("oaks", 120, (-400, -240), (-500, 320), M_TREE, M_TRUNK, seed=4, h=(9.0, 14.0))
hills("hills", [(-900, 300, 520, 70), (-1100, -500, 600, 95), (-700, -1100, 480, 55), (-560, 1050, 500, 60), (-1500, -80, 800, 120)], M_HILL)

# ---------- the ground, cut off at x = X_C. The pieces fit around the concrete: nothing overlaps on the cut face ----------
def ground(name, y0, y1, z0, z1, mat=None, x0=XFAR, x1=X_C):
    return box(name, x0, x1, y0, y1, z0, z1, mat or M_SOIL, "common")
FY0 = -WT / 2 - FT_W / 2; FY1 = FY0 + FT_W                # the footing under the wall the deck is on
FL0 = -HW + WT / 2 - FT_W / 2; FL1 = FL0 + FT_W           # and under the far wall
ground("s_base", Y_F, Y_BK, Z_L, Z_FB)
ground("s_foot_l", Y_F, FL0, Z_FB, Z_FT); ground("s_foot_m", FL1, FY0, Z_FB, Z_FT); ground("s_foot_r", FY1, Y_BK, Z_FB, Z_FT)
ground("s_out_l", Y_F, -HW, Z_FT, -TOP_T); ground("t_out_l", Y_F, -HW, -TOP_T, 0.0, M_TOPSOIL)
ground("s_out_r", 0.0, Y_BK, Z_FT, -TOP_T); ground("t_out_r", 0.0, Y_BK, -TOP_T, 0.0, M_TOPSOIL)
ground("s_in", -HW + WT, -WT, Z_FT, Z_CR, x0=-HL + WT)
ground("s_back", -HW, 0.0, Z_FT, -TOP_T, x1=-HL); ground("t_back", -HW, 0.0, -TOP_T, 0.0, M_TOPSOIL, x1=-HL)
box("poly", -HL + WT, X_C, -HW + WT, -WT, Z_CR, Z_CR + 0.003, M_POLY, "common")
box("thatch_r", XFAR, X_C, BARE, Y_BK, 0.0, 0.004, M_THATCH, "common")
box("thatch_l", XFAR, X_C, Y_F, -HW - BARE, 0.0, 0.004, M_THATCH, "common")
box("thatch_b", XFAR, -HL - BARE, -HW - BARE, BARE, 0.0, 0.004, M_THATCH, "common")
grass("grass_1", -2.6, X_C, BARE, 5.6, 0.0, seed=11)
grass("grass_2", -9.0, -2.6, BARE, 5.6, 0.0, per_m2=9000, seed=13, scale=1.25)
grass("grass_3", -4.0, X_C, 5.6, 9.5, 0.0, per_m2=9000, seed=12, scale=1.25)
grass("grass_4", -20.0, X_C, 9.5, 20.0, 0.0, per_m2=1300, seed=14, scale=2.0)
grass("grass_5", -20.0, -4.0, 5.6, 9.5, 0.0, per_m2=1500, seed=15, scale=2.0)
grass("grass_6", -20.0, -9.0, BARE, 5.6, 0.0, per_m2=1500, seed=16, scale=2.0)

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
    stone_at(X_C - r * 0.45, random.uniform(-HW - 8.0, 10.0), random.uniform(-2.6, Z_L - 0.08), r)
me = bpy.data.meshes.new("cobbles"); bm.to_mesh(me); bm.free()
cb = bpy.data.objects.new("cobbles", me); col.objects.link(cb); me.materials.append(M_STONE); reg(cb, "common")

# ---------- the house: foundation walls on strip footings, a floor frame over a crawl space, and the wall the deck is on ----------
SK = 0.0015
def conc(name, y0, y1, z0, z1, x0=-HL, x1=X_C, skin=True):
    box(name, x0, x1, y0, y1, z0, z1, M_CONC, "common")
    if skin: box(name + "_skin", x1, x1 + SK, y0 + 0.0005, y1 - 0.0005, z0 + 0.0005, z1 - 0.0005, M_CUT, "common")
conc("wall_r", -WT, 0.0, Z_FT, Z_WT); conc("footing_r", FY0, FY1, Z_FB, Z_FT)
conc("wall_l", -HW, -HW + WT, Z_FT, Z_WT); conc("footing_l", FL0, FL1, Z_FB, Z_FT)
conc("wall_back", -HW + WT, -WT, Z_FT, Z_WT, x0=-HL, x1=-HL + WT, skin=False)
for k, (y, z) in enumerate(((-WT / 2 - 0.10, Z_FB + 0.082), (-WT / 2 + 0.10, Z_FB + 0.082), (-WT / 2, Z_FT + 0.30), (-WT / 2, Z_WT - 0.10))):
    tube(f"bar_r_{k}", (X_C - 0.03, y, z), (X_C + SK + 0.0008, y, z), 0.00635, M_ZINC, "common", 16)      # the sawn ends of the bars
bm = bmesh.new()                                    # tie holes left by the formwork, along the outside face
for zz in (0.25, 0.72):
    xh = X_C - 0.40
    while xh > -HL + 0.2:
        bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.011, radius2=0.011, depth=0.004,
                              matrix=Matrix.Translation((xh, 0.0005, zz)) @ Euler((math.pi / 2, 0, 0)).to_matrix().to_4x4())
        xh -= 0.61
me = bpy.data.meshes.new("tie_holes"); bm.to_mesh(me); bm.free()
th = bpy.data.objects.new("tie_holes", me); col.objects.link(th); me.materials.append(M_HOLE); reg(th, "common")
band = []
for side, y0, yr in (("r", -W6, -T2), ("l", -HW, -HW)):
    box("sealer_" + side, -HL, X_C, y0, y0 + W6, Z_WT, Z_S0, M_SEALER, "common")
    box("sill_" + side, -HL, X_C, y0, y0 + W6, Z_S0, Z_SILL, M_PT_X, "common", 0.002)
    eg("sill_end_" + side, y0, y0 + W6, Z_S0, Z_SILL, y0 + 0.03, Z_S0 - 0.09, PT_L, PT_D)
    a = box("band_" + side, -HL, X_C, yr, yr + T2, Z_SILL, Z_J, M_WOOD_X, "common", 0.0015)
    b_ = eg("band_end_" + side, yr, yr + T2, Z_SILL, Z_J, yr + 0.22, Z_SILL - 0.20, WD_L, WD_D)
    if side == "r": band += [a, b_]
JXH = [-0.22 - k * OC for k in range(int((HL - 0.5) / OC) + 1)]             # the house's floor joists run to the band joist
for k, x in enumerate(JXH):
    box(f"hjoist_{k}", x - T2 / 2, x + T2 / 2, -HW + T2, -T2, Z_SILL, Z_J, M_WOOD_Y, "common", 0.002)
box("subfloor", -HL, X_C, -HW, 0.0, Z_J, Z_SUB, M_OSB, "common", 0.001)
ZF = Z_SUB + 0.019                                                           # the finished floor inside
box("flooring", -HL + 0.1, X_C, -HW + 0.10, -W4 - 0.013, Z_SUB, ZF, M_FLOORING, "common")
# the wall the deck is on: plates, a stud at the cut, drywall inside, sheathing and lap siding outside, and a sliding door
DX0, DX1, DZ1 = -2.55, -0.75, Z_SUB + 2.05                                   # the door opening
box("plate_bot", -HL, X_C, -W4, 0.0, Z_SUB, Z_SUB + T2, M_WOOD_X, "common", 0.002)
eg("plate_bot_end", -W4, 0.0, Z_SUB, Z_SUB + T2, -0.02, Z_SUB - 0.12, WD_L, WD_D)
box("stud_cut", -T2, X_C, -W4, 0.0, Z_SUB + T2, WALL_H, M_WOOD_Z, "common", 0.002)
def sheet3(name, y0, y1, z0, z1, mat, group="common"):
    """a sheet along the wall, with the door opening left out of it"""
    out = [box(name + "_a", -HL, DX0, y0, y1, z0, z1, mat, group), box(name + "_b", DX1, X_C, y0, y1, z0, z1, mat, group)]
    if z1 > DZ1: out.append(box(name + "_c", DX0, DX1, y0, y1, max(z0, DZ1), z1, mat, group))
    return out
sheet3("drywall", -W4 - 0.013, -W4, Z_SUB, WALL_H, M_DRYWALL)
sheath = sheet3("sheathing", 0.0, SH_T, Z_S0, WALL_H, M_OSB_V)
for nm, x0, x1, z0, z1 in (("l", DX0 - 0.02, DX0, Z_SUB, DZ1), ("r", DX1, DX1 + 0.02, Z_SUB, DZ1), ("t", DX0 - 0.02, DX1 + 0.02, DZ1, DZ1 + 0.02)):
    box("jamb_" + nm, x0, x1, -W4 - 0.013, SH_T, z0, z1, M_TRIM, "common")      # jambs close the opening
Z_SD0 = Z_DJ + 0.040                                                         # the siding starts just above the deck: none behind the ledger
EXPO = 0.115
zc = Z_SD0; k = 0
while zc < WALL_H:
    prof = [(SH_T + 0.0015, zc), (SH_T + 0.0195, zc), (SH_T + 0.0075, zc + EXPO + 0.02), (SH_T + 0.0015, zc + EXPO + 0.02)]
    for nm, x0, x1 in (("a", -HL, DX0 - 0.09), ("b", DX1 + 0.09, X_C)):
        prism_x(f"siding_{k}_{nm}", prof, x0, x1, M_SIDING, "common")
    if zc > DZ1 + 0.09: prism_x(f"siding_{k}_c", prof, DX0 - 0.09, DX1 + 0.09, M_SIDING, "common")
    zc += EXPO; k += 1
for nm, x0, x1, z0, z1 in (("l", DX0 - 0.09, DX0, Z_SUB, DZ1 + 0.09), ("r", DX1, DX1 + 0.09, Z_SUB, DZ1 + 0.09), ("t", DX0, DX1, DZ1, DZ1 + 0.09)):
    box("door_trim_" + nm, x0, x1, SH_T, SH_T + 0.028, z0, z1, M_TRIM, "common", 0.002)
box("door_sill", DX0, DX1, -W4, SH_T + 0.03, Z_SUB, Z_SUB + 0.03, M_GALV, "common", 0.002)
XM = (DX0 + DX1) / 2
for nm, x0, x1, yy in (("fixed", DX0, XM + 0.03, -0.035), ("slide", XM - 0.03, DX1, -0.060)):
    box("door_glass_" + nm, x0 + 0.06, x1 - 0.06, yy - 0.003, yy + 0.003, Z_SUB + 0.09, DZ1 - 0.06, M_GLASS, "common")
    for j, (a0, a1, b0, b1) in enumerate(((x0, x0 + 0.06, Z_SUB + 0.03, DZ1), (x1 - 0.06, x1, Z_SUB + 0.03, DZ1), (x0, x1, Z_SUB + 0.03, Z_SUB + 0.09), (x0, x1, DZ1 - 0.06, DZ1))):
        box(f"door_frame_{nm}_{j}", a0, a1, yy - 0.02, yy + 0.02, b0, b1, M_TRIM, "common", 0.002)
# the rest of the room, so the cut shows a house and not the sky: the far wall, the back wall and the ceiling
box("wall_far", -HL, X_C, -HW, -HW + 0.115, Z_SUB, WALL_H, M_DRYWALL, "common")
box("wall_rear", -HL, -HL + 0.115, -HW, 0.0, Z_SUB, WALL_H, M_DRYWALL, "common")
box("ceiling", -HL, X_C, -HW, 0.0, Z_SUB + 2.44, Z_SUB + 2.70, M_DRYWALL, "common")
box("base_r", -HL, X_C, -W4 - 0.028, -W4 - 0.013, ZF, ZF + 0.09, M_TRIM, "common", 0.002)
box("base_f", -HL, X_C, -HW + 0.115, -HW + 0.13, ZF, ZF + 0.09, M_TRIM, "common", 0.002)

# ---------- the beam on its posts and footings: these stay where they are when the deck lets go ----------
ZBT = Z_LB; ZBB = ZBT - D10
for i in range(2):
    y0 = Y_BM - T2 + i * T2
    box(f"beam_{i}", -DW, X_C, y0, y0 + T2, ZBB, ZBT, M_PT_X, "common", 0.002)
    eg(f"beam_end_{i}", y0, y0 + T2, ZBB, ZBT, y0 + (0.21, -0.17)[i], ZBB + (-0.25, 0.47)[i], PT_L, PT_D)
for i, x in enumerate((-0.50, -3.20)):
    box(f"pier_{i}", x - 0.18, x + 0.18, Y_BM - 0.18, Y_BM + 0.18, -0.95, 0.06, M_PIER, "common", 0.008)
    box(f"pbase_{i}", x - W6 / 2 - 0.003, x + W6 / 2 + 0.003, Y_BM - W6 / 2 - 0.003, Y_BM + W6 / 2 + 0.003, 0.06, 0.085, M_GALV, "common")
    box(f"post_{i}", x - W6 / 2, x + W6 / 2, Y_BM - W6 / 2, Y_BM + W6 / 2, 0.085, ZBB, M_PT_Z, "common", 0.004)

# ---------- the deck: ledger, joists on hangers, rim and decking. In the "fail" shots all of it turns about the top of the beam ----------
deck, ledger, hangers = [], [], []
ledger.append(box("ledger", -DW, X_C, Y_L0, Y_L1, Z_LB, Z_DJ, M_PT_X, "ledger", 0.0015))
ledger.append(eg("ledger_end", Y_L0, Y_L1, Z_LB, Z_DJ, Y_L0 - 0.16, Z_LB + 0.30, PT_L, PT_D, "ledger"))
JX = [-0.20 - k * OC for k in range(int((DW - 0.3) / OC) + 1)] + [-DW + T2 / 2]
Y_END = Y_BM + OVER
for k, x in enumerate(JX):
    deck.append(box(f"joist_{k}", x - T2 / 2, x + T2 / 2, Y_L1 + 0.0012, Y_END, Z_LB, Z_DJ, M_PT_Y, "deck", 0.002))
    g0 = T2 / 2 + 0.0005; g1 = g0 + 0.002                                   # a galvanized joist hanger: seat, two sides and two flanges nailed to the ledger
    hangers.append(box(f"hang_seat_{k}", x - g1, x + g1, Y_L1, Y_L1 + 0.05, Z_LB - 0.002, Z_LB, M_GALV, "deck"))
    for s in (-1, 1):
        hangers.append(box(f"hang_side_{k}_{s}", x + s * g0, x + s * g1, Y_L1, Y_L1 + 0.05, Z_LB, Z_LB + 0.135, M_GALV, "deck"))
        hangers.append(box(f"hang_flange_{k}_{s}", x + s * g0, x + s * (g1 + 0.034), Y_L1, Y_L1 + 0.002, Z_LB, Z_LB + 0.135, M_GALV, "deck"))
        for j in range(4):
            hangers.append(tube(f"hang_nail_{k}_{s}_{j}", (x + s * (g1 + 0.018), Y_L1 + 0.002, Z_LB + 0.02 + j * 0.032), (x + s * (g1 + 0.018), Y_L1 + 0.0035, Z_LB + 0.02 + j * 0.032), 0.0035, M_NAIL, "deck", 10))
deck.append(box("rim_deck", -DW, X_C, Y_END, Y_END + T2, Z_LB, Z_DJ, M_PT_X, "deck", 0.002))
deck.append(eg("rim_deck_end", Y_END, Y_END + T2, Z_LB, Z_DJ, Y_END + 0.2, Z_LB - 0.15, PT_L, PT_D, "deck"))
BD_W, BD_G = 0.140, 0.005                                                    # 5/4 x 6 decking, cut back in steps so the ledger and its fasteners show
yb = SH_T + 0.030; i = 0
while yb + BD_W < Y_END + T2 + 0.03:
    xe = JX[2] if i < 3 else JX[1] if i < 9 else JX[0] + T2 / 2
    deck.append(box(f"board_{i}", -DW - 0.02, xe, yb, yb + BD_W, Z_DJ, Z_DJ + DK_T, M_DECK, "deck", 0.003))
    yb += BD_W + BD_G; i += 1


GZ0 = Z_DJ + DK_T; GZ1 = GZ0 + 0.914                                        # the guard: 36 in above the deck
gp, gr, gb = [], [], []
for x in (-0.14, -1.90, -DW + T2 + W4 / 2):
    gp.append((x - W4 / 2, x + W4 / 2, Y_END - W4, Y_END, Z_LB, GZ1))
for y in (0.34, 1.95):
    gp.append((-DW + T2, -DW + T2 + W4, y - W4 / 2, y + W4 / 2, Z_LB, GZ1))
gr += [(-DW, X_C, Y_END - W4, Y_END, GZ1, GZ1 + T2), (-DW, X_C, Y_END - W4 / 2 - T2 / 2, Y_END - W4 / 2 + T2 / 2, GZ0 + 0.08, GZ0 + 0.08 + W4),
       (-DW + T2, -DW + T2 + W4, 0.10, Y_END, GZ1, GZ1 + T2), (-DW + T2 + W4 / 2 - T2 / 2, -DW + T2 + W4 / 2 + T2 / 2, 0.10, Y_END - W4, GZ0 + 0.08, GZ0 + 0.08 + W4)]
xb = -0.26
while xb > -DW + 0.2:
    gb.append((xb - T2 / 2, xb + T2 / 2, Y_END - W4 / 2 - T2 / 2, Y_END - W4 / 2 + T2 / 2, GZ0 + 0.08 + W4, GZ1)); xb -= 0.114
ybb = 0.20
while ybb < Y_END - 0.15:
    gb.append((-DW + T2 + W4 / 2 - T2 / 2, -DW + T2 + W4 / 2 + T2 / 2, ybb - T2 / 2, ybb + T2 / 2, GZ0 + 0.08 + W4, GZ1)); ybb += 0.114
deck += [boxes("guard_posts", gp, M_PT_Z, "deck"), boxes("guard_rails", gr, M_PT_X, "deck"), boxes("guard_balusters", gb, M_PT_Z, "deck")]

# ---------- wrong: the ledger is held by nails. Pairs of 16d nails, and one pair on the cut plane so they show for their whole length ----------
NAIL_L, NAIL_R = 0.089, 0.0021
NZ = (Z_DJ - 0.050, Z_LB + 0.050)
NX = [0.0] + [(JX[k] + JX[k + 1]) / 2 for k in range(len(JX) - 2)]
nails, holes = [], []
for i, x in enumerate(NX):
    for j, z in enumerate(NZ):
        dz = 0.004 * ((i + j) % 3 - 1)
        nails.append(tube(f"nail_{i}_{j}", (x, Y_L1, z + dz), (x, Y_L1 - NAIL_L, z + dz), NAIL_R, M_NAIL, "nails", 12))
        nails.append(tube(f"nail_head_{i}_{j}", (x, Y_L1, z + dz), (x, Y_L1 + 0.0016, z + dz), 0.0046, M_NAIL, "nails", 14))
        holes.append(tube(f"hole_{i}_{j}", (x, SH_T - 0.004, z + dz), (x, SH_T + 0.0006, z + dz), 0.0034, M_HOLEW, "holes", 10))

# ---------- right: 1/2 in lag screws in two staggered rows, 15 in apart, each tip out past the inside face of the band joist; flashing over the ledger ----------
LAG_L, LAG_R = 0.1016, 0.00635
LZ = (Z_DJ - 0.051, Z_LB + 0.051)                                            # 2 in from the top and from the bottom of the ledger
lags = []; LAGP = []
x = 0.0; i = 0
while x > -DW + 0.1:
    xx = x
    for xj in JX:                                                            # keep clear of the joist hangers
        if abs(xx - xj) < 0.085: xx = xj + 0.09
    z = LZ[i % 2]; LAGP.append((xx, Y_L1 + 0.011, z))
    lags.append(tube(f"lag_{i}", (xx, Y_L1, z), (xx, Y_L1 - LAG_L + 0.008, z), LAG_R, M_LAG, "right", 20))
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=LAG_R, radius2=0.0006, depth=0.008,
                          matrix=Matrix.Translation((xx, Y_L1 - LAG_L + 0.004, z)) @ Euler((math.pi / 2, 0, 0)).to_matrix().to_4x4())
    me = bpy.data.meshes.new(f"lag_tip_{i}"); bm.to_mesh(me); bm.free()
    tip = bpy.data.objects.new(f"lag_tip_{i}", me); col.objects.link(tip); me.materials.append(M_LAG); lags.append(reg(tip, "right"))
    lags.append(tube(f"lag_washer_{i}", (xx, Y_L1, z), (xx, Y_L1 + 0.003, z), 0.0175, M_ZINC, "right", 28))
    hd = tube(f"lag_head_{i}", (xx, Y_L1 + 0.003, z), (xx, Y_L1 + 0.011, z), 0.011, M_ZINC, "right", 6)
    for f in hd.data.polygons: f.use_smooth = False
    lags.append(hd)
    x -= 0.381; i += 1
FT_ = 0.001                                                                  # the flashing: up the wall behind the siding, over the top of the ledger and down its face
fl = [(SH_T, Z_DJ + 0.11), (SH_T, Z_DJ), (Y_L1, Z_DJ), (Y_L1, Z_DJ - 0.032),
      (Y_L1 + FT_, Z_DJ - 0.032), (Y_L1 + FT_, Z_DJ + FT_), (SH_T + FT_, Z_DJ + FT_), (SH_T + FT_, Z_DJ + 0.11)]
flash = [prism_x("flashing", fl, -DW - 0.05, X_C + 0.0015, M_FLASH, "right")]

# ---------- stand-ins for the mask ----------
gap = [box("px_gap", -DW, X_C + 0.002, SH_T, Y_L1 + 0.012, Z_DJ + 0.001, Z_SD0 + 0.004, BLACK, "proxy")]   # the open joint above the ledger, where water gets in

FAILSET = deck + ledger + hangers + nails
TH = math.asin((Z_LB - 0.075) / (Y_BM - Y_L0))                              # far enough for the ledger to reach the ground
M_FAIL = Matrix.Translation((0.0, Y_BM + 0.05, ZBT)) @ Matrix.Rotation(TH, 4, "X") @ Matrix.Translation((0.0, -Y_BM, -ZBT))
M_PULL = Matrix.Translation((0.0, Y_BM + 0.030, ZBT)) @ Matrix.Rotation(math.radians(0.22), 4, "X") @ Matrix.Translation((0.0, -Y_BM, -ZBT))   # the moment before: 1 1/4 in off the wall

PARTS = {
    "ledger": ledger, "band": band, "nails": nails, "lags": lags, "flash": flash, "deck": deck + ledger + hangers, "gap": gap, "holes": holes,
}
ZM = (Z_LB + Z_DJ) / 2
MOVING = {"m_ledger": (0.0, (Y_L0 + Y_L1) / 2, ZM), "m_ledger_top": (0.0, Y_L0, Z_DJ), "m_deck": (-0.9, 0.9, Z_DJ + DK_T), "m_nail_tip": (0.0, Y_L1 - NAIL_L, NZ[0]), "m_nail_mid": (0.0, Y_L0 - 0.012, NZ[0])}
POINTS = {
    "ledger": (0.0, (Y_L0 + Y_L1) / 2, ZM), "band": (0.0, -T2 / 2, (Z_SILL + Z_J) / 2), "ledger_face": (-0.40, Y_L1, ZM),
    "nail_a": (0.0, Y_L1, NZ[0]), "nail_tip": (0.0, Y_L1 - NAIL_L, NZ[0]), "lag_a": (0.0, Y_L1, LZ[0]), "lag_tip": (0.0, Y_L1 - LAG_L, LZ[0]),
    "flash_top": (0.0, SH_T, Z_DJ + 0.11), "flash_mid": (0.0, (SH_T + Y_L1) / 2, Z_DJ), "wall_above": (0.0, SH_T + 0.02, Z_DJ + 0.45),
    "deck_mid": (-0.6, Y_BM / 2, Z_DJ + DK_T), "deck_house": (-0.9, 0.25, Z_DJ + DK_T), "beam": (0.0, Y_BM, (ZBB + ZBT) / 2),
    "joist_mid": (JX[0], Y_BM / 2, ZM), "lag_0": LAGP[0], "lag_1": LAGP[1], "lag_2": LAGP[2], "lag_3": LAGP[3], "ground": (0.0, 0.5, 0.0), "door": (XM, SH_T, Z_SUB + 1.0), "floor_in": (0.0, -0.8, ZF),
}

# ---------- shots ----------
WRONG, FAIL, RIGHT = ("common", "ledger", "deck", "nails"), ("common", "ledger", "deck", "nails", "holes"), ("common", "ledger", "deck", "right")
BARE_LEDGER = ("common", "ledger", "right")      # the ledger on the wall before the joists go on: its whole face shows
HERO = dict(pos=(3.9, 7.6, 2.7), look=(-0.8, 1.5, 0.85), lens=24, fstop=4.0)
SEC = dict(pos=(0.78, 0.50, Z_DJ + 0.165), look=(0.0, 0.015, Z_DJ - 0.08), lens=36, fstop=11)
SHOT = {
    "hero":       dict(HERO, show=FAIL, move="fail", parts=["deck", "holes"]),
    "hero_wrong": dict(HERO, show=WRONG, parts=["ledger", "deck"]),
    "hero_right": dict(HERO, show=RIGHT, parts=["ledger", "lags", "flash"]),
    "sec_wrong":  dict(SEC, show=WRONG, parts=["nails", "ledger", "band"]),
    "sec_pull":   dict(SEC, show=WRONG, move="pull", parts=["nails", "ledger"]),
    "sec_right":  dict(SEC, show=RIGHT, parts=["lags", "flash", "gap"]),
    "rows":       dict(pos=(0.80, 1.65, Z_DJ + 0.36), look=(-0.52, 0.03, Z_DJ - 0.07), lens=32, fstop=8, show=BARE_LEDGER, parts=["lags", "flash", "ledger"]),   # the two staggered rows, on the bare ledger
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
    sun = [float(v) for v in os.environ.get("SUN", "6.0,5.2,8.0").split(",")]
    sl = light("sun", "SUN", tuple(sun), (0.6, -0.6, 1.0), float(os.environ.get("SUNE", 3.9)), angle=math.radians(1.2))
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

rest = {id(o): o.matrix_world.copy() for o in FAILSET}
MOVE = {"fail": M_FAIL, "pull": M_PULL}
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
    mv = MOVE.get(s.get("move"))
    for o in FAILSET: o.matrix_world = (mv @ rest[id(o)]) if mv else rest[id(o)]
    bpy.context.view_layer.update()
    pts = {}
    for k, p in POINTS.items():
        v = world_to_camera_view(scene, cam, Vector(p))
        pts[k] = [round(v.x * 1440, 1), round((1 - v.y) * 2560, 1)]
    for k, p in MOVING.items():           # points on the deck go where the deck goes
        v = world_to_camera_view(scene, cam, (mv @ Vector(p)) if mv else Vector(p))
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
