"""What happens when rebar has too little cover: 3D scene (Blender as a Python module, Cycles on CPU).

A "why" explainer, wrong and right on one camera, like scene_columns.py. Two concrete piers, 16 in. square, stand
side by side on a pad in a lawn. They are the same but for one thing: in the left pier the cage sits 1/2 in. from
the surface, in the right pier 2 in. Each pier is sawn off flat at the top, so its section shows (the stones in
the concrete, and the ring of cover around the cage), and its bars and two ties stand on above the cut.

The left pier comes in three versions on the same cameras, picked with `show` on a shot:
  L_new    as cast
  L_rust   rust stains down the two faces of the near corner, and a crack along the bar on each
  L_spall  the cover of that corner broken off over about 2 ft: the corner bar and the ties bare and rusty,
           the break rough, pieces lying on the pad
The right pier is the same in all three.

Outdoors, in daylight (see "Realistic outdoor render" in ../README.md): lawn, a far tree line and hills.

Usage:
  python3 scene_cover.py <out_dir> <mode> <shots> [scale] [samples]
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

# ---------- dimensions (metres). x runs left to right in the picture, the camera is on the -y side, z is up ----------
A = 0.203                             # half the width of a pier: 16 in. square
H = 1.05                              # the piers are sawn off here
CXL, CXR = -0.43, 0.43                # centres of the left and the right pier
RT = 0.00476                          # No. 3 ties: 3/8 in. across
RB = 0.0095                           # No. 6 bars: 3/4 in. across
CV_L = 0.0127                         # left: 1/2 in. of concrete over the ties. Far too little
CV_R = 0.0508                         # right: 2 in. ACI 318-19 Table 20.5.1.3.1, exposed to weather: 2 in. for No. 6 bars and larger, 1 1/2 in. for No. 5 and smaller
BAR_TOP = H + 0.32                    # the bars stand on above the cut
TIE_S = 0.20                          # ties 8 in. apart
Z0, Z1 = 0.26, 0.88                   # the cover breaks off between these heights
W1, W2 = 0.17, 0.13                   # and this far along the front face and along the side face
PAD = (-1.25, 1.25, -0.80, 0.80)      # the pad the piers stand on
Y_F, Y_BK = -60.0, 60.0
XFAR = 160.0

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
M_CLAY = soil("clay", (0.31, 0.215, 0.125))
M_ROCK = soil("rock", (0.21, 0.195, 0.175))
mul_color(M_ROCK, pos_noise(M_ROCK, 1.0, 0.44, 0.60, stretch=(0.22, 0.22, 7.0)), 0.58)   # bedding: flat darker bands
M_BED = soil("bedrock", (0.105, 0.105, 0.112))
mul_color(M_BED, pos_noise(M_BED, 1.0, 0.44, 0.60, stretch=(0.15, 0.15, 4.0)), 0.6)
hazed(M_THATCH, 300)
M_FIELD = hazed(soil("field", (0.120, 0.225, 0.038)), 300)
M_TREE = hazed(island_mat("tree", (0.016, 0.050, 0.012), (0.050, 0.105, 0.030)), 520)
M_FIR = hazed(island_mat("fir", (0.010, 0.030, 0.012), (0.028, 0.062, 0.024)), 520)
M_TRUNK = hazed(paint("trunk", (0.06, 0.04, 0.03), 0.9), 520)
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

# ---------- helpers from scene_columns.py and scene_cbeam.py ----------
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

def prism_z(name, prof, z0, z1, mat, group, smooth=False):
    """an outline drawn in (x, y), pushed from z = z0 to z1. Caps have their own corners, so a smooth side stays clean."""
    n = len(prof)
    verts = [(p[0], p[1], z0) for p in prof] + [(p[0], p[1], z1) for p in prof] + [(p[0], p[1], z0) for p in prof] + [(p[0], p[1], z1) for p in prof]
    faces = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + [tuple(reversed(range(2 * n, 3 * n))), tuple(range(3 * n, 4 * n))]
    ob = add(name, verts, faces, mat, group)
    if smooth:
        for p in ob.data.polygons: p.use_smooth = len(p.vertices) == 4 and p.index < n
    return ob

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

def rusty_mat(name, ribs=False):
    """steel that has rusted in the open: rough and red-brown, with patches of darker scale. ribs: the bar's ribs still show (a bar runs along its own z)"""
    b = NB(name, 0.92)
    b.bsdf.inputs["Metallic"].default_value = 0.1
    f = b.mrange(b.noise(b.P, 38.0, 4.0, 0.7), 0.28, 0.74, 0.0, 1.0)
    b.color(b.lerp3(f, (0.085, 0.028, 0.012), (0.255, 0.090, 0.030)))
    h = b.math("ADD", b.noise(b.P, 300.0, 3.0), b.math("MULTIPLY", b.noise(b.P, 70.0, 2.0), 0.8))
    if ribs:
        x, z = b.dot((1, 0, 0)), b.dot((0, 0, 1))
        rib = b.mrange(b.math("SINE", b.math("MULTIPLY", b.math("ADD", z, b.math("MULTIPLY", x, 0.45)), 2 * math.pi / 0.0105)), 0.05, 0.75, 0.0, 1.0)
        h = b.math("ADD", b.math("MULTIPLY", h, 0.45), b.math("MULTIPLY", rib, 0.9))
    b.bump(h, 0.9, 0.003)
    mul_color(b.m, b.mrange(b.noise(b.P, 95.0, 3.0, 0.6), 0.52, 0.70, 0.0, 1.0), 0.42)
    return b.m

