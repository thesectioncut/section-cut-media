"""Parts of a Foundation: 3D scene for the "Parts of..." format (Blender as a Python module, Cycles on CPU).

A piece of a stem-wall foundation with a slab floor, cut out of the ground like a sample block: the footing
with its rebar, the stem wall on top of it, and inside it the gravel base, the vapor barrier and the slab,
each cut back in a step so every layer shows. Anchor bolts stand out of the top of the wall and a
pressure-treated sill plate is bolted down over two of them.

Usage:
  python3 scene_foundation.py <out_dir> <mode> <shots> [scale] [samples]
    mode   beauty | mask
    shots  comma list of shot names, or "all"
    scale  resolution scale, 1.0 = 1440x2560 (default 1.0)
    samples  Cycles samples (default 64 beauty, 8 mask)

beauty: the photoreal still for each shot (<shot>.png).
mask:   the same camera with the scene black and each part to be labelled in a pure
        colour (<shot>.mask.png): red, green, blue = the first, second, third part of that shot.
Also writes <out_dir>/shots.json with every shot's parts in order.
"""
import sys, os, json, math, random
import bpy, bmesh
from mathutils import Vector, Matrix, Euler

OUT = sys.argv[1]
MODE = sys.argv[2]
SHOTS = sys.argv[3]
SCALE = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else (64 if MODE == "beauty" else 8)
os.makedirs(OUT, exist_ok=True)

# ---------- dimensions (metres). x runs along the wall, y goes into the house, z is up ----------
L = 2.60                              # length of the piece
B = 0.12                              # undisturbed soil shown under the footing
FW, FT = 0.406, 0.203                 # footing: 16 in wide, 8 in thick (the code minimum is 12 by 6)
WT, WHT = 0.203, 0.610                # stem wall: 8 in thick, 24 in tall
FY0 = -(FW - WT) / 2; FY1 = WT + (FW - WT) / 2      # the footing sticks out the same on both sides of the wall
Z_F = B + FT                          # top of the footing
TOP = Z_F + WHT                       # top of the stem wall = top of the slab
SLAB = 0.102                          # slab: 4 in (the code minimum is 3 1/2)
GRAV = 0.102                          # gravel base: 4 in
Z_S0 = TOP - SLAB                     # underside of the slab
Z_G1 = Z_S0 - 0.004; Z_G0 = Z_G1 - GRAV            # the vapor barrier is drawn 4 mm thick so it can be seen
D = 1.55                              # how far the floor runs into the house
YX = -0.50                            # outside edge of the block
GRADE = TOP - 0.20                    # the ground outside: 8 in below the top of the wall
STEP = 0.40                           # each floor layer is cut back this much further than the one below
X_G, X_V, X_S = L - STEP, L - 2 * STEP, L - 3 * STEP   # where the gravel, the vapor barrier and the slab end
PLATE_W, PLATE_T, PLATE_L = 0.140, 0.038, 1.75      # sill plate: a 2x6
BOLT_R = 0.00635                      # 1/2 in anchor bolts
BOLT_X = (0.35, 1.55, 1.95)           # two through the plate, one bare past its end
BOLT_Y = PLATE_W / 2
BOLT_UP = PLATE_T + 0.045             # how far the bolts stand out of the concrete
REBAR_R = 0.00635                     # No. 4 bar: 1/2 in

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection

# ---------- materials ----------
def nodes_of(mat):
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    return nt, nt.nodes, nt.links

def sock(node, name, typ=None, out=False):
    for s in (node.outputs if out else node.inputs):
        if s.name == name and (typ is None or s.type == typ):
            return s
    raise KeyError(name)

def emission(name, rgb):
    m = bpy.data.materials.new(name)
    nt, n, l = nodes_of(m)
    n.clear()
    o = n.new("ShaderNodeOutputMaterial"); e = n.new("ShaderNodeEmission")
    e.inputs[0].default_value = (*rgb, 1); e.inputs[1].default_value = 1.0
    l.new(e.outputs[0], o.inputs[0])
    return m

