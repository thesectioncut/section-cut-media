"""What holds up a tower on soft ground: piles, built in stages. 3D scene (Blender as a Python module, Cycles on CPU).

A block of ground cut off on one plane (y = 0) in front of the first row of piles under a tower: made ground, about
40 ft of soft clay, then rock, which stands a little out of the cut as a ledge. Twenty-five piles 4 ft across, 3.6 m apart,
go through the clay and 2.2 m into the rock; the front row lies in the cut, so half of each pile stands out of the
clay. On top of them is a pile cap 16.8 m square and 2.4 m thick, its top at ground level, and on the cap the first
floors of a concrete frame going up. Behind: the site, its fence and cabins, a tower crane, a frame next door, a
tree line and hills.

The same scene is rendered in stages on one camera (pile_geom.py: a shifted lens that looks straight at the cut):
  A   the ground alone, with the pit dug for the cap
  B   a hole drilled through the clay and into the rock, where the middle pile of the front row will be
  C   the cage of bars in the hole
  D   the hole filled with concrete: a pile, its bars standing out of the top
  D5  every pile in
  E   the cap cast over them
  F   the frame going up on the cap (the first frame of the video)
Everything else is the same from stage to stage, so they line up pixel for pixel.

The sun comes from the left and a little in front (SUN -58,-46,50), so every pile has a lit side and throws a shadow on the
clay: from straight in front the cut looked flat.

Usage:
  python3 scene_piles.py <out_dir> <stages> <wide|close> [scale] [samples]
    stages  comma list of A,B,C,D,D5,E,F
    wide    the whole view, <stage>.png, 1440 x 2560 at scale 1
    close   the window on the head of the middle pile (pile_geom.CL_*), cl_<stage>.png, 1080 x 1920
"""
import sys, os, json, math, random
import bpy, bmesh
from mathutils import Vector, Matrix, Euler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pile_geom import *

OUT = sys.argv[1]
STAGES = sys.argv[2].split(",")
VIEW = sys.argv[3] if len(sys.argv) > 3 else "wide"
SCALE = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else 24
MODE = "beauty"
os.makedirs(OUT, exist_ok=True)
FW, FT, COL, CV, RT, RB, AB, AT, LAP = 1.22, 0.406, 0.457, 0.038, 0.00476, 0.0127, 0.16, 0.18, 0.76    # (sizes the shared code expects)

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

def broken_concrete(name):
    """concrete that has broken, not been sawn: the stones stand proud and the paste is rough and dusty"""
    b = NB(name, 0.9)
    c1, d1 = b.voronoi(b.P, 48.0)
    big = b.math("LESS_THAN", d1, 0.34)
    paste = b.math("ADD", 0.30, b.mrange(b.noise(b.P, 60.0, 3.0), 0.3, 0.7, -0.07, 0.07))
    stone1 = b.mrange(c1, 0.0, 1.0, 0.12, 0.50)
    val = b.math("ADD", b.math("MULTIPLY", paste, b.math("SUBTRACT", 1.0, big)), b.math("MULTIPLY", stone1, big))
    b.color(b.grey(val, (1.0, 0.97, 0.92)))
    b.bump(b.math("ADD", b.math("MULTIPLY", b.math("SUBTRACT", 1.0, d1), 0.9), b.math("MULTIPLY", b.noise(b.P, 22.0, 3.0), 1.2)), 1.0, 0.02)
    return b.m

BLACK = emission("black", (0, 0, 0))
KEY = [emission("key_r", (1, 0, 0)), emission("key_g", (0, 1, 0)), emission("key_b", (0, 0, 1))]

M_FLOOR = concrete("floor", base=0.33, rough=0.6, grain=0.4)
M_ROOM = paint("room", (0.44, 0.67, 0.92), 0.9)                            # pale sky blue: grey concrete reads well on it
M_CONC = concrete("concrete", base=0.30, rough=0.78, grain=1.0, pores=1.0)
M_PAD = concrete("pad", base=0.24, rough=0.82, grain=1.0, pores=0.6)
M_CUT = cut_concrete("cut")
M_BROKEN = broken_concrete("broken")
M_REBAR = rebar_mat("rebar")
M_TIE = steel_mat("tie")
M_BLOCK = paint("block", (0.045, 0.048, 0.055), 0.55, grain=0.6)           # cast steel weight
M_BAND = paint("band", (0.93, 0.42, 0.04), 0.5)                            # painted band on the weight
M_PLATE = paint("plate", (0.16, 0.165, 0.175), 0.42)

# ---------- outdoors: materials ----------
HAZE = tuple(float(v) for v in os.environ.get("HAZE", "0.76,0.81,0.89").split(","))   # the colour that distance fades to: the pale sky at the horizon.
HAZE_E = float(os.environ.get("HAZE_E", 0.70))                                           # The camera here is a storey up and sees to the horizon, so this is paler than in scene_columns.py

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

def spiral_seam(mat, cx, cy, pitch, width, dark):
    """the faint spiral line a cardboard tube form leaves on a round column"""
    n, l, bs = bsdf_of(mat)
    g = n.new("ShaderNodeNewGeometry"); sp = n.new("ShaderNodeSeparateXYZ"); l.new(g.outputs["Position"], sp.inputs[0])
    ang = _math(n, l, "DIVIDE", _math(n, l, "ARCTAN2", _math(n, l, "SUBTRACT", sp.outputs[1], cy), _math(n, l, "SUBTRACT", sp.outputs[0], cx)), 2 * math.pi)
    d = _math(n, l, "ABSOLUTE", _math(n, l, "SUBTRACT", _math(n, l, "FRACT", _math(n, l, "ADD", ang, _math(n, l, "DIVIDE", sp.outputs[2], pitch))), 0.5))
    mul_color(mat, _math(n, l, "LESS_THAN", d, width / 2 / pitch), dark)