def broken_mat(name):
    """concrete that has broken off, not been sawn: stones of many greys and browns standing a little proud of a rough, dusty paste"""
    b = NB(name, 0.94)
    c1, d1 = b.voronoi(b.P, 72.0)                 # coarse aggregate, up to about 3/4 in
    c2, d2 = b.voronoi(b.P, 190.0)                # small stones
    big = b.math("LESS_THAN", d1, 0.33)
    small = b.math("MULTIPLY", b.math("LESS_THAN", d2, 0.28), b.math("SUBTRACT", 1.0, big))
    rough = b.noise(b.P, 38.0, 4.0, 0.72)
    paste = b.math("ADD", 0.235, b.mrange(rough, 0.25, 0.75, -0.085, 0.085))
    stone1 = b.mrange(c1, 0.0, 1.0, 0.09, 0.44)
    stone2 = b.mrange(c2, 0.0, 1.0, 0.11, 0.38)
    val = b.math("ADD", b.math("ADD", b.math("MULTIPLY", paste, b.math("SUBTRACT", 1.0, b.math("ADD", big, small))),
                               b.math("MULTIPLY", stone1, big)), b.math("MULTIPLY", stone2, small))
    warm = b.math("MULTIPLY", b.math("GREATER_THAN", c1, 0.60), big)       # some stones are brown
    rgb = b.n.new("ShaderNodeCombineColor")
    b.l.new(b.math("MULTIPLY", val, b.math("MULTIPLY_ADD", warm, 0.18, 1.0)), rgb.inputs[0])
    b.l.new(val, rgb.inputs[1])
    b.l.new(b.math("MULTIPLY", val, b.math("MULTIPLY_ADD", warm, -0.24, 0.96)), rgb.inputs[2])
    b.color(rgb.outputs[0])
    dome = b.math("MULTIPLY", b.mrange(d1, 0.0, 0.33, 1.0, 0.0), big)     # a stone stands proud, rounded
    h = b.math("ADD", b.math("ADD", b.math("MULTIPLY", dome, 0.55), b.math("MULTIPLY", rough, 1.0)), b.math("MULTIPLY", b.noise(b.P, 170.0, 3.0, 0.6), 0.40))
    b.bump(h, 0.9, 0.007)
    return b.m

