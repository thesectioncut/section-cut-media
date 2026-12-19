"""Parts of a Door: 3D scene for the "Parts of..." format (Blender as a Python module, Cycles on CPU).

A 36 x 80 inch front door in its frame, seen from outside, standing open into the house: the door slab,
the two side jambs and the head, the stop the door closes against, three hinges, the strike plate,
the sill with its threshold, and the casing over the gap between the frame and the wall. The wall is a
short piece of a wood-framed house wall with lap siding.

Usage:
  python3 scene_door.py <out_dir> <mode> <shots> [scale] [samples]
    mode   beauty | mask
    shots  comma list of shot names, or "all"
    scale  resolution scale, 1.0 = 1440x2560 (default 1.0)
    samples  Cycles samples (default 64 beauty, 8 mask)

beauty: the photoreal still for each shot (<shot>.png). A shot marked mask_only has no still of its own:
        it repeats another shot's camera for a second mask (in the spec: "shot" for the still, "mask" for the mask).
mask:   the same camera with the scene black and each part to be labelled in a pure
        colour (<shot>.mask.png): red, green, blue = the first, second, third part of that shot.
Also writes <out_dir>/shots.json with every shot's parts in order.
"""
import sys, os, json, math
import bpy, bmesh
from mathutils import Vector, Matrix

OUT = sys.argv[1]
MODE = sys.argv[2]
SHOTS = sys.argv[3]
SCALE = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else (64 if MODE == "beauty" else 8)
os.makedirs(OUT, exist_ok=True)

# ---------- door dimensions (metres). x runs along the wall, y goes into the house, z is up ----------
DW, DH, DT = 0.9144, 2.032, 0.0445      # the slab: 36 in wide, 80 in tall, 1 3/4 in thick
G = 0.003                               # the gap round the slab
XL, XR = -(DW / 2 + G), DW / 2 + G      # inside faces of the two side jambs. Hinges on the left (XL), latch on the right
JT, JW = 0.032, 0.116                   # jamb: 1 1/4 in thick, 4 9/16 in wide. y = 0 is its outside edge
Z_SILL, Z_TH = 0.020, 0.032             # top of the sill, top of the threshold
ZB = Z_TH + 0.004; ZT = ZB + DH         # bottom and top of the slab
ZH = ZT + G                             # underside of the head
RO = XR + JT + 0.012                    # half the rough opening: a 1/2 in gap each side for shims
ST, SW = 0.013, 0.040                   # the stop: 1/2 in thick, 1 5/8 in wide
Y_D0 = JW - DT                          # the closed slab fills y = Y_D0 .. JW
Y_S1 = Y_D0 - 0.002; Y_S0 = Y_S1 - SW   # the stop, just outside the slab
CW, CT = 0.089, 0.027                   # casing: 3 1/2 in wide, 1 1/16 in thick
CX0 = XR + 0.006; CX1 = CX0 + CW        # casing: a 1/4 in reveal on the jamb
ZC0 = ZH + 0.006; ZC1 = ZC0 + 0.114     # head casing
E = ZC1 / 16                            # siding exposure, about 5 3/8 in: a course ends level with the head casing
WX, WH = 0.95, 17 * E                   # the piece of wall: half width and height
Y_SH, Y_ST = 0.011, 0.100               # sheathing 0..Y_SH, studs Y_SH..Y_ST, drywall Y_ST..Y_DW
Y_DW = 0.1127
OPEN = math.radians(float(os.environ.get("DOOR_OPEN", 72)))   # how far the door stands open
PIN = Vector((XL + 0.0015, JW + 0.0075, 0.0))                  # the hinge pin
Z_LATCH = 0.95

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
M_FLOOR = concrete("floor")
M_ROOM = paint("room", (0.86, 0.86, 0.86), 0.9)
M_TRIM = paint("trim", (0.84, 0.84, 0.82), 0.42, grain=0.05)            # frame, stop and casing: white semi-gloss
M_DOOR = paint("door", (0.016, 0.036, 0.105), 0.36, grain=0.06, coat=0.25)   # the slab: navy
M_SIDING = siding_paint("siding", (0.215, 0.225, 0.205))
M_DRYWALL = paint("drywall", (0.80, 0.80, 0.78), 0.9)
M_WOOD_Z = wood("wood_z", (0, 0, 1))
M_WOOD_X = wood("wood_x", (1, 0, 0))
M_OSB = osb("osb", (1, 0, 0))
M_OAK = wood("oak", (1, 0, 0), light=(0.60, 0.40, 0.20), dark=(0.40, 0.24, 0.10), rough=0.42)
M_BRASS = metal("brass", (0.83, 0.62, 0.30), 0.30)
M_BRASS_D = metal("brass_dark", (0.55, 0.39, 0.17), 0.38)
M_ALU = metal("alu", (0.70, 0.71, 0.72), 0.42, brushed=(1, 0, 0))
M_DARK = paint("dark", (0.02, 0.02, 0.02), 0.9)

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