def mesh_mat(name, cell=0.055):
    """chain-link: thin diagonal wires, see-through between them"""
    b = NB(name, 0.45); b.bsdf.inputs["Metallic"].default_value = 0.8; b.bsdf.inputs["Base Color"].default_value = (0.40, 0.42, 0.44, 1)
    n, l, bs = bsdf_of(b.m)
    g = n.new("ShaderNodeNewGeometry"); sp = n.new("ShaderNodeSeparateXYZ"); l.new(g.outputs["Position"], sp.inputs[0])
    w = None
    for op in ("ADD", "SUBTRACT"):
        ln = _math(n, l, "LESS_THAN", _math(n, l, "FRACT", _math(n, l, "DIVIDE", _math(n, l, op, sp.outputs[0], sp.outputs[2]), cell)), 0.13)
        w = ln if w is None else _math(n, l, "MAXIMUM", w, ln)
    l.new(w, bs.inputs["Alpha"])
    return b.m

weathered(M_CONC)
mul_color(M_CONC, grid_lines(M_CONC, 1.22, 0.005, "x", 0.35), 0.66)           # a form seam every 4 ft along a beam
M_COL = weathered(concrete("column", base=0.31, rough=0.78, grain=1.0, pores=1.0))
mul_color(M_COL, grid_lines(M_COL, 1.22, 0.006, "z", 0.2), 0.62)              # and every 4 ft up a column
M_SLAB = concrete("slab", base=0.29, rough=0.62, grain=0.5, pores=0.2)        # a new floor slab, still damp in places
_wet = pos_noise(M_SLAB, 0.40, 0.55, 0.62)
mul_color(M_SLAB, _wet, 0.50); rough_by(M_SLAB, _wet, 0.62, 0.05)
mul_color(M_SLAB, grid_lines(M_SLAB, 3.0, 0.008, "xy", 1.5), 0.35)            # saw-cut joints
mul_color(M_SLAB, pos_noise(M_SLAB, 0.22, 0.35, 0.70), 0.84)
M_DIRT = hazed(paint("dirt", (0.25, 0.20, 0.145), 0.95, grain=1.0), 230)
M_FRAME = hazed(concrete("frame", base=0.33, rough=0.8, grain=0.7), 300)
M_RAIL = hazed(paint("rail", (0.78, 0.17, 0.07), 0.6), 300)
M_CRANE = hazed(paint("crane", (0.88, 0.60, 0.05), 0.5), 340)
M_TREE = hazed(island_mat("tree", (0.010, 0.030, 0.012), (0.028, 0.062, 0.024)), 520)
M_TRUNK = hazed(paint("trunk", (0.06, 0.04, 0.03), 0.9), 520)
M_HILL = hazed(paint("hill", (0.050, 0.095, 0.050), 0.95, grain=0.9), 1150)
M_PLY = paint("ply", (0.52, 0.38, 0.21), 0.7, grain=0.7)
M_CMU = concrete("cmu", base=0.40, rough=0.9, grain=1.0, pores=1.0)
M_POST = paint("post", (0.33, 0.35, 0.37), 0.4)
M_MESH = mesh_mat("mesh")
M_WHITE = paint("white", (0.82, 0.82, 0.78), 0.6, grain=0.5)
M_HOLE = paint("hole", (0.02, 0.02, 0.02), 0.9)
M_CAP = paint("cap", (0.93, 0.36, 0.03), 0.45)                                # safety caps on the starter bars
M_WIRE = paint("wire", (0.10, 0.10, 0.11), 0.4)                               # annealed tie wire
M_WIRE.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0.8
M_PLASTIC = paint("plastic", (0.62, 0.64, 0.66), 0.42)                        # wheel spacers
M_DOBIE = concrete("dobie", base=0.42, rough=0.85, grain=1.0, pores=0.6)      # concrete block spacers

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

# ---------- more geometry helpers ----------
def prism_z(name, prof, z0, z1, mat, group, smooth=False):
    """an outline drawn in (x, y), pushed from z = z0 to z1. Caps have their own corners, so a smooth side stays clean."""
    n = len(prof)
    verts = [(p[0], p[1], z0) for p in prof] + [(p[0], p[1], z1) for p in prof] + [(p[0], p[1], z0) for p in prof] + [(p[0], p[1], z1) for p in prof]
    faces = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + [tuple(reversed(range(2 * n, 3 * n))), tuple(range(3 * n, 4 * n))]
    ob = add(name, verts, faces, mat, group)
    if smooth:
        for p in ob.data.polygons: p.use_smooth = len(p.vertices) == 4 and p.index < n
    return ob

def arc(cx, cy, r, a0, a1, n):
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cy + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]

def disc(cx, cy, r, n=96): return arc(cx, cy, r, 0, 2 * math.pi, n)[:-1]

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

