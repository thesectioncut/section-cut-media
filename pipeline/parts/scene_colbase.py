"""Parts of a steel column base: 3D scene (Blender as a Python module, Cycles on CPU).

One column of a steel frame (a W8x31, in red-oxide primer) on its base: a 14 in square base plate, 1 in thick,
welded to the foot of the column and held by four 3/4 in anchor rods to a 24 in square concrete pier. Each rod
has a nut on the end cast into the pier, a leveling nut and washer under the plate, and a plate washer and nut
on top; a bed of grout fills the space between the plate and the pier.

It stands outdoors on the building site of scene_columns.py and scene_cbeam.py, with the rest of the steel frame
(plain boxes) and the concrete frame behind it. A notch is cut out of the near right corner of the pier and of the
grout, down to a ledge, on two planes: one of them passes just behind the near right rod, so that rod shows for its
whole length, with the nut on its lower end and the leveling nut under the plate. The pier's own bars are left out
so the rod can be seen.

Usage:
  python3 scene_colbase.py <out_dir> <mode> <shots> [scale] [samples]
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

# ---------- dimensions (metres). x runs left to right, y away from the camera, z is up ----------
IN = 0.0254
PW = 0.61                             # the pier: 24 in square
PED = 0.62                            # its top, above the slab
GROUT = 0.045                         # the bed of grout: 1 3/4 in
BP_T, BP_W = 1.0 * IN, 14 * IN        # base plate: 1 in thick, 14 in square
Z_G = PED + GROUT                     # underside of the base plate
Z_C0 = Z_G + BP_T                     # its top, and the foot of the column
Z_CT = 5.2                            # the column's top: one of the columns of the frame
CD, CF, CTF, CTW, CRF = 8.0 * IN, 8.0 * IN, 0.435 * IN, 0.285 * IN, 0.40 * IN   # the column, a W8x31: depth, flange width, flange and web thickness, fillet
ROD_R = 0.375 * IN                    # anchor rods: 3/4 in across
RXY = 5.5 * IN                        # four of them, 11 in apart each way
EMBED = 12 * IN                       # cast 12 in into the pier, to the nut on the lower end
HEX_R, NUT_H = 0.625 * IN / math.cos(math.radians(30)), 47 / 64 * IN            # heavy hex nut for a 3/4 in rod: 1 1/4 in across the flats
WASH, WASH_T = 2.0 * IN, 0.25 * IN    # plate washer: 2 in square, 1/4 in thick, over the oversized hole in the base plate
ROD_TOP = Z_C0 + WASH_T + NUT_H + 0.5 * IN
WELD = 0.3125 * IN                    # fillet welds, column to base plate: 5/16 in
XC = -0.045                           # the notch: everything nearer than y = YC is cut away from x = XC to the right
YC = -RXY + 0.004                     # this plane passes just behind the near right rod
ZL = 0.17                             # and down to this ledge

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

# ---------- steel: materials ----------
def axes(d):
    d = Vector(d).normalized()
    e2 = d.cross(Vector((0, 1, 0)))
    if e2.length < 0.1: e2 = d.cross(Vector((0, 0, 1)))
    e2.normalize()
    return d, e2, d.cross(e2)

def primer(name, rgb=(0.31, 0.072, 0.043)):
    """red-oxide shop primer on rolled steel: a flat, slightly uneven coat over a faintly rough surface"""
    b = NB(name, 0.60)
    cloud = b.mrange(b.noise(b.P, 3.5, 3.0), 0.3, 0.7, 0.90, 1.08)
    fine = b.mrange(b.noise(b.P, 80.0, 2.0), 0.3, 0.7, 0.96, 1.04)
    f = b.math("MULTIPLY", cloud, fine)
    rgbn = b.n.new("ShaderNodeCombineColor")
    for i in range(3): b.l.new(b.math("MULTIPLY", f, rgb[i]), rgbn.inputs[i])
    b.color(rgbn.outputs[0])
    b.bump(b.math("ADD", b.math("MULTIPLY", b.noise(b.P, 420.0, 2.0), 0.6), b.math("MULTIPLY", b.noise(b.P, 28.0, 2.0), 0.4)), 0.20, 0.0008)
    return b.m

def sawn(name, d):
    """a sawn end: bare steel with fine saw marks along d"""
    b = NB(name, 0.38)
    b.bsdf.inputs["Base Color"].default_value = (0.60, 0.61, 0.63, 1)
    b.bsdf.inputs["Metallic"].default_value = 1.0
    d, e2, e3 = axes(d)
    marks = b.noise(b.xyz(b.math("MULTIPLY", b.dot(d), 4.0), b.math("MULTIPLY", b.dot(e2), 700.0), b.math("MULTIPLY", b.dot(e3), 700.0)), 3.0, 2.0)
    b.l.new(b.mrange(marks, 0.3, 0.7, 0.30, 0.50), sock(b.bsdf, "Roughness"))
    b.bump(marks, 0.25, 0.0004)
    return b.m

def weld_mat(name, d):
    """a weld bead: dark bare steel with close ripples across its length d"""
    b = NB(name, 0.42)
    b.bsdf.inputs["Base Color"].default_value = (0.20, 0.20, 0.215, 1)
    b.bsdf.inputs["Metallic"].default_value = 1.0
    u = b.math("ADD", b.math("MULTIPLY", b.dot(d), 260.0), b.math("MULTIPLY", b.noise(b.P, 40.0, 1.0), 2.0))
    rip = b.math("ABSOLUTE", b.math("SUBTRACT", b.math("FRACT", u), 0.5))
    b.bump(b.math("ADD", rip, b.math("MULTIPLY", b.noise(b.P, 500.0, 1.0), 0.15)), 0.75, 0.0012)
    return b.m

def galv(name, thread=0.0):
    """hot-dip galvanized steel: a matt grey with a faint mottle. thread: the pitch of a cut thread along the piece's own z."""
    b = NB(name, 0.46)
    b.bsdf.inputs["Metallic"].default_value = 1.0
    sp = b.mrange(b.noise(b.P, 150.0, 2.0), 0.3, 0.7, 0.0, 1.0)
    b.color(b.lerp3(sp, (0.47, 0.48, 0.50), (0.66, 0.67, 0.69)))
    if thread:
        rib = b.math("SINE", b.math("MULTIPLY", b.dot((0, 0, 1)), 2 * math.pi / thread))
        b.bump(rib, 1.0, 0.0011)
    else:
        b.bump(b.noise(b.P, 600.0, 2.0), 0.15, 0.0004)
    return b.m