def stained(mat, bars, z_lo, z_hi, strength=1.0, reach=0.12):
    """rust stains on concrete near each bar in `bars` ((x, y) in plan), between two heights, in streaks that run down"""
    n, l, bs = bsdf_of(mat)
    g = n.new("ShaderNodeNewGeometry"); sp = n.new("ShaderNodeSeparateXYZ"); l.new(g.outputs["Position"], sp.inputs[0])
    near = None
    for (bx, by) in bars:
        dx = _math(n, l, "SUBTRACT", sp.outputs[0], bx); dy = _math(n, l, "SUBTRACT", sp.outputs[1], by)
        d = _math(n, l, "SQRT", _math(n, l, "ADD", _math(n, l, "MULTIPLY", dx, dx), _math(n, l, "MULTIPLY", dy, dy)))
        mr = n.new("ShaderNodeMapRange"); mr.inputs[1].default_value = 0.025; mr.inputs[2].default_value = reach; mr.inputs[3].default_value = 1.0; mr.inputs[4].default_value = 0.0
        l.new(d, mr.inputs[0])
        near = mr.outputs[0] if near is None else _math(n, l, "MAXIMUM", near, mr.outputs[0])
    zr = n.new("ShaderNodeMapRange"); zr.inputs[1].default_value = z_hi; zr.inputs[2].default_value = z_hi + 0.10; zr.inputs[3].default_value = 1.0; zr.inputs[4].default_value = 0.0
    l.new(sp.outputs[2], zr.inputs[0])
    zl = n.new("ShaderNodeMapRange"); zl.inputs[1].default_value = z_lo - 0.02; zl.inputs[2].default_value = z_lo + 0.10; zl.inputs[3].default_value = 0.55; zl.inputs[4].default_value = 1.0
    l.new(sp.outputs[2], zl.inputs[0])
    streak = pos_noise(mat, 1.0, 0.30, 0.66, stretch=(34, 34, 1.1))
    blot = pos_noise(mat, 9.0, 0.25, 0.70)
    fac = _math(n, l, "MULTIPLY", _math(n, l, "MULTIPLY", near, _math(n, l, "MULTIPLY", zr.outputs[0], zl.outputs[0])),
                _math(n, l, "ADD", 0.25, _math(n, l, "MULTIPLY", _math(n, l, "MULTIPLY", streak, 0.75), _math(n, l, "ADD", 0.55, _math(n, l, "MULTIPLY", blot, 0.45)))))
    mul_color(mat, _math(n, l, "MINIMUM", _math(n, l, "MULTIPLY", fac, strength), 1.0), (0.62, 0.27, 0.10, 1))
    return mat

M_PAD = weathered(concrete("pad", base=0.25, rough=0.72, grain=0.8, pores=0.4))
mul_color(M_PAD, grid_lines(M_PAD, 1.25, 0.008, "x", 0.0), 0.45)                # a tooled joint across the pad, between the piers
M_PIER = weathered(concrete("pier", base=0.31, rough=0.78, grain=1.0, pores=1.0))
M_BROKEN = broken_mat("broken")
M_TIE = steel_mat("tie")
M_RUSTY = rusty_mat("rusty")
M_RUSTY_BAR = rusty_mat("rusty_bar", ribs=True)
M_CRACK = paint("crack", (0.035, 0.022, 0.015), 0.95)

# ---------- the land: lawn to the horizon, a tree line and hills behind ----------
box("field", -3000, 3000, -3000, 3000, -8.0, -0.045, M_FIELD, "common")
box("thatch", -40, 40, -30, 60, -0.045, -0.035, M_THATCH, "common")
for k_, (gx0, gx1, gy0, gy1) in enumerate(((-2.6, 2.6, -2.2, PAD[2]), (-2.6, 2.6, PAD[3], 2.6), (-2.6, PAD[0], PAD[2], PAD[3]), (PAD[1], 2.6, PAD[2], PAD[3]))):
    grass(f"grass_1{k_}", gx0, gx1, gy0, gy1, -0.035, seed=11 + 20 * k_)        # thick round the pad (not through it), thinner and coarser further off
grass("grass_2", -7.0, 7.0, 2.6, 14.0, -0.035, per_m2=5000, seed=13, scale=1.4)
grass("grass_3", -7.0, -2.6, -2.2, 2.6, -0.035, per_m2=7000, seed=14, scale=1.3)
grass("grass_4", 2.6, 7.0, -2.2, 2.6, -0.035, per_m2=7000, seed=15, scale=1.3)
grass("grass_5", -16.0, 16.0, 14.0, 34.0, -0.035, per_m2=1100, seed=16, scale=2.2)
conifers("firs", 240, (-420, 420), (260, 420), M_FIR, M_TRUNK, seed=3, h=(11.0, 19.0), z=0.0)
broadleaf("oaks", 110, (-400, 400), (240, 400), M_TREE, M_TRUNK, seed=4, h=(9.0, 14.0))
hills("hills", [(-300, 900, 520, 70), (500, 1100, 600, 95), (1100, 700, 480, 55), (-1050, 560, 500, 60), (80, 1500, 800, 120)], M_HILL)

# ---------- the pad ----------
pad = box("pad", PAD[0], PAD[1], PAD[2], PAD[3], -0.15, 0.0, M_PAD, "common", 0.008)

