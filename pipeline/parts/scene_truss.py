"""Parts of a Roof Truss: 3D scene for the "Parts of..." format (Blender as a Python module, Cycles on CPU).

Three Fink (W) trusses, 24 in on centre, sitting on two short pieces of 2x4 wall: a 16 ft span at an
8:12 pitch, all 2x4s, with a toothed steel connector plate on both faces of every joint. The front
truss is the one that is labelled: top chords, bottom chord, webs, truss plates, peak, heel, bearing
and overhang.

Usage:
  python3 scene_truss.py <out_dir> <mode> <shots> [scale] [samples]
    mode   beauty | mask
    shots  comma list of shot names, or "all"
    scale  resolution scale, 1.0 = 1440x2560 (default 1.0)
    samples  Cycles samples (default 64 beauty, 8 mask)

beauty: the photoreal still for each shot (<shot>.png).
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

# ---------- truss dimensions (metres) ----------
T, D = 0.038, 0.089                 # a 2x4 is 1 1/2 in by 3 1/2 in
L = 4.8768                          # span, out to out of the two bearing walls: 16 ft
PITCH = 8 / 12                      # 8:12
TH = math.atan(PITCH)
OH = 0.4064                         # overhang, measured level: 16 in
BUTT = 0.00635                      # the 1/4 in butt cut at the tip of the bottom chord
DV = D / math.cos(TH)               # the depth of a 2x4 measured plumb, on the slope
SP = 0.6096                         # trusses 24 in on centre
NT = 3                              # how many trusses
OC = 0.4064                         # wall studs 16 in on centre
WALL_H = 0.80                       # the two walls are cut short, to keep the truss large in the frame
FLOOR = -WALL_H                     # z = 0 is the top of the walls, where the trusses sit
PEAK_LOW = BUTT + L / 2 * PITCH     # underside of the top chords at the peak
PEAK = PEAK_LOW + DV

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
    def white(s, vec):
        w = s.n.new("ShaderNodeTexWhiteNoise"); w.noise_dimensions = "3D"
        s.l.new(vec, w.inputs["Vector"]); return w.outputs["Value"]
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
    """sawn softwood; d is the direction of the grain (the length of the board).
    Every object gets its own tone and its own stretch of grain, so two boards nailed together read as two."""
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
    """oriented strand board: flakes a few centimetres long, pressed flat in two directions"""
    b = NB(name, 0.68)
    d, e2, e3 = axes(d)
    u, v = b.dot(d), b.dot((0, 1, 0))
    c1, d1 = b.voronoi(b.xyz(b.math("MULTIPLY", u, 0.30), v, 0.0), 42.0)
    c2, d2 = b.voronoi(b.xyz(u, b.math("MULTIPLY", v, 0.30), 0.0), 38.0)
    pick = b.math("GREATER_THAN", b.noise(b.xyz(u, v, 0.0), 26.0, 0.0), 0.5)
    val = b.math("ADD", b.math("MULTIPLY", c1, pick), b.math("MULTIPLY", c2, b.math("SUBTRACT", 1.0, pick)))
    tone = b.math("ADD", val, b.mrange(b.noise(b.xyz(u, v, 0.0), 150.0, 1.0), 0.3, 0.7, -0.10, 0.10))
    b.color(b.lerp3(tone, (0.34, 0.20, 0.08), (0.80, 0.60, 0.32)))
    b.bump(val, 0.18, 0.001)
    return b.m

def paint(name, rgb, rough=0.6):
    m = bpy.data.materials.new(name)
    nt, n, l = nodes_of(m)
    b = [x for x in n if x.type == "BSDF_PRINCIPLED"][0]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough
    return m

def metal(name, rgb=(0.62, 0.63, 0.65), rough=0.35):
    m = paint(name, rgb, rough)
    [x for x in m.node_tree.nodes if x.type == "BSDF_PRINCIPLED"][0].inputs["Metallic"].default_value = 1.0
    return m

def concrete(name, base=0.34, rough=0.62, grain=0.6):
    b = NB(name, rough)
    cloud = b.mrange(b.noise(b.P, 1.6, 3.0), 0.30, 0.72, -0.055, 0.055)
    mid = b.mrange(b.noise(b.P, 9.0, 3.0), 0.30, 0.70, -0.035, 0.035)
    fine = b.mrange(b.noise(b.P, 260.0, 1.0), 0.25, 0.75, -0.028 * grain, 0.028 * grain)
    b.color(b.grey(b.math("ADD", b.math("ADD", b.math("ADD", base, cloud), mid), fine)))
    b.bump(b.math("ADD", b.math("MULTIPLY", b.noise(b.P, 120.0, 1.0), 0.25), b.math("MULTIPLY", b.noise(b.P, 14.0, 2.0), 0.35)), 0.55, 0.006)
    return b.m

def truss_plate(name):
    """a galvanized steel connector plate: rows of punched slots, each row offset from the next.
    Uses the object's own coordinates, so the rows follow a plate that has been turned."""
    b = NB(name, 0.40)
    sep = b.n.new("ShaderNodeSeparateXYZ"); b.l.new(b.P, sep.inputs[0])
    x, z = sep.outputs[0], sep.outputs[2]
    PX, PZ = 0.0127, 0.0064               # a slot every 1/2 in along the plate, rows 1/4 in apart
    zr = b.math("DIVIDE", z, PZ)
    odd = b.math("MODULO", b.math("ABSOLUTE", b.math("FLOOR", zr)), 2.0)
    xs = b.math("ADD", b.math("DIVIDE", x, PX), b.math("MULTIPLY", odd, 0.5))
    fx = b.math("ABSOLUTE", b.math("SUBTRACT", b.math("FRACT", xs), 0.5))
    fz = b.math("ABSOLUTE", b.math("SUBTRACT", b.math("FRACT", zr), 0.5))
    slot = b.math("MULTIPLY", b.math("LESS_THAN", fx, 0.36), b.math("LESS_THAN", fz, 0.20))
    spangle = b.mrange(b.noise(b.P, 700.0, 1.0), 0.3, 0.7, 0.56, 0.74)
    val = b.math("MULTIPLY", spangle, b.math("SUBTRACT", 1.0, b.math("MULTIPLY", slot, 0.86)))
    b.color(b.grey(val, (0.97, 0.99, 1)))
    b.bsdf.inputs["Metallic"].default_value = 1.0
    b.l.new(b.math("MULTIPLY_ADD", slot, 0.35, 0.38), sock(b.bsdf, "Roughness"))
    b.bump(b.math("SUBTRACT", 1.0, slot), 0.5, 0.0012)
    return b.m