class NB:
    """small node builder for one procedural material (object coordinates = world metres)"""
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
    def voronoi(s, vec, scale):
        v = s.n.new("ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value = scale
        s.l.new(vec, v.inputs["Vector"])
        sep = s.n.new("ShaderNodeSeparateXYZ"); s.l.new(v.outputs["Color"], sep.inputs[0])
        return sep.outputs[0], v.outputs["Distance"]
    def mrange(s, src, a, b, c, d):
        r = s.n.new("ShaderNodeMapRange")
        r.inputs[1].default_value = a; r.inputs[2].default_value = b
        r.inputs[3].default_value = c; r.inputs[4].default_value = d
        s.l.new(src, r.inputs[0]); return r.outputs[0]
    def lerp3(s, fac, c1, c2):
        """colour c1 where fac = 0, c2 where fac = 1"""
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

def axes(d):
    d = Vector(d).normalized()
    e2 = d.cross(Vector((0, 1, 0)))
    if e2.length < 0.1: e2 = d.cross(Vector((0, 0, 1)))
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

def osb(name, d):
    """oriented strand board"""
    b = NB(name, 0.68)
    d, e2, e3 = axes(d)
    u, v = b.dot(d), b.dot((0, 0, 1))
    c1, d1 = b.voronoi(b.xyz(b.math("MULTIPLY", u, 0.30), v, 0.0), 42.0)
    c2, d2 = b.voronoi(b.xyz(u, b.math("MULTIPLY", v, 0.30), 0.0), 38.0)
    pick = b.math("GREATER_THAN", b.noise(b.xyz(u, v, 0.0), 26.0, 0.0), 0.5)
    val = b.math("ADD", b.math("MULTIPLY", c1, pick), b.math("MULTIPLY", c2, b.math("SUBTRACT", 1.0, pick)))
    tone = b.math("ADD", val, b.mrange(b.noise(b.xyz(u, v, 0.0), 150.0, 1.0), 0.3, 0.7, -0.10, 0.10))
    b.color(b.lerp3(tone, (0.34, 0.20, 0.08), (0.80, 0.60, 0.32)))
    b.bump(val, 0.18, 0.001)
    return b.m

def paint(name, rgb, rough=0.6, grain=0.0, coat=0.0):
    """a painted surface. grain adds the faint orange-peel of a rolled or sprayed coat."""
    b = NB(name, rough)
    b.bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    if grain:
        b.bump(b.math("ADD", b.math("MULTIPLY", b.noise(b.P, 900.0, 1.0), 0.6), b.math("MULTIPLY", b.noise(b.P, 60.0, 2.0), 0.4)), grain, 0.0006)
    if coat:
        try: b.bsdf.inputs["Coat Weight"].default_value = coat; b.bsdf.inputs["Coat Roughness"].default_value = 0.25
        except Exception: pass
    return b.m

def siding_paint(name, rgb):
    """painted lap siding: a faint wood grain along the board shows through the paint, and each board has its own shade"""
    b = NB(name, 0.62)
    rnd = b.n.new("ShaderNodeObjectInfo").outputs["Random"]
    u, w = b.dot((1, 0, 0)), b.dot((0, 0, 1))
    grain = b.noise(b.xyz(b.math("MULTIPLY", u, 2.0), b.math("ADD", b.math("MULTIPLY", w, 90.0), b.math("MULTIPLY", rnd, 40.0)), 0.0), 3.0, 3.0, 0.6)
    shade = b.math("ADD", b.mrange(rnd, 0.0, 1.0, 0.95, 1.04), b.mrange(grain, 0.3, 0.7, -0.03, 0.03))
    rgbn = b.n.new("ShaderNodeCombineColor")
    for i in range(3): b.l.new(b.math("MULTIPLY", shade, rgb[i]), rgbn.inputs[i])
    b.color(rgbn.outputs[0])
    b.bump(grain, 0.30, 0.0012)
    return b.m

def metal(name, rgb=(0.62, 0.63, 0.65), rough=0.35, brushed=None):
    b = NB(name, rough)
    b.bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    b.bsdf.inputs["Metallic"].default_value = 1.0
    if brushed:                               # fine scratches along one direction
        d, e2, e3 = axes(brushed)
        b.bump(b.noise(b.xyz(b.math("MULTIPLY", b.dot(d), 3.0), b.math("MULTIPLY", b.dot(e2), 900.0), b.math("MULTIPLY", b.dot(e3), 900.0)), 3.0, 1.0), 0.12, 0.0004)
    return b.m

def concrete(name, base=0.34, rough=0.62, grain=0.6):
    b = NB(name, rough)
    cloud = b.mrange(b.noise(b.P, 1.6, 3.0), 0.30, 0.72, -0.055, 0.055)
    mid = b.mrange(b.noise(b.P, 9.0, 3.0), 0.30, 0.70, -0.035, 0.035)
    fine = b.mrange(b.noise(b.P, 260.0, 1.0), 0.25, 0.75, -0.028 * grain, 0.028 * grain)
    b.color(b.grey(b.math("ADD", b.math("ADD", b.math("ADD", base, cloud), mid), fine)))
    b.bump(b.math("ADD", b.math("MULTIPLY", b.noise(b.P, 120.0, 1.0), 0.25), b.math("MULTIPLY", b.noise(b.P, 14.0, 2.0), 0.35)), 0.55, 0.006)
    return b.m

BLACK = emission("black", (0, 0, 0))
KEY = [emission("key_r", (1, 0, 0)), emission("key_g", (0, 1, 0)), emission("key_b", (0, 0, 1))]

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
    v = b.math("ADD", b.mrange(rnd, 0.0, 1.0, 0.16, 0.50), b.mrange(b.noise(b.P, 300.0, 2.0), 0.3, 0.7, -0.03, 0.03))
    b.color(b.grey(v, (1.0, 0.96, 0.90)))
    b.bump(b.noise(b.P, 500.0, 2.0), 0.4, 0.001)
    return b.m

def poly_sheet(name, rgb=(0.78, 0.58, 0.06)):
    """polyethylene sheet lying on gravel: a little glossy, lumpy where stones push up, with long creases"""
    b = NB(name, 0.28)
    b.bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    try: b.bsdf.inputs["Coat Weight"].default_value = 0.4; b.bsdf.inputs["Coat Roughness"].default_value = 0.2
    except Exception: pass
    lumps_c, lumps_d = b.voronoi(b.P, 38.0)
    crease = b.noise(b.xyz(b.math("MULTIPLY", b.dot((1, 0, 0)), 9.0), b.math("MULTIPLY", b.dot((0, 1, 0)), 1.3), 0.0), 3.0, 3.0, 0.6)
    h = b.math("ADD", b.math("MULTIPLY", b.math("SUBTRACT", 1.0, lumps_d), 0.55), b.math("MULTIPLY", crease, 0.9))
    b.bump(h, 0.75, 0.010)
    return b.m

def rebar_mat(name, axis=(1, 0, 0)):
    """mill-scale steel with a light rust, and the raised ribs of deformed bar; axis is the way the bar runs"""
    b = NB(name, 0.62)
    b.bsdf.inputs["Metallic"].default_value = 0.55
    d, e2, e3 = axes(axis)
    u = b.dot(d); v = b.dot(e2); w = b.dot(e3)
    rust = b.noise(b.P, 60.0, 3.0)
    b.color(b.lerp3(b.mrange(rust, 0.40, 0.75, 0.0, 1.0), (0.055, 0.055, 0.060), (0.22, 0.095, 0.045)))
    ribs = b.math("SINE", b.math("MULTIPLY", b.math("ADD", u, b.math("MULTIPLY", b.math("ADD", w, v), 0.35)), 2 * math.pi / 0.011))
    b.bump(b.math("GREATER_THAN", ribs, 0.35), 0.9, 0.0016)
    return b.m

def thread_mat(name):
    """zinc-plated steel with a screw thread (the bolts stand up along z)"""
    b = NB(name, 0.38)
    b.bsdf.inputs["Metallic"].default_value = 1.0
    b.bsdf.inputs["Base Color"].default_value = (0.66, 0.67, 0.69, 1)
    b.bump(b.math("SINE", b.math("MULTIPLY", b.dot((0, 0, 1)), 2 * math.pi / 0.0028)), 0.8, 0.0006)
    return b.m

M_FLOOR = concrete("floor")
M_ROOM = paint("room", (0.86, 0.86, 0.86), 0.9)
M_CONC = concrete("concrete", base=0.27, rough=0.80, grain=1.0)        # footing and stem wall: formed concrete
M_SLAB = concrete("slab", base=0.40, rough=0.55, grain=0.5)            # the slab: lighter, trowelled
M_SOIL = soil("soil")
M_TOPSOIL = soil("topsoil", (0.165, 0.105, 0.060))
M_STONE = stone("stone")
M_STONE_BED = paint("stone_bed", (0.07, 0.07, 0.065), 0.95)
M_POLY = poly_sheet("poly")
M_REBAR = rebar_mat("rebar")
M_REBAR_Z = rebar_mat("rebar_z", (0, 0, 1))
M_BOLT = thread_mat("bolt")
M_ZINC = metal("zinc", (0.68, 0.69, 0.71), 0.36)
M_PT = wood("pt", (1, 0, 0), light=(0.40, 0.37, 0.17), dark=(0.23, 0.21, 0.085), rough=0.66)   # pressure-treated: a green-brown tint

# ---------- geometry helpers ----------
def add(name, verts, faces, mat, bevel=0.0):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob)
    me.materials.append(mat)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    if bevel:
        bv = ob.modifiers.new("bevel", "BEVEL"); bv.width = bevel; bv.segments = 2; bv.limit_method = "ANGLE"
    return ob

