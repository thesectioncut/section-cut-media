"""Parts of a block wall: 3D scene (Blender as a Python module, Cycles on CPU).

A "Parts of" video. A reinforced concrete block wall going up on a strip footing, on the land of scene_frost.py, which is
cut off on one plane (x = 0) in front of it, so the footing shows in section. The wall is 8 in block in running bond:
two courses below the ground, nine above it and a bond beam on top. Its near end is racked back half a block a course,
as a mason leaves a lead, so every step shows the open cell of a block from above: two of those cells hold a No. 5
vertical bar (32 in apart) and are filled with grout, the rest are empty. Ladder wire lies in every other bed joint
(16 in apart) and runs out onto the step below. The bond beam's units have low webs; two No. 5 bars lie in the channel
and the grout stops a few units short of the near end, so channel, bars and grout all show. A control joint, straight
from top to bottom and filled with sealant, is 20 half-blocks back.

The blocks whose tops show (the first of each course, and the bond beam units) are built with their cells (`hollow`:
two face shells and three webs); the rest are plain boxes. Each block is its own object, so each has its own tone.
Mortar is one block per course, struck back from the face, and a strip under each face shell of a hollow unit.
Stand-ins for the mask (`px_`): the wire, the bars and the sealant are too thin to give a mask of their own.

Usage:
  python3 scene_block.py <out_dir> <mode> <shots> [scale] [samples]
    mode   beauty | mask
    shots  comma list of shot names, or "all"
    scale  resolution scale, 1.0 = 1440x2560
beauty writes <shot>.png; mask writes <shot>.mask.png (red, green, blue = first, second, third part).
Also writes shots.json (each shot's parts) and points.json.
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


# ---------- dimensions (metres). The ground is cut off at x = X_S and the camera is on the +x side; y runs left to right, z is up from the ground ----------
X_S = 0.0
SNOW = 0.07                               # depth of the snow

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
M_FIR = hazed(island_mat("fir", (0.010, 0.030, 0.012), (0.028, 0.062, 0.024)), 720)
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


# ---------- more materials ----------
def tone_by_object(mat, dark=0.80):
    """each object a slightly different tone (blocks in a wall)"""
    n, l, bs = bsdf_of(mat)
    mul_color(mat, n.new("ShaderNodeObjectInfo").outputs["Random"], dark)
    return mat

def snow_mat(name, rough=0.55):
    b = NB(name, rough)
    drift = b.mrange(b.noise(b.P, 1.3, 2.0), 0.3, 0.7, 0.86, 0.95)
    rgb = b.n.new("ShaderNodeCombineColor")
    b.l.new(b.math("MULTIPLY", drift, 0.965), rgb.inputs[0]); b.l.new(b.math("MULTIPLY", drift, 0.985), rgb.inputs[1]); b.l.new(drift, rgb.inputs[2])
    b.color(rgb.outputs[0])
    try: b.bsdf.inputs["Subsurface Weight"].default_value = 0.0
    except Exception: pass
    b.bump(b.math("ADD", b.math("MULTIPLY", b.noise(b.P, 9.0, 3.0), 0.7), b.math("MULTIPLY", b.noise(b.P, 260.0, 2.0), 0.3)), 0.5, 0.02)
    return b.m

def frozen_soil(name, base):
    """soil that is frozen: paler and greyer, with a frost that follows its lumps"""
    b = NB(name, 0.80)
    big = b.noise(b.P, 5.0, 3.0); mid = b.noise(b.P, 40.0, 3.0); fine = b.noise(b.P, 400.0, 2.0)
    f = b.math("ADD", b.math("ADD", b.mrange(big, 0.3, 0.7, 0.80, 1.10), b.mrange(mid, 0.3, 0.7, -0.12, 0.12)), b.mrange(fine, 0.3, 0.7, -0.08, 0.08))
    bloom = b.mrange(b.noise(b.P, 7.0, 5.0, 0.75), 0.36, 0.78, 0.03, 0.20)           # a bloom of frost: everywhere a little, more in soft patches
    frost = b.math("MAXIMUM", bloom, b.math("MULTIPLY", b.math("GREATER_THAN", b.noise(b.P, 340.0, 2.0, 0.6), 0.685), 0.55))   # and small bright crystals
    rgb = b.n.new("ShaderNodeCombineColor")
    wht = (0.66, 0.72, 0.80)
    for i in range(3):
        soil_i = b.math("MULTIPLY", f, base[i])
        b.l.new(b.math("ADD", soil_i, b.math("MULTIPLY", frost, b.math("SUBTRACT", wht[i], soil_i))), rgb.inputs[i])
    b.color(rgb.outputs[0])
    b.bump(b.math("ADD", b.math("ADD", b.math("MULTIPLY", mid, 0.6), b.math("MULTIPLY", fine, 0.3)), b.math("MULTIPLY", b.noise(b.P, 130.0, 2.0), 0.5)), 0.9, 0.012)
    return b.m

def cmu_mat(name, base=0.37):
    """concrete block: a coarse, open face with small pits, a speckle of light and dark grains, and uneven patches"""
    b = NB(name, 0.95)
    cloud = b.mrange(b.noise(b.P, 3.5, 3.0), 0.30, 0.72, -0.05, 0.05)
    grain = b.mrange(b.noise(b.P, 620.0, 2.0, 0.7), 0.20, 0.80, -0.085, 0.085)
    _, d = b.voronoi(b.P, 210.0)
    pit = b.math("LESS_THAN", d, 0.20)
    val = b.math("SUBTRACT", b.math("ADD", b.math("ADD", base, cloud), grain), b.math("MULTIPLY", pit, 0.13))
    b.color(b.grey(val, (1.0, 0.985, 0.955)))
    h = b.math("SUBTRACT", b.math("ADD", b.math("MULTIPLY", b.noise(b.P, 520.0, 2.0, 0.7), 0.8), b.math("MULTIPLY", b.noise(b.P, 90.0, 2.0), 0.3)), b.math("MULTIPLY", pit, 1.1))
    b.bump(h, 1.0, 0.0045)
    return b.m

M_CMU = tone_by_object(cmu_mat("cmu"), 0.72)
mul_color(M_CMU, pos_noise(M_CMU, 2.2, 0.42, 0.70), 0.84)
mul_color(M_CMU, pos_noise(M_CMU, 1.0, 0.50, 0.78, stretch=(9, 9, 0.9)), 0.86)       # faint streaks down the face
M_MORTAR = concrete("mortar", base=0.22, rough=0.95, grain=1.0)
M_STRAW = island_mat("straw", (0.30, 0.24, 0.12), (0.52, 0.44, 0.24), 0.7)        # dead grass standing out of the snow
M_CAPST = weathered(concrete("capstone", base=0.46, rough=0.8, grain=0.8, pores=0.3), 0.88, 0.9)
M_FOOT = concrete("footing", base=0.235, rough=0.92, grain=1.0, pores=1.0)
mul_color(M_FOOT, pos_noise(M_FOOT, 3.0, 0.40, 0.66), 0.70)                       # cast in a trench: earth-stained and uneven
mul_color(M_FOOT, pos_noise(M_FOOT, 14.0, 0.45, 0.70), (0.80, 0.70, 0.58, 1))
M_SNOW = snow_mat("snow")
M_SNOW_FAR = hazed(snow_mat("snow_far", 0.7), 420)
M_ICE = paint("ice", (0.78, 0.88, 0.96), 0.16)
M_FROZEN = frozen_soil("frozen", (0.118, 0.100, 0.092))
M_FROZEN_TOP = frozen_soil("frozen_top", (0.074, 0.064, 0.060))
M_RAILW = hazed(paint("rail_wood", (0.20, 0.15, 0.10), 0.8, grain=0.9), 500)        # a weathered post-and-rail fence across the field
M_HILL_W = hazed(paint("hill_w", (0.62, 0.66, 0.72), 0.95, grain=0.9), 1150)

# ---------- more materials for the block wall ----------
def metal(name, rgb, rough=0.35, metallic=0.9):
    b = NB(name, rough)
    b.bsdf.inputs["Metallic"].default_value = metallic
    b.color(b.lerp3(b.mrange(b.noise(b.P, 60.0, 3.0), 0.3, 0.7, 0.0, 1.0), tuple(v * 0.80 for v in rgb), rgb))
    b.bump(b.noise(b.P, 500.0, 2.0), 0.2, 0.0004)
    return b.m

M_GROUT = concrete("grout", base=0.25, rough=0.80, grain=1.0)                  # grout in a cell: darker and rougher than the block
mul_color(M_GROUT, pos_noise(M_GROUT, 40.0, 0.40, 0.66), 0.72)
M_WIRE = metal("wire", (0.62, 0.64, 0.67), 0.32)                               # galvanized ladder wire
M_SEAL = paint("sealant", (0.50, 0.47, 0.41), 0.42)                            # the sealant in the control joint
M_CAPO = paint("cap", (0.95, 0.27, 0.02), 0.45)                                # orange caps on the bars
M_BACKFILL = soil("backfill", (0.150, 0.100, 0.060))
M_CMU_I = cmu_mat("cmu_i", 0.36)                                               # blocks on a pallet: one mesh, a tone per block
_n, _l, _bs = bsdf_of(M_CMU_I)
mul_color(M_CMU_I, sock(_n.new("ShaderNodeNewGeometry"), "Random Per Island", out=True), 0.74)
M_PALLET = paint("pallet", (0.36, 0.27, 0.16), 0.8, grain=0.9)
M_SAND = soil("sand", (0.42, 0.34, 0.22))

# ---------- the land: fields, a tree line and hills far off; near ground cut off at x = X_S ----------
XFAR, Y_F, Y_BK, ZDEEP = -160.0, -45.0, 45.0, -16.0
box("field_l", -6000, X_S, -6000, Y_F, ZDEEP, -0.02, M_FIELD, "common")
box("field_r", -6000, X_S, Y_BK, 6000, ZDEEP, -0.02, M_FIELD, "common")
box("field_b", -6000, XFAR, Y_F, Y_BK, ZDEEP, -0.02, M_FIELD, "common")
hills("hills", [(-520, 160, 300, 70), (-640, -260, 340, 95), (-480, -560, 260, 60), (-420, 560, 280, 70), (-900, -40, 420, 120), (-300, 900, 380, 100), (-760, 420, 330, 110)], M_HILL)
NT = int(150 * float(os.environ.get("TREES", 1.0)))            # a wood, far off, where the cameras look: patches of fir along an arc, close enough to read as one edge
for i in range(12):
    a_ = math.radians(108 + i * 5.2); rr = 285.0 + 18.0 * math.sin(i * 1.7)
    cx_, cy_ = rr * math.cos(a_), rr * math.sin(a_) - 3.0
    conifers(f"firs_{i}", NT, (cx_ - 20, cx_ + 20), (cy_ - 20, cy_ + 20), M_FIR, M_TRUNK, seed=3 + i, h=(14.0, 26.0), z=0.0)
FX = -24.0                                                                     # a fence, to give the field some depth
boxes("fence_posts", [(FX - 0.07, FX + 0.07, y - 0.07, y + 0.07, 0.0, 1.35) for y in np.arange(-44.0, 44.1, 2.44)], M_RAILW)
boxes("fence_rails", [(FX - 0.02, FX + 0.02, -44.0, 44.0, z - 0.07, z + 0.07) for z in (0.45, 0.85, 1.22)], M_RAILW)
TOP_T, SUB_B = 0.20, 0.95
def wavy(base, a, ph):
    return [(Y_F + i * 0.5, base + a * math.sin((Y_F + i * 0.5) * 0.55 + ph) + a * 0.5 * math.sin((Y_F + i * 0.5) * 1.7 + ph * 2.1)) for i in range(int((Y_BK - Y_F) / 0.5) + 1)]
T1 = [(Y_F, -SUB_B), (Y_BK, -SUB_B)]; T2 = wavy(-1.75, 0.07, 0.4); T3 = wavy(-3.3, 0.16, 1.7); T4 = wavy(-6.4, 0.22, 2.9); T5 = [(Y_F, ZDEEP), (Y_BK, ZDEEP)]
for nm, top, bot, mat in (("lay_a", T1, T2, M_SOIL), ("lay_b", T2, T3, M_CLAY), ("lay_c", T3, T4, M_ROCK), ("lay_d", T4, T5, M_BED)):
    prism_x(nm, top + bot[::-1], XFAR, X_S, mat, "common")
box("top_s", XFAR, X_S, Y_F, Y_BK, -TOP_T, 0.0, M_TOPSOIL, "common")
box("sub_s", XFAR, X_S, Y_F, Y_BK, -SUB_B, -TOP_T, M_SOIL, "common")
box("thatch", XFAR, X_S, Y_F, Y_BK, 0.0, 0.004, M_THATCH, "common")

# ---------- the wall ----------
MOD, JT = 0.2032, 0.0095                    # the block module (8 in) and the mortar joint (3/8 in)
TH = 0.194                                  # a block is 7 5/8 in thick
Y0, Y1 = -TH / 2, TH / 2                    # the two faces of the wall; the cameras see the -y face
XP = 0.06                                   # below the ground the wall stands a little proud of the cut
NC = 10                                     # courses: two below the ground, seven above it, and the bond beam
KB = NC - 1                                 # the bond beam course
def z_of(k): return (k - 2) * MOD           # the underside of course k (its bed joint); course 2 starts at the ground
ZB, ZTOP = z_of(0), z_of(NC)
def xend(k): return XP - max(0, k - 2) * MOD        # the near end of course k: the wall is racked back half a block a course
XFARW = XP - 70 * MOD                       # the far end of the wall, about 14 m back
XCJ = XP - 16 * MOD                         # the control joint
FS, WEB = 0.032, 0.030                      # face shell and web of a block
BACK = 0.005                                # the mortar is tooled back a little from the face
M_MORTAR = concrete("mortar_joint", base=0.30, rough=0.95, grain=1.0)      # grey mortar, a little darker than the block

def cell_x(j): return XP - MOD / 2 - j * MOD        # the centre of cell j, counted from the near end
BAR_J = [1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53, 57, 61, 65, 69]     # a vertical bar every fourth cell: 32 in apart
R5 = 0.0079                                 # No. 5 bar

def hollow(name, xb, xa, z0, z1, group, low=None):
    """one block with its two cells, from five boxes: two face shells and three webs. low: the webs are cut down to this height (a bond beam unit)"""
    x0, x1 = xb + JT / 2, xa - JT / 2; zb = z0 + JT
    L = x1 - x0; nweb = 3 if L > 0.3 else 2
    items = [(x0, x1, Y0, Y0 + FS, zb, z1), (x0, x1, Y1 - FS, Y1, zb, z1)]
    zt = z1 if low is None else zb + low
    for i in range(nweb):
        xc = x0 + WEB / 2 + i * (L - WEB) / (nweb - 1)
        items.append((xc - WEB / 2, xc + WEB / 2, Y0 + FS - 0.001, Y1 - FS + 0.001, zb, zt))
    ob = boxes(name, items, M_CMU, group)
    bv = ob.modifiers.new("bevel", "BEVEL"); bv.width = 0.003; bv.segments = 2; bv.limit_method = "ANGLE"
    return ob

def joints_of(k):
    xs = {xend(k), XFARW, XCJ}
    x = XP - (k % 2) * MOD
    while x > XFARW + 0.01:
        if x < xend(k) - 0.01: xs.add(round(x, 5))
        x -= 2 * MOD
    return sorted(xs, reverse=True)

wall, first_block, bond_units, mortar = [], {}, [], []
for k in range(NC):
    z0, z1 = z_of(k), z_of(k + 1)
    xs = joints_of(k)
    for i, (xa, xb) in enumerate(zip(xs[:-1], xs[1:])):
        if k == KB:
            bond_units.append(hollow(f"bb_{i}", xb, xa, z0, z1, "common", low=0.075))
        elif k >= 2 and i == 0:
            first_block[k] = hollow(f"blk_{k}_0", xb, xa, z0, z1, "common"); wall.append(first_block[k])
        else:
            wall.append(box(f"blk_{k}_{i}", xb + JT / 2, xa - JT / 2, Y0, Y1, z0 + JT, z1, M_CMU, "common", 0.003))
    # mortar: one block of it behind the faces for the solid run of the course, and a strip under each face shell of a hollow unit
    xm = xs[1] + JT if (k >= 2) else xs[0] - 0.012
    strips = []
    if k == KB:
        for (ya, yb) in ((Y0 + BACK, Y0 + FS - 0.004), (Y1 - FS + 0.004, Y1 - BACK)):
            strips += [(XFARW + 0.004, XCJ - JT / 2 - 0.0004, ya, yb, z0, z1 - 0.004), (XCJ + JT / 2 + 0.0004, xs[0] - JT / 2 - 0.004, ya, yb, z0, z1 - 0.004)]
    else:
        for (xa_, xb_) in ((xm, XCJ + JT / 2 + 0.0004), (XCJ - JT / 2 - 0.0004, XFARW + 0.004)):
            if xa_ > xb_: strips.append((xb_, xa_, Y0 + BACK, Y1 - BACK, z0, z1 - 0.004))
        if k >= 2:
            for (ya, yb) in ((Y0 + BACK, Y0 + FS - 0.004), (Y1 - FS + 0.004, Y1 - BACK)):
                strips.append((xs[1] + JT, xs[0] - JT / 2 - 0.004, ya, yb, z0, z0 + JT))
            strips.append((xs[0] - JT / 2 - WEB, xs[0] - JT / 2 - 0.004, Y0 + FS - 0.004, Y1 - FS + 0.004, z0, z0 + JT))   # and under its end web, so the joint shows full at the end of the wall. No two of these boxes share a face: faces that coincide render black
    mortar.append(boxes(f"mortar_{k}", strips, M_MORTAR, "common"))

# the control joint: a straight joint from top to bottom, filled with sealant on both faces
seal = [box("seal_f", XCJ - JT / 2, XCJ + JT / 2, Y1 - 0.012, Y1 - 0.003, ZB, ZTOP - 0.002, M_SEAL, "common"),
        box("seal_b", XCJ - JT / 2, XCJ + JT / 2, Y0 + 0.003, Y0 + 0.012, ZB, ZTOP - 0.002, M_SEAL, "common")]

# vertical bars: one in every fourth cell, from the footing up into the bond beam; the cells that hold a bar are grouted
vbars, grout_tops, caps = [], {}, []
ZBAR = ZTOP - 0.055
ZBB_ = z_of(KB) + JT
XG = xend(KB) - 5 * MOD - 0.03                              # where the bond beam's grout stops
for j in BAR_J:
    xc = cell_x(j)
    if xc < XFARW + 0.1: continue
    ob = tube(f"vbar_{j}", (xc, 0.0, ZB - 0.12), (xc, 0.0, ZBAR), R5, M_REBAR, "common", seg=14); vbars.append(ob)
    k_out = j + 2                                           # the course whose step this cell comes out of (if any)
    if k_out < KB:
        zt = z_of(k_out + 1) - 0.030                        # the grout stops a little short of the top of the block
        grout_tops[j] = (xc, zt)
        xa_ = XP - j * MOD                                  # the near end of the block whose near cell this is
        box(f"grout_{j}", xa_ - 0.1885, xa_ - 0.0345, Y0 + FS - 0.0005, Y1 - FS + 0.0005, z_of(k_out) + JT, zt, M_GROUT, "common")
        box(f"grout_{j}_b", xa_ - 0.1690, xa_ - 0.0145, Y0 + FS - 0.0005, Y1 - FS + 0.0005, z_of(k_out - 1), z_of(k_out) + JT, M_GROUT, "common")
    elif xc > XG:                                           # under the open part of the bond beam: the grout of this cell shows in the bottom of the channel
        box(f"grout_{j}", xc - 0.078, xc + 0.078, Y0 + FS - 0.0005, Y1 - FS + 0.0005, ZBB_ - 0.03, ZBB_ + 0.004, M_GROUT, "common")
    if k_out < KB:
        caps.append(tube(f"cap_{j}", (xc, 0.0, ZBAR - 0.03), (xc, 0.0, ZBAR + 0.035), 0.026, M_CAPO, "common", seg=20))

# the bond beam: the top course, of units with low webs, two bars along it, filled with grout (which stops short of the near end, so the bars show)
ZBB = z_of(KB) + JT
hbars = [tube(f"hbar_{i}", (xend(KB) + 0.42 + 0.10 * i, y, ZBB + 0.075 + R5), (XFARW + 0.05, y, ZBB + 0.075 + R5), R5, M_REBAR, "common", seg=14) for i, y in enumerate((-0.034, 0.034))]
bb_grout = prism_y("bb_grout", [(XFARW + 0.01, ZBB), (XG + 0.17, ZBB), (XG + 0.05, ZBB + 0.09), (XG, ZTOP - 0.014), (XFARW + 0.01, ZTOP - 0.014)], Y0 + FS - 0.0005, Y1 - FS + 0.0005, M_GROUT, "common")

# joint reinforcement: ladder wire in every other bed joint (16 in apart), running out onto the step below
R9 = 0.0019                                                 # 9 gauge wire
YW = TH / 2 - FS / 2                                        # the side wires lie on the face shells
wires, wire_px = {}, {}
for k in (2, 4, 6, 8):                                      # in the bed joint on top of course k
    zw = z_of(k + 1) + R9 + 0.0006
    xa = xend(k + 1) + 0.155; xb = XFARW + 0.05
    segs = [((xa, -YW, zw), (xb, -YW, zw)), ((xa, YW, zw), (xb, YW, zw))]
    x = xa - 0.03
    while x > xb:
        segs.append(((x, -YW, zw), (x, YW, zw))); x -= 2 * MOD
    wires[k] = bars(f"wire_{k}", segs, R9, M_WIRE, "common", sides=8)
    px = [(xend(k + 1) - 0.002, xa, -YW - 0.007, -YW + 0.007, zw + 0.004, zw + 0.005), (xend(k + 1) - 0.002, xa, YW - 0.007, YW + 0.007, zw + 0.004, zw + 0.005),
          (xa - 0.037, xa - 0.023, -YW, YW, zw + 0.004, zw + 0.005)]
    wire_px[k] = boxes(f"px_wire_{k}", px, BLACK, "proxy")

# the footing: 16 in wide and 8 in thick, with two bars along it; its near end stands out of the cut
XFT = 0.16
foot = box("footing", XFARW - 0.25, XFT, -0.203, 0.203, ZB - MOD, ZB, M_FOOT, "common", 0.008)
box("footing_cut", XFT, XFT + 0.0006, -0.197, 0.197, ZB - MOD + 0.006, ZB - 0.006, M_CUT, "common")
for y in (-0.10, 0.10):
    tube(f"foot_bar_{y}", (XFT - 0.05, y, ZB - MOD + 0.08), (XFT + 0.004, y, ZB - MOD + 0.08), 0.0064, M_BEND, "common", seg=16)

# the ground beside the wall: a strip of bare backfill, then lawn
box("backfill_r", XFARW - 1.0, X_S, Y1 - 0.01, 0.62, 0.0, 0.010, M_BACKFILL, "common")
box("backfill_l", XFARW - 1.0, X_S, -0.62, Y0 + 0.01, 0.0, 0.010, M_BACKFILL, "common")
def grass_fade(name, x0, x1, y0, y1, z, seed, c=(2.0, -3.0), d0=5.0, n0=20000, dmax=42.0, keep=None):
    """a lawn seen from near c: as many blades to the square metre as the distance asks for (n0 up to d0, then falling with the square
    of the distance), and the blades larger further off, so the lawn looks the same all the way and no patch of it shows an edge"""
    rng = np.random.default_rng(seed); k = float(os.environ.get("GRASS", 1.0))
    edges = [0.0, d0, 8.0, 13.0, 21.0, 30.0, dmax]
    P = []
    for da, db in zip(edges[:-1], edges[1:]):
        xa, xb = max(x0, c[0] - db), min(x1, c[0] + db); ya, yb = max(y0, c[1] - db), min(y1, c[1] + db)
        if xa >= xb or ya >= yb: continue
        nmax = n0 * min(1.0, (d0 / max(da, d0)) ** 2) * k
        n = int((xb - xa) * (yb - ya) * nmax)
        gx = rng.uniform(xa, xb, n); gy = rng.uniform(ya, yb, n)
        d = np.hypot(gx - c[0], gy - c[1])
        ok = (d >= da) & (d < db) & (rng.random(n) < (np.minimum(1.0, (d0 / np.maximum(d, d0)) ** 2) * n0 * k / nmax))
        if keep is not None: ok &= keep(gx, gy)
        P.append(np.stack([gx[ok], gy[ok], d[ok]], 1))
    P = np.concatenate(P); n = len(P); gx, gy = P[:, 0], P[:, 1]
    sc = np.clip((P[:, 2] / d0) ** 0.8, 1.0, 3.4)
    ang = rng.uniform(0, 2 * math.pi, n); wd = rng.uniform(0.0035, 0.0065, n) * sc; ht = rng.uniform(0.030, 0.075, n) * sc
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
    print("grass blades", name, n, flush=True)
    return reg(ob, "common")

def off_wall(gx, gy): return (np.abs(gy) > 0.60) | (gx < XFARW - 1.0)        # not on the wall or on the backfill beside it
grass_fade("lawn", -45.0, X_S - 0.006, -9.0, 40.0, 0.0, 11, keep=off_wall)
random.seed(4)
clods = []                                                   # clods of earth on the backfill
for _ in range(420):
    x = random.uniform(XFARW, X_S - 0.03); y = random.choice((-1, 1)) * random.uniform(TH / 2 + 0.03, 0.60); s = random.uniform(0.008, 0.028)
    clods.append((x - s, x + s, y - s * 0.8, y + s * 0.8, 0.008, 0.010 + s * 0.9))
ob = boxes("clods", clods, M_BACKFILL, "common"); bv = ob.modifiers.new("bevel", "BEVEL"); bv.width = 0.004; bv.segments = 2

# the site: pallets of block, a pile of sand and a mortar board, behind the wall and further along it
def pallet(name, x, y, rot, layers=5, seed=1):
    random.seed(seed); items = []
    L, Wd, Hh = 0.397, 0.194, 0.194
    for lz in range(layers):
        for ix in range(3):
            for iy in range(5 if lz < layers - 1 else random.randint(2, 5)):
                if lz % 2 == 0: a = (ix * (L + 0.004), iy * (Wd + 0.004), L, Wd)
                else: a = (iy * (Wd + 0.004) * 1.21, ix * (L + 0.004) * 0.83, Wd, L)
                items.append((a[0], a[0] + a[2], a[1], a[1] + a[3], 0.14 + lz * (Hh + 0.001), 0.14 + lz * (Hh + 0.001) + Hh))
    ob = boxes(name, items, M_CMU_I, "common"); ob.matrix_world = Matrix.Translation((x, y, 0.0)) @ Matrix.Rotation(rot, 4, "Z")
    bv = ob.modifiers.new("bevel", "BEVEL"); bv.width = 0.003; bv.segments = 1
    pl = boxes(name + "_p", [(-0.03, 1.23, -0.03, 1.03, 0.0, 0.022), (-0.03, 1.23, -0.03, 1.03, 0.118, 0.14)] + [(-0.03, 1.23, yy, yy + 0.09, 0.022, 0.118) for yy in (-0.03, 0.455, 0.94)], M_PALLET, "common")
    pl.matrix_world = ob.matrix_world.copy()
pallet("pallet_a", -4.6, 2.3, 0.25, 5, 1)
pallet("pallet_b", -7.0, 2.0, -0.12, 4, 2)
pallet("pallet_c", -10.5, -3.4, 0.4, 5, 3)
bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0, matrix=Matrix.Translation((-8.6, 3.6, -0.16)) @ Matrix.Diagonal((1.5, 1.2, 0.50, 1.0)))
me = bpy.data.meshes.new("sand"); bm.to_mesh(me); bm.free()
for p_ in me.polygons: p_.use_smooth = True
ob = bpy.data.objects.new("sand", me); col.objects.link(ob); me.materials.append(M_SAND); reg(ob, "common")

# ---------- stand-ins for the mask ----------
YPX = Y0 - 0.003
KJ = 6                                                       # the joints that are lit: the bed joint under course 6 and a head joint in it
joint_px = [boxes("px_joints", [(xend(KJ) - 5.0 * MOD, xend(KJ) - 0.01, YPX, YPX + 0.001, z_of(KJ) - 0.010, z_of(KJ) + JT + 0.010),
                                (xend(KJ) - 2 * MOD - 0.014, xend(KJ) - 2 * MOD + 0.014, YPX, YPX + 0.001, z_of(KJ) + JT + 0.010, z_of(KJ + 1) + 0.004)], BLACK, "proxy")]
cj_px = [box("px_cj", XCJ - 0.022, XCJ + 0.022, YPX, YPX + 0.001, 0.0, ZTOP, BLACK, "proxy")]
GJ = 1                                                       # the grouted cell that the video points at: the nearer of the two
gx, gz = grout_tops[GJ]
grout_px = [box("px_grout", XP - GJ * MOD - 0.1885, XP - GJ * MOD - 0.0345, Y0 + FS, Y1 - FS, gz + 0.001, gz + 0.002, BLACK, "proxy")]
vbar_px = [tube(f"px_vbar_{j}", (cell_x(j), 0.0, grout_tops[j][1]), (cell_x(j), 0.0, ZBAR + 0.035), 0.013, BLACK, "proxy", seg=12) for j in grout_tops]

PARTS = {"block": [first_block[5]], "joints": joint_px, "wire": [wire_px[6]], "vbars": vbar_px, "grout": grout_px,
         "bond": bond_units + [bb_grout] + hbars, "cj": cj_px}
POINTS = {"top": (xend(KB), 0.0, ZTOP), "grade": (XP, Y1, 0.0), "foot": (XFT, 0.0, ZB - MOD)}

# ---------- shots ----------
ALL = ("common",)
STEP = dict(pos=(1.1, -1.9, 2.2), look=(-0.85, 0.0, 1.0), lens=34, fstop=8.0)
SHOT = {
    "hero":   dict(pos=(3.9, -4.3, 2.45), look=(-0.75, 0.0, 1.07), lens=23, fstop=2.5, parts=["vbars", "bond", "block"]),
    "step":   dict(STEP, parts=["block", "joints", "wire"]),
    "step_b": dict(STEP, parts=["grout", "vbars"], mask_only=True),
    "top":    dict(pos=(0.5, -1.0, 2.75), look=(-2.1, 0.0, 1.58), lens=36, fstop=8.0, parts=["bond"]),
    "face":   dict(pos=(XCJ + 1.5, -2.7, 1.30), look=(XCJ - 0.18, 0.0, 0.86), lens=30, fstop=5.6, parts=["cj"]),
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
    sun = [float(v) for v in os.environ.get("SUN", "8.0,-3.0,6.1").split(",")]      # from the near end and a little from the camera's side: it rakes along the face and lights the steps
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
cam_d.sensor_fit = "VERTICAL"; cam_d.sensor_height = 36; cam_d.clip_start = 0.05; cam_d.clip_end = 5000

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