def tie_path(cx, cy, z, a, rc=0.022, open_=False):
    """a closed tie around the bars: a square with rounded corners, half-side a. open_: one corner has let go."""
    pts = []
    for k, (sx, sy) in enumerate(((1, -1), (1, 1), (-1, 1), (-1, -1))):
        c0 = Vector((cx + sx * (a - rc), cy + sy * (a - rc), z))
        a0 = {(1, -1): -math.pi / 2, (1, 1): 0.0, (-1, 1): math.pi / 2, (-1, -1): math.pi}[(sx, sy)]
        for i in range(5):
            t = a0 + (math.pi / 2) * i / 4
            pts.append(c0 + Vector((rc * math.cos(t), rc * math.sin(t), 0)))
    if open_:                                   # start at the near left corner and stop short of it, with the two tails bent out
        pts = pts[-3:] + pts[:-6]
        pts = [pts[0] + Vector((-0.05, -0.035, 0.012))] + pts + [pts[-1] + Vector((-0.045, 0.02, -0.02))]
    return pts

def helix(cx, cy, r, z0, z1, pitch, per=40):
    n = int((z1 - z0) / pitch * per)
    return [(cx + r * math.cos(2 * math.pi * i / per), cy + r * math.sin(2 * math.pi * i / per), z0 + pitch * i / per) for i in range(n + 1)]

def chunks(name, places, mat, group, seed):
    """broken pieces left along the edge of a spalled area: one mesh of small lumps"""
    random.seed(seed)
    bm = bmesh.new()
    for (x, y, z, s) in places:
        M = Matrix.Translation((x, y, z)) @ Euler((random.uniform(0, 6.3), random.uniform(0, 6.3), random.uniform(0, 6.3))).to_matrix().to_4x4() \
            @ Matrix.Diagonal((s * random.uniform(0.7, 1.3), s * random.uniform(0.7, 1.3), s * random.uniform(0.5, 1.0), 1.0))
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0, matrix=M)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); me.materials.append(mat)
    return reg(ob, group)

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


# ---------- materials of this scene ----------
def hazed_from(mat, dist, start=62.0):
    """far things fade toward the sky colour, counted from the cut face: the camera here stands 60 m back"""
    n, l, bs = bsdf_of(mat)
    out = [x for x in n if x.type == "OUTPUT_MATERIAL"][0]
    cd = n.new("ShaderNodeCameraData")
    f = _math(n, l, "MINIMUM", _math(n, l, "MAXIMUM", _math(n, l, "DIVIDE", _math(n, l, "SUBTRACT", cd.outputs["View Distance"], start), dist), 0.0), 0.93)
    em = n.new("ShaderNodeEmission"); em.inputs[0].default_value = (*HAZE, 1); em.inputs[1].default_value = HAZE_E
    mix = n.new("ShaderNodeMixShader"); l.new(f, mix.inputs[0]); l.new(bs.outputs[0], mix.inputs[1]); l.new(em.outputs[0], mix.inputs[2])
    l.new(mix.outputs[0], out.inputs[0])
    return mat