def box(name, x0, x1, y0, y1, z0, z1, mat, bevel=0.0):
    x0, x1 = min(x0, x1), max(x0, x1); y0, y1 = min(y0, y1), max(y0, y1); z0, z1 = min(z0, z1), max(z0, z1)
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return add(name, v, f, mat, bevel)

def prism(name, prof, a0, a1, mat, axis="x", bevel=0.0):
    """extrude a 2D outline. axis "x": the outline is (y, z), pushed from x = a0 to a1."""
    n = len(prof)
    if axis == "y": verts = [(p[0], a0, p[1]) for p in prof] + [(p[0], a1, p[1]) for p in prof]
    else: verts = [(a0, p[0], p[1]) for p in prof] + [(a1, p[0], p[1]) for p in prof]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return add(name, verts, faces, mat, bevel)

def tube(name, a, b, r, mat, seg=28):
    a, b = Vector(a), Vector(b); d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=d.length)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); me.materials.append(mat)
    for p in me.polygons: p.use_smooth = len(p.vertices) == 4
    ob.matrix_world = Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    return ob

def ball(name, c, r, mat):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=r)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); me.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    ob.matrix_world = Matrix.Translation(Vector(c))
    return ob

# ---------- room ----------
box("floor", -9, 12, -14, 10, -0.2, 0.0, M_FLOOR)
box("wall_side", -5.25, -5.0, -14, 10, 0.0, 18.0, M_ROOM)
box("wall_back", -5.25, 14, 3.4, 3.65, 0.0, 18.0, M_ROOM)