BLACK = emission("black", (0, 0, 0))
KEY = [emission("key_r", (1, 0, 0)), emission("key_g", (0, 1, 0)), emission("key_b", (0, 0, 1))]
M_FLOOR = concrete("floor")
M_WALL = paint("wall", (0.86, 0.86, 0.86), 0.9)
M_WOOD_X = wood("wood_x", (1, 0, 0))
M_WOOD_Y = wood("wood_y", (0, 1, 0))
M_WOOD_Z = wood("wood_z", (0, 0, 1))
M_TC_L = wood("wood_tc_l", (math.cos(TH), 0, math.sin(TH)))
M_TC_R = wood("wood_tc_r", (math.cos(TH), 0, -math.sin(TH)))
M_PLATE = truss_plate("truss_plate")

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
    x0, x1 = min(x0, x1), max(x0, x1)
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return add(name, v, f, mat, bevel)

def prism(name, prof, a0, a1, mat, axis="y", bevel=0.0):
    """extrude a 2D outline. axis "y": the outline is (x, z), pushed from y = a0 to a1.
    axis "x": the outline is (y, z), pushed from x = a0 to a1."""
    n = len(prof)
    if axis == "y": verts = [(p[0], a0, p[1]) for p in prof] + [(p[0], a1, p[1]) for p in prof]
    else: verts = [(a0, p[0], p[1]) for p in prof] + [(a1, p[0], p[1]) for p in prof]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return add(name, verts, faces, mat, bevel)

def proxy(ob):
    ob.hide_render = True; return ob

# ---------- room ----------
box("floor", -11, 18, -16, 10, FLOOR - 0.2, FLOOR, M_FLOOR)
box("wall_side", -5.75, -5.5, -16, 10, FLOOR, 18.0, M_WALL)
box("wall_back", -5.75, 20, 4.4, 4.65, FLOOR, 18.0, M_WALL)

# ---------- outlines in the plane of the truss: (x, z) ----------
def low_l(x): return BUTT + x * PITCH              # underside of the left top chord
def low_r(x): return BUTT + (L - x) * PITCH        # underside of the right top chord

def clip(poly, a, b, c):
    """the part of a convex outline where a*x + b*z <= c"""
    out = []
    for i in range(len(poly)):
        p, q = poly[i], poly[(i + 1) % len(poly)]
        fp, fq = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if fp <= 0: out.append(p)
        if (fp < 0 < fq) or (fq < 0 < fp):
            t = fp / (fp - fq)
            out.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])))
    return out