def strata(name):
    """the cut through the ground above the rock: dark made ground with stones in it, then soft clay, brown and mottled near the top and blue-grey
    lower down, damp, with faint flat laminations, a few darker and lighter beds, the marks of the bucket's teeth and the odd stone. Level faces (the pit floor) are dull mud."""
    b = NB(name, 0.6)
    x, y, z = b.dot((1, 0, 0)), b.dot((0, 1, 0)), b.dot((0, 0, 1))
    up = b.math("MAXIMUM", b.dot((0, 0, 1), b.n.new("ShaderNodeNewGeometry").outputs["Normal"]), 0.0)
    wob = b.mrange(b.noise(b.xyz(b.math("MULTIPLY", x, 0.12), b.math("MULTIPLY", y, 0.12), 0.0), 1.0, 2.0), 0.3, 0.7, -0.22, 0.22)
    fill = b.mrange(b.math("ADD", z, wob), Z_FILL - 0.05, Z_FILL + 0.05, 0.0, 1.0)
    big = b.noise(b.P, 0.18, 3.0); mid = b.noise(b.P, 1.6, 4.0); lump = b.noise(b.P, 5.0, 3.0); fine = b.noise(b.P, 26.0, 2.0)
    patchy = b.mrange(b.noise(b.P, 0.45, 2.0), 0.40, 0.62, 0.0, 1.0)
    lam = b.math("MULTIPLY", b.noise(b.xyz(b.math("MULTIPLY", x, 0.10), b.math("MULTIPLY", y, 0.10), b.math("MULTIPLY", z, 7.0)), 1.0, 3.0, 0.6), patchy)
    band = b.noise(b.xyz(b.math("MULTIPLY", x, 0.045), b.math("MULTIPLY", y, 0.045), b.math("MULTIPLY", z, 1.5)), 1.0, 3.0, 0.55)        # a few broad beds, lighter (silt) and darker (peat)
    run = b.noise(b.xyz(b.math("MULTIPLY", x, 2.2), b.math("MULTIPLY", y, 2.2), b.math("MULTIPLY", z, 0.10)), 1.0, 3.0, 0.6)           # water running down the face
    _, dpb = b.voronoi(b.P, 5.5)
    pebble = b.math("MULTIPLY", b.math("LESS_THAN", dpb, 0.10), b.math("GREATER_THAN", b.noise(b.P, 1.7, 1.0), 0.60))
    fc = b.math("ADD", b.math("ADD", b.math("ADD", b.mrange(big, 0.3, 0.7, 0.80, 1.06), b.mrange(lam, 0.18, 0.40, -0.05, 0.05)), b.mrange(mid, 0.3, 0.7, -0.09, 0.09)),
                b.math("ADD", b.mrange(lump, 0.3, 0.7, -0.05, 0.05), b.mrange(fine, 0.3, 0.7, -0.035, 0.035)))
    fc = b.math("ADD", b.math("ADD", fc, b.mrange(band, 0.34, 0.44, -0.20, 0.0)), b.math("ADD", b.mrange(band, 0.58, 0.68, 0.0, 0.17), b.mrange(run, 0.52, 0.72, 0.0, -0.11)))
    scrape = b.noise(b.xyz(b.math("MULTIPLY", x, 6.5), b.math("MULTIPLY", y, 6.5), b.math("MULTIPLY", z, 0.22)), 1.0, 2.0, 0.5)   # the marks of the bucket's teeth, down the face
    fc = b.math("ADD", fc, b.mrange(scrape, 0.3, 0.7, -0.045, 0.045))
    t = b.mrange(b.math("ADD", z, b.mrange(big, 0.3, 0.7, -1.6, 1.6)), -3.0, -9.5, 0.0, 1.0)
    ox = b.math("MULTIPLY", b.mrange(b.noise(b.P, 1.1, 3.0), 0.50, 0.66, 0.0, 1.0), b.math("SUBTRACT", 1.0, t))                       # rusty mottling where air has got in, near the top
    _, dst = b.voronoi(b.P, 9.0)
    stone = b.math("MULTIPLY", b.math("LESS_THAN", dst, 0.17), b.math("GREATER_THAN", b.noise(b.P, 2.5, 1.0), 0.55))
    ff = b.math("ADD", b.math("ADD", 0.80, b.mrange(b.noise(b.P, 0.5, 3.0), 0.3, 0.7, -0.20, 0.20)), b.mrange(b.noise(b.P, 8.0, 3.0), 0.3, 0.7, -0.14, 0.14))
    c1, c2, co, cf, cs, cp = (0.300, 0.205, 0.115), (0.112, 0.150, 0.182), (0.37, 0.19, 0.07), (0.150, 0.095, 0.052), (0.23, 0.215, 0.195), (0.27, 0.25, 0.22)
    rgb = b.n.new("ShaderNodeCombineColor")
    for i in range(3):
        base = b.math("MULTIPLY_ADD", t, c2[i] - c1[i], c1[i])
        base = b.math("ADD", base, b.math("MULTIPLY", ox, (co[i] - c1[i]) * 0.55))
        clay = b.math("MULTIPLY", base, fc)
        clay = b.math("ADD", b.math("MULTIPLY", clay, b.math("SUBTRACT", 1.0, pebble)), b.math("MULTIPLY", pebble, cp[i]))
        clay = b.math("MULTIPLY", clay, b.math("SUBTRACT", 1.0, b.math("MULTIPLY", up, 0.30)))
        fl = b.math("MULTIPLY_ADD", stone, cs[i] - cf[i], b.math("MULTIPLY", ff, cf[i]))
        b.l.new(b.math("ADD", b.math("MULTIPLY", clay, b.math("SUBTRACT", 1.0, fill)), b.math("MULTIPLY", fl, fill)), rgb.inputs[i])
    b.color(rgb.outputs[0])
    wet = b.mrange(b.noise(b.P, 0.6, 3.0), 0.42, 0.62, 0.40, 0.66)               # the clay is damp, shinier in patches
    rgh = b.math("ADD", b.math("MULTIPLY", wet, b.math("SUBTRACT", 1.0, fill)), b.math("MULTIPLY", fill, 0.93))
    b.l.new(b.math("MAXIMUM", rgh, b.math("MULTIPLY", up, 0.92)), sock(b.bsdf, "Roughness"))
    h = b.math("ADD", b.math("ADD", b.math("MULTIPLY", lam, 0.30), b.math("MULTIPLY", mid, 0.55)), b.math("ADD", b.math("MULTIPLY", lump, 0.50), b.math("MULTIPLY", fine, 0.18)))
    b.bump(b.math("ADD", b.math("ADD", h, b.math("MULTIPLY", b.math("ADD", stone, pebble), 0.6)), b.math("MULTIPLY", scrape, 0.5)), 1.0, 0.06)
    return b.m

