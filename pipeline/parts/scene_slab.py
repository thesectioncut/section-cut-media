"""One-way or two-way slab: 3D scene (Blender as a Python module, Cycles on CPU).

A "why" explainer, A against B, like scene_columns.py. Two concrete floor panels on a building site, one storey
up, each 14 ft square and 7 in thick on four corner columns, with the same pallet of block in the middle. The near
one (A) has beams along two opposite sides only, so it spans one way: No. 5 main bars 6 in apart from beam to beam,
and No. 3 shrinkage and temperature bars 8 in apart across them. The far one (B), straight behind it, has beams on
all four sides, so it spans two ways: No. 4 bars 8 in apart in both directions.

A window 3 ft 4 in by 7 ft is sawn out of each slab in front of the load, so the bottom bars show from above.
A thin strip on top of each beam (a stand-in, only in masks) lets the video light the line of the beams from above.
One panel stands behind the other because the picture is upright: side by side they would each be half as large.
`show` on a shot picks the panels in it: the close shot of each panel leaves the other one out, on the same camera.

Built on scene_cbeam.py: the same site (floor slab, a frame going up, a tower crane, the fence, stacks of
material), daylight, depth of field and weathered concrete. See "Realistic outdoor render" in ../README.md.

Usage:
  python3 scene_slab.py <out_dir> <mode> <shots> [scale] [samples]
    mode   beauty | mask
    shots  comma list of shot names, or "all"
    scale  resolution scale, 1.0 = 1440x2560
beauty writes <shot>.png; mask writes <shot>.mask.png (red, green, blue = first, second, third part).
Also writes shots.json (each shot's parts) and points.json (named 3D points as pixels of each still at scale 1).
"""
import sys, os, json, math, random
import bpy, bmesh
from mathutils import Vector, Matrix, Euler
from bpy_extras.object_utils import world_to_camera_view

OUT = sys.argv[1]
MODE = sys.argv[2]
SHOTS = sys.argv[3]
SCALE = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else (64 if MODE == "beauty" else 8)
os.makedirs(OUT, exist_ok=True)

# ---------- dimensions (metres). x runs toward the camera, y across the picture, z is up. Each panel is given by the x of its front edge ----------
P = 4.267                             # each panel: 14 ft square, outside to outside
GAP = 1.10                            # between the two
XA, XB = 0.0, -(P + GAP)              # front edge of panel A (near) and of panel B (behind it)
Y0, Y1 = -P / 2, P / 2                # both are centred on y = 0
BWD, BD = 0.305, 0.508                # edge beams: 12 in wide, 20 in deep with the slab
SL = 0.178                            # the slab: 7 in (a twentieth of the 11 ft 6 in clear span is 6.9 in)
ZT = 2.90; ZS = ZT - SL               # top of the slab, and its soffit
COL = 0.406                           # columns: 16 in square
CV = 0.019                            # 3/4 in of concrete under the bottom bars (ACI 318-19 Table 20.5.1.3.1, slabs not exposed to weather)
R4 = 0.00635                          # No. 4 bars: 1/2 in across
R3 = 0.00476                          # No. 3 bars: 3/8 in across
R5 = 0.00794                          # No. 5 bars: 5/8 in across
S_MAIN = 0.152                        # A: No. 5 main bars 6 in apart
S_DIST = 0.203                        # A: shrinkage and temperature bars 8 in apart (0.0018 of the section needs a No. 3 about every 8 3/4 in; never more than 18 in)
S_TWO = 0.203                         # B: No. 4 bars 8 in apart, both ways
XW0, XW1 = -1.50, -0.48               # the window sawn in each slab: from here to here behind its front edge
WW = 2.13                             # and this wide, centred on the panel
LOAD_X = -2.25                        # centre of the pallet of block on each panel, behind its front edge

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

