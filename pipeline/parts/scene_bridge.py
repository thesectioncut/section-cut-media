"""Parts of a cable-stayed bridge: 3D scene for the "Parts of..." format (Blender as a Python module, Cycles on CPU).

Santiago Calatrava's Alamillo Bridge in Seville (1992), as a tabletop model: a block cut out of the two river
banks with the river between them, the leaning pylon, the thirteen pairs of stay cables, the deck (a hexagonal
steel box beam down the middle with steel arms off both sides carrying the road, and a walkway on top of the
beam), and the pylon's foundation, a concrete cap on 54 piles, shown by digging a pit out of the near bank.

Everything is modelled at real size, in metres; the textures and the room are sized as if it were a model about
1/50 of that, so it sits in the same kind of room as the other "Parts of" videos. The walls are sky blue instead
of white, because the bridge itself is white.

Usage:
  python3 scene_bridge.py <out_dir> <mode> <shots> [scale] [samples]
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

# ---------- dimensions (metres, real size). x runs along the bridge from the pylon to the far bank, y across it, z is up ----------
G = 36.0                               # the ground: the top of the block cut out of the banks
ZR = G + 0.6                           # road level
ZW, ZB = G - 7.0, G - 11.0             # the water and the river bed
X_W, X_E, Y0 = -112.0, 226.0, 46.0     # the block: its west and east ends and half its width
XB0, XB1, SL = 4.0, 198.0, 15.0        # the tops of the two banks, and how far each slopes out to the river bed
XD0, XD1 = 4.0, 198.0                  # the deck: from the pylon's base to the far abutment (the real span is 200 m)
XCUT = 176.6                           # the "section" shot leaves the deck off east of here, just past the last cables, to show it in section
ANG = math.radians(58.0)               # the pylon's angle to the horizontal
H_PY = 142.0                           # the top of the pylon above the ground
CU, SU = math.cos(ANG), math.sin(ANG)
U = Vector((-CU, 0.0, SU))             # along the pylon, upwards (it leans away from the river)
N = Vector((SU, 0.0, CU))              # square to the pylon, towards the deck
A0 = Vector((-2.0, 0.0, ZR - 1.0))     # where the pylon's axis meets the deck
L_PY = (G + H_PY - A0.z) / SU          # the pylon's length along its axis
S_BOT = -9.0                           # the pylon carries on this far below the deck, into its base
PW0, PD0, PW1, PD1 = 3.4, 6.4, 2.3, 3.4   # half-width and half-depth of the pylon at the bottom and at the top
NC = 13                                # pairs of stay cables
XC = [30.0 + 12.0 * i for i in range(NC)]   # where each pair meets the deck
YC_D, YC_P = 2.55, 1.1                 # half the gap between the two cables of a pair: at the deck, at the pylon
ZC = ZR + 0.82
R_CABLE = 0.30                         # drawn about three times too thick, so the cables read at this size
HEX = [(-1.9, 1.6), (1.9, 1.6), (3.4, -0.2), (1.7, -2.8), (-1.7, -2.8), (-3.4, -0.2)]   # the box beam: (y, z from road level)
WALK_Z = ZR + 1.6                      # the walkway on top of the beam, 1.6 m above the road
RD_IN, RD_OUT = 3.5, 16.0              # a carriageway, measured from the centre line: three lanes
RIB = 4.0                              # an arm off each side of the beam every 4 m
CAP = (-30.0, 5.0, -12.0, 12.0, G - 6.0, G - 1.0)     # the pile cap under the pylon
PILE_R = 1.0                           # 54 piles, 2 m across (9 x 6); the real ones are 48 m long and run on below the block
YN, XN0, XN1, ZN = -4.0, -36.0, 2.0, 3.0   # the pit dug out of the near side of the west bank, round the foundation
TEX_K = 1 / 50.0                       # textures are sized as on a model about 1/50 of full size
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

# every texture below is sized in model metres: scale the coordinates down, and the bump heights up, by TEX_K
_nb_init, _nb_bump = NB.__init__, NB.bump
def _init(s, name, rough=0.8):
    _nb_init(s, name, rough)
    vm = s.n.new("ShaderNodeVectorMath"); vm.operation = "SCALE"
    s.l.new(s.P, vm.inputs[0]); vm.inputs["Scale"].default_value = TEX_K
    s.P = vm.outputs["Vector"]
def _bump(s, height, strength=0.3, dist=0.002):
    _nb_bump(s, height, strength, dist / TEX_K)
NB.__init__, NB.bump = _init, _bump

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

def water(name):
    """river water, as the clear resin of a model: dark, glossy, with a faint ripple"""
    b = NB(name, 0.07)
    b.bsdf.inputs["Base Color"].default_value = (0.012, 0.070, 0.090, 1)
    b.bump(b.math("ADD", b.math("MULTIPLY", b.noise(b.P, 60.0, 2.0), 0.6), b.math("MULTIPLY", b.noise(b.P, 260.0, 2.0), 0.4)), 0.10, 0.003)
    return b.m

M_FLOOR = concrete("floor")
M_ROOM = paint("room", (0.36, 0.56, 0.80), 0.9)                          # sky blue, so the white bridge stands out
M_WHITE = paint("white_steel", (0.84, 0.84, 0.82), 0.40, coat=0.15)      # the bridge's steel is painted white
M_CABLE = paint("cable", (0.82, 0.82, 0.80), 0.45)
M_CONC = concrete("concrete", base=0.42, rough=0.80, grain=1.0)          # abutments, slab, kerbs, the pylon's base
M_CAP = concrete("cap", base=0.33, rough=0.80, grain=1.0)
M_PILE = concrete("pile", base=0.45, rough=0.78, grain=1.0)
M_SOIL = soil("soil")
M_GRASS = soil("grass", (0.080, 0.185, 0.032))
M_WATER = water("water")
M_ASPH = paint("asphalt", (0.050, 0.050, 0.055), 0.85, grain=0.03)
M_LINE = paint("line", (0.80, 0.80, 0.76), 0.6)
M_WALK = paint("walkway", (0.56, 0.36, 0.22), 0.7, grain=0.03)
M_RAIL = metal("rail", (0.72, 0.73, 0.75), 0.35)
M_GLASS = paint("glass", (0.02, 0.03, 0.04), 0.08)
M_TYRE = paint("tyre", (0.015, 0.015, 0.015), 0.8)
M_TRUNK = paint("trunk", (0.16, 0.10, 0.06), 0.9)
M_LEAF = [soil(f"leaf{i}", c) for i, c in enumerate(((0.045, 0.14, 0.028), (0.065, 0.18, 0.035), (0.035, 0.11, 0.025)))]
M_CAR = [paint(f"car{i}", c, 0.3, coat=0.5) for i, c in enumerate(((0.80, 0.80, 0.80), (0.42, 0.44, 0.46), (0.08, 0.08, 0.09), (0.55, 0.05, 0.04), (0.05, 0.16, 0.42), (0.75, 0.72, 0.62)))]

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

rng = random.Random(7)

# ---------- room: a concrete floor and two sky-blue walls ----------
box("floor", -1500, 3000, -3000, 500, -8.0, 0.0, M_FLOOR)
box("wall_side", -1500, -1490, -3000, 500, 0.0, 1200.0, M_ROOM)
box("wall_back", -1500, 3000, Y0 + 150, Y0 + 160, 0.0, 1200.0, M_ROOM)

# ---------- the block of ground: two banks and the river bed, with a pit dug out round the pylon's foundation ----------
PROFILE = [(X_W, G), (XB0, G), (XB0 + SL, ZB), (XB1 - SL, ZB), (XB1, G), (X_E, G)]
XWAT0 = XB0 + SL * (G - ZW) / (G - ZB); XWAT1 = XB1 - SL * (G - ZW) / (G - ZB)      # where the water meets each bank

def ztop(x):
    return float(np.interp(x, [p[0] for p in PROFILE], [p[1] for p in PROFILE]))

def top_line(x0, x1):
    return [(x, ztop(x)) for x in [x0] + [p[0] for p in PROFILE if x0 < p[0] < x1] + [x1]]

def ground(name, x0, x1, y0, y1):
    """a piece of the block between x0 and x1: soil, with grass on the banks down to the water"""
    prism(name, [(x0, 0.0), (x1, 0.0)] + top_line(x0, x1)[::-1], y0, y1, M_SOIL, axis="y")
    for nm, a, b in (("w", x0, min(x1, XWAT0 + 0.5)), ("e", max(x0, XWAT1 - 0.5), x1)):
        if b - a > 0.5:
            ln = top_line(a, b)
            prism(f"{name}_grass_{nm}", [(x, z + 0.06) for x, z in ln] + [(x, z - 0.9) for x, z in ln[::-1]], y0 - 0.04, y1 + 0.04, M_GRASS, axis="y")

ground("ground_back", X_W, X_E, YN, Y0)
ground("ground_front_w", X_W, XN0, -Y0, YN)
ground("ground_front_e", XN1, X_E, -Y0, YN)
box("pit_floor", XN0, XN1, -Y0, YN, 0.0, ZN, M_SOIL)
prism("water", [(XWAT0, ZW), (XB0 + SL, ZB), (XB1 - SL, ZB), (XWAT1, ZW)], -Y0 - 0.06, Y0 + 0.06, M_WATER, axis="y")

# ---------- the foundation: a concrete cap on 54 piles (9 x 6), under the pylon ----------
cap = box("pile_cap", *CAP, M_CAP, 0.15)
piles = [tube(f"pile_{i}_{j}", (-28.0 + 4.0 * i, -10.0 + 4.0 * j, 1.0), (-28.0 + 4.0 * i, -10.0 + 4.0 * j, CAP[4] + 0.1), PILE_R, M_PILE, 32)
         for i in range(9) for j in range(6)]
box("pylon_base", -13.5, 6.5, -3.45, 3.45, G - 1.0, ZR + 1.9, M_CONC, 0.2)

# ---------- the pylon: one straight tapering box, leaning back at 58 degrees ----------
def pylon_ring(s, w, d, ch):
    c = A0 + U * s
    pts = [(-w + ch, -d), (w - ch, -d), (w, -d + ch), (w, d - ch), (w - ch, d), (-w + ch, d), (-w, d - ch), (-w, -d + ch)]
    return [tuple(c + Vector((0.0, y, 0.0)) + N * n) for y, n in pts]

pylon = add("pylon", pylon_ring(S_BOT, PW0, PD0, 0.9) + pylon_ring(L_PY, PW1, PD1, 0.6),
            [tuple(range(7, -1, -1)), tuple(range(8, 16))] + [(i, (i + 1) % 8, (i + 1) % 8 + 8, i + 8) for i in range(8)], M_WHITE, 0.10)

# ---------- the stay cables: 13 pairs, all at the same angle (a harp), from the pylon's front face down to the beam ----------
def face_pt(s):
    """a point on the centre line of the pylon's front face, s metres up the pylon"""
    return A0 + U * s + N * (PD0 + (PD1 - PD0) * (s - S_BOT) / (L_PY - S_BOT) - 0.15)