M_PIER = weathered(concrete("pier", base=0.31, rough=0.78, grain=1.0, pores=1.0))
M_GROUT = concrete("grout", base=0.47, rough=0.86, grain=0.5)                # non-shrink grout: paler and finer than the concrete
M_GROUT_CUT = concrete("grout_cut", base=0.52, rough=0.8, grain=1.3)
M_STEEL = primer("steel")                                                     # column and base plate: red-oxide shop primer
M_STEEL_FAR = hazed(primer("steel_far"), 300)
M_PIER_FAR = hazed(concrete("pier_far", base=0.31, rough=0.8, grain=0.7), 300)
M_CUT_Z = sawn("cut_z", (0, 1, 0))                                            # the column's sawn top
M_WELD_X = weld_mat("weld_x", (1, 0, 0))
M_WELD_Y = weld_mat("weld_y", (0, 1, 0))
M_ZINC = galv("zinc")                                                         # anchor rods, nuts and washers: galvanized
M_THREAD = galv("zinc_thread", 0.00254)                                       # 3/4-10 thread: 10 to the inch
M_CHALK = paint("chalk", (0.86, 0.84, 0.74), 0.8)

# ---------- steel: geometry helpers ----------
def prism_x(name, prof, x0, x1, mat, group):
    """an outline drawn in (y, z), pushed from x = x0 to x1"""
    n = len(prof)
    verts = [(x0, p[0], p[1]) for p in prof] + [(x1, p[0], p[1]) for p in prof]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return add(name, verts, faces, mat, group)