# ---------- the site ----------
box("slab", -11, 11, -11, 8.5, -0.3, 0.0, M_SLAB, "common", 0.012)
box("yard", -500, 500, -80, 600, -0.8, -0.07, M_DIRT, "common")
BX, BY, NFL, FH = -60.0, 23.0, 6, 3.3                  # a concrete frame going up at the back, where the cameras of this scene look
fr, rl, st = [], [], []
for k in range(NFL):
    z = k * FH
    fr.append((BX, BX + 22, BY, BY + 14, z + FH - 0.25, z + FH))
    for i in range(5):
        for j in range(3):
            fr.append((BX + 0.3 + i * 5.3, BX + 0.8 + i * 5.3, BY + 0.3 + j * 6.45, BY + 0.8 + j * 6.45, z, z + FH - 0.25))
            if k == NFL - 1:
                for dx, dy in ((0.06, 0.06), (0.44, 0.06), (0.06, 0.44), (0.44, 0.44)):
                    st.append(((BX + 0.3 + i * 5.3 + dx, BY + 0.3 + j * 6.45 + dy, z + FH), (BX + 0.3 + i * 5.3 + dx, BY + 0.3 + j * 6.45 + dy, z + FH + 1.3)))
    for h in (0.55, 1.05):
        rl.append((BX, BX + 22, BY - 0.03, BY + 0.03, z + FH + h - 0.03, z + FH + h + 0.03))
        rl.append((BX + 22 - 0.03, BX + 22 + 0.03, BY, BY + 14, z + FH + h - 0.03, z + FH + h + 0.03))
    for i in range(12):
        rl.append((BX + i * 2.0 - 0.025, BX + i * 2.0 + 0.025, BY - 0.025, BY + 0.025, z + FH, z + FH + 1.05))
fr.append((BX + 9, BX + 13, BY + 5, BY + 9, 0, NFL * FH + 2.5))
boxes("frame", fr, M_FRAME); boxes("frame_rails", rl, M_RAIL); bars("frame_starters", st, 0.02, M_TRUNK)
CX, CY, MH, MW = -66.0, 40.0, 46.0, 0.95                # a tower crane: lattice mast and jib
seg = [((CX + sx * MW, CY + sy * MW, 0), (CX + sx * MW, CY + sy * MW, MH)) for sx in (-1, 1) for sy in (-1, 1)]
z = 0.0; flip = 1
while z < MH - 0.1:
    for (ax, ay, bx_, by_) in ((-1, -1, 1, -1), (1, -1, 1, 1), (1, 1, -1, 1), (-1, 1, -1, -1)):
        p0 = (CX + ax * MW, CY + ay * MW); p1 = (CX + bx_ * MW, CY + by_ * MW)
        a_, b_ = (p0, p1) if flip > 0 else (p1, p0)
        seg.append(((a_[0], a_[1], z), (b_[0], b_[1], z + 2.2))); seg.append(((p0[0], p0[1], z + 2.2), (p1[0], p1[1], z + 2.2)))
    z += 2.2; flip = -flip
JL, CJ, JZ = 40.0, 12.0, MH + 1.2
for y_ in (-0.7, 0.7): seg.append(((CX - JL, CY + y_, JZ), (CX + CJ, CY + y_, JZ)))
seg.append(((CX - JL, CY, JZ + 1.5), (CX + CJ, CY, JZ + 1.5)))
x = CX - JL
while x < CX + CJ - 0.1:
    for y_ in (-0.7, 0.7):
        seg.append(((x, CY + y_, JZ), (x + 1.0, CY, JZ + 1.5))); seg.append(((x + 1.0, CY, JZ + 1.5), (x + 2.0, CY + y_, JZ)))
    seg.append(((x, CY - 0.7, JZ), (x, CY + 0.7, JZ))); x += 2.0