# ---------- the piece of wall: studs, sheathing outside, drywall inside, lap siding ----------
ZRO = ZH + JT + 0.012                        # top of the rough opening
for nm, x0, x1, z0, z1 in (("l", -WX, -RO, 0.0, WH), ("r", RO, WX, 0.0, WH), ("t", -RO, RO, ZRO, WH)):
    box(f"sheath_{nm}", x0, x1, 0.0, Y_SH, z0, z1, M_OSB)
    box(f"drywall_{nm}", x0, x1, Y_ST, Y_DW, z0, z1, M_DRYWALL)
T2 = 0.038
for k in range(2):
    box(f"top_plate_{k}", -WX, WX, Y_SH, Y_ST, WH - (k + 1) * T2, WH - k * T2, M_WOOD_X, 0.002)
for sx in (-1, 1):
    box(f"bottom_plate_{sx}", sx * RO, sx * WX, Y_SH, Y_ST, 0.0, T2, M_WOOD_X, 0.002)
    for k, x in enumerate((WX - T2, RO + T2, RO, 0.72)):       # end stud, king stud, jack stud, one in between
        top = ZRO if k == 2 else WH - 2 * T2
        box(f"stud_{sx}_{k}", sx * x, sx * (x + T2) if k else sx * WX, Y_SH, Y_ST, T2, top, M_WOOD_Z, 0.002)
box("header", -RO - T2, RO + T2, Y_SH, Y_ST, ZRO, ZRO + 0.184, M_WOOD_X, 0.002)

siding = []
for k in range(17):
    z0, z1 = k * E, (k + 1) * E
    prof = [(0.0, z0), (-0.014, z0), (-0.005, z1), (0.0, z1)]
    spans = [(-WX, WX)] if z0 >= ZC1 - 1e-6 else [(-WX, -CX1 - 0.002), (CX1 + 0.002, WX)]
    for j, (a, b) in enumerate(spans):
        siding.append(prism(f"siding_{k}_{j}", prof, a, b, M_SIDING, "x", 0.0012))

# ---------- the frame: two side jambs and the head ----------
jamb_l = box("jamb_l", XL - JT, XL, 0.0, JW, 0.0, ZH + JT, M_TRIM)
# the latch-side jamb is in pieces, to leave a pocket behind the strike plate for the latch
HY0, HY1 = Y_D0 + 0.0135, Y_D0 + 0.0315
HZ0, HZ1 = Z_LATCH - 0.016, Z_LATCH + 0.016
jamb_r = [box("jamb_r_lo", XR, XR + JT, 0.0, JW, 0.0, HZ0, M_TRIM),
          box("jamb_r_hi", XR, XR + JT, 0.0, JW, HZ1, ZH + JT, M_TRIM),
          box("jamb_r_a", XR, XR + JT, 0.0, HY0, HZ0, HZ1, M_TRIM),
          box("jamb_r_b", XR, XR + JT, HY1, JW, HZ0, HZ1, M_TRIM),
          box("jamb_r_pocket", XR + 0.014, XR + JT, HY0, HY1, HZ0, HZ1, M_DARK)]
head = box("head", XL, XR, 0.0, JW, ZH, ZH + JT, M_TRIM)

# ---------- the stop: a strip on both jambs and the head, just outside the slab ----------
stops = [box("stop_l", XL, XL + ST, Y_S0, Y_S1, 0.018, ZH, M_TRIM, 0.0015),
         box("stop_r", XR - ST, XR, Y_S0, Y_S1, 0.018, ZH, M_TRIM, 0.0015),
         box("stop_h", XL + ST, XR - ST, Y_S0, Y_S1, ZH - ST, ZH, M_TRIM, 0.0015)]

# ---------- the sill (aluminium, sloped to shed water) and the threshold on top of it ----------
sill = prism("sill", [(-0.045, 0.0), (JW, 0.0), (JW, Z_SILL), (0.040, Z_SILL), (-0.045, 0.007)], XL, XR, M_ALU, "x", 0.001)
threshold = prism("threshold", [(Y_D0 - 0.016, Z_SILL), (Y_D0 - 0.004, Z_TH), (JW + 0.004, Z_TH), (JW + 0.012, Z_SILL)], XL, XR, M_OAK, "x", 0.0015)