def shade_smooth(ob, angle=35):
    """smooth shading across gentle bends, sharp edges kept"""
    me = ob.data
    for p in me.polygons: p.use_smooth = True
    try: me.set_sharp_from_angle(angle=math.radians(angle))
    except Exception:
        for p in me.polygons: p.use_smooth = False
    return ob

def hexnut(name, p, r, length, mat, group="common", turn=0.0):
    """a heavy hex nut standing on p, its axis upright, with its corners broken"""
    ob = tube(name, p, (p[0], p[1], p[2] + length), r, mat, group, 6)
    for f in ob.data.polygons: f.use_smooth = False
    ob.matrix_world = ob.matrix_world @ Matrix.Rotation(turn, 4, "Z")
    bv = ob.modifiers.new("bevel", "BEVEL"); bv.width = 0.0016; bv.segments = 2; bv.limit_method = "ANGLE"
    return ob

def crect(a0, a1, b0, b1, c=0.0012):
    """a rectangle with its corners just broken, so the edges catch the light"""
    return [(a0 + c, b0), (a1 - c, b0), (a1, b0 + c), (a1, b1 - c), (a1 - c, b1), (a0 + c, b1), (a0, b1 - c), (a0, b0 + c)]

def arc_fillet(ca, cb, r, sa, sb, n=8):
    """the fillet in the inside corner at (ca, cb), lying on the side (sa, sb) of it"""
    pts = [(ca, cb)]
    for i in range(n + 1):
        t = math.radians(90 * i / n)
        pts.append((ca + sa * r * (1 - math.sin(t)), cb + sb * r * (1 - math.cos(t))))
    return pts

def bead(ca, cb, sa, sb, w):
    """outline of a fillet weld in the corner at (ca, cb): two legs of length w and a slightly rounded face"""
    return [(ca, cb), (ca + sa * w, cb), (ca + sa * 0.58 * w, cb + sb * 0.58 * w), (ca, cb + sb * w)]

def formed(a, notch=False, c=0.019):
    """outline of a square of half-width a with chamfered corners, as a 3/4 in chamfer strip in the form leaves them.
    notch: the near right corner is cut out, back to x = XC and y = YC"""
    pts = [(-a + c, -a)]
    pts += [(XC, -a), (XC, YC), (a, YC)] if notch else [(a - c, -a), (a, -a + c)]
    return pts + [(a, a - c), (a - c, a), (-a + c, a), (-a, a - c), (-a, -a + c)]

# ---------- a steel frame going up on the same slab, behind: piers, columns and the first beams ----------
fp, fs = [], []
FAR = [(-6.0, 6.0), (0.0, 6.0), (6.0, 6.0), (-12.0, 6.0), (-6.0, 0.0), (-12.0, 0.0), (-6.0, 12.0)]
FT = 5.2
for (cx, cy) in FAR:
    fp.append((cx - PW / 2, cx + PW / 2, cy - PW / 2, cy + PW / 2, 0.0, PED))
    fs.append((cx - BP_W / 2, cx + BP_W / 2, cy - BP_W / 2, cy + BP_W / 2, Z_G, Z_C0))
    fs.append((cx - CD / 2, cx - CD / 2 + CTF, cy - CF / 2, cy + CF / 2, Z_C0, FT))
    fs.append((cx + CD / 2 - CTF, cx + CD / 2, cy - CF / 2, cy + CF / 2, Z_C0, FT))
    fs.append((cx - CD / 2, cx + CD / 2, cy - CTW / 2, cy + CTW / 2, Z_C0, FT))
for (x0, x1, cy) in ((-12.0, -6.0, 6.0), (-6.0, 0.0, 6.0), (0.0, 6.0, 6.0), (-12.0, -6.0, 0.0), (-6.0, 0.0, 0.0)):   # beams along x
    for (z0, z1, hw) in ((4.50, 4.513, 0.10), (4.513, 4.79, 0.004), (4.79, 4.803, 0.10)):
        fs.append((x0 + 0.115, x1 - 0.115, cy - hw, cy + hw, z0, z1))