# ---------- the ground: undisturbed soil under everything, fill inside the wall, backfill outside along part of it ----------
box("soil_base", 0.0, L, YX, D, 0.0, B, M_SOIL)
box("fill_a", 0.0, L, FY1, D, B, Z_G0, M_SOIL)
box("fill_b", 0.0, L, WT, FY1, Z_F, Z_G0, M_SOIL)
X_BF = 0.95
box("backfill_a", 0.0, X_BF, YX, FY0, B, GRADE, M_TOPSOIL)
box("backfill_b", 0.0, X_BF, FY0, 0.0, Z_F, GRADE, M_TOPSOIL)

# ---------- footing and stem wall. The wall stops short of the cut end, so the steel inside it shows ----------
X_W = L - 0.30
footing = box("footing", 0.0, L, FY0, FY1, B, Z_F, M_CONC, 0.004)
stem = box("stem_wall", 0.0, X_W, 0.0, WT, Z_F, TOP, M_CONC, 0.004)

# ---------- rebar: two bars along the footing, two along the wall, and an upright bar from the footing into the wall ----------
rebar = []
for k, y in enumerate((FY0 + 0.076, FY1 - 0.076)):
    rebar.append(tube(f"rebar_foot_{k}", (L - 0.40, y, B + 0.076), (L + 0.20, y, B + 0.076), REBAR_R, M_REBAR, 20))
for k, z in enumerate((Z_F + 0.16, TOP - 0.12)):
    rebar.append(tube(f"rebar_wall_{k}", (X_W - 0.30, WT / 2 + 2 * REBAR_R, z), (L - 0.03, WT / 2 + 2 * REBAR_R, z), REBAR_R, M_REBAR, 20))
for k, x in enumerate((L - 0.10, L - 0.22)):
    rebar.append(tube(f"rebar_up_{k}", (x, WT / 2, Z_F - 0.10), (x, WT / 2, TOP - 0.05), REBAR_R, M_REBAR_Z, 20))

