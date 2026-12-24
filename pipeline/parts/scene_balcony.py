"""Why a balcony's rebar is on top: 3D scene (Blender as a Python module, Cycles on CPU).

A concrete balcony that cantilevers 5 ft from a piece of building: a wall below, the floor slab running back
inside, a short piece of wall above and a steel guard. On the near side the slab's concrete is cut away, so
the top bars show: No. 5 bars running from the floor slab, over the wall, out to the tip, tied to No. 4
distribution bars underneath them.

Three versions of the slab share the same cameras:
  cut    the cut-away with the steel showing (hook, the stretch/squeeze picture, the bars, the anchorage)
  solid  the same balcony whole and with no steel in it
  solid + sag  that plain balcony cracked open at the top by the wall and hanging down (what plain concrete does)

Usage:
  python3 scene_balcony.py <out_dir> <mode> <shots> [scale] [samples]
    mode   beauty | mask
    shots  comma list of shot names, or "all"
    scale  resolution scale, 1.0 = 1440x2560
beauty writes <shot>.png; mask writes <shot>.mask.png (red, green, blue = first, second, third part).
Also writes shots.json (each shot's parts) and points.json (named 3D points as pixels of each still at scale 1).
"""
import sys, os, json, math, random
import bpy, bmesh
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view

OUT = sys.argv[1]
MODE = sys.argv[2]
SHOTS = sys.argv[3]
SCALE = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else (64 if MODE == "beauty" else 8)
os.makedirs(OUT, exist_ok=True)

# ---------- dimensions (metres). x runs out from the building, y along its face, z is up ----------
WID = 2.30                            # width of the piece
Y_CUT = 0.86                          # the slab's concrete is cut away from y = 0 to here
T = 0.203                             # slab: 8 in thick
Z_B = 1.30; Z_T = Z_B + T             # underside and top of the slab
LC = 1.524                            # the balcony: a 5 ft cantilever
WALL = 0.203                          # the wall below: 8 in
X_IN = -1.75                          # how far the floor slab runs back inside
X_BK = -0.98                          # on the near side the floor slab is cut back to here; the bars run into it
R5 = 0.0079                           # No. 5 bar: 5/8 in across
R4 = 0.00635                          # No. 4 bar: 1/2 in across
COVER = 0.038                         # 1 1/2 in of concrete over the top bars
Z_MAIN = Z_T - COVER - R5             # centre of the top (main) bars
Z_DIST = Z_MAIN - R5 - R4             # distribution bars, tied under them
SP_MAIN = 0.152                       # main bars 6 in apart
SP_DIST = 0.305                       # distribution bars 12 in apart
GUARD_H = 1.067                       # guard: 42 in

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

BLACK = emission("black", (0, 0, 0))
KEY = [emission("key_r", (1, 0, 0)), emission("key_g", (0, 1, 0)), emission("key_b", (0, 0, 1))]

M_FLOOR = concrete("floor", base=0.33, rough=0.6, grain=0.4)
M_ROOM = paint("room", (0.44, 0.67, 0.92), 0.9)                            # pale sky blue: grey concrete reads well on it
M_CONC = concrete("concrete", base=0.26, rough=0.78, grain=1.0, pores=1.0)
M_CUT = cut_concrete("cut")
M_REBAR = rebar_mat("rebar")
M_WIRE = paint("tie_wire", (0.05, 0.05, 0.055), 0.45)
M_STUCCO = paint("stucco", (0.86, 0.83, 0.77), 0.85, grain=0.5)
M_GUARD = paint("guard", (0.035, 0.038, 0.042), 0.42, coat=0.3)
M_GLASS = paint("glass", (0.03, 0.05, 0.07), 0.06, coat=1.0)
M_FRAME = paint("frame", (0.07, 0.07, 0.075), 0.4)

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

# ---------- room ----------
box("floor", -9, 12, -14, 10, -0.2, 0.0, M_FLOOR, "common")
box("wall_side", -5.45, -5.2, -14, 10, 0.0, 18.0, M_ROOM, "common")
box("wall_back", -5.45, 14, 5.2, 5.45, 0.0, 18.0, M_ROOM, "common")