def cross2(a, b): return a.x * b.z - a.z * b.x

cdir = (face_pt(L_PY - 9.0) - Vector((XC[-1], 0.0, ZC))).normalized()      # the top cable sets the angle
q0 = face_pt(0.0); qv = face_pt(1.0) - q0
cables, cables_px = [], []
for i, x in enumerate(XC):
    s = cross2(Vector((x, 0.0, ZC)) - q0, cdir) / cross2(qv, cdir)
    p = q0 + qv * s
    for sg in (-1, 1):
        a, b = (x, sg * YC_D, ZC), (p.x, sg * YC_P, p.z)
        cables.append(tube(f"cable_{i}_{sg}", a, b, R_CABLE, M_CABLE, 12))
        px = tube(f"px_cable_{i}_{sg}", a, b, 0.85, BLACK, 8); px.hide_render = True; cables_px.append(px)   # a fatter stand-in, for the mask
    if i in (0, NC - 1): print("cable", i, "meets the pylon", round(s, 1), "m up, of", round(L_PY, 1), flush=True)
print("cable angle", round(math.degrees(math.atan2(cdir.z, -cdir.x)), 1), flush=True)

# ---------- the deck: the box beam (the spine), an arm off each side every 4 m (the wings), the road slabs and the walkway ----------
# It is built in two lengths that meet at XCUT. The "section" shot leaves the short east length off, so the deck shows in section.
def hollow(name, outer, inner, a0, a1, mat):
    """a tube along x from a0 to a1: its outline (y, z) outside and inside"""
    n = len(outer)
    v = [(a0, y, z) for y, z in outer] + [(a1, y, z) for y, z in outer] + [(a0, y, z) for y, z in inner] + [(a1, y, z) for y, z in inner]
    f = []
    for i in range(n):
        j = (i + 1) % n
        f += [(i, j, j + n, i + n), (2 * n + i, 3 * n + i, 3 * n + j, 2 * n + j), (i, 2 * n + i, 2 * n + j, j), (n + i, n + j, 3 * n + j, 3 * n + i)]
    return add(name, v, f, mat)