bars("crane", seg, 0.07, M_CRANE)
boxes("crane_parts", [(CX + CJ - 3.5, CX + CJ - 0.5, CY - 0.8, CY + 0.8, JZ - 2.6, JZ - 0.2), (CX - 1.2, CX + 1.2, CY - 1.2, CY + 1.2, MH - 0.2, MH + 1.2)], M_CRANE)
FY = 15.0                                               # the site fence, with a few stacks of material in front of it
bars("fence", [((x, FY, 0), (x, FY, 2.1)) for x in range(-60, 61, 3)] + [((-60, FY, 2.05), (60, FY, 2.05)), ((-60, FY, 0.1), (60, FY, 0.1))], 0.03, M_POST)
box("fence_mesh", -60, 60, FY, FY + 0.004, 0.1, 2.05, M_MESH, "common")
boxes("cmu", [(x, x + 1.2, 11.5, 12.5, 0.14, 1.25) for x in (-7.0, -5.6, -12.5)] + [(-7.0, -5.8, 11.5, 12.5, 1.39, 2.5)], M_CMU)
boxes("pallets", [(x - 0.03, x + 1.23, 11.47, 12.53, 0.0, 0.14) for x in (-7.0, -5.6, -12.5)] + [(-7.03, -5.77, 11.47, 12.53, 1.25, 1.39)], M_PLY)
boxes("ply", [(0.9, 3.34, 11.2, 12.42, 0.0, 0.85), (-16.0, -13.56, 12.0, 13.22, 0.0, 0.5)], M_PLY)
conifers("firs", 420, (-150, 110), (100, 200), M_TREE, M_TRUNK, seed=3, h=(12.0, 22.0))      # a far tree line
hills("hills", [(-180, 460, 280, 75), (120, 560, 340, 100), (420, 400, 250, 60), (-460, 350, 230, 55)], M_HILL)

# the land to the west, where the cameras of this scene look: bare ground to the horizon, a tree line, low hills, a site cabin and stacks
box("yard_far", -6000, 6000, -6000, 6000, -0.9, -0.08, M_DIRT, "common")
conifers("firs_w", 230, (-330, -190), (-260, 300), M_TREE, M_TRUNK, seed=5, h=(12.0, 22.0))
hills("hills_w", [(-700, -160, 330, 85), (-640, 340, 300, 70), (-880, 60, 420, 120), (-560, -560, 300, 80)], M_HILL)
M_CABIN = hazed(paint("cabin", (0.80, 0.80, 0.76), 0.55, grain=0.4), 400)
M_CABIN_B = hazed(paint("cabin_b", (0.10, 0.22, 0.42), 0.5, grain=0.4), 400)
boxes("cabins", [(-21.0, -18.56, -9.0, -2.94, 0.0, 2.59)], M_CABIN); boxes("cabins_b", [(-21.0, -18.56, -16.0, -9.94, 0.0, 2.59), (-21.0, -18.56, -9.0, -2.94, 2.59, 5.18)], M_CABIN_B)
boxes("cmu_w", [(-8.2, -7.0, y, y + 1.0, 0.14, 1.25) for y in (-6.4, -5.2)] + [(-8.2, -7.0, -6.4, -5.4, 1.39, 2.5)], M_CMU)
boxes("pallets_w", [(-8.23, -6.97, y - 0.03, y + 1.03, 0.0, 0.14) for y in (-6.4, -5.2)] + [(-8.23, -6.97, -6.43, -5.37, 1.25, 1.39)], M_PLY)
bars("bundle_w", [((-6.2 + 0.03 * (i % 6), -4.6 + 0.012 * i, 0.06 + 0.022 * (i % 5)), (-0.4 + 0.03 * (i % 6), -4.75 + 0.012 * i, 0.06 + 0.022 * (i % 5))) for i in range(26)], 0.0095, M_REBAR, sides=8)
boxes("dunnage_w", [(x, x + 0.09, -4.85, -4.2, 0.0, 0.05) for x in (-5.6, -3.3, -1.0)], M_PLY)

# ---------- the two panels ----------
M_PANEL = weathered(concrete("panel", base=0.36, rough=0.74, grain=1.0, pores=0.7), 0.86, 0.88)     # beams and slab are one pour
SK = 0.0015