# ---------- the floor: gravel base, vapor barrier, slab, each cut back further than the one below ----------
gravel_bed = box("gravel_bed", 0.0, X_G - 0.012, WT, D, Z_G0, Z_G1 - 0.012, M_STONE_BED)
random.seed(7)
bm = bmesh.new()
def stone_at(x, y, z, r):
    M = Matrix.Translation((x, y, z)) @ Euler((random.uniform(0, 6.3), random.uniform(0, 6.3), random.uniform(0, 6.3))).to_matrix().to_4x4() \
        @ Matrix.Diagonal((random.uniform(0.75, 1.25), random.uniform(0.75, 1.25), random.uniform(0.55, 0.9), 1.0))
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r, matrix=M)
# the top, where it shows between the vapor barrier and the cut end, and a little way under the sheet
for layer, n in ((0, 2600), (1, 1700)):
    for _ in range(n):
        r = random.uniform(0.008, 0.015)
        stone_at(random.uniform(X_V - 0.10, X_G - r), random.uniform(WT + r, D - r), Z_G1 - r * 0.62 - layer * 0.016, r)
# the cut end of the layer
for _ in range(900):
    r = random.uniform(0.008, 0.015)
    stone_at(X_G - r * 0.9 - random.uniform(0, 0.012), random.uniform(WT + r, D - r), random.uniform(Z_G0 + r * 0.6, Z_G1 - r * 0.6), r)
# the side that shows at the back edge is out of sight; the front is against the wall
me = bpy.data.meshes.new("gravel"); bm.to_mesh(me); bm.free()
gravel = bpy.data.objects.new("gravel", me); col.objects.link(gravel); me.materials.append(M_STONE)

vapor = box("vapor_barrier", 0.0, X_V, WT, D, Z_G1, Z_S0, M_POLY, 0.001)
slab = box("slab", 0.0, X_S, WT, D, Z_S0, TOP, M_SLAB, 0.003)

# ---------- anchor bolts and the sill plate ----------
plate = box("sill_plate", 0.0, PLATE_L, 0.0, PLATE_W, TOP, TOP + PLATE_T, M_PT, 0.002)
bolts = []
for k, x in enumerate(BOLT_X):
    bolts.append(tube(f"bolt_{k}", (x, BOLT_Y, TOP - 0.02), (x, BOLT_Y, TOP + BOLT_UP), BOLT_R, M_BOLT, 24))
    if x < PLATE_L:                                   # washer and nut on top of the plate
        zt = TOP + PLATE_T
        bolts.append(tube(f"washer_{k}", (x, BOLT_Y, zt), (x, BOLT_Y, zt + 0.003), 0.0175, M_ZINC, 32))
        nut = tube(f"nut_{k}", (x, BOLT_Y, zt + 0.003), (x, BOLT_Y, zt + 0.014), 0.0112, M_ZINC, 6)
        for p in nut.data.polygons: p.use_smooth = False
        bolts.append(nut)

PARTS = {
    "footing": [footing],
    "rebar": rebar,
    "stem": [stem],
    "gravel": [gravel, gravel_bed],
    "vapor": [vapor],
    "slab": [slab],
    "bolts": bolts,
    "sill": [plate],
}

# ---------- shots: camera position, target, lens, parts in order (max 3) ----------
SHOT = {
    "hero":   dict(pos=(6.3, -6.6, 3.3), look=(1.25, 0.45, 1.10), lens=30, parts=[]),
    "base":   dict(pos=(4.9, -2.7, 0.80), look=(2.2, 0.05, 0.50), lens=28, parts=["footing", "rebar", "stem"]),      # render at scale 1.35: the rebar is shown zoomed in
    "layers": dict(pos=(4.6, -1.9, 2.5), look=(1.75, 0.80, 0.80), lens=28, parts=["gravel", "vapor", "slab"]),
    "top":    dict(pos=(3.25, -1.40, 1.52), look=(1.78, 0.07, 0.97), lens=34, parts=["bolts", "sill"]),   # render at scale 1.5: the bolts are shown zoomed in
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
    bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 0.75
    sun = [float(v) for v in os.environ.get("SUN", "6.5,-3.6,8.0").split(",")]
    light("sun", "SUN", tuple(sun), (1.3, 0.6, 0.5), 3.0, angle=math.radians(16))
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

if os.environ.get("BORDER"):
    bx = [float(v) for v in os.environ["BORDER"].split(",")]
    r.use_border = True; r.use_crop_to_border = True
    r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = bx
cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); col.objects.link(cam); scene.camera = cam
cam_d.sensor_fit = "VERTICAL"; cam_d.sensor_height = 36; cam_d.clip_start = 0.05; cam_d.clip_end = 100

real = [o for o in col.objects if o.type == "MESH"]

def set_all_black():
    for o in real:
        for s in o.material_slots: s.material = BLACK

names = list(SHOT) if SHOTS == "all" else SHOTS.split(",")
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
    if MODE == "mask":
        if not s["parts"]: continue
        set_all_black()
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