def strip(p0, p1, w=D, ext=0.6):
    """a board of width w along the line p0 to p1, run on past both ends (to be cut back with clip)"""
    dx, dz = p1[0] - p0[0], p1[1] - p0[1]; ln = math.hypot(dx, dz); ux, uz = dx / ln, dz / ln; nx, nz = -uz, ux
    a = (p0[0] - ux * ext, p0[1] - uz * ext); b = (p1[0] + ux * ext, p1[1] + uz * ext)
    return [(a[0] + nx * w / 2, a[1] + nz * w / 2), (b[0] + nx * w / 2, b[1] + nz * w / 2),
            (b[0] - nx * w / 2, b[1] - nz * w / 2), (a[0] - nx * w / 2, a[1] - nz * w / 2)], (ux, uz)

def mirror(poly): return [(L - p[0], p[1]) for p in reversed(poly)]

XA = (D - BUTT) / PITCH                            # where the heel cut reaches the top of the bottom chord
P_BC = [(0, 0), (L, 0), (L, BUTT), (L - XA, D), (XA, D), (0, BUTT)]
P_TC = [(-OH, low_l(-OH)), (L / 2, PEAK_LOW), (L / 2, PEAK), (-OH, low_l(-OH) + DV)]   # the left top chord
# Fink webs: the bottom chord in thirds, each top chord in halves. A short web and a long web meet at each third point.
B1 = (L / 3, D); T1 = (L / 4, low_l(L / 4))
s_, u_ = strip(B1, T1); h1 = D / 2 / abs(u_[1])
P_W1, U_W1 = strip((B1[0] - h1, D), T1)            # short web: third point up to the middle of the top chord
P_W1 = clip(clip(clip(P_W1, 0, -1, -D), -PITCH, 1, BUTT), 1, 0, L / 3)
PK = (L / 2 - 0.052, low_l(L / 2 - 0.052))
s_, u_ = strip(B1, PK); h2 = D / 2 / abs(u_[1])
P_W2, U_W2 = strip((B1[0] + h2, D), PK)            # long web: third point up to the peak
P_W2 = clip(clip(clip(clip(P_W2, 0, -1, -D), -PITCH, 1, BUTT), 1, 0, L / 2), -1, 0, -L / 3)

