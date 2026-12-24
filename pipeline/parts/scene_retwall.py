"""Parts of a retaining wall: 3D scene (Blender as a Python module, Cycles on CPU).

A piece of a concrete cantilever retaining wall, 10 ft from the underside of the footing to the top, in a block
of ground: low ground in front, the retained soil behind. The near end is cut back in steps: the soil first,
then the concrete, so the wall's whole section stands out of the cut (stem, toe, heel and shear key), and then
the bars, which run on past the concrete. Behind the stem the cut shows the band of drainage gravel with the
perforated pipe at its foot; two weep pipes come through the stem just above the ground in front.

Since December 24, 2026 the wall is cut out of a landscape, not a block on a studio floor (the owner asked for
the rendered model to look realistic, keeping the labels and the voice): the wall, the lawns in front of and
behind it and the ground under them run far back from the cut, the cut shows the layers below the footing
(subsoil, a stony clay, rock) to well under the frame, and the light is a sky and a sun. The grass is thick near
the cut and thinner further off; the wall face has form joints, tie holes and a row of weep pipes.

Usage:
  python3 scene_retwall.py <out_dir> <mode> <shots> [scale] [samples]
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

# ---------- dimensions (metres). x runs along the wall, y from the open side (-) to the soil side (+), z is up ----------
L = 3.20                              # length of the piece
X_S = L - 0.55                        # the soil is cut back to here
X_C = L - 0.27                        # the concrete to here
X_B = L                               # the bars run on to here
ZK0 = 0.15                            # underside of the shear key
ZF0 = 0.45; ZF1 = ZF0 + 0.305         # footing: 12 in thick
H_STEM = 2.745                        # stem: 9 ft tall, so the wall is 10 ft from the underside of the footing
ZT = ZF1 + H_STEM                     # top of the wall
T_B, T_T = 0.305, 0.203               # stem: 12 in thick at the bottom, 8 in at the top; the soil side slopes
TOE, HEEL = 0.46, 1.065               # toe 18 in, heel 3 ft 6 in: the footing is 6 ft wide (0.6 of the height)
Y_TOE = -TOE; Y_HEEL = T_B + HEEL
ZG_F = ZF1 + 0.30                     # the ground in front: 12 in over the toe
ZG_B = ZT - 0.15                      # the ground behind: 6 in below the top of the wall
Y_F, Y_BK = -45.0, 45.0               # the ground runs this far to either side of the wall
XFAR, ZDEEP = -160.0, -16.0            # and this far back along the wall, and this deep below it
TOP_T = 0.20                          # topsoil
GR_Y = T_B + 0.30                     # drainage gravel: a band about 12 in wide behind the stem
GR_TOP = ZG_B - 0.32                  # stopped short of the surface and capped with soil
PIPE_R = 0.057                        # 4 in perforated drain pipe
PIPE_Y, PIPE_Z = T_B + 0.15, ZF1 + 0.057 + 0.035
WEEP_R = 0.038                        # 3 in weep pipes through the stem
WEEP_Z = ZG_F + 0.13
WEEP_X = (0.70, 2.02)
R5, R4 = 0.0079, 0.00635              # No. 5 and No. 4 bars
CV = 0.05                             # 2 in of concrete over the bars; 3 in at the underside of the footing
def y_back(z): return T_B - (T_B - T_T) * (z - ZF1) / H_STEM     # the soil side of the stem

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

M_FLOOR = concrete("floor", base=0.33, rough=0.6, grain=0.4)
M_ROOM = paint("room", (0.86, 0.86, 0.86), 0.9)                            # plain white room, as in the other "Parts of" videos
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
mul_color(M_CONC, grid_lines(M_CONC, 2.44, 0.006, "x", 0.35), 0.66)           # a form joint every 8 ft along the wall
M_DAMP = concrete("damp", base=0.17, rough=0.45, grain=1.0, pores=1.0)        # where water has run from a weep hole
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

# ---------- the land beyond the piece that is modelled closely ----------
box("field_f", -700, X_S, -700, Y_F, ZDEEP, ZG_F - 0.02, M_FIELD, "common")
box("field_b", -700, X_S, Y_BK, 700, ZDEEP, ZG_B - 0.02, M_FIELD, "common")
box("field_ff", -700, XFAR, Y_F, 0.0, ZDEEP, ZG_F - 0.02, M_FIELD, "common")
box("field_fb", -700, XFAR, 0.0, Y_BK, ZDEEP, ZG_B - 0.02, M_FIELD, "common")
conifers("firs", 70, (-230, -110), (-200, 200), M_FIR, M_TRUNK, seed=3, h=(10.0, 18.0), z=ZG_F)
hills("hills", [(-420, 160, 300, 80), (-520, -260, 340, 100), (-330, -520, 260, 60), (-260, 520, 280, 70), (-760, -40, 420, 130)], M_HILL)

# ---------- the ground, cut back to x = X_S. The pieces overlap the concrete, which hides them there ----------
Z_SF, Z_SB = ZG_F - TOP_T, ZG_B - TOP_T
box("sub_front", XFAR, X_S, Y_F, 0.02, 0.0, Z_SF, M_SOIL, "common")
box("top_front", XFAR, X_S, Y_F, 0.0, Z_SF, ZG_F, M_TOPSOIL, "common")
box("sub_low", XFAR, X_S, 0.02, Y_BK, 0.0, ZF1, M_SOIL, "common")
box("sub_back", XFAR, X_S, GR_Y + 0.006, Y_BK, ZF1, Z_SB, M_SOIL, "common")
box("sub_cap", XFAR, X_S, 0.02, GR_Y + 0.006, GR_TOP + 0.006, Z_SB, M_SOIL, "common")
box("top_back", XFAR, X_S, 0.02, Y_BK, Z_SB, ZG_B, M_TOPSOIL, "common")
box("thatch_f", XFAR, X_S, Y_F, 0.0, ZG_F, ZG_F + 0.004, M_THATCH, "common")
box("thatch_b", XFAR, X_S, y_back(ZG_B), Y_BK, ZG_B, ZG_B + 0.004, M_THATCH, "common")
grass("grass_f", X_S - 3.6, X_S, -5.5, 0.0, ZG_F, seed=11)                    # thick near the cut, thinner and coarser further off
grass("grass_f2", -14.0, X_S - 3.6, -3.2, 0.0, ZG_F, per_m2=9000, seed=13, scale=1.25)
grass("grass_f3", -16.0, X_S - 3.6, -11.0, -3.2, ZG_F, per_m2=1500, seed=14, scale=2.0)
grass("grass_b", X_S - 3.6, X_S, y_back(ZG_B), 6.0, ZG_B, seed=12)
grass("grass_b2", -16.0, X_S - 3.6, y_back(ZG_B), 12.0, ZG_B, per_m2=1500, seed=15, scale=2.0)

# below the wall: subsoil, a stony clay, weathered rock and bedrock, with uneven boundaries between them
def wavy(base, a, ph):
    return [(Y_F + i * 0.5, base + a * math.sin((Y_F + i * 0.5) * 0.55 + ph) + a * 0.5 * math.sin((Y_F + i * 0.5) * 1.7 + ph * 2.1)) for i in range(int((Y_BK - Y_F) / 0.5) + 1)]
T1 = [(Y_F, 0.0), (Y_BK, 0.0)]; T2 = wavy(-0.75, 0.10, 0.4); T3 = wavy(-2.5, 0.16, 1.7); T4 = wavy(-5.8, 0.22, 2.9); T5 = [(Y_F, ZDEEP), (Y_BK, ZDEEP)]
for nm, top, bot, mat in (("lay_a", T1, T2, M_SOIL), ("lay_b", T2, T3, M_CLAY), ("lay_c", T3, T4, M_ROCK), ("lay_d", T4, T5, M_BED)):
    prism_x(nm, top + bot[::-1], XFAR, X_S, mat, "common")

# ---------- the wall: stem, toe, heel and shear key are separate pieces of one pour, so each can be lit ----------
SK = 0.0015
def piece(name, prof):
    a = prism_x(name, prof, XFAR, X_C, M_CONC, "common")
    b_ = prism_x(name + "_skin", prof, X_C, X_C + SK, M_CUT, "common")
    return [a, b_]
stem = piece("stem", [(0.0, ZF1), (T_B, ZF1), (T_T, ZT), (0.0, ZT)])
toe = piece("toe", [(Y_TOE, ZF0), (0.0, ZF0), (0.0, ZF1), (Y_TOE, ZF1)])
mid = piece("base_mid", [(0.0, ZF0), (T_B, ZF0), (T_B, ZF1), (0.0, ZF1)])
heel = piece("heel", [(T_B, ZF0), (Y_HEEL, ZF0), (Y_HEEL, ZF1), (T_B, ZF1)])
key = piece("key", [(0.0, ZK0), (T_B, ZK0), (T_B, ZF0), (0.0, ZF0)])

# ---------- rebar. One set of bent bars stands in the open beyond the concrete; the long bars run out to it ----------
rebar = []
XB = X_C + 0.15                                   # the bars in the open
ZB_BOT = ZF0 + 0.076 + R5                         # bottom bars of the footing: 3 in up
ZB_TOP = ZF1 - CV - R5                            # top bars of the footing
def main_y(z): return y_back(z) - CV - R5         # the stem's main bar: on the soil side
RBEND = 0.06
z_b = ZB_BOT + RBEND
rebar.append(tube("main_up", (XB, main_y(z_b), z_b), (XB, main_y(ZT - 0.07), ZT - 0.07), R5, M_REBAR, "common"))
rebar.append(tube("main_toe", (XB, main_y(z_b) - RBEND, ZB_BOT), (XB, Y_TOE + 0.076, ZB_BOT), R5, M_REBAR, "common"))
rebar.append(sweep("main_bend", [(XB, main_y(z_b) - RBEND + RBEND * math.cos(t), ZB_BOT + RBEND - RBEND * math.sin(t)) for t in [math.pi / 2 * i / 8 for i in range(9)]][::-1],
                   R5, M_BEND, "common", seg=14))
rebar.append(tube("heel_top", (XB + 2 * R5, 0.07, ZB_TOP), (XB + 2 * R5, Y_HEEL - 0.076, ZB_TOP), R5, M_REBAR, "common"))
rebar.append(tube("face_up", (XB, CV + R4, ZF0 + 0.12), (XB, CV + R4, ZT - 0.07), R4, M_REBAR, "common"))
long_bars = []
z = ZF1 + 0.20
while z < ZT - 0.10:                              # along the stem, tied to the upright bars on both faces
    long_bars.append((main_y(z) - R5 - R4, z)); z += 0.305
z = ZF1 + 0.35
while z < ZT - 0.10:
    long_bars.append((CV + 2 * R4 + R4, z)); z += 0.457
for y in (Y_TOE + 0.12, -0.12, 0.16):             # along the footing, on the bottom bars
    long_bars.append((y, ZB_BOT + R5 + R4))
for y in (T_B + 0.12, T_B + 0.42, T_B + 0.72, Y_HEEL - 0.12):   # and under the heel's top bars
    long_bars.append((y, ZB_TOP - R5 - R4))
for k, (y, z) in enumerate(long_bars):
    rebar.append(tube(f"long_{k}", (X_C - 0.30, y, z), (X_B - 0.02 * (k % 3), y, z), R4, M_REBAR, "common", 18))

# ---------- drainage: gravel behind the stem, a perforated pipe at its foot, weep pipes through the stem ----------
gravel_bed = box("gravel_bed", XFAR, X_S - 0.014, 0.02, GR_Y, ZF1, GR_TOP, M_STONE_BED, "common")
box("fabric_side", XFAR, X_S, GR_Y, GR_Y + 0.006, ZF1, GR_TOP + 0.006, M_FABRIC, "common")
box("fabric_top", XFAR, X_S, 0.02, GR_Y, GR_TOP, GR_TOP + 0.006, M_FABRIC, "common")
random.seed(7)
bm = bmesh.new()
def stone_at(x, y, z, r):
    M = Matrix.Translation((x, y, z)) @ Euler((random.uniform(0, 6.3), random.uniform(0, 6.3), random.uniform(0, 6.3))).to_matrix().to_4x4() \
        @ Matrix.Diagonal((random.uniform(0.75, 1.25), random.uniform(0.75, 1.25), random.uniform(0.55, 0.9), 1.0))
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r, matrix=M)
for layer, n in ((0, 3400), (1, 2400)):
    for _ in range(n):
        r = random.uniform(0.009, 0.017)
        z = random.uniform(ZF1 + r * 0.6, GR_TOP - r * 0.6)
        y = random.uniform(y_back(z) + r * 0.5, GR_Y - r * 0.6)
        if (y - PIPE_Y) ** 2 + (z - PIPE_Z) ** 2 < (PIPE_R + r * 0.5) ** 2: continue      # keep clear of the pipe
        stone_at(X_S - r * 0.62 - layer * 0.017, y, z, r)
me = bpy.data.meshes.new("gravel"); bm.to_mesh(me); bm.free()
gravel = bpy.data.objects.new("gravel", me); col.objects.link(gravel); me.materials.append(M_STONE); reg(gravel, "common")

PIPE_END = X_S + 0.30
pipe = [tube("pipe", (XFAR, PIPE_Y, PIPE_Z), (PIPE_END, PIPE_Y, PIPE_Z), PIPE_R, M_PVC, "common", 40),
        tube("pipe_bore", (PIPE_END - 0.01, PIPE_Y, PIPE_Z), (PIPE_END + 0.0008, PIPE_Y, PIPE_Z), PIPE_R - 0.006, M_HOLE, "common", 40)]
bm = bmesh.new()
x = X_S + 0.035
while x < PIPE_END - 0.02:                         # rows of holes
    for a in (35, 145, 215, 325, 90):
        if a == 90 and int(round((x - X_S) / 0.05)) % 2: continue
        t = math.radians(a); d = Vector((0, math.cos(t), math.sin(t)))
        M = Matrix.Translation(Vector((x, PIPE_Y, PIPE_Z)) + d * (PIPE_R - 0.003)) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=0.0065, radius2=0.0065, depth=0.008, matrix=M)
    x += 0.05
me = bpy.data.meshes.new("pipe_holes"); bm.to_mesh(me); bm.free()
holes = bpy.data.objects.new("pipe_holes", me); col.objects.link(holes); me.materials.append(M_HOLE); reg(holes, "common"); pipe.append(holes)

weeps = []
for k, x in enumerate(WEEP_X):
    weeps.append(tube(f"weep_{k}", (x, -0.022, WEEP_Z - 0.004), (x, T_B + 0.03, WEEP_Z + 0.004), WEEP_R, M_PVC, "common", 36))
    weeps.append(tube(f"weep_bore_{k}", (x, -0.0228, WEEP_Z - 0.004), (x, 0.0, WEEP_Z - 0.0038), WEEP_R - 0.005, M_HOLE, "common", 36))

bm = bmesh.new()                                   # tie holes left by the formwork, in rows along the face
x = X_C - 0.45
while x > -26.0:
    for zz in (ZG_F + 0.45, ZG_F + 1.05, ZG_F + 1.65, ZG_F + 2.2):
        bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.011, radius2=0.011, depth=0.004,
                              matrix=Matrix.Translation((x, 0.0005, zz)) @ Euler((math.pi / 2, 0, 0)).to_matrix().to_4x4())
    x -= 0.61
me = bpy.data.meshes.new("tie_holes"); bm.to_mesh(me); bm.free()
th = bpy.data.objects.new("tie_holes", me); col.objects.link(th); me.materials.append(M_HOLE); reg(th, "common"); stem.append(th)
for k, x in enumerate(WEEP_X):
    stem.append(box(f"damp_{k}", x - 0.03, x + 0.03, -0.0006, 0.0, ZG_F, WEEP_Z - WEEP_R + 0.004, M_DAMP, "common"))
for k in range(2, 20):                             # the weep pipes carry on along the wall
    x = WEEP_X[1] - 1.32 * k
    tube(f"weep_far_{k}", (x, -0.022, WEEP_Z - 0.004), (x, T_B + 0.03, WEEP_Z + 0.004), WEEP_R, M_PVC, "common", 24)
    tube(f"weep_far_bore_{k}", (x, -0.0228, WEEP_Z - 0.004), (x, 0.0, WEEP_Z - 0.0038), WEEP_R - 0.005, M_HOLE, "common", 24)
random.seed(17); bm = bmesh.new()                  # stones showing in the cut face of the clay
for _ in range(700):
    r = random.uniform(0.018, 0.065)
    stone_at(X_S - r * 0.45, random.uniform(-10.0, 10.0), random.uniform(-2.2, -0.98), r)
for _ in range(60):
    r = random.uniform(0.07, 0.16)
    stone_at(X_S - r * 0.35, random.uniform(-10.0, 10.0), random.uniform(-5.2, -2.9), r)
me = bpy.data.meshes.new("cobbles"); bm.to_mesh(me); bm.free()
cb = bpy.data.objects.new("cobbles", me); col.objects.link(cb); me.materials.append(M_STONE); reg(cb, "common")

PARTS = {
    "stem": stem, "toe": toe, "heel": heel, "key": key,
    "rebar": rebar,
    "gravel": [gravel, gravel_bed],
    "pipe": pipe,
    "weep": weeps,
}
POINTS = {
    "stem_mid": (X_C, T_B / 2, (ZF1 + ZT) / 2), "toe_mid": (X_C, Y_TOE / 2, (ZF0 + ZF1) / 2), "heel_mid": (X_C, (T_B + Y_HEEL) / 2, (ZF0 + ZF1) / 2),
    "key_mid": (X_C, T_B / 2, (ZK0 + ZF0) / 2), "top": (X_C, T_T / 2, ZT), "bottom": (X_C, T_B / 2, ZK0),
}

# ---------- shots ----------
ALL = ("common",)
SHOT = {
    "hero":  dict(pos=(11.06, -8.88, 5.12), look=(1.75, 0.30, 2.95), lens=30, fstop=2.0, parts=[]),
    "sect":  dict(pos=(13.4, -3.0, 2.8), look=(2.9, 0.45, 1.98), lens=30, fstop=2.0, parts=["stem"]),
    "base":  dict(pos=(8.1, -1.9, 1.55), look=(2.93, 0.45, 0.60), lens=30, fstop=2.8, parts=["toe", "heel", "key"]),
    "steel": dict(pos=(5.35, -1.75, 1.95), look=(3.05, 0.22, 1.12), lens=30, fstop=4.0, parts=["rebar"]),
    "drain": dict(pos=(5.6, 2.75, 1.95), look=(2.7, 0.52, 1.10), lens=30, fstop=4.0, parts=["gravel", "pipe"]),
    "weep":  dict(pos=(3.95, -1.25, 1.50), look=(1.40, 0.0, 1.27), lens=34, fstop=5.6, parts=["weep"]),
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
cam_d.sensor_fit = "VERTICAL"; cam_d.sensor_height = 36; cam_d.clip_start = 0.05; cam_d.clip_end = 100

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