# ---------- the building: the wall below, a piece of wall above ----------
wall = box("wall", -WALL, 0.0, Y_CUT, WID, 0.0, Z_B, M_CONC, "common", 0.004)                  # cut on the same plane as the slab
wall_skin = box("wall_skin", -WALL + 0.001, -0.001, Y_CUT - 0.0015, Y_CUT, 0.0, Z_B, M_CUT, "cut")
wall_near = box("wall_near", -WALL, 0.0, 0.0, Y_CUT, 0.0, Z_B, M_CONC, "solid", 0.004)              # the rest of the wall, for the whole balcony
wall_in = box("wall_in", X_IN, X_IN + WALL, 0.0, WID, 0.0, Z_B, M_CONC, "common", 0.004)          # the next wall inside: the floor slab spans between the two
UH = 1.32                                # the wall above is cut off at this height
D0, D1 = Y_CUT + 0.42, WID - 0.30        # a glass door onto the balcony
box("upper_a", -WALL, 0.0, Y_CUT, D0, Z_T, Z_T + UH, M_STUCCO, "common", 0.003)
box("upper_b", -WALL, 0.0, D1, WID, Z_T, Z_T + UH, M_STUCCO, "common", 0.003)
box("door_glass", -0.115, -0.105, D0, D1, Z_T + 0.05, Z_T + UH, M_GLASS, "common")
box("door_sill", -0.15, -0.05, D0, D1, Z_T, Z_T + 0.05, M_FRAME, "common", 0.002)
for k_, yy_ in enumerate((D0, (D0 + D1) / 2 - 0.02, D1 - 0.04)):
    box(f"door_stile_{k_}", -0.14, -0.08, yy_, yy_ + 0.04, Z_T + 0.05, Z_T + UH, M_FRAME, "common", 0.002)

# ---------- cut version: the slab with the near side's concrete taken away ----------
slab_far = box("slab_far", X_IN, LC, Y_CUT, WID, Z_B, Z_T, M_CONC, "cut", 0.003)
slab_back = box("slab_back", X_IN, X_BK, 0.0, Y_CUT + 0.001, Z_B, Z_T, M_CONC, "cut", 0.003)
SK = 0.0015
skin_y = box("skin_y", X_BK, LC - 0.002, Y_CUT - SK, Y_CUT, Z_B + 0.001, Z_T - 0.001, M_CUT, "cut")          # the long cut face
skin_x = box("skin_x", X_BK, X_BK + SK, 0.002, Y_CUT - SK, Z_B + 0.001, Z_T - 0.001, M_CUT, "cut")           # the face the bars run into

main_bars, dist_bars = [], []
ys = []
y = 0.062
while y < Y_CUT - 0.02:
    ys.append(y); y += SP_MAIN
for k, y in enumerate(ys):
    main_bars.append(tube(f"main_{k}", (X_BK - 0.25, y, Z_MAIN), (LC - 0.05, y, Z_MAIN), R5, M_REBAR, "cut"))
xs = []
x = LC - 0.13
while x > X_BK + 0.06:
    xs.append(x); x -= SP_DIST
for k, x in enumerate(xs):
    dist_bars.append(tube(f"dist_{k}", (x, 0.045, Z_DIST), (x, Y_CUT + 0.20, Z_DIST), R4, M_REBAR, "cut", 20))
bm = bmesh.new()
random.seed(3)
for x in xs:
    for y in ys:
        zc = (Z_MAIN + Z_DIST) / 2
        s = random.choice((1, -1))
        ring(bm, (x, y, zc), (1, s, 0), 0.0168, 0.0011)
        ring(bm, (x + 0.002, y, zc), (1, -s, 0.25), 0.0172, 0.0011)
me = bpy.data.meshes.new("ties"); bm.to_mesh(me); bm.free()
ties = bpy.data.objects.new("ties", me); col.objects.link(ties); me.materials.append(M_WIRE); reg(ties, "cut")

# ---------- solid version: the whole slab, no steel, in two pieces that meet along a crack line by the wall ----------
HX, HZ = 0.016, Z_B + 0.052             # the hinge: below it the concrete is squeezed and stays shut
crack = [(0.000, Z_T), (0.013, Z_T - 0.028), (-0.007, Z_T - 0.058), (0.012, Z_T - 0.090), (0.000, Z_T - 0.120), (HX, HZ)]
cant = prism_y("cant", crack + [(HX, Z_B), (LC, Z_B), (LC, Z_T)], 0.0, WID, M_CONC, "solid")
back = prism_y("back", [(X_IN, Z_B), (HX, Z_B)] + crack[::-1] + [(X_IN, Z_T)], 0.0, WID, M_CONC, "solid")