# ---------- the cages: four No. 6 bars and No. 3 ties in each pier, the same but for how far in they sit ----------
def cage(tag, cx, cover):
    ht = A - cover - RT                              # half the side of a tie, on its centre line
    hb = ht - RT - RB                                # the corner bars sit inside the ties
    corners = [(cx + sx * hb, sy * hb) for sx in (-1, 1) for sy in (-1, 1)]
    bars_ = [tube(f"bar_{tag}_{k}", (x, y, 0.02), (x, y, BAR_TOP - 0.02 * (k % 2)), RB, M_REBAR, "common", 20) for k, (x, y) in enumerate(corners)]
    ties_ = []
    z = 0.10
    while z < BAR_TOP - 0.08:
        ties_.append(sweep(f"tie_{tag}_{len(ties_)}", tie_path(cx, 0.0, z, ht, rc=0.024), RT, M_TIE, "common", closed=True))
        z += TIE_S
    return ht, hb, corners, bars_, ties_
HT_L, HB_L, COR_L, BARS_L, TIES_L = cage("l", CXL, CV_L)
HT_R, HB_R, COR_R, BARS_R, TIES_R = cage("r", CXR, CV_R)
BX, BY = CXL + HB_L, -HB_L                           # the left pier's near corner bar: the one that rusts

# ---------- the right pier, and the left pier as cast ----------
SK = 0.0015
def pier(tag, cx, mat, group):
    a = box(f"pier_{tag}", cx - A, cx + A, -A, A, 0.0, H, mat, group, 0.004)
    b_ = box(f"pier_{tag}_top", cx - A + 0.004, cx + A - 0.004, -A + 0.004, A - 0.004, H, H + SK, M_CUT, group)
    return [a, b_]
pier_r = pier("r", CXR, M_PIER, "common")
pier_l_new = pier("l", CXL, M_PIER, "L_new")

# ---------- the left pier, rusting: stains near the corner bar, and a crack along it on each face ----------
M_STAIN1 = stained(weathered(concrete("pier_rust", base=0.31, rough=0.78, grain=1.0, pores=1.0)), [(BX, BY)], 0.06, 0.92, strength=1.25, reach=0.145)
M_STAIN2 = stained(weathered(concrete("pier_spall", base=0.31, rough=0.78, grain=1.0, pores=1.0)), [(BX, BY)], 0.0, 0.92, strength=1.25, reach=0.16)
pier_l_rust = pier("l_rust", CXL, M_STAIN1, "L_rust")

def crack(name, face, u0, z_a, z_b, group, seed, wd=0.0028):
    """a jagged crack up a face: face "f" is the front (y = -A), "s" the side that faces the other pier (x = CXL + A); u0 is where along the face"""
    random.seed(seed)
    n = max(3, int((z_b - z_a) / 0.035)); verts, faces = [], []
    for i in range(n + 1):
        z = z_a + (z_b - z_a) * i / n
        u = u0 + random.uniform(-0.007, 0.007); w = wd * (0.35 + 0.65 * math.sin(math.pi * i / n)) * random.uniform(0.7, 1.2)
        if face == "f": verts += [(u - w / 2, -A - 0.0008, z), (u + w / 2, -A - 0.0008, z)]
        else: verts += [(CXL + A + 0.0008, u - w / 2, z), (CXL + A + 0.0008, u + w / 2, z)]
    for i in range(n): faces.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    return add(name, verts, faces, M_CRACK, group)
crack("crack_f", "f", BX, 0.20, 0.93, "L_rust", 3)
crack("crack_s", "s", BY, 0.24, 0.90, "L_rust", 4)
crack("crack_f2", "f", BX - 0.012, 0.52, 0.70, "L_rust", 5, wd=0.0020)