def shrink(prof, ky, kz, zc=-0.6):
    return [(y * ky, zc + (z - zc) * kz) for y, z in prof]

def markings(tag, x0, x1, sg):
    made = []
    for yl in (4.0, 15.5):
        made.append(box(f"line_{tag}_{yl}", x0, x1, sg * (yl - 0.12), sg * (yl + 0.12), ZR, ZR + 0.02, M_LINE))
    for yl in (7.83, 11.67):
        xx = math.ceil((x0 + 1.0) / 9.0) * 9.0
        while xx + 3.0 < x1:
            made.append(box(f"dash_{tag}_{yl}_{int(xx)}", xx, xx + 3.0, sg * (yl - 0.12), sg * (yl + 0.12), ZR, ZR + 0.02, M_LINE)); xx += 9.0
    return made

HEX_O = [(y, ZR + z) for y, z in HEX]
HEX_I = [(y, ZR + z) for y, z in shrink(HEX, 0.885, 0.84)]          # the plate is drawn about 0.35 m thick so it reads; the real one is far thinner
spine, ribs, rails, cars, walk, deck_end = [], [], [], [], [], []
for tag, xa, xb in (("a", XD0, XCUT), ("b", XCUT, XD1)):
    made = [hollow(f"spine_{tag}", HEX_O, HEX_I, xa - (2.0 if tag == "a" else 0.0), xb, M_WHITE)]
    spine.append(made[0])
    for sg in (-1, 1):
        made += [box(f"edge_beam_{tag}_{sg}", xa, xb, sg * 15.9, sg * 16.3, ZR - 0.95, ZR - 0.35, M_WHITE),
                 box(f"slab_{tag}_{sg}", xa, xb, sg * 3.2, sg * 16.3, ZR - 0.35, ZR - 0.08, M_CONC),
                 box(f"asphalt_{tag}_{sg}", xa, xb, sg * 3.2, sg * 16.3, ZR - 0.08, ZR, M_ASPH),
                 box(f"kerb_{tag}_{sg}", xa, xb, sg * 3.2, sg * RD_IN, ZR, ZR + 0.45, M_CONC),
                 box(f"barrier_{tag}_{sg}", xa, xb, sg * RD_OUT, sg * 16.3, ZR, ZR + 0.9, M_WHITE)]
        made += markings(f"d{tag}", xa, xb, sg)
        for z in (0.6, 1.15):
            rails.append(tube(f"rail_{tag}_{sg}_{z}", (max(xa, 8.0), sg * 1.82, WALK_Z + 0.08 + z), (xb, sg * 1.82, WALK_Z + 0.08 + z), 0.06, M_RAIL, 8)); made.append(rails[-1])
    walk.append(box(f"walkway_{tag}", max(xa, 7.0), xb, -1.75, 1.75, WALK_Z, WALK_Z + 0.08, M_WALK)); made.append(walk[-1])
    if tag == "b": deck_end += made