# ---------- the casing: flat trim outside, over the gap between the frame and the wall ----------
casing = [box("casing_l", -CX1, -CX0, -CT, 0.0, 0.0, ZC0, M_TRIM, 0.002),
          box("casing_r", CX0, CX1, -CT, 0.0, 0.0, ZC0, M_TRIM, 0.002),
          box("casing_h", -CX1, CX1, -CT, 0.0, ZC0, ZC1, M_TRIM, 0.002)]

# ---------- the strike plate, on the latch-side jamb ----------
SY0, SY1 = Y_D0 + 0.003, JW - 0.003
SZ0, SZ1 = Z_LATCH - 0.032, Z_LATCH + 0.032
SXa, SXb = XR - 0.0013, XR + 0.0004
strike = [box("strike_lo", SXa, SXb, SY0, SY1, SZ0, HZ0, M_BRASS),
          box("strike_hi", SXa, SXb, SY0, SY1, HZ1, SZ1, M_BRASS),
          box("strike_a", SXa, SXb, SY0, HY0, HZ0, HZ1, M_BRASS),
          box("strike_b", SXa, SXb, HY1, SY1, HZ0, HZ1, M_BRASS),
          box("strike_lip", SXa, XR + 0.003, JW - 0.004, JW + 0.004, Z_LATCH - 0.020, Z_LATCH + 0.020, M_BRASS)]
for k, dz in enumerate((-0.024, 0.024)):
    strike.append(tube(f"strike_screw_{k}", (SXa + 0.0002, (SY0 + SY1) / 2, Z_LATCH + dz), (SXa - 0.0006, (SY0 + SY1) / 2, Z_LATCH + dz), 0.0034, M_BRASS_D, 16))

# ---------- the slab, built closed and then swung open on the hinge pin ----------
moving = []
def mv(ob): moving.append(ob); return ob
DX0, DX1 = XL + G, XR - G
SWd, TR, LR0, LR1, BR, MW, REC = 0.115, 0.115, 0.88, 1.02, 0.235, 0.050, 0.011
slab = [mv(box("stile_hinge", DX0, DX0 + SWd, Y_D0, JW, ZB, ZT, M_DOOR, 0.002)),
        mv(box("stile_latch", DX1 - SWd, DX1, Y_D0, JW, ZB, ZT, M_DOOR, 0.002)),
        mv(box("rail_top", DX0 + SWd, DX1 - SWd, Y_D0, JW, ZT - TR, ZT, M_DOOR, 0.002)),
        mv(box("rail_lock", DX0 + SWd, DX1 - SWd, Y_D0, JW, LR0, LR1, M_DOOR, 0.002)),
        mv(box("rail_bottom", DX0 + SWd, DX1 - SWd, Y_D0, JW, ZB, ZB + BR, M_DOOR, 0.002)),
        mv(box("mullion_lo", -MW, MW, Y_D0, JW, ZB + BR, LR0, M_DOOR, 0.002)),
        mv(box("mullion_hi", -MW, MW, Y_D0, JW, LR1, ZT - TR, M_DOOR, 0.002)),
        mv(box("panels", DX0 + SWd, DX1 - SWd, Y_D0 + REC, JW - REC, ZB + BR, ZT - TR, M_DOOR))]
# lever handle, both sides, and the latch in the edge of the slab
XH = DX1 - 0.060
for nm, y0, sgn in (("out", Y_D0, -1), ("in", JW, 1)):
    mv(tube(f"rose_{nm}", (XH, y0, Z_LATCH), (XH, y0 + sgn * 0.008, Z_LATCH), 0.030, M_BRASS))
    mv(tube(f"neck_{nm}", (XH, y0 + sgn * 0.008, Z_LATCH), (XH, y0 + sgn * 0.052, Z_LATCH), 0.0105, M_BRASS))
    mv(tube(f"lever_{nm}", (XH, y0 + sgn * 0.050, Z_LATCH), (XH - 0.118, y0 + sgn * 0.050, Z_LATCH), 0.0088, M_BRASS))
    mv(ball(f"lever_knuckle_{nm}", (XH, y0 + sgn * 0.050, Z_LATCH), 0.0105, M_BRASS))
    mv(ball(f"lever_tip_{nm}", (XH - 0.118, y0 + sgn * 0.050, Z_LATCH), 0.0088, M_BRASS))