# ---------- the left pier, spalled: the cover of the near corner has broken off between Z0 and Z1 ----------
stained(M_BROKEN, [(BX, BY)], Z0 - 0.05, Z1, strength=0.9, reach=0.085)
box("pier_ls_lo", CXL - A, CXL + A, -A, A, 0.0, Z0, M_STAIN2, "L_spall")
box("pier_ls_hi", CXL - A, CXL + A, -A, A, Z1, H, M_STAIN2, "L_spall")
box("pier_ls_top", CXL - A + 0.004, CXL + A - 0.004, -A + 0.004, A - 0.004, H, H + SK, M_CUT, "L_spall")
NS = 44
def notch(u):
    """the broken edge in plan at height fraction u, from the front face round to the side face, as offsets from the corner.
    Everything varies smoothly with u, so the slices join without steps; the bump of the broken material does the rest."""
    env = math.sin(math.pi * u) ** 0.42                               # blunt at both ends
    f1 = env * (0.92 + 0.16 * math.sin(9.0 * u + 0.7) + 0.09 * math.sin(23.0 * u + 2.1)) * (1.10 - 0.25 * u)     # along the front face: wider low down
    f2 = env * (0.90 + 0.18 * math.sin(7.0 * u + 2.9) + 0.10 * math.sin(19.0 * u + 0.4)) * (0.80 + 0.35 * u)     # along the side face: wider higher up
    p0 = Vector((max(0.012, W1 * f1), 0.0)); p2 = Vector((0.0, max(0.012, W2 * f2)))
    ctl = Vector((0.046 + 0.040 * f1 + 0.008 * math.sin(13.0 * u), 0.040 + 0.034 * f2 + 0.008 * math.sin(11.0 * u + 1.3)))
    pts = []
    for i, t in enumerate((0.0, 0.2, 0.4, 0.6, 0.8, 1.0)):
        p = p0 * (1 - t) ** 2 + ctl * 2 * t * (1 - t) + p2 * t * t
        if 0 < i < 5: p = p + Vector((0.005 * math.sin(31.0 * u + 1.7 * i), 0.005 * math.sin(27.0 * u + 2.3 * i)))
        pts.append((max(p.x, 0.0), max(p.y, 0.0)))
    return pts
rings_ = []                                                         # one mesh for the whole stretch: the outline at each level, joined level to level
for j in range(NS + 1):
    u = j / NS
    nt = notch(min(max(u, 0.0), 1.0))                               # corner-local: x back from the corner along the front face, y in along the side face
    rings_.append([(CXL - A, -A)] + [(CXL + A - px, -A + py) for (px, py) in nt] + [(CXL + A, A), (CXL - A, A)])
k = len(rings_[0]); NN = k - 3                                      # NN points on the break
verts = [(p[0], p[1], Z0 + (Z1 - Z0) * j / NS) for j, ring_ in enumerate(rings_) for p in ring_]
faces, broken_faces = [], []
for j in range(NS):
    for i in range(k):
        if 1 <= i <= NN - 1: broken_faces.append(len(faces))
        faces.append((j * k + i, j * k + (i + 1) % k, (j + 1) * k + (i + 1) % k, (j + 1) * k + i))
faces.append(tuple(reversed(range(k)))); faces.append(tuple(range(NS * k, NS * k + k)))
spall = add("pier_ls_mid", verts, faces, M_STAIN2, "L_spall")
spall.data.materials.append(M_BROKEN)
for pl in spall.data.polygons:                                      # recalc_face_normals keeps the order of the faces
    if pl.index in set(broken_faces): pl.material_index = 1; pl.use_smooth = True
# the bar and the ties laid bare by the break: rusted, and swollen with scale
tube("bar_bare", (BX, BY, Z0 + 0.01), (BX, BY, Z1 - 0.01), RB * 1.16, M_RUSTY_BAR, "L_spall", 24)
for z_ in [0.10 + TIE_S * j for j in range(8)]:
    if Z0 - 0.02 < z_ < Z1 + 0.02:
        sweep(f"tie_bare_{z_:.2f}", tie_path(CXL, 0.0, z_, HT_L, rc=0.024), RT * 1.28, M_RUSTY, "L_spall", closed=True)
crack("crack_f_up", "f", BX, Z1 - 0.01, min(H - 0.03, Z1 + 0.13), "L_spall", 6)
crack("crack_f_dn", "f", BX, 0.13, Z0 + 0.01, "L_spall", 7)
crack("crack_s_up", "s", BY, Z1 - 0.01, Z1 + 0.10, "L_spall", 8)
random.seed(9)
places = []
for _ in range(15):                                                 # the pieces that came off, on the pad at the foot of the corner
    s = random.uniform(0.012, 0.045)
    places.append((CXL + A + random.uniform(-0.06, 0.36), -A - random.uniform(0.03, 0.30), s * 0.55, s))
chunks("chunks", places, M_BROKEN, "L_spall", 12)