x = XD0 + RIB
while x < XD1 - 1.0:
    for sg in (-1, 1):
        ribs.append(prism(f"rib_{int(x)}_{sg}", [(sg * 3.3, ZR - 0.35), (sg * 16.0, ZR - 0.35), (sg * 16.0, ZR - 0.85), (sg * 1.9, ZR - 2.55)], x - 0.18, x + 0.18, M_WHITE))
        rails.append(tube(f"rail_post_{sg}_{int(x)}", (x, sg * 1.82, WALK_Z), (x, sg * 1.82, WALK_Z + 1.23), 0.05, M_RAIL, 8))
        if x > XCUT: deck_end += [ribs[-1], rails[-1]]
    if XCUT - 14.0 < x < XCUT:                                        # a few of the frames inside the box beam, seen through the cut end
        hollow(f"frame_{int(x)}", [(y, ZR + z) for y, z in shrink(HEX, 0.88, 0.835)], [(y, ZR + z) for y, z in shrink(HEX, 0.52, 0.50)], x - 0.12, x + 0.12, M_WHITE)
    x += RIB

# beyond the far abutment the walkway comes down a ramp to the ground
prism("ramp", [(XD1, G - 0.5), (X_E - 2.0, G - 0.5), (X_E - 2.0, G + 0.1), (XD1 + 8.0, WALK_Z), (XD1, WALK_Z)], -1.9, 1.9, M_CONC, axis="y")
prism("ramp_top", [(XD1, WALK_Z), (XD1 + 8.0, WALK_Z), (X_E - 2.0, G + 0.1), (X_E - 2.0, G + 0.18), (XD1 + 8.0, WALK_Z + 0.08), (XD1, WALK_Z + 0.08)], -1.75, 1.75, M_WALK, axis="y")

