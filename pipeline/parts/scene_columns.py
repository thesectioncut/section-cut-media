"""Square or round, which column is stronger: 3D scene (Blender as a Python module, Cycles on CPU).

Two concrete columns with the same area of concrete and the same eight No. 8 bars, each on a pad footing and
each under the same steel weight: a 16 in square column with separate No. 3 ties 12 in apart, and an 18 in
round column with a No. 3 spiral at a 2 in pitch.

Three versions of the columns share the cameras:
  solid  both columns whole
  cut    a window cut out of the near side of each column, so the cage shows: ties in one, a spiral in the other
  fail   both overloaded: the tied column has lost its cover, its bars have buckled between the ties and its core
         has sheared; the spiral column has lost its shell, and its core is still held by the spiral

Usage:
  python3 scene_columns.py <out_dir> <mode> <shots> [scale] [samples]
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
XS, XR = -0.66, 0.66                  # centre of the square column, of the round column
PAD_W, PAD_T = 0.90, 0.22             # pad footing under each column
Z0 = PAD_T; Z1 = Z0 + 2.10            # the columns: 2.1 m tall
SQ = 0.4064                           # square column: 16 in (256 sq in)
RD = 0.2286                           # round column: 18 in across (254 sq in), so the same concrete
COVER = 0.038                         # 1 1/2 in of concrete over the ties and the spiral
RB = 0.0127                           # No. 8 bar: 1 in across. Eight in each column
RT = 0.00476                          # No. 3 bar: 3/8 in across, for the ties and the spiral
A_SQ = SQ / 2 - COVER - 2 * RT - RB   # bars of the square column: at the corners and the middle of each side
A_T = A_SQ + RB + RT                  # centre line of a tie
R_BAR = RD - COVER - 2 * RT - RB      # bars of the round column: on a circle
R_SP = R_BAR + RB + RT                # centre line of the spiral
TIE_S = 0.305                         # ties 12 in apart (the most allowed here is 16 in: 16 bar diameters)
PITCH = 0.0508                        # spiral: 2 in pitch, 1 5/8 in clear (1 to 3 in allowed)
WZ0, WZ1 = 0.82, 1.72                 # the window in the cut version
YC = 0.05                             # the square column's window is cut back to this plane; the round one's to y = 0
BLK_W, BLK_H = 0.80, 0.62             # the weight on each column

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

# ---------- room ----------
box("floor", -12, 14, -16, 10, -0.2, 0.0, M_FLOOR, "common")
box("wall_side", -6.45, -6.2, -16, 10, 0.0, 18.0, M_ROOM, "common")
box("wall_back", -6.45, 16, 5.2, 5.45, 0.0, 18.0, M_ROOM, "common")

# ---------- pads, bearing plates and the two weights ----------
blocks = []
for k, cx in enumerate((XS, XR)):
    box(f"pad_{k}", cx - PAD_W / 2, cx + PAD_W / 2, -PAD_W / 2, PAD_W / 2, 0.0, PAD_T, M_PAD, "common", 0.008)
    box(f"plate_{k}", cx - 0.27, cx + 0.27, -0.27, 0.27, Z1, Z1 + 0.03, M_PLATE, "common", 0.003)
    zb = Z1 + 0.03
    blocks.append(box(f"block_{k}", cx - BLK_W / 2, cx + BLK_W / 2, -BLK_W / 2, BLK_W / 2, zb, zb + BLK_H, M_BLOCK, "common", 0.012))
    blocks.append(box(f"band_{k}", cx - BLK_W / 2 - 0.002, cx + BLK_W / 2 + 0.002, -BLK_W / 2 - 0.002, BLK_W / 2 + 0.002, zb + 0.23, zb + 0.39, M_BAND, "common", 0.002))
    bm = bmesh.new(); ring(bm, (cx, 0.0, zb + BLK_H + 0.055), (0, 1, 0), 0.075, 0.020, 28, 10)
    me = bpy.data.meshes.new(f"lug_{k}"); bm.to_mesh(me); bm.free()
    lug = bpy.data.objects.new(f"lug_{k}", me); col.objects.link(lug); me.materials.append(M_BLOCK); reg(lug, "common"); blocks.append(lug)
Z_TOP = Z1 + 0.03 + BLK_H

# ---------- solid version ----------
sq_solid = box("sq_solid", XS - SQ / 2, XS + SQ / 2, -SQ / 2, SQ / 2, Z0, Z1, M_CONC, "solid", 0.006)
rd_solid = prism_z("rd_solid", disc(XR, 0.0, RD), Z0, Z1, M_CONC, "solid", smooth=True)

# ---------- cut version: a window in the near side of each column ----------
SK = 0.0015
sq_cut = [box("sq_low", XS - SQ / 2, XS + SQ / 2, -SQ / 2, SQ / 2, Z0, WZ0, M_CONC, "cut", 0.006),
          box("sq_high", XS - SQ / 2, XS + SQ / 2, -SQ / 2, SQ / 2, WZ1, Z1, M_CONC, "cut", 0.006),
          box("sq_far", XS - SQ / 2, XS + SQ / 2, YC, SQ / 2, WZ0, WZ1, M_CONC, "cut")]
box("sq_skin_back", XS - SQ / 2 + 0.001, XS + SQ / 2 - 0.001, YC - SK, YC, WZ0, WZ1, M_CUT, "cut")
box("sq_skin_low", XS - SQ / 2 + 0.004, XS + SQ / 2 - 0.004, -SQ / 2 + 0.004, YC, WZ0, WZ0 + SK, M_CUT, "cut")
box("sq_skin_high", XS - SQ / 2 + 0.004, XS + SQ / 2 - 0.004, -SQ / 2 + 0.004, YC, WZ1 - SK, WZ1, M_CUT, "cut")
half_far = arc(XR, 0.0, RD, 0.0, math.pi, 48)
half_near = arc(XR, 0.0, RD - 0.003, math.pi, 2 * math.pi, 48)
rd_cut = [prism_z("rd_low", disc(XR, 0.0, RD), Z0, WZ0, M_CONC, "cut", smooth=True),
          prism_z("rd_high", disc(XR, 0.0, RD), WZ1, Z1, M_CONC, "cut", smooth=True),
          prism_z("rd_far", half_far, WZ0, WZ1, M_CONC, "cut", smooth=True)]
box("rd_skin_back", XR - RD + 0.001, XR + RD - 0.001, -SK, 0.0, WZ0, WZ1, M_CUT, "cut")
prism_z("rd_skin_low", half_near, WZ0, WZ0 + SK, M_CUT, "cut")
prism_z("rd_skin_high", half_near, WZ1 - SK, WZ1, M_CUT, "cut")

SQ_BARS = [(sx * A_SQ, sy * A_SQ) for sx in (-1, 1) for sy in (-1, 1)] + [(0.0, -A_SQ), (0.0, A_SQ), (-A_SQ, 0.0), (A_SQ, 0.0)]
RD_BARS = [(R_BAR * math.cos(math.radians(22.5 + 45 * k)), R_BAR * math.sin(math.radians(22.5 + 45 * k))) for k in range(8)]
bars_sq = [tube(f"sq_bar_{k}", (XS + x, y, WZ0 - 0.08), (XS + x, y, WZ1 + 0.08), RB, M_REBAR, "cut") for k, (x, y) in enumerate(SQ_BARS)]
bars_rd = [tube(f"rd_bar_{k}", (XR + x, y, WZ0 - 0.08), (XR + x, y, WZ1 + 0.08), RB, M_REBAR, "cut") for k, (x, y) in enumerate(RD_BARS)]
TIE_Z = [Z0 + 0.15 + TIE_S * k for k in range(9)]
ties = [sweep(f"tie_{k}", tie_path(XS, 0.0, z, A_T), RT, M_TIE, "cut", closed=True) for k, z in enumerate(TIE_Z) if WZ0 - 0.02 < z < WZ1 + 0.02]
for k, z in enumerate(TIE_Z):                    # each tie ends in two hooks turned into the core, at alternate corners
    if not (WZ0 - 0.02 < z < WZ1 + 0.02): continue
    s = 1 if k % 2 else -1
    cx_, cy_ = XS + s * (A_T - 0.004), -(A_T - 0.004)
    for j, d in enumerate(((-s * 0.060, 0.016), (-s * 0.016, 0.060))):
        ties.append(tube(f"hook_{k}_{j}", (cx_, cy_, z + RT * 2 * j), (cx_ + d[0], cy_ + d[1], z + RT * 2 * j - 0.004), RT, M_TIE, "cut", 10))
spiral = [sweep("spiral", helix(XR, 0.0, R_SP, WZ0 - 0.07, WZ1 + 0.07, PITCH), RT, M_TIE, "cut", seg=8)]

# ---------- fail version: both columns overloaded ----------
FS0, FS1 = 0.90, 1.68                           # the square column has lost its cover between these heights
FR0, FR1 = 0.82, 1.76                            # the round one, a little more
box("f_sq_low", XS - SQ / 2, XS + SQ / 2, -SQ / 2, SQ / 2, Z0, FS0, M_CONC, "fail", 0.006)
box("f_sq_high", XS - SQ / 2, XS + SQ / 2, -SQ / 2, SQ / 2, FS1, Z1, M_CONC, "fail", 0.006)
CS = A_T - RT - 0.004                            # half-width of the core inside the ties
ZA, ZB = 1.50, 1.12                              # the core has sheared along a sloping crack and the top has slid down it
core_sq = [prism_y("f_core_low", [(XS - CS, FS0 - 0.02), (XS + CS, FS0 - 0.02), (XS + CS, ZB), (XS - CS, ZA)], -CS, CS, M_BROKEN, "fail"),
           prism_y("f_core_high", [(XS - CS + 0.026, ZA - 0.022), (XS + CS + 0.026, ZB - 0.022), (XS + CS + 0.012, FS1 + 0.02), (XS - CS + 0.012, FS1 + 0.02)],
                   -CS + 0.004, CS + 0.004, M_BROKEN, "fail")]
ZT0, ZT2 = TIE_Z[2], TIE_Z[4]                    # ties at these heights still hold; the one between them has opened
bars_fail = []
random.seed(5)
for k, (x, y) in enumerate(SQ_BARS):
    d = Vector((x, y, 0)).normalized(); amp = 0.052 * random.uniform(0.8, 1.2)
    if abs(x) > 0.01 and abs(y) > 0.01: amp *= 1.15
    pts = []
    for i in range(41):
        z = FS0 - 0.06 + (FS1 - FS0 + 0.12) * i / 40
        u = min(1.0, max(0.0, (z - ZT0) / (ZT2 - ZT0)))
        pts.append(Vector((XS + x, y, z)) + d * amp * math.sin(math.pi * u) ** 2)
    bars_fail.append(sweep(f"f_sq_bar_{k}", pts, RB, M_REBAR, "fail", seg=14))
ties_fail = [sweep("f_tie_a", tie_path(XS, 0.0, ZT0, A_T), RT, M_TIE, "fail", closed=True),
             sweep("f_tie_c", tie_path(XS + 0.012, 0.0, ZT2, A_T), RT, M_TIE, "fail", closed=True)]
t_open = sweep("f_tie_b", tie_path(0.0, 0.0, 0.0, A_T + 0.030, open_=True), RT, M_TIE, "fail")
t_open.matrix_world = Matrix.Translation((XS + 0.016, 0.0, TIE_Z[3] - 0.05)) @ Euler((math.radians(7), math.radians(-9), 0.0)).to_matrix().to_4x4()
ties_fail.append(t_open)
edge = []
random.seed(8)
for z, up in ((FS0, 1), (FS1, -1)):              # ragged edges where the cover stopped breaking away
    for i in range(34):
        u = random.uniform(-1, 1); side = random.choice(((0, -1), (1, 0), (0, 1), (-1, 0)))
        r_ = SQ / 2 - 0.016
        x = XS + (side[0] * r_ if side[0] else u * r_); y = side[1] * r_ if side[1] else u * r_
        edge.append((x, y, z + up * random.uniform(0.0, 0.035), random.uniform(0.016, 0.034)))
chunks("f_sq_edge", edge, M_BROKEN, "fail", 21)

prism_z("f_rd_low", disc(XR, 0.0, RD), Z0, FR0, M_CONC, "fail", smooth=True)
prism_z("f_rd_high", disc(XR, 0.0, RD), FR1, Z1, M_CONC, "fail", smooth=True)
core_rd = [prism_z("f_rd_core", disc(XR, 0.0, R_SP - RT - 0.003, 72), FR0 - 0.02, FR1 + 0.02, M_BROKEN, "fail", smooth=True)]
spiral_fail = [sweep("f_spiral", helix(XR, 0.0, R_SP, FR0 - 0.05, FR1 + 0.05, PITCH), RT, M_TIE, "fail", seg=8)]
bars_rd_fail = [tube(f"f_rd_bar_{k}", (XR + x, y, FR0 - 0.05), (XR + x, y, FR1 + 0.05), RB, M_REBAR, "fail") for k, (x, y) in enumerate(RD_BARS)]
edge = []
for z, up in ((FR0, 1), (FR1, -1)):
    for i in range(34):
        t = random.uniform(0, 2 * math.pi); r_ = RD - 0.016
        edge.append((XR + r_ * math.cos(t), r_ * math.sin(t), z + up * random.uniform(0.0, 0.035), random.uniform(0.016, 0.034)))
chunks("f_rd_edge", edge, M_BROKEN, "fail", 22)

# ---------- stand-ins for the mask ----------
p_dmg_sq = box("px_dmg_sq", XS - SQ / 2 - 0.06, XS + SQ / 2 + 0.06, -SQ / 2 - 0.062, -SQ / 2 - 0.06, FS0, FS1, BLACK, "proxy")
p_dmg_rd = box("px_dmg_rd", XR - RD, XR + RD, -RD - 0.002, -RD, FR0, FR1, BLACK, "proxy")

PARTS = {
    "sq": [sq_solid], "rd": [rd_solid],
    "ties": ties, "spiral": spiral, "bars": bars_sq + bars_rd,
    "bars_sq": bars_sq, "bars_rd": bars_rd,
    "dmg_sq": [p_dmg_sq], "dmg_rd": [p_dmg_rd],
    "core_rd": core_rd + spiral_fail + bars_rd_fail, "core_sq": core_sq + bars_fail + ties_fail,
    "blocks": blocks,
}
ZM = (WZ0 + WZ1) / 2
POINTS = {
    "sq_top": (XS, -SQ / 2, Z1), "rd_top": (XR, -RD, Z1), "sq_base": (XS, -SQ / 2, Z0), "rd_base": (XR, -RD, Z0),
    "sq_mid": (XS, -SQ / 2, ZM), "rd_mid": (XR, -RD, ZM), "sq_c": (XS, 0.0, ZM), "rd_c": (XR, 0.0, ZM),
    "sq_l": (XS - SQ / 2, -SQ / 2, ZM), "sq_r": (XS + SQ / 2, -SQ / 2, ZM), "rd_l": (XR - RD, 0.0, ZM), "rd_r": (XR + RD, 0.0, ZM),
    "sq_blk": (XS, -BLK_W / 2, Z1 + 0.03 + BLK_H / 2), "rd_blk": (XR, -BLK_W / 2, Z1 + 0.03 + BLK_H / 2),
    "sq_blk_top": (XS, 0.0, Z_TOP), "rd_blk_top": (XR, 0.0, Z_TOP), "mid_top": (0.0, 0.0, Z_TOP), "mid_base": (0.0, 0.0, 0.0),
    "sq_w0": (XS, -SQ / 2, WZ0), "sq_w1": (XS, -SQ / 2, WZ1), "rd_w0": (XR, -RD, WZ0), "rd_w1": (XR, -RD, WZ1),
    "tie_1": (XS - A_T, -A_T, TIE_Z[2]), "tie_2": (XS + A_T * 0.3, -A_T, TIE_Z[3]), "tie_3": (XS, -A_T, TIE_Z[4]),
    "sp_1": (XR - R_SP * 0.5, -R_SP * 0.866, ZM + 0.2), "sp_2": (XR, -R_SP, ZM), "sp_l": (XR - R_SP, 0.0, ZM), "sp_r": (XR + R_SP, 0.0, ZM),
    "sq_f0": (XS, -SQ / 2, FS0), "sq_f1": (XS, -SQ / 2, FS1), "rd_f0": (XR, -RD, FR0), "rd_f1": (XR, -RD, FR1),
    "sq_fm": (XS, -A_T - 0.05, (ZT0 + ZT2) / 2), "rd_fm": (XR, -R_SP, (FR0 + FR1) / 2),
}

# ---------- shots ----------
SOLID, CUT, FAIL = ("common", "solid"), ("common", "cut"), ("common", "fail")
HERO = dict(pos=(2.1, -7.8, 1.45), look=(0.0, 0.0, 1.84), lens=28)
CLOSE = dict(pos=(1.35, -4.25, 1.62), look=(0.02, 0.0, 1.38), lens=30)
SHOT = {
    "hero":     dict(HERO, show=SOLID, parts=["sq", "rd", "blocks"]),
    "hero_cut": dict(HERO, show=CUT, parts=["ties", "spiral", "bars"]),
    "cage":     dict(CLOSE, show=CUT, parts=["ties", "spiral", "bars"]),
    "close":    dict(CLOSE, show=SOLID, parts=["sq", "rd"]),
    "fail":     dict(CLOSE, show=FAIL, slump=True, parts=["dmg_sq", "dmg_rd"]),
    "fail_in":  dict(CLOSE, show=FAIL, slump=True, parts=["core_sq", "core_rd"], mask_only=True),
    "tie":      dict(pos=(0.22, -1.95, 1.52), look=(-0.66, -0.03, 1.31), lens=34, show=CUT, parts=["ties", "bars_sq"], fstop=5.6),
    "coil":     dict(pos=(1.57, -1.78, 1.56), look=(0.66, -0.05, 1.31), lens=34, show=CUT, parts=["spiral", "bars_rd"], fstop=5.6),
}
# in the fail shots the top of the tied column, with its weight, has dropped a little down the crack
SLUMP = [bpy.data.objects[n_] for n_ in ("f_sq_high", "plate_0", "block_0", "band_0", "lug_0")]
M_SLUMP = Matrix.Translation((XS, 0, FS1)) @ Matrix.Rotation(math.radians(1.1), 4, "Y") @ Matrix.Translation((-XS + 0.012, 0, -FS1 - 0.022))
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

rest = {id(o): o.matrix_world.copy() for o in SLUMP}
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
    for o in SLUMP: o.matrix_world = (M_SLUMP @ rest[id(o)]) if s.get("slump") else rest[id(o)]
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