def rock_face(name):
    """bedrock in the cut: beds of uneven thickness, each its own grey, dipping a little, with a dark line at each bedding plane;
    every bed is broken by its own upright joints, which show along part of their height only"""
    b = NB(name, 0.84)
    x, y, z = b.dot((1, 0, 0)), b.dot((0, 1, 0)), b.dot((0, 0, 1))
    wz = b.mrange(b.noise(b.xyz(b.math("MULTIPLY", x, 0.10), b.math("MULTIPLY", y, 0.10), z), 0.30, 3.0), 0.3, 0.7, -0.22, 0.22)
    zb = b.math("MULTIPLY", b.math("ADD", b.math("ADD", z, b.math("MULTIPLY", x, 0.035)), wz), 1.05)                     # beds about 1 m thick on average
    vb = b.xyz(0.0, 0.0, zb)
    rb, _ = b.voronoi(vb, 1.0)                                                                                           # one random number per bed
    eb = b.n.new("ShaderNodeTexVoronoi"); eb.feature = "DISTANCE_TO_EDGE"; eb.inputs["Scale"].default_value = 1.0; b.l.new(vb, eb.inputs["Vector"])
    plane = b.mrange(eb.outputs["Distance"], 0.0, 0.022, 1.0, 0.0)
    wx = b.mrange(b.noise(b.P, 0.9, 3.0), 0.3, 0.7, -0.25, 0.25)
    vj = b.xyz(b.math("ADD", b.math("MULTIPLY", b.math("ADD", b.math("ADD", x, b.math("MULTIPLY", y, 0.8)), wx), 0.42), b.math("MULTIPLY", rb, 37.0)), 0.0, 0.0)
    rj, _ = b.voronoi(vj, 1.0)
    ej = b.n.new("ShaderNodeTexVoronoi"); ej.feature = "DISTANCE_TO_EDGE"; ej.inputs["Scale"].default_value = 1.0; b.l.new(vj, ej.inputs["Vector"])
    seen = b.mrange(b.noise(b.xyz(b.math("MULTIPLY", x, 0.5), y, b.math("MULTIPLY", z, 1.6)), 1.0, 2.0), 0.44, 0.54, 0.0, 1.0)
    joint = b.math("MULTIPLY", b.mrange(ej.outputs["Distance"], 0.0, 0.010, 1.0, 0.0), seen)
    thin = b.noise(b.xyz(b.math("MULTIPLY", x, 0.10), b.math("MULTIPLY", y, 0.10), b.math("MULTIPLY", z, 12.0)), 1.0, 2.0, 0.5)
    fine = b.noise(b.P, 14.0, 3.0); big = b.noise(b.P, 0.16, 3.0); mid = b.noise(b.P, 2.2, 3.0)
    val = b.math("ADD", b.math("ADD", b.math("ADD", 0.125, b.mrange(rb, 0.0, 1.0, -0.050, 0.085)), b.mrange(rj, 0.0, 1.0, -0.010, 0.010)),
                 b.math("ADD", b.math("ADD", b.mrange(thin, 0.3, 0.7, -0.013, 0.013), b.mrange(fine, 0.3, 0.7, -0.014, 0.014)), b.math("ADD", b.mrange(big, 0.3, 0.7, -0.020, 0.020), b.mrange(mid, 0.3, 0.7, -0.012, 0.012))))
    val = b.math("MULTIPLY", val, b.math("SUBTRACT", 1.0, b.math("MULTIPLY", b.math("MAXIMUM", b.math("MULTIPLY", plane, 0.9), joint), 0.72)))
    b.color(b.grey(val, (1.0, 0.84, 0.66)))
    b.bump(b.math("SUBTRACT", b.math("ADD", b.math("ADD", b.math("MULTIPLY", rb, 1.0), b.math("MULTIPLY", thin, 0.35)), b.math("ADD", b.math("MULTIPLY", fine, 0.3), b.math("MULTIPLY", mid, 0.5))),
                  b.math("MULTIPLY", b.math("MAXIMUM", plane, joint), 1.5)), 1.0, 0.07)
    return b.m

M_STRATA = strata("strata")
M_ROCKF = rock_face("rock_face")
M_PILE = concrete("pile", base=0.27, rough=0.88, grain=1.0, pores=0.5)                       # cast against the ground: rough, ringed by the auger and smeared with clay
mul_color(M_PILE, pos_noise(M_PILE, 1.0, 0.36, 0.66, stretch=(0.5, 0.5, 9.0)), (0.74, 0.70, 0.64, 1))
mul_color(M_PILE, pos_noise(M_PILE, 0.7, 0.42, 0.66, stretch=(1, 1, 0.5)), (0.66, 0.58, 0.48, 1))
mul_color(M_PILE, pos_noise(M_PILE, 3.0, 0.45, 0.72), 0.86)
_n, _l, _bs = bsdf_of(M_PILE)
_g = _n.new("ShaderNodeNewGeometry"); _mp = _n.new("ShaderNodeMapping"); _mp.inputs["Scale"].default_value = (0.6, 0.6, 11.0)
_l.new(_g.outputs["Position"], _mp.inputs["Vector"])
_nz = _n.new("ShaderNodeTexNoise"); _nz.inputs["Scale"].default_value = 1.0; _nz.inputs["Detail"].default_value = 3.0; _l.new(_mp.outputs[0], _nz.inputs["Vector"])
_bp = _n.new("ShaderNodeBump"); _bp.inputs["Strength"].default_value = 0.9; _bp.inputs["Distance"].default_value = 0.03
_l.new(_nz.outputs[0], _bp.inputs["Height"])
if _bs.inputs["Normal"].links: _l.new(_bs.inputs["Normal"].links[0].from_socket, _bp.inputs["Normal"])
_l.new(_bp.outputs[0], _bs.inputs["Normal"])
M_CAPC = weathered(concrete("capc", base=0.33, rough=0.78, grain=1.0, pores=0.8), 0.84, 0.86)
mul_color(M_CAPC, grid_lines(M_CAPC, 2.44, 0.014, "x", 0.0), 0.60)                         # form seams: sheets 8 ft long, 4 ft tall
mul_color(M_CAPC, grid_lines(M_CAPC, 1.20, 0.012, "z", 0.0), 0.62)
M_TOWER = weathered(concrete("tower", base=0.34, rough=0.78, grain=1.0, pores=0.6), 0.86, 0.88)
mul_color(M_TOWER, grid_lines(M_TOWER, 1.20, 0.010, "z", 0.0), 0.66)
M_DECK = concrete("deck", base=0.30, rough=0.8, grain=0.8)                                 # the floor slabs
M_RAIL2 = paint("rail2", (0.78, 0.17, 0.07), 0.6)
M_SITE = paint("site", (0.235, 0.190, 0.140), 0.95, grain=1.0)
mul_color(M_SITE, pos_noise(M_SITE, 0.12, 0.40, 0.70), 0.78)
hazed_from(M_SITE, 300)
M_SPOIL = paint("spoil", (0.150, 0.150, 0.150), 0.97, grain=1.0)                           # clay brought up by the drill
M_FRAME2 = hazed_from(concrete("frame2", base=0.33, rough=0.8, grain=0.7), 330)
M_RAILF = hazed_from(paint("railf", (0.78, 0.17, 0.07), 0.6), 330)
M_CRANE2 = hazed_from(paint("crane2", (0.88, 0.60, 0.05), 0.5), 380)
M_TREE2 = hazed_from(island_mat("tree2", (0.010, 0.030, 0.012), (0.028, 0.062, 0.024)), 560)
M_TRUNK2 = hazed_from(paint("trunk2", (0.06, 0.04, 0.03), 0.9), 560)
M_HILL2 = hazed_from(paint("hill2", (0.050, 0.095, 0.050), 0.95, grain=0.9), 1300)
M_CABIN = hazed_from(paint("cabin", (0.80, 0.80, 0.76), 0.55, grain=0.4), 400)
M_CABIN_B = hazed_from(paint("cabin_b", (0.10, 0.22, 0.42), 0.5, grain=0.4), 400)
M_POST2 = hazed_from(paint("post2", (0.33, 0.35, 0.37), 0.4), 400)
M_FIELD = hazed_from(paint("field", (0.095, 0.200, 0.040), 0.95, grain=1.0), 420)                 # grass beyond the site fence
M_CASING = paint("casing", (0.30, 0.17, 0.10), 0.6, grain=0.8)                            # steel casing tubes lying on the site, rusty
M_CASING.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0.6