# ---------- abutments: where the deck lands on each bank ----------
for nm, xa, xb, xw in (("e", XD1 - 9.0, XD1, XD1 + 2.5), ("w", XD0 + 9.0, XD0, XD0 - 1.6)):
    box(f"abut_seat_{nm}", xa, xb, -17.5, 17.5, ZB - 2.0, ZR - 2.95, M_CONC, 0.1)
    box(f"abut_back_{nm}", xb, xw, -17.5, 17.5, ZB - 2.0, ZR - 0.36, M_CONC, 0.1)

# ---------- the roads on the banks, lane lines, a few cars and trees for scale ----------
ROADS = [("wn", X_W, XD0, 1), ("ws", X_W, XN0, -1), ("en", XD1, X_E, 1), ("es", XD1, X_E, -1)]
for tag, x0, x1, sg in ROADS:
    box(f"road_{tag}", x0, x1, sg * 3.2, sg * 16.3, G - 0.2, ZR, M_ASPH)
    markings(tag, x0, x1, sg)

def car(k, x, y, heading, mat):
    L, Wd = 4.4, 1.8
    grp = [box(f"car{k}_body", x - L / 2, x + L / 2, y - Wd / 2, y + Wd / 2, ZR + 0.28, ZR + 0.86, mat, 0.10),
           box(f"car{k}_cab", x - 1.25 - 0.2 * heading, x + 1.05 - 0.2 * heading, y - 0.80, y + 0.80, ZR + 0.84, ZR + 1.40, M_GLASS, 0.12),
           box(f"car{k}_roof", x - 1.05 - 0.2 * heading, x + 0.85 - 0.2 * heading, y - 0.74, y + 0.74, ZR + 1.37, ZR + 1.45, mat, 0.03)]
    for dx in (-1.4, 1.4):
        for dy in (-0.80, 0.80):
            grp.append(tube(f"car{k}_wheel", (x + dx, y + dy - 0.11, ZR + 0.33), (x + dx, y + dy + 0.11, ZR + 0.33), 0.33, M_TYRE, 16))
    return grp

LANES = (5.9, 9.75, 13.6)
k = 0
for sg in (-1, 1):
    for lane in LANES:
        x = X_W + rng.uniform(8, 40)
        while x < X_E - 8:
            if sg == 1 or not (XN0 - 6 < x < XD0 + 4):
                one = car(k, x, sg * lane, -sg, M_CAR[rng.randrange(len(M_CAR))]); cars += one; k += 1
                if XCUT - 3.0 < x < XD1 + 3.0: deck_end += one
            x += rng.uniform(22, 70)