def panel(tag, xo, four):
    """one panel with its front edge at x = xo: corner columns, edge beams (left and right, and front and back if four), the slab around the window, the window's sawn faces, a load, starter bars"""
    G = "p" + tag
    sup, strips = [], []
    k = 0
    for cx in (xo - P + COL / 2, xo - COL / 2):
        for cy in (Y0 + COL / 2, Y1 - COL / 2):
            box(f"col_{tag}_{k}", cx - COL / 2, cx + COL / 2, cy - COL / 2, cy + COL / 2, 0.0, ZT - BD, M_COL, G, 0.006); k += 1
    for nm, ya, yb in (("l", Y0, Y0 + BWD), ("r", Y1 - BWD, Y1)):                       # the two side beams, along x
        sup.append(box(f"beam_{tag}_{nm}", xo - P, xo, ya, yb, ZT - BD, ZT, M_PANEL, G))
        strips.append(box(f"px_sup_{tag}_{nm}", xo - P, xo, ya, yb, ZT + 0.002, ZT + 0.004, BLACK, "proxy"))
    xs0, xs1 = xo - P, xo
    if four:                                                                             # and a beam along the front and the back
        for nm, xa, xb in (("f", xo - BWD, xo), ("b", xo - P, xo - P + BWD)):
            sup.append(box(f"beam_{tag}_{nm}", xa, xb, Y0 + BWD, Y1 - BWD, ZT - BD, ZT, M_PANEL, G))
            strips.append(box(f"px_sup_{tag}_{nm}", xa, xb, Y0 + BWD, Y1 - BWD, ZT + 0.002, ZT + 0.004, BLACK, "proxy"))
        xs0, xs1 = xo - P + BWD, xo - BWD
    ya, yb = Y0 + BWD, Y1 - BWD                                                          # the slab, between the beams
    wa, wb = -WW / 2, WW / 2
    w0, w1 = xo + XW0, xo + XW1
    for nm, (xa, xb, yy0, yy1) in (("back", (xs0, w0, ya, yb)), ("front", (w1, xs1, ya, yb)), ("left", (w0, w1, ya, wa)), ("right", (w0, w1, wb, yb))):
        box(f"slab_{tag}_{nm}", xa, xb, yy0, yy1, ZS, ZT, M_PANEL, G)
    box(f"saw_{tag}_b", w0 - 0.0002, w0 + SK, wa, wb, ZS + 0.0005, ZT - 0.0005, M_CUT, G)               # the four sawn faces of the window
    box(f"saw_{tag}_f", w1 - SK, w1 + 0.0002, wa, wb, ZS + 0.0005, ZT - 0.0005, M_CUT, G)
    box(f"saw_{tag}_l", w0, w1, wa - 0.0002, wa + SK, ZS + 0.0005, ZT - 0.0005, M_CUT, G)
    box(f"saw_{tag}_r", w0, w1, wb - SK, wb + 0.0002, ZS + 0.0005, ZT - 0.0005, M_CUT, G)
    lx = xo + LOAD_X
    box(f"pallet_{tag}", lx - 0.63, lx + 0.63, -0.53, 0.53, ZT, ZT + 0.14, M_PLY, G, 0.004)             # the same load on each: a pallet of concrete block
    blocks = []
    for lay in range(5):
        for i in range(3):
            for j in range(5):
                bx0 = lx - 0.60 + i * 0.40; by0 = -0.50 + j * 0.20
                blocks.append((bx0 + 0.004, bx0 + 0.396, by0 + 0.003, by0 + 0.197, ZT + 0.14 + lay * 0.194, ZT + 0.14 + lay * 0.194 + 0.190))
    boxes(f"block_{tag}", blocks, M_CMU, G)
    for cx in (xo - P + COL / 2, xo - COL / 2):                                          # starter bars for the next lift, with safety caps
        for cy in (Y0 + COL / 2, Y1 - COL / 2):
            st, caps = [], []
            for sx in (-1, 1):
                for sy in (-1, 1):
                    x, y = cx + sx * 0.13, cy + sy * 0.13
                    st.append(((x, y, ZT - 0.05), (x, y, ZT + 0.85))); caps.append((x - 0.026, x + 0.026, y - 0.026, y + 0.026, ZT + 0.83, ZT + 0.885))
            bars(f"starter_{tag}_{cx:.1f}_{cy:.1f}", st, 0.008, M_REBAR, G, sides=10); boxes(f"cap_{tag}_{cx:.1f}_{cy:.1f}", caps, M_CAP, G)
    return sup + strips, (ya, yb, xs0, xs1)

SUP_A, (SY0, SY1, AX0, AX1) = panel("a", XA, False)
SUP_B, (_, _, BX0, BX1) = panel("b", XB, True)