def plate(name, cx, cz, length, height, ang, y):
    """a connector plate 1 mm thick, centred at (cx, cz) on the face at y, its length turned by ang from level"""
    hl, hh, ht = length / 2, height / 2, 0.0005
    v = [(-hl, -ht, -hh), (hl, -ht, -hh), (hl, ht, -hh), (-hl, ht, -hh), (-hl, -ht, hh), (hl, -ht, hh), (hl, ht, hh), (-hl, ht, hh)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    ob = add(name, v, f, M_PLATE)
    ob.location = (cx, y, cz); ob.rotation_euler = (0, -ang, 0)
    return ob

NRM = (-math.sin(TH), math.cos(TH))                # square to the left top chord, pointing up
PLATES = [                                         # centre x, centre z, length, height, angle
    (0.106, 0.071, 0.152, 0.102, 0.0),                                   # heel, left
    (L - 0.106, 0.071, 0.152, 0.102, 0.0),                               # heel, right
    (L / 3, D - 0.005, 0.178, 0.114, 0.0),                               # bottom chord, left third point
    (2 * L / 3, D - 0.005, 0.178, 0.114, 0.0),                           # bottom chord, right third point
    (T1[0] + NRM[0] * 0.012, T1[1] + NRM[1] * 0.012, 0.083, 0.110, TH),  # top chord, left
    (L - T1[0] - NRM[0] * 0.012, T1[1] + NRM[1] * 0.012, 0.083, 0.110, -TH),   # top chord, right
    (L / 2, PEAK_LOW - 0.012, 0.152, 0.120, 0.0),                        # peak
]

def truss(tag, y0):
    """one truss with its front face at y0. Returns its members and its plates."""
    y1 = y0 + T
    o = dict(
        bc=prism(f"{tag}_bottom_chord", P_BC, y0, y1, M_WOOD_X, bevel=0.0015),
        tcl=prism(f"{tag}_top_chord_l", P_TC, y0, y1, M_TC_L, bevel=0.0015),
        tcr=prism(f"{tag}_top_chord_r", mirror(P_TC), y0, y1, M_TC_R, bevel=0.0015),
        webs=[prism(f"{tag}_web_1", P_W1, y0, y1, wood(f"{tag}_w1", (U_W1[0], 0, U_W1[1])), bevel=0.0015),
              prism(f"{tag}_web_2", P_W2, y0, y1, wood(f"{tag}_w2", (U_W2[0], 0, U_W2[1])), bevel=0.0015),
              prism(f"{tag}_web_3", mirror(P_W2), y0, y1, wood(f"{tag}_w3", (-U_W2[0], 0, U_W2[1])), bevel=0.0015),
              prism(f"{tag}_web_4", mirror(P_W1), y0, y1, wood(f"{tag}_w4", (-U_W1[0], 0, U_W1[1])), bevel=0.0015)])
    # plates are named px_ so that a mask shows them only when the plates are the part being labelled
    o["plates"] = [plate(f"px_{tag}_plate_{k}_{s}", cx, cz, ln, ht, ang, y)
                   for k, (cx, cz, ln, ht, ang) in enumerate(PLATES) for s, y in (("f", y0 - 0.0006), ("b", y1 + 0.0006))]
    return o

TR = [truss(f"truss{k}", k * SP) for k in range(NT)]
F = TR[0]                                          # the front truss is the one that gets labelled

# ---------- the two walls the trusses sit on ----------
YA, YB = -OC, (NT - 1) * SP + OC + T
def wall(tag, x0):
    """a short piece of bare 2x4 wall, its outside face at x0 or x0 + D"""
    box(f"{tag}_bottom_plate", x0, x0 + D, YA, YB, FLOOR, FLOOR + T, M_WOOD_Y, 0.002)
    tops = [box(f"{tag}_top_plate_{k}", x0, x0 + D, YA, YB, -(2 - k) * T, -(1 - k) * T, M_WOOD_Y, 0.002) for k in range(2)]
    y = YA; k = 0
    while y < YB - T - 0.05:
        box(f"{tag}_stud_{k}", x0, x0 + D, y, y + T, FLOOR + T, -2 * T, M_WOOD_Z, 0.002); y += OC; k += 1
    box(f"{tag}_stud_{k}", x0, x0 + D, YB - T, YB, FLOOR + T, -2 * T, M_WOOD_Z, 0.002)
    return tops
tops_l = wall("wall_l", 0.0)
tops_r = wall("wall_r", L - D)

# ---------- stand-ins for the parts that are a place on the truss, not a board of their own ----------
YP0, YP1 = -0.0040, -0.0022                        # just in front of the front truss and its plates
XH = 0.46
px_peak = [proxy(prism("px_peak_l", clip(P_TC, -1, 0, -(L / 2 - 0.34)), YP0, YP1, BLACK)),
           proxy(prism("px_peak_r", mirror(clip(P_TC, -1, 0, -(L / 2 - 0.34))), YP0, YP1, BLACK))]
px_heel = [proxy(prism("px_heel_tc", clip(clip(P_TC, -1, 0, 0.0), 1, 0, XH), YP0, YP1, BLACK)),
           proxy(prism("px_heel_bc", clip(P_BC, 1, 0, XH), YP0, YP1, BLACK))]
px_over = [proxy(prism("px_overhang", clip(P_TC, 1, 0, 0.0), YP0, YP1, BLACK))]
px_bear = [proxy(box("px_bearing", -0.0015, D + 0.0015, YA - 0.0015, 0.30, -2 * T - 0.0015, -0.0004, BLACK))]   # the top plates under the front truss

PARTS = {
    "top_chord": [F["tcl"], F["tcr"]],
    "bottom_chord": [F["bc"]],
    "webs": F["webs"],
    "plates": [o for o in F["plates"] if o.name.endswith("_f")],      # the plates on the face towards the camera
    "peak": px_peak,
    "heel": px_heel,
    "bearing": px_bear,
    "overhang": px_over,
}

# ---------- shots: camera position, target, lens, parts in order (max 3) ----------
SHOT = {
    "hero":  dict(pos=(9.3, -8.5, 1.5), look=(2.9, 0.5, 1.15), lens=30, parts=[]),
    "wide":  dict(pos=(-4.05, -10.83, 1.2), look=(2.2, 0.0, 0.75), lens=30, parts=["top_chord", "bottom_chord", "webs"]),
    "plate": dict(pos=(2.05, -0.85, 0.42), look=(1.63, 0.0, 0.12), lens=32, parts=["plates"]),
    "peak":  dict(pos=(3.35, -1.9, 1.9), look=(2.44, 0.0, 1.52), lens=30, parts=["peak"]),
    "heel":  dict(pos=(-1.4, -2.15, 0.45), look=(-0.12, 0.0, -0.02), lens=30, parts=["heel", "bearing", "overhang"]),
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
    light("sun", "SUN", (7.5, -4.2, 9.0), (2.4, 1.4, 0.8), 3.0, angle=math.radians(16))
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
        for o in col.objects:
            if o.name.startswith("px_"): o.hide_render = True
        for k, part in enumerate(s["parts"]):
            for o in PARTS[part]:
                o.hide_render = False
                for sl in o.material_slots: sl.material = KEY[k]
        r.filepath = os.path.join(OUT, f"{name}.mask.png")
    else:
        r.filepath = os.path.join(OUT, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", name, MODE, flush=True)
json.dump({k: v["parts"] for k, v in SHOT.items()}, open(os.path.join(OUT, "shots.json"), "w"), indent=1)
