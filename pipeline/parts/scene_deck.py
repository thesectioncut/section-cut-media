"""Parts of a Deck: 3D scene for the "Parts of..." format (Blender as a Python module, Cycles on CPU).

A small wood deck fixed to the back of a house, on a block cut out of the ground: two concrete footings
(one dug out so it shows), two posts, a two-board beam, the ledger bolted to the house, the joists in
their steel hangers, the decking, and a guard along the open edges. The decking and the guard are cut
back on one side so the frame shows.

Usage:
  python3 scene_deck.py <out_dir> <mode> <shots> [scale] [samples]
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
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix, Euler

OUT = sys.argv[1]
MODE = sys.argv[2]
SHOTS = sys.argv[3]
SCALE = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else (64 if MODE == "beauty" else 8)
os.makedirs(OUT, exist_ok=True)

# ---------- dimensions (metres). x runs along the house, the deck runs out from the wall towards -y, z is up ----------
G = 1.00                               # the ground: the top of the block cut out of it
B = 0.10                               # undisturbed soil shown under the footings
W, D = 2.44, 2.44                      # the deck: 8 ft along the house, 8 ft out from it
X0, X1 = -W / 2, W / 2
HD = 1.45                              # top of the decking above the ground (more than 30 in, so it needs a guard)
DT, DWID, DGAP = 0.025, 0.140, 0.003   # decking: 5/4 x 6 boards with a 1/8 in gap
T2 = 0.038                             # thickness of 2x lumber
JH = 0.184                             # joists, ledger and rim joist: 2x8
BH = 0.235                             # the beam: two 2x10
ZD = G + HD; ZJ = ZD - DT; ZJB = ZJ - JH; ZBB = ZJB - BH   # top of decking, top and bottom of joists, bottom of beam
JX = [X0 + 0.019] + [X0 + 0.406 * k for k in range(1, 6)] + [X1 - 0.019]   # joists 16 in on centre
YB = -(D - 0.47)                       # centre of the beam: the joists run 0.47 m past it, less than a quarter of their span
PX = 0.80                              # posts at x = -PX and +PX
PW = 0.140                             # 6x6 posts
PY0 = YB - T2; PY1 = PY0 + PW          # a post: its front face is flush with the front of the beam, which sits in a notch
PYC = (PY0 + PY1) / 2
PIER_R, PIER_TOP = 0.15, G + 0.10      # 12 in round pier, standing 4 in out of the ground
PAD, PAD_T = 0.50, 0.20                # the pad at the bottom of the footing, 0.90 m (35 in) below the ground
GH = 0.927                             # guard: top of the cap above the decking, 36 1/2 in (36 in is the minimum)
GP = 0.089                             # 4x4 guard posts
BAL = 0.125                            # balusters 2x2 at 125 mm centres: an 87 mm gap (the limit is a 4 in sphere)
X_CUT = (0.023, 0.423)                 # where the decking is cut back (alternate boards end on two joists), to show the frame
XG_END = 0.385                         # the guard along the front stops here too
HX = 1.60                              # half the width of the piece of house wall and of the block of ground
Y_GF = -2.95                           # front edge of the block of ground
XC, YC = 0.30, -1.30                   # the block is dug out in front of x = XC, y = YC, round one footing
WALL_T = 0.20                          # the house's foundation wall
Z_FW = ZJB - 0.031 - T2                # top of the foundation wall: a sill plate, then a 2x10 band joist behind the ledger
Z_BJ1 = Z_FW + T2 + 0.235              # top of the band joist
Z_SF = Z_BJ1 + 0.019                   # top of the house's subfloor
E = 0.137                              # siding exposure
Z_SD0 = ZJ + 0.015; Z_WT = Z_SD0 + 9 * E    # siding starts above the ledger flashing; top of the piece of wall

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

def grass_mat(name):
    """blades of grass: every blade in the mesh gets its own green"""
    b = NB(name, 0.55)
    geo = b.n.new("ShaderNodeNewGeometry")
    rnd = sock(geo, "Random Per Island", out=True)
    b.color(b.lerp3(rnd, (0.045, 0.125, 0.018), (0.150, 0.270, 0.045)))
    return b.m

M_FLOOR = concrete("floor")
M_ROOM = paint("room", (0.86, 0.86, 0.86), 0.9)
M_CONC = concrete("concrete", base=0.29, rough=0.80, grain=1.0)         # the house's foundation wall
M_PIER = concrete("pier", base=0.37, rough=0.78, grain=1.0)             # the deck footings: newer, lighter concrete
M_SOIL = soil("soil")
M_TOPSOIL = soil("topsoil", (0.120, 0.078, 0.045))
M_THATCH = soil("thatch", (0.050, 0.085, 0.022))
M_GRASS = grass_mat("grass")
PT_L, PT_D = (0.40, 0.37, 0.17), (0.23, 0.21, 0.085)                    # pressure-treated framing: a green-brown tint
M_PT_X = wood("pt_x", (1, 0, 0), light=PT_L, dark=PT_D, rough=0.66)
M_PT_Y = wood("pt_y", (0, 1, 0), light=PT_L, dark=PT_D, rough=0.66)
M_PT_Z = wood("pt_z", (0, 0, 1), light=PT_L, dark=PT_D, rough=0.66)
DK_L, DK_D = (0.56, 0.36, 0.17), (0.34, 0.20, 0.085)                    # decking and guard: a warmer, brown-toned board
M_DECK_X = wood("deck_x", (1, 0, 0), light=DK_L, dark=DK_D, rough=0.58)
M_DECK_Y = wood("deck_y", (0, 1, 0), light=DK_L, dark=DK_D, rough=0.58)
M_DECK_Z = wood("deck_z", (0, 0, 1), light=DK_L, dark=DK_D, rough=0.58)
M_WOOD_X = wood("wood_x", (1, 0, 0))
M_WOOD_Z = wood("wood_z", (0, 0, 1))
M_OSB = osb("osb", (1, 0, 0))
M_SIDING = siding_paint("siding", (0.215, 0.225, 0.205))
M_SKIRT = paint("skirt", (0.215, 0.225, 0.205), 0.6, grain=0.04)
M_DRYWALL = paint("drywall", (0.80, 0.80, 0.78), 0.9)
M_GALV = metal("galv", (0.66, 0.68, 0.70), 0.42)                        # joist hangers and post bases: galvanized steel
M_ZINC = metal("zinc", (0.70, 0.71, 0.73), 0.34)                        # bolts, lag screws, nails
M_SCREW = metal("screw", (0.30, 0.27, 0.22), 0.5)                       # deck screws
M_FLASH = metal("flashing", (0.62, 0.63, 0.64), 0.40, brushed=(1, 0, 0))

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

def prism_z(name, outline, z0, z1, mat, bevel=0.0):
    """extrude a flat outline (x, y) from z0 up to z1"""
    n = len(outline)
    verts = [(x, y, z0) for x, y in outline] + [(x, y, z1) for x, y in outline]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return add(name, verts, faces, mat, bevel)

def hexhead(name, p, d, r, length, mat):
    """a hexagonal bolt head or nut at p, standing out along d"""
    p, d = Vector(p), Vector(d).normalized()
    ob = tube(name, p, p + d * length, r, mat, 6)
    for f in ob.data.polygons: f.use_smooth = False
    return ob

def bolt_head(name, p, d, mat=None, washer=0.0175, head=0.011):
    """washer and hex head of a 1/2 in bolt or lag screw on a face at p, facing along d"""
    mat = mat or M_ZINC
    p, d = Vector(p), Vector(d).normalized()
    return [tube(name + "_washer", p, p + d * 0.003, washer, mat, 28), hexhead(name + "_head", p + d * 0.003, d, head, 0.008, mat)]

# ---------- room ----------
box("floor", -9, 12, -14, 10, -0.2, 0.0, M_FLOOR)
box("wall_side", -5.25, -5.0, -14, 10, 0.0, 18.0, M_ROOM)
box("wall_back", -5.25, 14, 3.4, 3.65, 0.0, 18.0, M_ROOM)

# ---------- the block of ground, dug out at the front right corner round one footing ----------
LSHAPE = [(-HX, Y_GF), (XC, Y_GF), (XC, YC), (HX, YC), (HX, 0.0), (-HX, 0.0)]
box("soil_base", -HX, HX, Y_GF, WALL_T, 0.0, B, M_SOIL)
prism_z("soil", LSHAPE, B, G - 0.10, M_SOIL)
prism_z("topsoil", LSHAPE, G - 0.10, G, M_TOPSOIL)
prism_z("thatch", LSHAPE, G, G + 0.004, M_THATCH)

# grass: one mesh of thin blades over the top of the block
rng = np.random.default_rng(11)
NB_ = int(os.environ.get("GRASS", 170000))
gx = rng.uniform(-HX + 0.006, HX - 0.006, NB_ * 2); gy = rng.uniform(Y_GF + 0.006, -0.004, NB_ * 2)
keep = ~((gx > XC - 0.006) & (gy < YC + 0.006))
for sx in (-1, 1):
    keep &= ((gx - sx * PX) ** 2 + (gy - PYC) ** 2) > (PIER_R + 0.01) ** 2
gx, gy = gx[keep][:NB_], gy[keep][:NB_]; n = len(gx)
ang = rng.uniform(0, 2 * math.pi, n); wd = rng.uniform(0.0035, 0.0065, n); ht = rng.uniform(0.030, 0.075, n)
lean = rng.uniform(0.0, 0.45, n) * ht; la = rng.uniform(0, 2 * math.pi, n)
dx, dy = np.cos(ang) * wd / 2, np.sin(ang) * wd / 2
V = np.empty((n, 3, 3), np.float32)
V[:, 0] = np.stack([gx - dx, gy - dy, np.full(n, G + 0.002)], 1)
V[:, 1] = np.stack([gx + dx, gy + dy, np.full(n, G + 0.002)], 1)
V[:, 2] = np.stack([gx + np.cos(la) * lean, gy + np.sin(la) * lean, G + ht], 1)
me = bpy.data.meshes.new("grass"); me.vertices.add(n * 3); me.loops.add(n * 3); me.polygons.add(n)
me.vertices.foreach_set("co", V.reshape(-1))
me.loops.foreach_set("vertex_index", np.arange(n * 3, dtype=np.int32))
me.polygons.foreach_set("loop_start", np.arange(0, n * 3, 3, dtype=np.int32))
try: me.polygons.foreach_set("loop_total", np.full(n, 3, dtype=np.int32))
except Exception: pass
me.update(calc_edges=True); me.validate()
grass = bpy.data.objects.new("grass", me); col.objects.link(grass); me.materials.append(M_GRASS)

# ---------- the piece of house: foundation wall, sill plate, band joist, floor, and a framed wall with lap siding ----------
box("found_wall", -HX, HX, 0.0, WALL_T, B, Z_FW, M_CONC, 0.004)
box("sill_plate", -HX, HX, 0.011, 0.151, Z_FW, Z_FW + T2, M_PT_X, 0.002)
box("band_joist", -HX, HX, 0.011, 0.011 + T2, Z_FW + T2, Z_BJ1, M_WOOD_X, 0.002)
for sx in (-1, 1):
    box(f"floor_joist_{sx}", sx * (HX - T2), sx * HX, 0.011 + T2, WALL_T + 0.12, Z_FW + T2, Z_BJ1, M_WOOD_X, 0.002)
box("subfloor", -HX, HX, 0.011, WALL_T + 0.12, Z_BJ1, Z_SF, M_OSB)
box("sheathing", -HX, HX, 0.0, 0.011, Z_FW, Z_WT, M_OSB)
box("bottom_plate", -HX, HX, 0.011, 0.100, Z_SF, Z_SF + T2, M_WOOD_X, 0.002)
for k in range(2):
    box(f"top_plate_{k}", -HX, HX, 0.011, 0.100, Z_WT - (k + 1) * T2, Z_WT - k * T2, M_WOOD_X, 0.002)
for sx in (-1, 1):
    box(f"end_stud_{sx}", sx * (HX - T2), sx * HX, 0.011, 0.100, Z_SF + T2, Z_WT - 2 * T2, M_WOOD_Z, 0.002)
box("drywall", -HX, HX, 0.100, 0.1127, Z_SF, Z_WT, M_DRYWALL)
for k in range(9):
    z0, z1 = Z_SD0 + k * E, Z_SD0 + (k + 1) * E
    prism(f"siding_{k}", [(0.0, z0), (-0.014, z0), (-0.005, z1), (0.0, z1)], -HX, HX, M_SIDING, "x", 0.0012)
box("skirt_board", -HX, HX, -0.019, 0.0, Z_FW - 0.025, ZJB - 0.004, M_SKIRT, 0.002)
for nm, x0, x1 in (("l", -HX, X0 - 0.002), ("r", X1 + 0.002, HX)):            # the same trim board either side of the ledger
    box(f"skirt_{nm}", x0, x1, -0.019, 0.0, ZJB - 0.004, Z_SD0, M_SKIRT, 0.002)
# flashing over the ledger: up the wall behind the siding, across the top of the ledger and down its face
box("flashing_up", X0, X1, -0.0015, 0.0, ZJ, Z_SD0 + 0.03, M_FLASH)
box("flashing_top", X0, X1, -T2 - 0.004, 0.0, ZJ, ZJ + 0.0015, M_FLASH)
box("flashing_drip", X0, X1, -T2 - 0.004, -T2 - 0.0025, ZJ - 0.018, ZJ + 0.0015, M_FLASH)

# ---------- footings: a concrete pad and a round pier under each post ----------
footings, posts, post_hw = [], [], []
for sx in (-1, 1):
    xp = sx * PX
    footings.append(box(f"pad_{sx}", xp - PAD / 2, xp + PAD / 2, PYC - PAD / 2, PYC + PAD / 2, B, B + PAD_T, M_PIER, 0.006))
    footings.append(tube(f"pier_{sx}", (xp, PYC, B + PAD_T), (xp, PYC, PIER_TOP), PIER_R, M_PIER, 56))
    # steel post base: a standoff plate and a strap up two sides of the post
    zb = PIER_TOP + 0.012
    post_hw.append(box(f"base_{sx}", xp - PW / 2 - 0.004, xp + PW / 2 + 0.004, PY0 - 0.004, PY1 + 0.004, PIER_TOP, zb, M_GALV, 0.001))
    for s2 in (-1, 1):
        post_hw.append(box(f"base_strap_{sx}_{s2}", xp + s2 * PW / 2, xp + s2 * (PW / 2 + 0.003), PYC - 0.035, PYC + 0.035, zb, zb + 0.13, M_GALV))
        for i, (dy, dz) in enumerate(((-0.018, 0.035), (0.018, 0.065), (-0.018, 0.095))):
            post_hw.append(tube(f"base_nail_{sx}_{s2}_{i}", (xp + s2 * (PW / 2 + 0.003), PYC + dy, zb + dz), (xp + s2 * (PW / 2 + 0.005), PYC + dy, zb + dz), 0.004, M_ZINC, 12))
    # the post, notched at the top: the beam sits in the notch and is bolted through
    prof = [(PY0, zb), (PY1, zb), (PY1, ZJB), (YB + T2, ZJB), (YB + T2, ZBB), (PY0, ZBB)]
    posts.append(prism(f"post_{sx}", prof, xp - PW / 2, xp + PW / 2, M_PT_Z, "x", 0.003))
    for i, (dx_, z) in enumerate(((-0.032, ZBB + 0.065), (0.032, ZJB - 0.065))):
        post_hw += bolt_head(f"beam_bolt_{sx}_{i}", (xp + dx_, YB - T2, z), (0, -1, 0))
        post_hw += bolt_head(f"beam_nut_{sx}_{i}", (xp + dx_, PY1, z), (0, 1, 0))

# ---------- the beam: two 2x10 fastened together, on the posts ----------
beam = [box("beam_a", X0, X1, YB - T2, YB, ZBB, ZJB, M_PT_X, 0.003), box("beam_b", X0, X1, YB, YB + T2, ZBB, ZJB, M_PT_X, 0.003)]

# ---------- the ledger: a 2x8 fastened to the house's band joist with 1/2 in lag screws, two between each pair of joists ----------
ledger = [box("ledger", X0, X1, -T2, 0.0, ZJB, ZJ, M_PT_X, 0.002)]
for k in range(len(JX) - 1):
    xm = (JX[k] + JX[k + 1]) / 2
    ledger += bolt_head(f"lag_{k}_a", (xm - 0.075, -T2, ZJ - 0.05), (0, -1, 0))
    ledger += bolt_head(f"lag_{k}_b", (xm + 0.075, -T2, ZJB + 0.05), (0, -1, 0))

# ---------- joists and the rim joist across their ends ----------
joists = [box(f"joist_{k}", xj - T2 / 2, xj + T2 / 2, -(D - T2), -T2, ZJB, ZJ, M_PT_Y, 0.002) for k, xj in enumerate(JX)]
rim = box("rim_joist", X0, X1, -D, -(D - T2), ZJB, ZJ, M_PT_X, 0.002)

# ---------- joist hangers: a steel seat under each joist, sides nailed to it and flanges nailed to the ledger ----------
hangers = []
HT_, HH_, HD_ = 0.0016, 0.150, 0.050
for k, xj in enumerate(JX):
    hangers.append(box(f"hanger{k}_seat", xj - T2 / 2 - HT_, xj + T2 / 2 + HT_, -T2 - HD_, -T2, ZJB - HT_, ZJB, M_GALV))
    for sx in (-1, 1):
        xs = xj + sx * T2 / 2
        hangers.append(box(f"hanger{k}_side{sx}", xs, xs + sx * HT_, -T2 - HD_, -T2, ZJB - HT_, ZJB + HH_, M_GALV))
        for i, (dy, dz) in enumerate(((0.016, 0.040), (0.034, 0.085), (0.016, 0.125))):
            hangers.append(tube(f"hanger{k}_jn{sx}_{i}", (xs + sx * HT_, -T2 - dy, ZJB + dz), (xs + sx * (HT_ + 0.002), -T2 - dy, ZJB + dz), 0.0036, M_ZINC, 12))
        if X0 <= xs + sx * 0.036 <= X1:                # the end joists get a flange on the inside only
            hangers.append(box(f"hanger{k}_flange{sx}", xs, xs + sx * 0.036, -T2 - HT_, -T2, ZJB - HT_, ZJB + HH_, M_GALV))
            for i, dz in enumerate((0.022, 0.058, 0.094, 0.130)):
                hangers.append(tube(f"hanger{k}_ln{sx}_{i}", (xs + sx * 0.020, -T2 - HT_, ZJB + dz), (xs + sx * 0.020, -T2 - HT_ - 0.002, ZJB + dz), 0.0036, M_ZINC, 12))

# ---------- decking: boards across the joists, cut back on the right so the frame shows ----------
decking = []
for k in range(17):
    y1 = -0.030 - k * (DWID + DGAP); y0 = y1 - DWID; x1 = X_CUT[k % 2]
    decking.append(box(f"deck_{k}", X0 - 0.015, x1, y0, y1, ZJ, ZD, M_DECK_X, 0.003))
    for xj in JX:
        if xj < x1:
            for y in (y0 + 0.028, y1 - 0.028):
                decking.append(tube(f"deck_screw_{k}", (xj, y, ZD - 0.002), (xj, y, ZD + 0.0006), 0.0042, M_SCREW, 10))

# ---------- the guard: posts bolted outside the frame, two rails, balusters and a cap, along the left side and part of the front ----------
guard = []
ZG0, ZG1, ZR = ZD + 0.075, ZD + GH - T2, ZD + GH - T2 - 0.089
def gpost(nm, x0, x1, y0, y1, face):
    guard.append(box(f"gpost_{nm}", x0, x1, y0, y1, ZJB, ZG1, M_DECK_Z, 0.003))
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    for i, z in enumerate((ZJB + 0.045, ZJ - 0.045)):
        p = (cx + (0.02 if i else -0.02), y0, z) if face == "y" else (x0, cy + (0.02 if i else -0.02), z)
        guard.extend(bolt_head(f"gbolt_{nm}_{i}", p, (0, -1, 0) if face == "y" else (-1, 0, 0), washer=0.013, head=0.009))
gpost("front_l", X0, X0 + GP, -D - GP, -D, "y")
gpost("front_r", XG_END, XG_END + GP, -D - GP, -D, "y")
for i, yc in enumerate((-0.085, -0.87, -1.66)):
    gpost(f"left_{i}", X0 - GP, X0, yc - GP / 2, yc + GP / 2, "x")
XF1 = XG_END + GP
# along the front
guard += [box("grail_f_top", X0 + T2, XF1, -D, -D + T2, ZR, ZG1, M_DECK_X, 0.002),
          box("grail_f_bot", X0 + T2, XF1, -D, -D + T2, ZG0, ZG0 + 0.089, M_DECK_X, 0.002),
          box("gcap_f", X0 - 0.095, XF1 + 0.012, -D - 0.095, -D + 0.045, ZG1, ZD + GH, M_DECK_X, 0.004)]
x = X0 + 2 * T2 + 0.075
while x + T2 < XF1 - 0.02:
    guard.append(box(f"gbal_f_{len(guard)}", x, x + T2, -D + T2, -D + 2 * T2, ZG0, ZG1, M_DECK_Z, 0.002)); x += BAL
# along the left side
guard += [box("grail_l_top", X0, X0 + T2, -D, -0.02, ZR, ZG1, M_DECK_Y, 0.002),
          box("grail_l_bot", X0, X0 + T2, -D, -0.02, ZG0, ZG0 + 0.089, M_DECK_Y, 0.002),
          box("gcap_l", X0 - 0.095, X0 + 0.045, -D + 0.045, -0.02, ZG1, ZD + GH, M_DECK_Y, 0.004)]
y = -0.02 - 0.085
while y - T2 > -D + 2 * T2 + 0.05:
    guard.append(box(f"gbal_l_{len(guard)}", X0 + T2, X0 + 2 * T2, y - T2, y, ZG0, ZG1, M_DECK_Z, 0.002)); y -= BAL

PARTS = {
    "footing": footings,
    "post": posts,
    "beam": beam,
    "ledger": ledger,
    "joists": joists,
    "hangers": hangers,
    "decking": decking,
    "guard": guard,
}

# ---------- shots: camera position, target, lens, parts in order (max 3) ----------
SHOT = {
    "hero":   dict(pos=(8.78, -12.1, 6.24), look=(0.0, -1.2, 2.45), lens=30, parts=[]),
    "foot":   dict(pos=(4.27, -6.22, 1.69), look=(0.75, -1.9, 1.20), lens=30, parts=["footing", "post"]),
    "beam":   dict(pos=(3.0, -6.6, 1.50), look=(0.30, -1.95, 2.05), lens=34, parts=["beam"]),
    "frame":  dict(pos=(2.7, -2.9, 4.1), look=(0.65, -0.75, 2.70), lens=28, parts=["ledger", "joists"]),
    "hanger": dict(pos=(1.45, -1.05, 3.05), look=(0.60, -0.05, 2.36), lens=36, parts=["hangers"]),
    "deck":   dict(pos=(3.4, -5.2, 4.4), look=(-0.45, -1.3, 2.90), lens=30, parts=["decking", "guard"]),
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