# ---------- the bars. A: main bars along y, beam to beam, with thin bars across on top of them. B: the same bar both ways ----------
Z1 = ZS + CV + R4                                                          # the bottom layer, on its centre line
def bar_set(name, group, axis, r, spacing, lo, hi, a, b, z):
    """bars `spacing` apart between lo and hi, each running from a to b along the other axis"""
    out = []; n = int((hi - lo - 0.10) / spacing); off = (hi - lo - n * spacing) / 2
    for i in range(n + 1):
        t = lo + off + i * spacing
        p0, p1 = ((t, a, z), (t, b, z)) if axis == "y" else ((a, t, z), (b, t, z))
        out.append(tube(f"{name}_{i}", p0, p1, r, M_REBAR, group, 16))
    return out
MAIN_A = bar_set("a_main", "pa", "y", R5, S_MAIN, AX0, AX1, Y0 + 0.05, Y1 - 0.05, ZS + CV + R5)       # into the beams at both ends
DIST_A = bar_set("a_dist", "pa", "x", R3, S_DIST, SY0, SY1, AX0 + 0.04, AX1 - 0.04, ZS + CV + 2 * R5 + R3)
BY_B = bar_set("b_y", "pb", "y", R4, S_TWO, BX0, BX1, Y0 + 0.05, Y1 - 0.05, Z1)
BX_B = bar_set("b_x", "pb", "x", R4, S_TWO, SY0, SY1, XB - P + 0.05, XB - 0.05, Z1 + 2 * R4)

PARTS = {"sup_a": SUP_A, "sup_b": SUP_B, "main_a": MAIN_A, "dist_a": DIST_A, "by_b": BY_B, "bx_b": BX_B}
def panel_pts(tag, xo):
    xc = xo - P / 2
    return {f"{tag}_c": (xc, 0.0, ZT), f"{tag}_l": (xc, Y0 + BWD / 2, ZT), f"{tag}_r": (xc, Y1 - BWD / 2, ZT), f"{tag}_f": (xo - BWD / 2, 0.0, ZT), f"{tag}_b": (xo - P + BWD / 2, 0.0, ZT),
            f"{tag}_load": (xo + LOAD_X, 0.0, ZT + 1.11), f"{tag}_w": (xo + (XW0 + XW1) / 2, 0.0, ZS + CV),
            f"{tag}_fl": (xo, Y0, ZT), f"{tag}_fr": (xo, Y1, ZT), f"{tag}_bl": (xo - P, Y0, ZT), f"{tag}_br": (xo - P, Y1, ZT),
            f"{tag}_fc": (xo, 0.0, ZT - BD / 2), f"{tag}_lf": (xo - 0.9, Y0 + BWD / 2, ZT), f"{tag}_rf": (xo - 0.9, Y1 - BWD / 2, ZT), f"{tag}_rc": (xo - P / 2, Y1, ZT - BD / 2)}
POINTS = {**panel_pts("a", XA), **panel_pts("b", XB)}

# ---------- shots ----------
SOLID = ("common", "pa", "pb")
CAM = (7.3, -3.3, 7.9)                                                     # the same camera on each panel, measured from its front edge
def close(xo): return dict(pos=(xo + CAM[0], CAM[1], CAM[2]), look=(xo - 1.95, 0.05, 3.2), lens=24)
def window(xo): return dict(pos=(xo + CAM[0], CAM[1], CAM[2]), look=(xo + (XW0 + XW1) / 2, 0.0, ZS), lens=66)     # from the same place, a long lens on the window
SHOT = {
    "hero": dict(pos=(11.0, -5.8, 10.0), look=(-4.8, 0.85, 2.75), lens=28, fstop=4.0, parts=["sup_a", "sup_b"]),
    "a":    dict(**close(XA), fstop=5.6, parts=["sup_a"], show=("common", "pa")),
    "a_w":  dict(**window(XA), fstop=8.0, parts=["main_a", "dist_a"], show=("common", "pa")),
    "b":    dict(**close(XB), fstop=5.6, parts=["sup_b"], show=("common", "pb")),
    "b_w":  dict(**window(XB), fstop=8.0, parts=["by_b", "bx_b"], show=("common", "pb")),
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
cam_d.sensor_fit = "VERTICAL"; cam_d.sensor_height = 36; cam_d.clip_start = 0.05; cam_d.clip_end = 4000   # far enough to see the tree line and the hills: the camera is a storey up and looks to the horizon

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
        else: o.hide_render = g not in s.get("show", SOLID)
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