def tree(k, x, y, h):
    tube(f"tree{k}_trunk", (x, y, G), (x, y, G + 0.5 * h), 0.03 * h, M_TRUNK, 8)
    for j in range(3):
        a = rng.uniform(0, 6.283); r = h * rng.uniform(0.26, 0.34)
        ball(f"tree{k}_crown{j}", (x + 0.16 * h * math.cos(a), y + 0.16 * h * math.sin(a), G + h * (0.55 + 0.13 * j)), r, M_LEAF[(k + j) % 3])

k = 0
for x0, x1, y0, y1, n in ((X_W + 6, XN0 - 6, -42, -22, 6), (X_W + 6, -8, 22, 42, 9), (XD1 + 8, X_E - 5, 24, 42, 3)):
    placed = []
    for _ in range(200):
        if len(placed) == n: break
        x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
        if all((x - a) ** 2 + (y - b) ** 2 > 81 for a, b in placed):
            placed.append((x, y)); tree(k, x, y, rng.uniform(9.0, 13.0)); k += 1

PARTS = {
    "pylon": [pylon],
    "cables": cables_px,
    "spine": spine,
    "wings": ribs,
    "walkway": walk,
    "foundation": [cap] + piles,
}
GROUPS = {"cables": cables, "rails": rails, "cars": cars, "deck_end": deck_end}     # things a shot can leave out: "hide" (still and mask) or "mask_hide" (mask only)

# ---------- shots: camera position, target, lens, parts in order (max 3) ----------
SHOT = {
    "hero":    dict(pos=(738.0, -542.0, 262.0), look=(72.0, 0.0, 110.0), lens=33, parts=[]),
    "tower":   dict(pos=(520.0, -430.0, 90.0), look=(30.0, 0.0, 120.0), lens=36, parts=["pylon"], mask_hide=["cables", "rails"]),
    "tower_c": dict(pos=(520.0, -430.0, 90.0), look=(30.0, 0.0, 120.0), lens=36, parts=["cables"], mask_only=True),
    "section": dict(pos=(236.0, -16.0, ZR + 10.0), look=(XCUT, 0.0, ZR + 5.0), lens=22, parts=["spine", "wings", "walkway"], hide=["deck_end"], mask_hide=["cables", "rails"]),
    "found":   dict(pos=(18.0, -118.0, 56.0), look=(-15.0, -6.0, 21.0), lens=34, parts=["foundation"]),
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
    bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = float(os.environ.get("WORLD", 0.75))
    sun = [float(v) for v in os.environ.get("SUN", "0.55,-1.0,1.15").split(",")]      # the direction the sun is in
    light("sun", "SUN", tuple(sun), (0.0, 0.0, 0.0), float(os.environ.get("SUN_E", 3.0)), angle=math.radians(16))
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
    vs.exposure = float(os.environ.get("EXPOSURE", 0.0))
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
cam_d.sensor_fit = "VERTICAL"; cam_d.sensor_height = 36; cam_d.clip_start = 1.0; cam_d.clip_end = 9000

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
    cam_d.dof.use_dof = False
    for o in real: o.hide_render = o.name.startswith("px_")           # stand-ins show only in a mask, when their part is asked for
    gone = set()
    for g in s.get("hide", []) + (s.get("mask_hide", []) if MODE == "mask" else []):   # "mask_hide": thin things in front of a part that would cut its outline up
        for o in GROUPS[g]: o.hide_render = True; gone.add(o.name)
    if MODE == "mask":
        if not s["parts"]: continue
        set_all_black()
        for k, part in enumerate(s["parts"]):
            for o in PARTS[part]:
                if o.name not in gone: o.hide_render = False
                for sl in o.material_slots: sl.material = KEY[k]
        r.filepath = os.path.join(OUT, f"{name}.mask.png")
    else:
        if s.get("mask_only"): continue
        r.filepath = os.path.join(OUT, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", name, MODE, flush=True)
json.dump({k: v["parts"] for k, v in SHOT.items()}, open(os.path.join(OUT, "shots.json"), "w"), indent=1)