# ---------- stand-ins for the mask ----------
def ring_top(name, cx, cover):
    """the cover, seen on the sawn top: the band between the faces and the outside of the ties"""
    z = H + SK + 0.0012; i = A - cover
    return [box(f"px_{name}_f", cx - A, cx + A, -A, -i, z, z + 0.001, BLACK, "proxy"), box(f"px_{name}_b", cx - A, cx + A, i, A, z, z + 0.001, BLACK, "proxy"),
            box(f"px_{name}_l", cx - A, cx - i, -i, i, z, z + 0.001, BLACK, "proxy"), box(f"px_{name}_r", cx + i, cx + A, -i, i, z, z + 0.001, BLACK, "proxy")]
cover_l = ring_top("cover_l", CXL, CV_L); cover_r = ring_top("cover_r", CXR, CV_R)
barzone = [box("px_bz_f", BX - 0.030, BX + 0.030, -A - 0.0015, -A - 0.0010, 0.16, 0.96, BLACK, "proxy"),
           box("px_bz_s", CXL + A + 0.0010, CXL + A + 0.0015, BY - 0.030, BY + 0.030, 0.16, 0.96, BLACK, "proxy")]
face_r = [box("px_face_r", CXR - A - 0.001, CXR + A + 0.001, -A - 0.001, A + 0.001, 0.0, H, BLACK, "proxy")]
face_l = [box("px_face_l", CXL - A - 0.001, CXL + A + 0.001, -A - 0.001, A + 0.001, 0.0, H, BLACK, "proxy")]

PARTS = {"cover_l": cover_l, "cover_r": cover_r, "barzone": barzone, "pier_r": face_r, "pier_l": face_l}
POINTS = {
    "l_top": (CXL, 0.0, H), "r_top": (CXR, 0.0, H), "l_base": (CXL, -A, 0.0), "r_base": (CXR, -A, 0.0),
    "l_mid": (CXL, -A, H / 2), "r_mid": (CXR, -A, H / 2), "l_bars": (CXL, 0.0, BAR_TOP), "r_bars": (CXR, 0.0, BAR_TOP),
    "l_cov": (CXL, -A + CV_L / 2, H), "r_cov": (CXR, -A + CV_R / 2, H), "l_edge": (CXL, -A, H), "r_edge": (CXR, -A, H),
    "l_tie": (CXL, -HT_L, H), "r_tie": (CXR, -HT_R, H),
    "bar_mid": (BX, -A, (Z0 + Z1) / 2), "bar_hi": (BX, -A, Z1), "bar_lo": (BX, -A, Z0), "corner_mid": (CXL + A, -A, (Z0 + Z1) / 2),
    "corner_hi": (CXL + A, -A, 0.98), "corner_lo": (CXL + A, -A, 0.08), "bar_side": (CXL + A, BY, (Z0 + Z1) / 2),
    "out_f": (BX, -A - 0.30, (Z0 + Z1) / 2), "out_s": (CXL + A + 0.30, BY, (Z0 + Z1) / 2), "foot": (CXL + A + 0.08, -A - 0.18, 0.0),
}

# ---------- shots ----------
ALL = ("common", "L_new")
HERO = dict(pos=(0.88, -4.5, 1.85), look=(0.0, 0.0, 0.66), lens=30)      # the piers sit between 32% and 67% of the way down the still: clear of the top card and of the pill
FACE = dict(pos=(1.07, -1.67, 1.19), look=(CXL + A - 0.05, -A, 0.56), lens=34)      # far enough back that the whole break fits between the top card and the pill
SHOT = {
    "hero":       dict(HERO, fstop=4.0, parts=[], show=("common", "L_spall")),
    "hero_new":   dict(HERO, fstop=4.0, parts=["cover_l", "cover_r", "pier_r"], show=("common", "L_new")),
    "hero_in":    dict(HERO, parts=["pier_l"], show=("common", "L_new"), mask_only=True),
    "tops":       dict(pos=(0.0, -1.5, 3.75), look=(0.0, 0.05, 1.05), lens=26, fstop=8.0, parts=["cover_l", "cover_r"], show=("common", "L_new")),
    "face_new":   dict(FACE, fstop=4.0, parts=["barzone"], show=("common", "L_new")),
    "face_rust":  dict(FACE, fstop=4.0, parts=[], show=("common", "L_rust")),
    "face_spall": dict(FACE, fstop=4.0, parts=[], show=("common", "L_spall")),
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