# ---------- the guard, on the far half of the balcony ----------
guard = []
def bar_box(name, x0, x1, y0, y1, z0, z1): guard.append(box(name, x0, x1, y0, y1, z0, z1, M_GUARD, "common", 0.002))
gx = LC - 0.075; gy = WID - 0.075; g0 = Y_CUT + 0.10
for k, (px, py) in enumerate(((gx, g0), (gx, gy), (0.10, gy), ((gx + 0.10) / 2, gy))):
    bar_box(f"post_{k}", px - 0.02, px + 0.02, py - 0.02, py + 0.02, Z_T, Z_T + GUARD_H)
bar_box("rail_tip", gx - 0.03, gx + 0.03, g0 - 0.02, gy + 0.03, Z_T + GUARD_H, Z_T + GUARD_H + 0.04)
bar_box("rail_side", 0.08, gx + 0.03, gy - 0.03, gy + 0.03, Z_T + GUARD_H, Z_T + GUARD_H + 0.04)
bar_box("low_tip", gx - 0.015, gx + 0.015, g0, gy, Z_T + 0.09, Z_T + 0.12)
bar_box("low_side", 0.10, gx, gy - 0.015, gy + 0.015, Z_T + 0.09, Z_T + 0.12)
yy = g0 + 0.11
while yy < gy - 0.05:
    guard.append(tube(f"pk_t_{yy:.2f}", (gx, yy, Z_T + 0.12), (gx, yy, Z_T + GUARD_H), 0.007, M_GUARD, "common", 10)); yy += 0.11
xx = 0.21
while xx < gx - 0.05:
    if abs(xx - (gx + 0.10) / 2) > 0.04:
        guard.append(tube(f"pk_s_{xx:.2f}", (xx, gy, Z_T + 0.12), (xx, gy, Z_T + GUARD_H), 0.007, M_GUARD, "common", 10))
    xx += 0.11

# ---------- stand-ins for the mask: where the slab stretches and where it is squeezed, drawn on the long cut face ----------
YP = Y_CUT - 0.004
p_tension = prism_y("px_tension", [(LC, Z_T), (LC, Z_T - 0.016), (0.0, Z_T - 0.098), (-WALL, Z_T - 0.098), (X_BK + 0.10, Z_T - 0.030), (X_BK + 0.10, Z_T)],
                    YP - 0.001, YP, BLACK, "proxy")
p_squeeze = prism_y("px_squeeze", [(0.0, Z_B), (LC, Z_B), (LC, Z_B + 0.016), (0.0, Z_B + 0.098)], YP - 0.001, YP, BLACK, "proxy")
p_cant = box("px_cant", 0.0, LC, YP - 0.001, YP, Z_B, Z_T, BLACK, "proxy")
p_crack = prism_y("px_crack", [(-0.05, Z_T + 0.01), (0.07, Z_T + 0.01), (0.07, HZ - 0.02), (-0.05, HZ - 0.02)], -0.003, -0.002, BLACK, "proxy")

PARTS = {
    "wall": [wall, wall_skin],
    "tension": [p_tension],
    "squeeze": [p_squeeze],
    "cant": [p_cant],
    "main": main_bars,
    "dist": dist_bars,
    "back": [slab_back, skin_x],
    "crack": [p_crack],
}

POINTS = {
    "tip_top": (LC, Y_CUT, Z_T), "tip_bot": (LC, Y_CUT, Z_B), "sup_top": (0.0, Y_CUT, Z_T), "sup_bot": (0.0, Y_CUT, Z_B),
    "mid_top": (LC / 2, Y_CUT, Z_T), "mid_bot": (LC / 2, Y_CUT, Z_B), "mid_mid": (LC / 2, Y_CUT, (Z_B + Z_T) / 2),
    "wall_mid": (-WALL / 2, Y_CUT, Z_B * 0.62), "wall_top": (-WALL / 2, Y_CUT, Z_B - 0.10),
    "under_tip": (LC * 0.72, Y_CUT * 0.55, Z_B - 0.42), "under_mid": (LC * 0.55, 0.0, Z_B * 0.5),
    "bar_tip": (LC - 0.05, ys[1], Z_MAIN), "bar_mid": (LC * 0.5, ys[0], Z_MAIN), "bar_sup": (0.0, ys[0], Z_MAIN),
    "bar_wall": (-WALL / 2, ys[2], Z_MAIN), "bar_back": (X_BK, ys[2], Z_MAIN), "bar_in": ((X_BK - WALL) / 2, ys[1], Z_MAIN),
    "back_top": (X_BK - 0.25, Y_CUT / 2, Z_T), "far_top": (LC * 0.6, (Y_CUT + WID) / 2, Z_T),
    "crack_top": (0.0, 0.0, Z_T), "crack_mid": (0.004, 0.0, Z_T - 0.07), "solid_tip": (LC, 0.0, Z_T), "solid_tip_bot": (LC, 0.0, Z_B),
    "solid_mid_top": (LC * 0.55, 0.0, Z_T), "solid_sup_bot": (0.0, 0.0, Z_B), "solid_mid": (LC * 0.5, 0.0, (Z_B + Z_T) / 2),
}