mv(box("latch_face", DX1 - 0.0003, DX1 + 0.0012, Y_D0 + 0.010, JW - 0.010, Z_LATCH - 0.028, Z_LATCH + 0.028, M_BRASS))
mv(box("latch_bolt", DX1, DX1 + 0.0105, HY0 + 0.0025, HY1 - 0.0025, Z_LATCH - 0.010, Z_LATCH + 0.010, M_BRASS, 0.001))

# ---------- three hinges: one leaf on the jamb, one on the edge of the slab, the knuckle and pin between ----------
HH = 0.102                                  # a 4 in hinge
HZ = [ZT - 0.178 - HH / 2, (ZT - 0.178 + ZB + 0.279) / 2, ZB + 0.279 + HH / 2]
LY0, LY1 = JW - 0.034, JW + 0.006
hinges = []
for i, zc in enumerate(HZ):
    hinges.append(box(f"hinge{i}_jamb_leaf", XL - 0.0012, XL + 0.0005, LY0, LY1, zc - HH / 2, zc + HH / 2, M_BRASS))
    hinges.append(mv(box(f"hinge{i}_door_leaf", DX0 - 0.0005, DX0 + 0.0012, LY0, LY1, zc - HH / 2, zc + HH / 2, M_BRASS)))
    n = 5; seg = HH / n
    for k in range(n):
        z0 = zc - HH / 2 + k * seg
        hinges.append(tube(f"hinge{i}_knuckle_{k}", (PIN.x, PIN.y, z0 + 0.0004), (PIN.x, PIN.y, z0 + seg - 0.0004), 0.0065, M_BRASS, 24))
    for cap, z in (("top", zc + HH / 2), ("bot", zc - HH / 2)):
        hinges.append(ball(f"hinge{i}_pin_{cap}", (PIN.x, PIN.y, z), 0.0052, M_BRASS))
    for k, (dy, dz) in enumerate(((-0.010, 0.037), (-0.024, 0.013), (-0.010, -0.013), (-0.024, -0.037))):
        hinges.append(tube(f"hinge{i}_jscrew_{k}", (XL + 0.0003, JW + dy, zc + dz), (XL + 0.0011, JW + dy, zc + dz), 0.0036, M_BRASS_D, 16))
        hinges.append(mv(tube(f"hinge{i}_dscrew_{k}", (DX0 - 0.0003, JW + dy, zc + dz), (DX0 - 0.0011, JW + dy, zc + dz), 0.0036, M_BRASS_D, 16)))

SWING = Matrix.Translation(PIN) @ Matrix.Rotation(OPEN, 4, "Z") @ Matrix.Translation(-PIN)
for ob in moving:
    ob.matrix_world = SWING @ ob.matrix_world

# The side stops count as part of the jamb and the head stop as part of the head when those are lit up:
# on most exterior frames the stop is cut into the jamb itself, and the frame reads as one piece.
PARTS = {
    "slab": slab,
    "jamb": [jamb_l] + jamb_r[:4] + stops[:2],
    "head": [head, stops[2]],
    "stop": stops,
    "hinges": hinges,
    "strike": strike,
    "threshold": [threshold],
    "casing": casing,
}

# ---------- shots: camera position, target, lens, parts in order (max 3) ----------
CORNER = dict(pos=(0.40, -1.35, 1.10), look=(-0.33, 0.06, 1.93), lens=26)
SHOT = {
    "hero":   dict(pos=(2.1, -7.7, 1.55), look=(0.03, 0.0, 1.92), lens=30, parts=["casing"]),
    "door":   dict(pos=(2.9, -4.6, 1.35), look=(-0.05, 0.2, 1.25), lens=25, parts=["slab"]),
    "hinge":  dict(pos=(0.676, -1.842, 1.56), look=(-0.46, 0.10, 1.56), lens=27, parts=["jamb", "hinges"]),   # render at scale 1.5: the hinge is shown zoomed in
    "corner": dict(parts=["head"], **CORNER),
    # the same camera as "corner", for a second mask: the head and the stop overlap, so they cannot share one
    "corner_stop": dict(parts=["stop"], mask_only=True, **CORNER),
    "latch":  dict(pos=(-0.36, -0.95, 1.22), look=(0.46, 0.085, 0.95), lens=42, parts=["strike"]),            # render at scale 1.5 as well
    "sill":   dict(pos=(1.00, -1.55, 0.80), look=(0.02, 0.06, 0.05), lens=30, parts=["threshold"]),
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
    sun = [float(v) for v in os.environ.get("SUN", "4.6,-6.4,7.2").split(",")]
    light("sun", "SUN", tuple(sun), (0.0, 0.6, 0.9), 3.0, angle=math.radians(16))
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
