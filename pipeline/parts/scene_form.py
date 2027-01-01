"""Parts of a wall form: 3D scene (Blender as a Python module, Cycles on CPU).

A job-built wood form for a concrete wall 10 in thick and 8 ft tall, on the floor slab of the building site of
scene_ccol.py. Each side: 3/4 in plywood sheathing in 4 x 8 ft sheets, 2x4 studs 12 in apart standing on a 2x4 plate
nailed to the slab, pairs of 2x4 wales 24 in apart, pairs of 2x4 strongbacks behind the wales every 8 ft, and a 2x4
brace from each strongback down to a cleat on the slab. Snap ties (a steel rod with a plastic cone against each sheet
and a wedge on each pair of wales) cross the wall at every wale, 24 in apart.

The near side of the form and the concrete are cut off on one plane (y = 0). The far side runs one sheet further
toward the camera, so the face of its sheathing shows, with two columns of ties standing free in front of it. The
concrete is placed to a little under half the height and sawn off at the cut; above it the ties cross the open form
and a mat of bars stands in the middle. Beyond the form the wall goes on, already stripped, with a seam at every sheet
and a hole at every tie.

The sun comes from the near end (SUN 4.5,-8.0,6.5), so it rakes along the studs and wales and reaches into the open form.

Built on scene_ccol.py: the same site, daylight, depth of field and weathered concrete. See "Realistic outdoor
render" in ../README.md.

Usage:
  python3 scene_form.py <out_dir> <mode> <shots> [scale] [samples]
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


# ---------- dimensions (metres). The wall runs along y, away from the camera; the cut is at y = 0; the camera is on the +x, -y side; z is up from the slab ----------
T = 0.254                             # the wall: 10 in thick
H = 2.438                             # the form: 8 ft tall, one sheet of plywood standing up
SHEET = 1.219                         # a sheet is 4 ft wide
LF = 6 * SHEET                        # the near side of the form: six sheets
PLY = 0.019                           # 3/4 in plywood
T2 = 0.038                            # 1 1/2 in: the real thickness of "2 by" lumber
W4 = 0.089                            # 3 1/2 in: the real width of a 2x4
GAP = 0.016                           # the gap in a pair of wales or strongbacks
WALE_Z = [0.203, 0.813, 1.422, 2.032] # wales (and ties) 8, 32, 56 and 80 in above the slab
Z_BR = 1.85                           # where a brace meets its strongback
ZC = 1.07                             # the concrete placed so far
R_TIE = 0.0032                        # a snap tie's rod: 1/4 in
RB5 = 0.0079                          # No. 5 bars
SK = 0.0015
FW, FT, COL, CV, RT, RB, AB, AT, LAP = 1.22, 0.406, 0.457, 0.038, 0.00476, 0.0127, 0.16, 0.18, 0.76    # (sizes the shared site code expects)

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
box("slab", -11, 11, -11, 13.5, -0.3, 0.0, M_SLAB, "common", 0.012)
box("yard", -500, 500, -80, 600, -0.8, -0.07, M_DIRT, "common")
BX, BY, NFL, FH = -36.0, 32.0, 6, 3.3                  # a concrete frame going up at the back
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
CX, CY, MH, MW = -3.5, 48.0, 46.0, 0.95                 # a tower crane: lattice mast and jib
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

# ---------- wood, plywood and galvanized steel ----------
def axes(d):
    d = Vector(d).normalized()
    e2 = d.cross(Vector((0, 0, 1)))
    if e2.length < 0.1: e2 = d.cross(Vector((1, 0, 0)))
    e2.normalize()
    return d, e2, d.cross(e2)

def wood(name, d, light=(0.70, 0.47, 0.235), dark=(0.43, 0.25, 0.105), rough=0.62, wide=1.0):
    """sawn softwood; d is the direction of the grain. Every object gets its own tone and stretch of grain. wide < 1 gives the broad figure of a plywood face."""
    b = NB(name, rough)
    d, e2, e3 = axes(d)
    rnd = b.n.new("ShaderNodeObjectInfo").outputs["Random"]
    sh = b.n.new("ShaderNodeVectorMath"); sh.operation = "ADD"
    b.l.new(b.P, sh.inputs[0]); b.l.new(b.xyz(b.math("MULTIPLY", rnd, 7.0), b.math("MULTIPLY", rnd, 13.0), b.math("MULTIPLY", rnd, 5.0)), sh.inputs[1])
    Q = sh.outputs[0]
    u, v, w = b.dot(d, Q), b.dot(e2, Q), b.dot(e3, Q)
    streak = b.noise(b.xyz(b.math("MULTIPLY", u, 0.55), b.math("MULTIPLY", v, 17.0 * wide), b.math("MULTIPLY", w, 17.0 * wide)), 3.0, 4.0, 0.6)
    fine = b.noise(b.xyz(b.math("MULTIPLY", u, 3.0), b.math("MULTIPLY", v, 150.0), b.math("MULTIPLY", w, 150.0)), 3.0, 2.0, 0.5)
    f = b.math("ADD", b.math("ADD", b.mrange(streak, 0.36, 0.72, 0.0, 0.62), b.mrange(fine, 0.30, 0.72, 0.0, 0.26)),
               b.mrange(rnd, 0.0, 1.0, -0.14, 0.20))
    b.color(b.lerp3(f, light, dark))
    b.bump(b.math("ADD", b.math("MULTIPLY", fine, 0.5), b.math("MULTIPLY", streak, 0.3)), 0.22, 0.0015)
    return b.m

def endgrain_y(name, cx, cz, light, dark, ring=0.0046):
    """the sawn end of a board that runs along y: arcs of growth rings around a centre (cx, cz) that lies outside the board"""
    b = NB(name, 0.72)
    x, z = b.dot((1, 0, 0)), b.dot((0, 0, 1))
    dx, dz = b.math("SUBTRACT", x, cx), b.math("SUBTRACT", z, cz)
    r = b.math("SQRT", b.math("ADD", b.math("MULTIPLY", dx, dx), b.math("MULTIPLY", dz, dz)))
    wob = b.mrange(b.noise(b.P, 22.0, 2.0), 0.3, 0.7, -0.005, 0.005)
    s = b.math("SINE", b.math("MULTIPLY", b.math("ADD", r, wob), 2 * math.pi / ring))
    f = b.math("ADD", b.mrange(s, 0.25, 1.0, 0.04, 0.78), b.mrange(b.noise(b.P, 500.0, 2.0), 0.3, 0.7, -0.07, 0.07))
    b.color(b.lerp3(f, light, dark))
    b.bump(s, 0.12, 0.0006)
    return b.m

def ply_edge(name, n=7.0, t=0.019):
    """the edge of a plywood sheet: its plies show as stripes across the thickness (x)"""
    b = NB(name, 0.7)
    s = b.math("SINE", b.math("MULTIPLY", b.math("ABSOLUTE", b.dot((1, 0, 0))), 2 * math.pi * n / 2 / t))
    f = b.math("ADD", b.mrange(s, -0.3, 0.3, 0.0, 0.75), b.mrange(b.noise(b.P, 300.0, 2.0), 0.3, 0.7, -0.08, 0.08))
    b.color(b.lerp3(f, (0.74, 0.55, 0.31), (0.36, 0.22, 0.10)))
    return b.m

def metal(name, rgb=(0.62, 0.63, 0.65), rough=0.35):
    b = NB(name, rough)
    b.bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    b.bsdf.inputs["Metallic"].default_value = 1.0
    b.bump(b.noise(b.P, 40.0, 2.0), 0.08, 0.0005)
    return b.m

WD_L, WD_D = (0.72, 0.50, 0.26), (0.45, 0.27, 0.115)                       # framing lumber
PL_L, PL_D = (0.70, 0.52, 0.29), (0.47, 0.31, 0.15)                        # a plywood face
M_WOOD_Y = wood("wood_y", (0, 1, 0), WD_L, WD_D)                           # wales and plates run along the wall
M_WOOD_Z = wood("wood_z", (0, 0, 1), WD_L, WD_D)                           # studs and strongbacks stand up
M_FACE = wood("ply_face", (0, 0, 1), PL_L, PL_D, rough=0.50, wide=0.35)    # form plywood, its face grain up the 8 ft length
mul_color(M_FACE, pos_noise(M_FACE, 1.3, 0.50, 0.74, stretch=(1, 1, 0.5)), (0.74, 0.76, 0.80, 1))   # used before: grey patches of old cement
mul_color(M_FACE, pos_noise(M_FACE, 6.0, 0.55, 0.80, stretch=(1, 1, 0.25)), 0.86)         # and streaks of form oil
M_EDGE = ply_edge("ply_edge")
M_GALV = metal("galv", (0.66, 0.68, 0.70), 0.42)                           # snap tie wedges
M_CONE = paint("cone", (0.055, 0.055, 0.06), 0.45)                         # the plastic cones of a snap tie
M_ROD = metal("rod", (0.33, 0.34, 0.36), 0.38)                             # the tie itself: bright steel wire, a little dull
M_WET = concrete("wet", base=0.21, rough=0.34, grain=0.5)                  # concrete just placed: darker and shiny
M_WALL = weathered(concrete("wall", base=0.33, rough=0.78, grain=1.0, pores=1.0))         # the stretch of wall that is already stripped
mul_color(M_WALL, grid_lines(M_WALL, 1.219, 0.006, "y", 0.0), 0.62)        # a seam at every sheet of the form

# ---------- the wall form ----------
hT = T / 2
XP = hT + PLY                          # outer face of the sheathing
XS = XP + W4                           # outer face of the studs
XW = XS + W4                           # outer face of the wales
XB = XW + W4                           # outer face of the strongbacks
Y0 = {1: 0.0, -1: -SHEET}              # where each side begins: the far side runs one sheet on toward the camera
SB_Y = {1: [0.61, 3.05, 5.49], -1: [-0.61, 1.83, 4.27, 6.71]}             # strongbacks, 8 ft apart
sheathing, studs, wales, strongbacks, braces, plates, cleats = {1: [], -1: []}, {1: [], -1: []}, {1: [], -1: []}, {1: [], -1: []}, {1: [], -1: []}, {1: [], -1: []}, {1: [], -1: []}
_eg = [0]
def end_y(x0, x1, z0, z1, y, toward):
    """the sawn end of a board along the wall, at y, facing the camera (toward = -1) or away"""
    _eg[0] += 1; k = _eg[0]
    cx = (x0 + x1) / 2 + (0.09 if k % 2 else -0.11); cz = (z0 + z1) / 2 + (0.05 if k % 3 else -0.07)
    return box(f"eg_{k}", min(x0, x1) + 0.001, max(x0, x1) - 0.001, y, y + toward * 0.0012, z0 + 0.001, z1 - 0.001, endgrain_y(f"egm_{k}", cx, cz, WD_L, WD_D), "common")

def board_y(name, x0, x1, z0, z1, ya, yb, cuts, lst):
    """a run of boards along the wall from ya to yb, butted at the places in cuts; the end at ya is sawn"""
    ys = [ya] + [c for c in cuts if ya + 0.3 < c < yb - 0.3] + [yb]
    for i in range(len(ys) - 1):
        lst.append(box(f"{name}_{i}", x0, x1, ys[i] + (0.0015 if i else 0.0), ys[i + 1] - 0.0015, z0, z1, M_WOOD_Y, "common", 0.0012))
    lst.append(end_y(x0, x1, z0, z1, ya, -1))

def brace_prof(x0, zt, ang, d=W4):
    """a board in the (x, z) plane: plumb cut against the strongback at x0 with its top corner at zt, level cut on the slab"""
    c, t_ = math.cos(ang), math.tan(ang)
    zl = zt - d / c
    return [(x0, zl), (x0 + zl / t_, 0.0), (x0 + zt / t_, 0.0), (x0, zt)]

A_BR = math.radians(45)
M_BRACE = {1: wood("wood_br_p", (math.cos(A_BR), 0, -math.sin(A_BR)), WD_L, WD_D), -1: wood("wood_br_n", (-math.cos(A_BR), 0, -math.sin(A_BR)), WD_L, WD_D)}
for sg in (1, -1):
    ya, yb = Y0[sg], LF
    X = lambda v: sg * v
    # sheathing: 3/4 in plywood, 4 x 8 ft sheets standing up
    n_sh = int(round((yb - ya) / SHEET))
    for i in range(n_sh):
        sheathing[sg].append(box(f"ply_{sg}_{i}", X(hT), X(XP), ya + i * SHEET + 0.0008, ya + (i + 1) * SHEET - 0.0008, 0.0, H, M_FACE, "common", 0.0008))
    box(f"ply_edge_e_{sg}", X(hT) , X(XP), ya - 0.0012, ya, 0.001, H - 0.001, M_EDGE, "common")
    box(f"ply_edge_t_{sg}", X(hT) + sg * 0.0005, X(XP) - sg * 0.0005, ya, yb, H, H + 0.0012, M_EDGE, "common")
    # the plate the studs stand on (and one on top): 2x4s lying flat
    board_y(f"plate_{sg}", X(XP), X(XS), 0.0, T2, ya, yb, [ya + 4.27], plates[sg])
    tp = []; board_y(f"top_{sg}", X(XP), X(XS), H - T2, H, ya, yb, [ya + 3.05], tp)
    # studs: 2x4s on edge, 12 in apart
    k = -6
    while 0.152 + 0.3048 * k < yb - 0.03:
        yc = 0.152 + 0.3048 * k; k += 1
        if yc < ya + 0.03: continue
        studs[sg].append(box(f"stud_{sg}_{k}", X(XP), X(XS), yc - T2 / 2, yc + T2 / 2, T2, H - T2, M_WOOD_Z, "common", 0.0012))
    # wales: pairs of 2x4s on edge, 24 in apart, with a gap between each pair for the ties
    for r_, zr in enumerate(WALE_Z):
        for j, (za, zb_) in enumerate(((zr + GAP / 2, zr + GAP / 2 + T2), (zr - GAP / 2 - T2, zr - GAP / 2))):
            board_y(f"wale_{sg}_{r_}_{j}", X(XS), X(XW), za, zb_, ya, yb, [ya + 2.44 + 0.61 * ((r_ + j) % 3), ya + 5.49 + 0.61 * (r_ % 2)], wales[sg])
    # strongbacks: pairs of 2x4s standing behind the wales, and a brace from each down to a cleat fixed to the slab
    for i, ys in enumerate(SB_Y[sg]):
        for j, (y_a, y_b) in enumerate(((ys - GAP / 2 - T2, ys - GAP / 2), (ys + GAP / 2, ys + GAP / 2 + T2))):
            strongbacks[sg].append(box(f"sb_{sg}_{i}_{j}", X(XW), X(XB), y_a, y_b, 0.03, H + 0.10, M_WOOD_Z, "common", 0.0012))
        prof = [(X(px), pz) for (px, pz) in brace_prof(XW + 0.012, Z_BR, A_BR)]
        braces[sg].append(prism_y(f"brace_{sg}_{i}", prof, ys + GAP / 2 + T2 + 0.001, ys + GAP / 2 + 2 * T2 + 0.001, M_BRACE[sg], "common", 0.0012))
        toe = XW + 0.012 + Z_BR / math.tan(A_BR)
        cleats[sg].append(box(f"cleat_{sg}_{i}", X(toe + 0.002), X(toe + 0.002 + W4), ys - 0.22, ys + 0.38, 0.0, T2, M_WOOD_Y, "common", 0.0012))

# ---------- snap ties: a steel rod through both sides at every wale, with a plastic cone against each sheet and a wedge on each pair of wales ----------
TIE_Y = [0.3048 * (2 * k + 1) for k in range(-2, 12)]                    # 24 in apart; the first two columns stand free in front of the cut
XE = XW + 0.030                                                          # a tie's end, past the wales
def cone_mesh(name, items, mat, group="common"):
    bm = bmesh.new()
    for (xa, xb_, y, z, ra, rb) in items:
        M = Matrix.Translation(((xa + xb_) / 2, y, z)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
        bmesh.ops.create_cone(bm, cap_ends=True, segments=18, radius1=ra if xb_ > xa else rb, radius2=rb if xb_ > xa else ra, depth=abs(xb_ - xa), matrix=M)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = len(p.vertices) == 4
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); me.materials.append(mat)
    return reg(ob, group)

def tie_set(name, places):
    rods, cones, wedges, heads = [], [], [], []
    for (y, z) in places:
        if True:
            rods.append(((-XE, y, z), (XE, y, z)))
            for sg in (1, -1):
                cones.append((sg * hT, sg * (hT - 0.025), y, z, 0.013, 0.0055))
                heads.append((sg * XE, sg * (XE + 0.004), y, z, 0.0075, 0.0075))
                if y > Y0[sg]:                                           # a wedge only where that side of the form is up
                    wedges.append((sg * XW, sg * (XW + 0.005), y - 0.024, y + 0.024, z - 0.062, z + 0.062))
                    wedges.append((sg * (XW + 0.005), sg * (XW + 0.013), y - 0.010, y + 0.010, z - 0.045, z + 0.075))
    wedges = [(min(a, b), max(a, b), c, d, e, f) for (a, b, c, d, e, f) in wedges]
    return [bars(name + "_rods", rods, R_TIE, M_ROD, "common", sides=10), cone_mesh(name + "_cones", cones, M_CONE), cone_mesh(name + "_heads", heads, M_ROD), boxes(name + "_wedges", wedges, M_GALV)]

ALL_T = [(y, z) for y in TIE_Y for z in WALE_Z]
SHOWN = [(y, z) for y in TIE_Y[:3] for z in WALE_Z[2:]]                  # the ones the video points at: the upper two rows of the two free columns and of the first column across the form
ties_show = tie_set("tie_a", SHOWN)
ties_rest = tie_set("tie_b", [t for t in ALL_T if t not in SHOWN])
# nail heads on the face of the far side's first sheet, along each stud behind it
boxes("nails", [(-hT, -hT + 0.0006, yc - 0.003, yc + 0.003, z - 0.003, z + 0.003) for yc in [0.152 + 0.3048 * k for k in range(-4, 0)] for z in [0.12 + 0.2438 * i for i in range(10)]], M_ROD)

# ---------- the concrete so far, sawn off at the cut, and the steel standing in the form ----------
box("pour", -hT + 0.0005, hT - 0.0005, 0.0, LF, 0.0, ZC, M_WET, "common")
box("pour_cut", -hT + 0.0005, hT - 0.0005, -SK, 0.0, 0.0005, ZC - 0.0005, M_CUT, "common")
VB_Y = [0.10 + 0.3048 * k for k in range(-1, 24)]                        # No. 5 bars 12 in apart, in the middle of a 10 in wall
for i, y in enumerate(VB_Y):
    tube(f"vbar_{i}", (0.0, y, 0.0), (0.0, y, H + 0.42), RB5, M_REBAR, "common", 14)
boxes("caps", [(-0.028, 0.028, y - 0.028, y + 0.028, H + 0.40, H + 0.455) for y in VB_Y], M_CAP).modifiers.new("bevel", "BEVEL").width = 0.006
HB_Z = [0.15 + 0.3048 * k for k in range(8)]
for i, z in enumerate(HB_Z):
    tube(f"hbar_{i}", (2 * RB5 + 0.0005, -0.42, z), (2 * RB5 + 0.0005, LF - 0.05, z), RB5, M_REBAR, "common", 14)
bm = bmesh.new()                                                         # tie wire at the crossings near the cut
for y in VB_Y[:5]:
    for z in HB_Z:
        ring(bm, (RB5, y, z), (0.3, 1.0, 0.6), RB5 * 1.75, 0.0010, 14, 5)
me = bpy.data.meshes.new("tie_wire"); bm.to_mesh(me); bm.free()
wire = bpy.data.objects.new("tie_wire", me); col.objects.link(wire); me.materials.append(M_WIRE); reg(wire, "common")

# ---------- the stretch of wall cast before this one, its form already off: a seam at every sheet and a hole at every tie ----------
box("wall_done", -hT, hT, LF + 0.02, 12.6, 0.0, H, M_WALL, "common", 0.004)
boxes("tie_holes", [(hT - 0.004, hT + 0.0008, y - 0.013, y + 0.013, z - 0.013, z + 0.013) for y in [LF + 0.3048 * (2 * k + 1) for k in range(8)] for z in WALE_Z], M_HOLE)
# a few things lying about: two sheets of plywood against the finished wall, a short stack of 2x4s
box("spare_ply", hT + 0.30, hT + 0.32, 8.2, 8.2 + SHEET, 0.0, H, M_FACE, "common").rotation_euler = (0.0, math.radians(-7), 0.0)
boxes("lumber", [(2.9 + 0.095 * i, 2.9 + 0.095 * i + W4, 6.2 + 0.03 * (i % 3), 9.8 + 0.05 * (i % 2), 0.05 + T2 * j * 1.02, 0.05 + T2 * j * 1.02 + T2) for i in range(6) for j in range(3)], M_WOOD_Y)
boxes("lumber_dunnage", [(2.85, 3.5, y, y + W4, 0.0, 0.05) for y in (6.6, 8.0, 9.3)], M_WOOD_Y)

PARTS = {
    "sheathing": sheathing[-1][:1], "ties": ties_show,
    "studs": studs[1], "wales": wales[1], "strongbacks": strongbacks[1],
    "braces": braces[1], "plate": plates[1],
}
POINTS = {
    "cut_top": (0.0, 0.0, H), "cut_foot": (0.0, 0.0, 0.0), "pour_top": (0.0, 0.0, ZC), "far_edge": (-hT, -SHEET, H / 2),
    "brace_toe": (XW + 0.012 + Z_BR, SB_Y[1][0], 0.0), "form_end": (XB, LF, H / 2),
}

# ---------- shots ----------
SOLID = ("common",)
SHOT = {
    "hero":  dict(pos=(4.33, -6.16, 1.70), look=(0.15, 0.45, 1.98), lens=28, fstop=2.8, parts=["sheathing"]),      # framed low in its still (the form's top 42% of the way down), so the recap card clears it; the spec zooms in for the hook
    "tie":   dict(pos=(0.62, -3.3, 1.92), look=(0.0, -0.5, 1.83), lens=34, fstop=5.6, parts=["ties"]),
    "side":  dict(pos=(6.49, -2.78, 1.55), look=(0.35, 1.75, 1.28), lens=30, fstop=4.0, parts=["studs", "wales", "strongbacks"]),
    "brace": dict(pos=(5.4, -3.3, 1.10), look=(1.0, 0.75, 1.12), lens=28, fstop=4.0, parts=["braces"]),
    "foot":  dict(pos=(1.75, -1.35, 0.55), look=(0.22, 0.8, 0.14), lens=30, fstop=5.6, parts=["plate"]),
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
    sun = [float(v) for v in os.environ.get("SUN", "4.5,-8.0,6.5").split(",")]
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
