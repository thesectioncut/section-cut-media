"""What happens when a footing is too shallow: 3D scene (Blender as a Python module, Cycles on CPU).

A "why" explainer, wrong and right. Two concrete block walls, the same, side by side in a lawn that is cut off on one
plane in front of them, so the cut shows the ground they stand in. Wall A is on a footing whose underside is 12 in
down; wall B's block goes on down to a footing 48 in down. The frost line in this picture is 36 in down.

Versions, picked with `show` on a shot, on the same cameras:
  SUMMER  lawn, brown soil, both walls plumb
  FROZEN  snow on the ground and on the walls; the soil above the frost line frozen (paler, with thin streaks of ice)
  HEAVED  the same, with `heave` on the shot: layers of ice have grown under wall A's footing; the wall has broken along
          a stepped crack through its joints, and each half is lifted and turned about its outer end, so the middle is
          highest and the crack is widest at the top. Wall B has not moved.

Built on scene_retwall.py (the land cut on a plane, the soil layers, the grass, daylight). Has snow (a base and a top
with gentle drifts), a frozen-soil material, ice as thin boxes on the cut face, blocks laid course by course with their
own mortar (so a group of them can move), `MOVE_L` and `MOVE_R` (the objects of each half of wall A) and `MOVED`
(points that go with them).

Usage:
  python3 scene_frost.py <out_dir> <mode> <shots> [scale] [samples]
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
M_FIR = hazed(island_mat("fir", (0.010, 0.030, 0.012), (0.028, 0.062, 0.024)), 430)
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

# ---------- the land: far fields, a tree line and hills; near ground in summer and in winter ----------
XFAR, Y_F, Y_BK, ZDEEP = -160.0, -45.0, 45.0, -16.0
for grp, mat, hmat in (("summer", M_FIELD, M_HILL), ("winter", M_SNOW_FAR, M_HILL_W)):
    box(f"field_l_{grp}", -6000, X_S, -6000, Y_F, ZDEEP, -0.02 if grp == "summer" else SNOW - 0.01, mat, grp)
    box(f"field_r_{grp}", -6000, X_S, Y_BK, 6000, ZDEEP, -0.02 if grp == "summer" else SNOW - 0.01, mat, grp)
    box(f"field_b_{grp}", -6000, XFAR, Y_F, Y_BK, ZDEEP, -0.02 if grp == "summer" else SNOW - 0.01, mat, grp)
    hl = hills(f"hills_{grp}", [(-520, 160, 300, 70), (-640, -260, 340, 95), (-480, -560, 260, 60), (-420, 560, 280, 70), (-900, -40, 420, 120)], hmat)
    GROUP["common"].remove(hl); reg(hl, grp)
NT = int(430 * float(os.environ.get("TREES", 1.0)))            # a forest edge, far off, where the cameras look. Built in five lots: one big mesh of cones gets slow to build
for i in range(5):
    conifers(f"firs_{i}", NT // 5, (-380, -230), (-10, 300), M_FIR, M_TRUNK, seed=3 + i, h=(12.0, 24.0), z=0.0)

FX = -13.0                                                                     # a fence, to give the field some depth
boxes("fence_posts", [(FX - 0.07, FX + 0.07, y - 0.07, y + 0.07, 0.0, 1.35) for y in np.arange(-44.0, 44.1, 2.44)], M_RAILW)
boxes("fence_rails", [(FX - 0.02, FX + 0.02, -44.0, 44.0, z - 0.07, z + 0.07) for z in (0.45, 0.85, 1.22)], M_RAILW)
# the ground, cut off at x = X_S (the cut faces the camera). Below the frost line it is the same in every version
FROST = 0.914                              # the frost line in this picture: 36 in down
TOP_T = 0.20
def wavy(base, a, ph):
    return [(Y_F + i * 0.5, base + a * math.sin((Y_F + i * 0.5) * 0.55 + ph) + a * 0.5 * math.sin((Y_F + i * 0.5) * 1.7 + ph * 2.1)) for i in range(int((Y_BK - Y_F) / 0.5) + 1)]
T1 = [(Y_F, -FROST), (Y_BK, -FROST)]; T2 = wavy(-1.75, 0.07, 0.4); T3 = wavy(-3.3, 0.16, 1.7); T4 = wavy(-6.4, 0.22, 2.9); T5 = [(Y_F, ZDEEP), (Y_BK, ZDEEP)]
for nm, top, bot, mat in (("lay_a", T1, T2, M_SOIL), ("lay_b", T2, T3, M_CLAY), ("lay_c", T3, T4, M_ROCK), ("lay_d", T4, T5, M_BED)):
    prism_x(nm, top + bot[::-1], XFAR, X_S, mat, "common")
# summer: topsoil, subsoil, lawn
box("top_s", XFAR, X_S, Y_F, Y_BK, -TOP_T, 0.0, M_TOPSOIL, "summer")
box("sub_s", XFAR, X_S, Y_F, Y_BK, -FROST, -TOP_T, M_SOIL, "summer")
box("thatch", XFAR, X_S, Y_F, Y_BK, 0.0, 0.004, M_THATCH, "summer")
for ob in (grass("grass_1", X_S - 3.4, X_S, -4.6, 4.6, 0.0, seed=11), grass("grass_2", -13.0, X_S - 3.4, -7.0, 7.0, 0.0, per_m2=7000, seed=13, scale=1.3),
           grass("grass_3", -30.0, -13.0, -14.0, 14.0, 0.0, per_m2=1100, seed=14, scale=2.1)):
    GROUP["common"].remove(ob); reg(ob, "summer")
# winter: the same ground frozen down to the frost line, with thin layers of ice in it, under snow
box("top_w", XFAR, X_S, Y_F, Y_BK, -TOP_T, 0.0, M_FROZEN_TOP, "winter")
box("sub_w", XFAR, X_S, Y_F, Y_BK, -FROST, -TOP_T, M_FROZEN, "winter")
box("snow_base", XFAR, X_S, Y_F, Y_BK, 0.0, SNOW - 0.012, M_SNOW, "winter")
rng = np.random.default_rng(5)
nx, ny = 300, 400                                                              # the snow's top near the cut: gentle drifts
gx = np.linspace(-15.0, X_S, nx); gy = np.linspace(-10.0, 10.0, ny)
GX, GY = np.meshgrid(gx, gy, indexing="ij")
GZ = SNOW - 0.012 + 0.012 * (1 + np.sin(GX * 1.9 + 0.6 * np.sin(GY * 1.3)) * np.cos(GY * 1.4 + 0.5)) + 0.006 * np.sin(GX * 7.0 + GY * 5.0) + 0.004 * rng.random(GX.shape)
edge = np.minimum(np.minimum(GX + 15.0, 10.0 - np.abs(GY)), 1.0).clip(0, 1); GZ = (SNOW - 0.011) + (GZ - (SNOW - 0.011)) * edge
verts = np.stack([GX, GY, GZ], -1).reshape(-1, 3)
idx = np.arange(nx * ny).reshape(nx, ny)
faces = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
me = bpy.data.meshes.new("snow_top"); me.from_pydata(verts.tolist(), [], faces.tolist()); me.update()
for p in me.polygons: p.use_smooth = True
snow_top = bpy.data.objects.new("snow_top", me); col.objects.link(snow_top); me.materials.append(M_SNOW); reg(snow_top, "winter")
for nm, x0, x1, y0, y1, dens, sc in (("tufts_1", X_S - 3.4, X_S, -4.6, 4.6, 420, 1.7), ("tufts_2", -12.0, X_S - 3.4, -7.0, 7.0, 90, 2.2)):
    ob = grass(nm, x0, x1, y0, y1, SNOW - 0.045, per_m2=dens / max(0.02, float(os.environ.get("GRASS", 1.0))), seed=21, scale=sc)
    ob.data.materials[0] = M_STRAW; GROUP["common"].remove(ob); reg(ob, "winter")
random.seed(9)
ice = []
for _ in range(150):                                                           # ice lenses seen on the cut: thin white streaks, more of them higher up
    yy = random.uniform(-4.2, 4.2); zz = -0.05 - (FROST - 0.09) * random.random() ** 1.5
    ln = random.uniform(0.06, 0.42); th = random.uniform(0.0018, 0.0055)
    ice.append((X_S - 0.02, X_S + 0.0025, yy - ln / 2, yy + ln / 2, zz - th / 2, zz + th / 2))
boxes("ice_streaks", ice, M_ICE, "winter")

# ---------- the two walls: concrete block, three blocks long, on strip footings. A is the shallow one, B the deep one ----------
MOD, JT = 0.2032, 0.0095                    # the block module (8 in) and the mortar joint (3/8 in)
XW0, XW1 = X_S + 0.05 - 0.194, X_S + 0.05   # a wall is 7 5/8 in thick and stands 2 in proud of the cut
XF0, XF1 = (XW0 + XW1) / 2 - 0.203, (XW0 + XW1) / 2 + 0.203       # a footing is 16 in wide
WL = 6 * MOD                                # 4 ft long
YA0, YB0 = -0.18 - WL, 0.18
ZTOP = 5 * MOD                              # the top of the block: five courses above the ground
FA_BOT, FB_BOT = -0.305, -1.219             # the underside of each footing: 12 in and 48 in down
FT_T = MOD                                  # footings 8 in thick
CAP_T = 0.057

def course(y0, z0, z1, even):
    """the blocks of one course as (ya, yb): three whole blocks, or a half, two wholes and a half"""
    if even: cuts = [0.0, MOD, 3 * MOD, 5 * MOD, 6 * MOD]
    else: cuts = [0.0, 2 * MOD, 4 * MOD, 6 * MOD]
    return [(y0 + a, y0 + b_) for a, b_ in zip(cuts[:-1], cuts[1:])]

def block(name, ya, yb, z0, z1, group):
    b1 = box(name, XW0, XW1, ya + JT / 2, yb - JT / 2, z0 + JT / 2, z1 - JT / 2, M_CMU, group, 0.0035)
    b2 = box(name + "_m", XW0 + 0.007, XW1 - 0.007, ya, yb, z0, z1, M_MORTAR, group)
    return [b1, b2]

CRACK = {True: 3 * MOD, False: 4 * MOD}       # where the crack crosses a course, from the wall's left end: it steps from joint to joint
wall_a, wall_b, MOVE_L, MOVE_R = [], [], [], []
# wall A: a half-high course below the ground, on the footing, then five courses
zs = [(FA_BOT + FT_T, 0.0)] + [(k * MOD, (k + 1) * MOD) for k in range(5)]
for k, (z0, z1) in enumerate(zs):
    even = k % 2 == 1
    for i, (ya, yb) in enumerate(course(YA0, z0, z1, even)):
        left = (ya + yb) / 2 < YA0 + CRACK[even]
        obs = block(f"a_{k}_{i}", ya, yb, z0, z1, "wa")
        wall_a += obs; (MOVE_L if left else MOVE_R).extend(obs)
Y_SPLIT = YA0 + 3.5 * MOD
for nm, ya, yb, mv in (("l", YA0 - 0.10, Y_SPLIT, MOVE_L), ("r", Y_SPLIT, YA0 + WL + 0.10, MOVE_R)):
    mv.append(box(f"foot_a_{nm}", XF0, XF1, ya, yb, FA_BOT, FA_BOT + FT_T, M_FOOT, "wa", 0.01))
    mv.append(box(f"cap_a_{nm}", XW0 - 0.03, XW1 + 0.03, (YA0 - 0.02) if nm == "l" else YA0 + 3 * MOD + 0.004, (YA0 + 3 * MOD - 0.004) if nm == "l" else YA0 + WL + 0.02, ZTOP, ZTOP + CAP_T, M_CAPST, "wa", 0.006))
    sn = box(f"snow_a_{nm}", XW0 - 0.035, XW1 + 0.035, (YA0 - 0.025) if nm == "l" else YA0 + 3 * MOD + 0.006, (YA0 + 3 * MOD - 0.006) if nm == "l" else YA0 + WL + 0.025, ZTOP + CAP_T, ZTOP + CAP_T + 0.05, M_SNOW, "wa_snow", 0.02)
    mv.append(sn)
    # the ice that has grown under this half of the footing: layers of ice with soil between them, seen on the cut
    lay = []
    for j in range(6):
        z1_ = FA_BOT - 0.002 - j * 0.0135
        lay.append((XF0, X_S + 0.004, ya + 0.01, yb - 0.01, z1_ - 0.0075, z1_))
    lens = boxes(f"lens_{nm}", lay, M_ICE, "lens"); mv.append(lens)
    mv.append(box(f"lens_bed_{nm}", XF0, X_S + 0.003, ya + 0.01, yb - 0.01, FA_BOT - 0.085, FA_BOT, M_FROZEN, "lens"))
foot_a = [bpy.data.objects["foot_a_l"], bpy.data.objects["foot_a_r"]]
lenses = [bpy.data.objects["lens_l"], bpy.data.objects["lens_r"]]
# wall B: five courses below the ground and five above, on a footing 48 in down
for k in range(10):
    z0 = FB_BOT + FT_T + k * MOD
    for i, (ya, yb) in enumerate(course(YB0, z0, z0 + MOD, k % 2 == 1)):
        wall_b += block(f"b_{k}_{i}", ya, yb, z0, z0 + MOD, "common")
foot_b = [box("foot_b", XF0, XF1, YB0 - 0.10, YB0 + WL + 0.10, FB_BOT, FB_BOT + FT_T, M_FOOT, "common", 0.01)]
for nm, ya, yb in (("l", YB0 - 0.02, YB0 + 3 * MOD - 0.004), ("r", YB0 + 3 * MOD + 0.004, YB0 + WL + 0.02)):
    box(f"cap_b_{nm}", XW0 - 0.03, XW1 + 0.03, ya, yb, ZTOP, ZTOP + CAP_T, M_CAPST, "common", 0.006)
    box(f"snow_b_{nm}", XW0 - 0.035, XW1 + 0.035, ya - 0.005, yb + 0.005, ZTOP + CAP_T, ZTOP + CAP_T + 0.05, M_SNOW, "winter", 0.02)

# the heave: wall A breaks along the stepped crack, and each half is lifted and turned about its outer end, so the middle rises most
LIFT, TURN_A = 0.035, math.radians(2.2)
P_L = Vector((0.0, YA0 - 0.10, FA_BOT)); P_R = Vector((0.0, YA0 + WL + 0.10, FA_BOT))
M_L = Matrix.Translation((0, 0, LIFT)) @ Matrix.Translation(P_L) @ Matrix.Rotation(TURN_A, 4, "X") @ Matrix.Translation(-P_L)
M_R = Matrix.Translation((0, 0, LIFT)) @ Matrix.Translation(P_R) @ Matrix.Rotation(-TURN_A, 4, "X") @ Matrix.Translation(-P_R)

# ---------- stand-ins for the mask ----------
XP = X_S + 0.0045
frozen_px = [box("px_frozen", XP, XP + 0.001, -6.0, 6.0, -FROST, 0.0, BLACK, "proxy")]
unfrozen_px = [box("px_unfrozen", XP, XP + 0.001, -6.0, 6.0, -3.2, -FROST, BLACK, "proxy")]
lens_px = [box("px_lens", XP + 0.002, XP + 0.003, YA0 - 0.10, YA0 + WL + 0.10, FA_BOT - 0.09, FA_BOT, BLACK, "proxy")]

PARTS = {"frozen": frozen_px, "unfrozen": unfrozen_px, "wall_a": wall_a, "wall_b": wall_b, "foot_a": foot_a, "foot_b": foot_b, "lens": lens_px}
YAM, YBM = YA0 + WL / 2, YB0 + WL / 2
POINTS = {
    "a_foot": (XF1, YAM, FA_BOT + FT_T / 2), "b_foot": (XF1, YBM, FB_BOT + FT_T / 2), "a_foot_bot": (XF1, YAM, FA_BOT), "b_foot_bot": (XF1, YBM, FB_BOT),
    "a_top": (XW1, YAM, ZTOP + CAP_T), "b_top": (XW1, YBM, ZTOP + CAP_T), "a_mid": (XW1, YAM, ZTOP / 2), "b_mid": (XW1, YBM, ZTOP / 2),
    "a_grade": (XW1, YAM, 0.0), "b_grade": (XW1, YBM, 0.0), "a_under": (X_S, YAM, FA_BOT - 0.12), "b_under": (X_S, YBM, FB_BOT - 0.12),
    "a_l": (XF1, YA0 - 0.10, FA_BOT), "a_r": (XF1, YA0 + WL + 0.10, FA_BOT), "b_l": (XF1, YB0 - 0.10, FB_BOT), "b_r": (XF1, YB0 + WL + 0.10, FB_BOT),
    "frost_l": (X_S, -2.6, -FROST), "frost_r": (X_S, 2.6, -FROST), "frost_m": (X_S, 0.0, -FROST), "grade_l": (X_S, -2.6, 0.0), "grade_r": (X_S, 2.6, 0.0),
    "grade_m": (X_S, 0.0, 0.0), "a_crack": (XW1, Y_SPLIT, ZTOP * 0.6), "a_wall_l": (XW1, YA0, ZTOP / 2), "a_wall_r": (XW1, YA0 + WL, ZTOP / 2),
    "a_dim0": (XF1, YA0 + WL + 0.19, 0.0), "a_dim1": (XF1, YA0 + WL + 0.19, FA_BOT), "b_dim0": (XF1, YB0 + WL + 0.24, 0.0), "b_dim1": (XF1, YB0 + WL + 0.24, FB_BOT),   # a dimension beside each wall: the ground, and the underside of its footing
}
MOVED = {"a_foot": M_L, "a_foot_bot": M_L, "a_top": M_L, "a_mid": M_L, "a_l": M_L, "a_r": M_R, "a_crack": M_L, "a_wall_l": M_L, "a_wall_r": M_R}   # in a heaved shot these go with their half of the wall

# ---------- shots ----------
SUMMER, FROZEN, HEAVED = ("common", "summer", "wa"), ("common", "winter", "wa", "wa_snow"), ("common", "winter", "wa", "wa_snow", "lens")
ALL = SUMMER
HERO = dict(pos=(7.0, -3.4, 2.6), look=(0.0, 0.10, 0.0), lens=30, fstop=2.8)
CLOSE = dict(pos=(3.5, -2.2, 0.55), look=(0.05, YAM, -0.19), lens=30, fstop=5.6)
SHOT = {
    "hero":       dict(HERO, show=HEAVED, heave=True, parts=["wall_a", "wall_b", "frozen"]),
    "hero_sum":   dict(HERO, show=SUMMER, parts=["foot_a", "foot_b", "unfrozen"]),
    "hero_frz":   dict(HERO, show=FROZEN, parts=["frozen", "foot_a", "foot_b"]),
    "close_frz":  dict(CLOSE, show=FROZEN, parts=["foot_a", "frozen"]),
    "close_fail": dict(CLOSE, show=HEAVED, heave=True, parts=["foot_a", "lens"]),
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
    sun = [float(v) for v in os.environ.get("SUN", "5.0,-9.0,4.0").split(",")]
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
    hv = bool(s.get("heave"))
    for o in MOVE_L: o.matrix_world = M_L if hv else Matrix.Identity(4)
    for o in MOVE_R: o.matrix_world = M_R if hv else Matrix.Identity(4)
    bpy.context.view_layer.update()
    pts = {}
    for k, p in POINTS.items():
        p = (MOVED[k] @ Vector(p)) if (hv and k in MOVED) else Vector(p)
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