for (cx, y0, y1) in ((-6.0, 0.0, 6.0), (-12.0, 0.0, 6.0), (-6.0, 6.0, 12.0), (0.0, 0.0, 6.0)):                    # and along y
    for (z0, z1, hw) in ((4.50, 4.513, 0.10), (4.513, 4.79, 0.004), (4.79, 4.803, 0.10)):
        fs.append((cx - hw, cx + hw, y0 + 0.115, y1 - 0.115, z0, z1))
boxes("far_piers", fp, M_PIER_FAR); boxes("far_steel", fs, M_STEEL_FAR)
boxes("far_grout", [(cx - BP_W / 2 - 0.03, cx + BP_W / 2 + 0.03, cy - BP_W / 2 - 0.03, cy + BP_W / 2 + 0.03, PED, Z_G) for (cx, cy) in FAR], M_PIER_FAR)

# ---------- the pier: a notch is cut out of its near right corner, down to a ledge, so one anchor rod shows ----------
SK = 0.0015
h = PW / 2
pier = [prism_z("pier_low", formed(h), 0.0, ZL, M_PIER, "common"),
        prism_z("pier_up", formed(h, True), ZL, PED, M_PIER, "common"),
        box("pier_skin_back", XC, h - 0.0006, YC - SK, YC, ZL, PED - 0.0004, M_CUT, "common"),
        box("pier_skin_side", XC, XC + SK, -h + 0.0006, YC, ZL, PED - 0.0004, M_CUT, "common"),
        box("pier_skin_ledge", XC, h - 0.0006, -h + 0.0006, YC, ZL, ZL + SK, M_CUT, "common")]
for i, (hx, hz) in enumerate(((-0.19, 0.16), (-0.19, 0.46))):          # tie holes left by the formwork, on the two faces the camera sees
    pier.append(tube(f"hole_f{i}", (hx, -h + 0.004, hz), (hx, -h - 0.0008, hz), 0.011, M_HOLE, "common", 12))
for i, (hy, hz) in enumerate(((0.12, 0.16), (0.12, 0.46))):
    pier.append(tube(f"hole_s{i}", (h - 0.004, hy, hz), (h + 0.0008, hy, hz), 0.011, M_HOLE, "common", 12))

# ---------- grout: the bed between the pier and the base plate, cut on the same two planes ----------
GB = BP_W / 2 + 0.032
grout = [prism_z("grout", formed(GB, True, 0.006), PED, Z_G, M_GROUT, "common"),
         box("grout_skin_back", XC, GB - 0.0004, YC - SK - 0.0003, YC, PED, Z_G - 0.0003, M_GROUT_CUT, "common"),
         box("grout_skin_side", XC, XC + SK + 0.0003, -GB + 0.0004, YC, PED, Z_G - 0.0003, M_GROUT_CUT, "common")]

# ---------- base plate, column and the welds between them ----------
plate = [box("base_plate", -BP_W / 2, BP_W / 2, -BP_W / 2, BP_W / 2, Z_G, Z_C0, M_STEEL, "common", 0.0015)]
def cpiece(name, outline, smooth=False):
    """a length of column with this outline in (x, y), and a thin slice of bare sawn steel on its cut top"""
    a = prism_z(name, outline, Z_C0, Z_CT, M_STEEL, "common"); c = prism_z(name + "_cut", outline, Z_CT, Z_CT + 0.0006, M_CUT_Z, "common")
    if smooth: shade_smooth(a)
    return [a, c]
XCI = CD / 2 - CTF                                      # inside face of a column flange
column = cpiece("col_web", [(-XCI, -CTW / 2), (XCI, -CTW / 2), (XCI, CTW / 2), (-XCI, CTW / 2)])
for sx in (-1, 1):
    x0, x1 = sorted((sx * XCI, sx * CD / 2))
    column += cpiece(f"col_flange_{sx}", crect(x0, x1, -CF / 2, CF / 2))
    for sy in (-1, 1):
        column += cpiece(f"col_fillet_{sx}_{sy}", arc_fillet(sx * XCI, sy * CTW / 2, CRF, -sx, sy), True)