# ---------- the ground ----------
XG, YG = 6000.0, 6000.0
def ground_outline(notches, front=0.0, r=R_P):
    """(x, y) outline of a block of ground whose front is the line y = front, with the back of a drilled hole at each x in notches.
    In the rock, which stands 0.5 m out of the cut, the hole is almost whole and opens to the front through a slot."""
    pts = [(-XG, front)]
    for px_ in sorted(notches):
        if front >= 0.0: a0, a1 = math.pi, 0.0
        else:
            dx = math.sqrt(r * r - front * front)
            a0, a1 = math.atan2(front, -dx) + 2 * math.pi, math.atan2(front, dx)
        n = 48
        pts += [(px_ + r * math.cos(a0 + (a1 - a0) * i / n), r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
    return pts + [(XG, front), (XG, YG), (-XG, YG)]

PIT = [(-XG, 0.0), (-CAP_X, 0.0), (-CAP_X, CAP_Y1), (CAP_X, CAP_Y1), (CAP_X, 0.0), (XG, 0.0), (XG, YG), (-XG, YG)]     # the ground beside and behind the pit dug for the cap
prism_z("ground_top", PIT, -CAP_T, 0.0, M_STRATA, "common")
prism_z("site", PIT, 0.0, 0.03, M_SITE, "common")
box("rock_deep", -XG, XG, ROCK_Y, YG, -95.0, Z_TIP, M_ROCKF, "common")
for g, holes in (("g0", []), ("g1", [PX[MID]]), ("g5", PX)):
    prism_z("clay_" + g, ground_outline(holes), Z_ROCK, -CAP_T, M_STRATA, g)
    prism_z("rock_" + g, ground_outline(holes, ROCK_Y), Z_TIP, Z_ROCK, M_ROCKF, g)

# ---------- the piles ----------
RPC = R_P - 0.004
for i, px_ in enumerate(PX):
    prism_z(f"pile_{i}", disc(px_, 0.0, RPC, 64), Z_TIP, Z_PT, M_PILE, "pile_mid" if i == MID else "piles_rest", smooth=True)
N_V, R_CAGE, R_V, R_SP = 16, 0.47, 0.018, 0.0064          # the cage: sixteen No. 11 bars inside a No. 4 spiral at a 6 in pitch, 3 in clear of the hole
def cage_bars(cx, cy, z0, z1):
    return [((cx + R_CAGE * math.cos(2 * math.pi * k / N_V), cy + R_CAGE * math.sin(2 * math.pi * k / N_V), z0), (cx + R_CAGE * math.cos(2 * math.pi * k / N_V), cy + R_CAGE * math.sin(2 * math.pi * k / N_V), z1)) for k in range(N_V)]
bars("cage_v", cage_bars(PX[MID], 0.0, Z_TIP + 0.15, Z_ST), R_V, M_REBAR, "cage", sides=10)
sweep("cage_s", helix(PX[MID], 0.0, R_CAGE + R_V + R_SP, Z_TIP + 0.20, Z_ST - 0.12, 0.152, per=32), R_SP, M_TIE, "cage", seg=6)
rest, heads = [], []
for j, ry in enumerate(ROWS):
    for i, px_ in enumerate(PX):
        if j == 0 and i == MID: continue
        rest += cage_bars(px_, ry, Z_PT - 0.25, Z_ST)
        sweep(f"st_s_{i}_{j}", helix(px_, ry, R_CAGE + R_V + R_SP, Z_PT - 0.05, Z_ST - 0.12, 0.152, per=24), R_SP, M_TIE, "piles_rest", seg=5)
        if j: prism_z(f"head_{i}_{j}", disc(px_, ry, RPC, 40), -CAP_T - 0.05, Z_PT, M_PILE, "piles_rest", smooth=True)
bars("starters", rest, R_V, M_REBAR, "piles_rest", sides=8)

# ---------- the cap ----------
box("cap", -CAP_X, CAP_X, CAP_Y0, CAP_Y1, -CAP_T, 0.0, M_CAPC, "cap", 0.02)
boxes("cap_holes", [(x - 0.02, x + 0.02, CAP_Y0 - 0.002, CAP_Y0 + 0.01, z - 0.02, z + 0.02) for x in [-7.93 + 1.22 * k for k in range(14)] for z in (-0.6, -1.8)], M_HOLE, "cap")
COLX, COLY, CW = [-7.6, -2.55, 2.55, 7.6], [-0.55, 4.75, 10.05, 15.0], 0.70                # the columns of the frame
cst = []
for cx in COLX:
    for cy in COLY:
        for (dx, dy) in ((-1, -1), (1, -1), (-1, 1), (1, 1), (0, -1), (0, 1), (-1, 0), (1, 0)):
            cst.append(((cx + dx * 0.27, cy + dy * 0.27, -0.3), (cx + dx * 0.27, cy + dy * 0.27, 1.25)))
bars("col_starters", cst, 0.016, M_REBAR, "cap", sides=8)
boxes("col_caps", [(a[0] - 0.03, a[0] + 0.03, a[1] - 0.03, a[1] + 0.03, 1.23, 1.29) for (a, b_) in cst], M_CAP, "cap")

# ---------- the frame going up on the cap ----------
FH2, NF2, ST2 = 3.6, 9, 0.28
tw, tr = [], []
for cx in COLX:
    for cy in COLY:
        tw.append((cx - CW / 2, cx + CW / 2, cy - CW / 2, cy + CW / 2, 0.0, NF2 * FH2))
tw.append((-2.3, 2.3, 5.6, 9.6, 0.0, NF2 * FH2 + 2.4))                                     # the core
boxes("tower_cols", tw, M_TOWER, "tower")
boxes("tower_slabs", [(-CAP_X, CAP_X, CAP_Y0, CAP_Y1, k * FH2 - ST2, k * FH2) for k in range(1, NF2 + 1)], M_DECK, "tower")
for k in range(1, NF2 + 1):
    z = k * FH2
    for h in (0.55, 1.05):
        tr.append((-CAP_X, CAP_X, CAP_Y0 + 0.05, CAP_Y0 + 0.10, z + h - 0.025, z + h + 0.025))
        for sx in (-1, 1): tr.append((sx * CAP_X - 0.10 if sx > 0 else -CAP_X + 0.05, sx * CAP_X - 0.05 if sx > 0 else -CAP_X + 0.10, CAP_Y0, CAP_Y1, z + h - 0.025, z + h + 0.025))
    for i in range(9):
        x = -CAP_X + 0.08 + i * (2 * CAP_X - 0.16) / 8
        tr.append((x - 0.025, x + 0.025, CAP_Y0 + 0.05, CAP_Y0 + 0.10, z, z + 1.05))
boxes("tower_rails", tr, M_RAIL2, "tower")
props = []                                                                                  # steel props under the newest floors
for k in range(1, NF2):
    for x in [-6.3 + 1.8 * i for i in range(8)]:
        for y in (1.6, 3.2, 6.9, 12.4):
            if abs(x) < 2.6 and 5.0 < y < 10.0: continue
            props.append(((x, y, k * FH2), (x, y, (k + 1) * FH2 - ST2)))
bars("tower_props", props, 0.035, M_POST, "tower", sides=8)

# ---------- the site behind ----------
hills("spoil", [(11.3, 5.5, 2.6, 1.7), (13.5, 9.0, 3.2, 2.1)], M_SPOIL)
for k in range(3):                                                                          # lengths of steel casing by the pit
    tube(f"casing_{k}", (-11.6 - 0.1 * k, 3.0 + 1.5 * k, 0.66), (-10.4 - 0.1 * k, 12.0 + 1.5 * k, 0.66), 0.64, M_CASING, "common", 40)
FY = 27.0
box("field", -6000, 6000, FY + 0.3, 6000, 0.0, 0.06, M_FIELD, "common")
bars("fence", [((x, FY, 0), (x, FY, 2.1)) for x in range(-90, 91, 3)] + [((-90, FY, 2.05), (90, FY, 2.05)), ((-90, FY, 0.1), (90, FY, 0.1))], 0.03, M_POST2)
box("fence_mesh", -90, 90, FY, FY + 0.004, 0.1, 2.05, M_MESH, "common")
boxes("cabins", [(-9.0, -2.94, 31.0, 33.44, 0.0, 2.59)], M_CABIN); boxes("cabins_b", [(-16.0, -9.94, 31.0, 33.44, 0.0, 2.59), (-9.0, -2.94, 31.0, 33.44, 2.59, 5.18)], M_CABIN_B)
BX, BY, NFL, FH = -40.0, 40.0, 7, 3.3                  # a concrete frame next door
fr, rl = [], []
for k in range(NFL):
    z = k * FH
    fr.append((BX, BX + 22, BY, BY + 14, z + FH - 0.25, z + FH))
    for i in range(5):
        for j in range(3):
            fr.append((BX + 0.3 + i * 5.3, BX + 0.8 + i * 5.3, BY + 0.3 + j * 6.45, BY + 0.8 + j * 6.45, z, z + FH - 0.25))
    for h in (0.55, 1.05):
        rl.append((BX, BX + 22, BY - 0.03, BY + 0.03, z + FH + h - 0.03, z + FH + h + 0.03))
        rl.append((BX + 22 - 0.03, BX + 22 + 0.03, BY, BY + 14, z + FH + h - 0.03, z + FH + h + 0.03))
fr.append((BX + 9, BX + 13, BY + 5, BY + 9, 0, NFL * FH + 2.5))
boxes("frame", fr, M_FRAME2); boxes("frame_rails", rl, M_RAILF)
CX, CY, MH, MW = 13.5, 30.0, 52.0, 0.95                 # a tower crane: lattice mast and jib
seg = [((CX + sx * MW, CY + sy * MW, 0), (CX + sx * MW, CY + sy * MW, MH)) for sx in (-1, 1) for sy in (-1, 1)]
z = 0.0; flip = 1
while z < MH - 0.1:
    for (ax, ay, bx_, by_) in ((-1, -1, 1, -1), (1, -1, 1, 1), (1, 1, -1, 1), (-1, 1, -1, -1)):
        p0 = (CX + ax * MW, CY + ay * MW); p1 = (CX + bx_ * MW, CY + by_ * MW)
        a_, b_ = (p0, p1) if flip > 0 else (p1, p0)
        seg.append(((a_[0], a_[1], z), (b_[0], b_[1], z + 2.2))); seg.append(((p0[0], p0[1], z + 2.2), (p1[0], p1[1], z + 2.2)))
    z += 2.2; flip = -flip
bars("crane", seg, 0.07, M_CRANE2)
conifers("firs", 380, (-120, 120), (150, 270), M_TREE2, M_TRUNK2, seed=3, h=(12.0, 22.0))
hills("hills", [(-220, 760, 300, 80), (160, 900, 360, 105), (-20, 1150, 420, 95)], M_HILL2)

GROUPS = {"A": ("common", "g0"), "B": ("common", "g1"), "C": ("common", "g1", "cage"), "D": ("common", "g1", "cage", "pile_mid"),
          "D5": ("common", "g5", "cage", "pile_mid", "piles_rest"), "E": ("common", "g5", "cage", "pile_mid", "piles_rest", "cap"),
          "F": ("common", "g5", "cage", "pile_mid", "piles_rest", "cap", "tower")}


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

sky_world(float(os.environ.get("SKYEL", 40.0)), float(os.environ.get("SKYROT", 137.0)), float(os.environ.get("SKY", 0.11)))
sun = [float(v) for v in os.environ.get("SUN", "-58,-46,50").split(",")]
sl = light("sun", "SUN", tuple(sun), (0.0, 0.0, -6.0), float(os.environ.get("SUNE", 3.9)), angle=math.radians(1.2))
sl.data.color = (1.0, 0.95, 0.88)

r = scene.render
r.engine = "CYCLES"
r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGB"; r.image_settings.compression = 15
c = scene.cycles
c.device = "CPU"; c.samples = SAMPLES; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.02
c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"
try: c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
except Exception: pass
c.max_bounces = 5; c.diffuse_bounces = 2; c.glossy_bounces = 3; c.caustics_reflective = False; c.caustics_refractive = False
vs = scene.view_settings
vs.view_transform = "AgX"
for lk in ("AgX - Medium High Contrast", "Medium High Contrast"):
    try: vs.look = lk; break
    except Exception: pass
vs.exposure = float(os.environ.get("EXPOSURE", 0.0))

cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); col.objects.link(cam); scene.camera = cam
cam_d.lens = LENS; cam_d.sensor_width = SENSOR; cam_d.shift_y = SHIFT_Y; cam_d.clip_start = 1.0; cam_d.clip_end = 8000
cam.location = (CAMX, CAMY, CAMZ); cam.rotation_euler = (math.pi / 2, 0.0, 0.0)
if VIEW == "close":                                    # a window of the same view: the whole frame is set so large that the window is 1080 x 1920, and only the window is rendered
    wf, hf, x0, y0 = close_frame()
    r.resolution_x = int(round(wf)); r.resolution_y = int(round(hf)); r.resolution_percentage = 100
    r.use_border = True; r.use_crop_to_border = True
    r.border_min_x, r.border_max_x = x0 / wf, (x0 + CL_W) / wf
    r.border_min_y, r.border_max_y = 1 - (y0 + CL_H) / hf, 1 - y0 / hf
else:
    r.resolution_x = int(RW * SCALE) // 2 * 2; r.resolution_y = int(RH * SCALE) // 2 * 2; r.resolution_percentage = 100
    if os.environ.get("BORDER"):                       # pixels of the full still at scale 1: x0,x1,y0,y1 (y down). The rest comes out black
        bx0, bx1, by0, by1 = [float(v) for v in os.environ["BORDER"].split(",")]
        r.use_border = True; r.use_crop_to_border = False
        r.border_min_x, r.border_max_x = bx0 / RW, bx1 / RW
        r.border_min_y, r.border_max_y = 1 - by1 / RH, 1 - by0 / RH

real = [o for o in col.objects if o.type == "MESH"]
in_group = {}
for g, obs in GROUP.items():
    for o in obs: in_group[id(o)] = g
for st in STAGES:
    for o in real: o.hide_render = in_group.get(id(o)) not in GROUPS[st]
    r.filepath = os.path.join(OUT, ("cl_" if VIEW == "close" else "") + st + ".png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", st, VIEW, flush=True)