# ---------- shots ----------
CUT, SOLID = ("common", "cut"), ("common", "solid")
EYE = Z_MAIN + 0.055                     # eye level with the top bars: seen from here the mat is a thin band at its true height
ZONE = dict(pos=(0.85, -1.75, EYE), look=(0.24, 0.86, 1.405), lens=44)
SHOT = {
    "hero":   dict(pos=(3.3, -3.95, 2.7), look=(0.62, 0.80, 1.12), lens=26, show=CUT, parts=["wall", "cant"], mask_hide=["rebar"]),
    "hero_bars": dict(pos=(3.3, -3.95, 2.7), look=(0.62, 0.80, 1.12), lens=26, show=CUT, parts=["main", "dist"], mask_only=True),
    "side":   dict(pos=(0.95, -4.30, EYE + 0.02), look=(0.66, 0.86, 1.38), lens=30, show=CUT, parts=["tension", "squeeze"], mask_hide=["rebar"]),
    "zone":   dict(ZONE, show=CUT, parts=["tension", "squeeze"], mask_hide=["rebar"], fstop=6.3),
    "zone_bars": dict(ZONE, show=CUT, parts=["main"], mask_only=True),
    "macro":  dict(pos=(2.05, -0.95, 1.80), look=(0.70, 0.50, 1.40), lens=36, show=CUT, parts=["main", "dist"], fstop=4.0),
    "anchor": dict(pos=(1.15, -2.30, 2.75), look=(-0.62, 0.46, 1.30), lens=30, show=CUT, parts=["main", "back"]),
    "plain":  dict(pos=(2.6, -4.1, 2.1), look=(0.72, 0.55, 1.20), lens=30, show=SOLID, parts=[]),
    "crack":  dict(pos=(2.6, -4.1, 2.1), look=(0.72, 0.55, 1.20), lens=30, show=SOLID, sag=10.0, parts=["crack"]),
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

if MODE == "beauty":
    bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 0.62
    sun = [float(v) for v in os.environ.get("SUN", "6.0,-5.2,8.0").split(",")]
    light("sun", "SUN", tuple(sun), (0.6, 0.6, 1.0), 4.2, angle=math.radians(10))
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
REBAR = set(id(o) for o in main_bars + dist_bars + [ties])
sagging = [cant] + guard
rest = {id(o): o.matrix_world.copy() for o in sagging}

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
    # the plain balcony hanging down: turn the balcony and its guard about the hinge
    ang = math.radians(s.get("sag", 0.0))
    Rm = Matrix.Translation((HX, 0, HZ)) @ Matrix.Rotation(ang, 4, "Y") @ Matrix.Translation((-HX, 0, -HZ))
    for o in sagging: o.matrix_world = Rm @ rest[id(o)]
    bpy.context.view_layer.update()
    pts = {}
    for k, p in POINTS.items():
        q = Vector(p)
        if s.get("sag") and k.startswith("solid_") and k != "solid_sup_bot": q = (Rm @ q.to_4d()).to_3d()
        v = world_to_camera_view(scene, cam, q)
        pts[k] = [round(v.x * 1440, 1), round((1 - v.y) * 2560, 1)]
    points[name] = pts
    keyed = set()
    for part in s["parts"]:
        for o in PARTS[part]: keyed.add(id(o))
    for o in real:
        g = in_group.get(id(o))
        if g == "proxy": o.hide_render = not (MODE == "mask" and id(o) in keyed)
        else: o.hide_render = g not in s.get("show", CUT)
        if MODE == "mask" and "rebar" in s.get("mask_hide", []) and id(o) in REBAR: o.hide_render = True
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