column.append(stencil("mark", "C4", 0.085, (CD / 2 + 0.0012, 0.0, Z_C0 + 0.27), (math.pi / 2, 0, math.pi / 2), M_CHALK))
welds = []
for sx in (-1, 1):                                      # a fillet weld along the outside of each flange and down both sides of the web
    welds.append(prism_y(f"weld_flange_{sx}", bead(sx * CD / 2, Z_C0, sx, 1, WELD), -CF / 2 + 0.004, CF / 2 - 0.004, M_WELD_Y, "common"))
for sy in (-1, 1):
    welds.append(prism_x(f"weld_web_{sy}", bead(sy * CTW / 2, Z_C0, sy, 1, WELD), -(XCI - CRF), XCI - CRF, M_WELD_X, "common"))

# ---------- four anchor rods: a nut on the end cast into the pier, a leveling nut under the plate, a plate washer and a nut on top ----------
ZB = PED - EMBED - 0.030                                # the rod's lower end
rods, nuts, level = [], [], []
random.seed(11)
for sx in (-1, 1):
    for sy in (-1, 1):
        x, y = sx * RXY, sy * RXY; nm = f"{sx}_{sy}"
        rods.append(tube("rod_" + nm, (x, y, ZB + 0.055), (x, y, PED - 0.035), ROD_R * 0.97, M_ZINC, "common", 24))
        rods.append(tube("rod_top_" + nm, (x, y, PED - 0.035), (x, y, ROD_TOP), ROD_R, M_THREAD, "common", 24))
        rods.append(tube("rod_end_" + nm, (x, y, ZB), (x, y, ZB + 0.055), ROD_R, M_THREAD, "common", 24))
        rods.append(hexnut("rod_nut_" + nm, (x, y, ZB + 0.012), HEX_R, NUT_H, M_ZINC, turn=random.uniform(0, 1.0)))
        nuts.append(box("washer_" + nm, x - WASH / 2, x + WASH / 2, y - WASH / 2, y + WASH / 2, Z_C0, Z_C0 + WASH_T, M_ZINC, "common", 0.0008))
        nuts.append(hexnut("nut_" + nm, (x, y, Z_C0 + WASH_T), HEX_R, NUT_H, M_ZINC, turn=random.uniform(0, 1.0)))
        level.append(tube("lev_washer_" + nm, (x, y, Z_G - 0.004), (x, y, Z_G), 0.0235, M_ZINC, "common", 28))
        level.append(hexnut("lev_nut_" + nm, (x, y, Z_G - 0.004 - NUT_H), HEX_R, NUT_H, M_ZINC, turn=random.uniform(0, 1.0)))

PARTS = {
    "plate": plate, "weld": welds, "rods": rods, "nuts": nuts, "level": level, "grout": grout, "pier": pier,
}
POINTS = {"plate_c": (BP_W / 2, -BP_W / 2, Z_C0), "rod": (RXY, -RXY, (ZB + PED) / 2), "top": (0.0, 0.0, Z_CT), "base": (h, -h, 0.0)}

# ---------- shots ----------
SOLID = ("common",)
SHOT = {
    "hero":  dict(pos=(1.96, -2.81, 1.55), look=(-0.134, -0.093, 0.56), lens=28, fstop=2.8, parts=[]),
    "plate": dict(pos=(1.55, -1.75, 1.50), look=(0.0, -0.02, 0.72), lens=32, fstop=4.0, parts=["plate"]),
    "weld":  dict(pos=(0.62, -0.70, 1.00), look=(0.04, -0.04, 0.71), lens=40, fstop=11, parts=["weld"]),
    "cut":   dict(pos=(1.45, -1.90, 0.98), look=(0.10, -0.14, 0.47), lens=32, fstop=4.0, parts=["rods", "pier"]),
    "top":   dict(pos=(0.72, -0.80, 1.10), look=(0.13, -0.13, 0.71), lens=44, fstop=11, parts=["nuts"]),
    "gap":   dict(pos=(0.62, -0.60, 0.71), look=(0.135, -0.14, 0.652), lens=46, fstop=11, parts=["level", "grout"]),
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
    sun = [float(v) for v in os.environ.get("SUN", "6.0,-7.0,5.6").split(",")]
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
