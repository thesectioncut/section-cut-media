"""Parts of a Steel Beam: 3D scene for the "Parts of..." format (Blender as a Python module, Cycles on CPU).

A piece of steel frame on a concrete pedestal: a short wide-flange column with a wide-flange beam framing
into its flange and cut off square, so the I-shaped section shows. The beam hangs on a shear tab: a plate
welded to the column and bolted through the beam's web. A pair of stiffeners is welded to the web part-way
along. Web, flanges and fillets are separate objects, so each can be lit up on its own.

Usage:
  python3 scene_beam.py <out_dir> <mode> <shots> [scale] [samples]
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

# ---------- dimensions (metres). The beam runs along x, away from the column; the camera stands on the -y side; z is up ----------
IN = 0.0254
BD, BF, TF, TW = 11.94 * IN, 8.01 * IN, 0.52 * IN, 0.30 * IN   # the beam, a W12x40: depth, flange width, flange and web thickness
RF = 0.50 * IN                         # its fillet radius, as drawn
CD, CF, CTF, CTW = 8.0 * IN, 8.0 * IN, 0.44 * IN, 0.29 * IN    # the column, a W8x31
CRF = 0.40 * IN
PED = 0.30                             # top of the concrete pedestal
GROUT, BP_T, BP_W = 0.025, 0.75 * IN, 14 * IN                  # grout bed; base plate 3/4 in thick, 14 in square
Z_C0 = PED + GROUT + BP_T              # bottom of the column
Z_CT = 1.98                            # the column is cut off here
Z_BT = 1.62                            # top of the beam
Z_BB = Z_BT - BD; ZC = (Z_BT + Z_BB) / 2                       # its underside and its centre
XF = CD / 2                            # the face of the column flange the beam frames into
XB0 = XF + 0.5 * IN                    # the beam stops 1/2 in short of the column
XB1 = 1.50                             # and is cut off here
TAB_T, TAB_W, TAB_H = 0.375 * IN, 4.5 * IN, 9.0 * IN           # shear tab: 3/8 in plate, 4 1/2 x 9 in
Y_TAB = -TW / 2                        # the tab lies against the near face of the web
BOLT_X = XF + 3.0 * IN                 # one row of three 3/4 in bolts, 3 in from the weld and 3 in apart
BOLT_Z = [ZC + k * 3.0 * IN for k in (1, 0, -1)]
BOLT_R = 0.375 * IN
WELD = 0.25 * IN                       # fillet weld leg: 5/8 of the tab's thickness, to the next 1/16 in
XS, ST = 0.92, 0.375 * IN              # the stiffeners: where they are, and their thickness
SCL = 0.75 * IN                        # their corners are clipped to clear the fillets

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

def primer(name, rgb=(0.31, 0.072, 0.043)):
    """red-oxide shop primer on rolled steel: a flat, slightly uneven coat over a faintly rough surface"""
    b = NB(name, 0.60)
    cloud = b.mrange(b.noise(b.P, 3.5, 3.0), 0.3, 0.7, 0.90, 1.08)
    fine = b.mrange(b.noise(b.P, 80.0, 2.0), 0.3, 0.7, 0.96, 1.04)
    f = b.math("MULTIPLY", cloud, fine)
    rgbn = b.n.new("ShaderNodeCombineColor")
    for i in range(3): b.l.new(b.math("MULTIPLY", f, rgb[i]), rgbn.inputs[i])
    b.color(rgbn.outputs[0])
    b.bump(b.math("ADD", b.math("MULTIPLY", b.noise(b.P, 420.0, 2.0), 0.6), b.math("MULTIPLY", b.noise(b.P, 28.0, 2.0), 0.4)), 0.20, 0.0008)
    return b.m

def sawn(name, d):
    """a sawn end: bare steel with fine saw marks along d"""
    b = NB(name, 0.38)
    b.bsdf.inputs["Base Color"].default_value = (0.60, 0.61, 0.63, 1)
    b.bsdf.inputs["Metallic"].default_value = 1.0
    d, e2, e3 = axes(d)
    marks = b.noise(b.xyz(b.math("MULTIPLY", b.dot(d), 4.0), b.math("MULTIPLY", b.dot(e2), 700.0), b.math("MULTIPLY", b.dot(e3), 700.0)), 3.0, 2.0)
    b.l.new(b.mrange(marks, 0.3, 0.7, 0.30, 0.50), sock(b.bsdf, "Roughness"))
    b.bump(marks, 0.25, 0.0004)
    return b.m

def weld_mat(name, d):
    """a weld bead: dark bare steel with close ripples across its length d"""
    b = NB(name, 0.42)
    b.bsdf.inputs["Base Color"].default_value = (0.20, 0.20, 0.215, 1)
    b.bsdf.inputs["Metallic"].default_value = 1.0
    u = b.math("ADD", b.math("MULTIPLY", b.dot(d), 260.0), b.math("MULTIPLY", b.noise(b.P, 40.0, 1.0), 2.0))
    rip = b.math("ABSOLUTE", b.math("SUBTRACT", b.math("FRACT", u), 0.5))
    b.bump(b.math("ADD", rip, b.math("MULTIPLY", b.noise(b.P, 500.0, 1.0), 0.15)), 0.75, 0.0012)
    return b.m

M_FLOOR = concrete("floor")
M_ROOM = paint("room", (0.86, 0.86, 0.86), 0.9)
M_CONC = concrete("concrete", base=0.36, rough=0.80, grain=1.0)         # the pedestal
M_GROUT = concrete("grout", base=0.46, rough=0.85, grain=0.6)
M_STEEL = primer("steel")                                               # beam, column, tab and stiffeners: red-oxide primer
M_CUT_X = sawn("cut_x", (0, 0, 1))                                      # the beam's sawn end
M_CUT_Z = sawn("cut_z", (0, 1, 0))                                      # the column's sawn top
M_WELD_Z = weld_mat("weld_z", (0, 0, 1))
M_WELD_Y = weld_mat("weld_y", (0, 1, 0))
M_ZINC = metal("zinc", (0.56, 0.57, 0.59), 0.44)                        # bolts, nuts and washers: galvanized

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

def shade_smooth(ob, angle=35):
    """smooth shading across gentle bends, sharp edges kept"""
    me = ob.data
    for p in me.polygons: p.use_smooth = True
    try: me.set_sharp_from_angle(angle=math.radians(angle))
    except Exception:
        for p in me.polygons: p.use_smooth = False
    return ob

def proxy(ob):
    """a stand-in that is only rendered in mask mode (name it px_...)"""
    ob.hide_render = True; return ob

def bez(p0, p1, p2, p3, n):
    """points along a cubic curve, without its two ends"""
    out = []
    for i in range(1, n):
        t = i / n; a = (1 - t) ** 3; b = 3 * t * (1 - t) ** 2; c = 3 * t * t * (1 - t); d = t ** 3
        out.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return out

def offset(pts, t):
    """the 2D polyline pts moved t to its left (negative: to its right), with mitred corners"""
    n = len(pts); out = []
    for i in range(n):
        p = Vector(pts[i]); n0 = n1 = None
        if i > 0:
            d = (p - Vector(pts[i - 1])).normalized(); n0 = Vector((-d.y, d.x))
        if i < n - 1:
            d = (Vector(pts[i + 1]) - p).normalized(); n1 = Vector((-d.y, d.x))
        if n0 is None: m = n1
        elif n1 is None: m = n0
        else:
            m = (n0 + n1).normalized(); m = m / max(0.35, m.dot(n1))
        out.append((p.x + m.x * t, p.y + m.y * t))
    return out

def thick(pts, t):
    """closed outline of a bent sheet: the polyline pts and the same line t to its left"""
    return list(pts) + offset(pts, t)[::-1]

def crect(a0, a1, b0, b1, c=0.0012):
    """a rectangle with its corners just broken, so the edges catch the light"""
    return [(a0 + c, b0), (a1 - c, b0), (a1, b0 + c), (a1, b1 - c), (a1 - c, b1), (a0 + c, b1), (a0, b1 - c), (a0, b0 + c)]

def arc_fillet(ca, cb, r, sa, sb, n=8):
    """the fillet in the inside corner at (ca, cb), lying on the side (sa, sb) of it: two straight edges
    along the surfaces it joins and a concave quarter circle between them"""
    pts = [(ca, cb)]
    for i in range(n + 1):
        t = math.radians(90 * i / n)
        pts.append((ca + sa * r * (1 - math.sin(t)), cb + sb * r * (1 - math.cos(t))))
    return pts

# ---------- room ----------
box("floor", -9, 12, -14, 10, -0.2, 0.0, M_FLOOR)
box("wall_side", -5.25, -5.0, -14, 10, 0.0, 18.0, M_ROOM)
box("wall_back", -5.25, 14, 3.4, 3.65, 0.0, 18.0, M_ROOM)

# ---------- the pedestal, the base plate on its bed of grout, and four anchor rods ----------
box("pedestal", -0.30, 0.30, -0.30, 0.30, 0.0, PED, M_CONC, 0.008)
box("grout", -BP_W / 2 - 0.02, BP_W / 2 + 0.02, -BP_W / 2 - 0.02, BP_W / 2 + 0.02, PED, PED + GROUT, M_GROUT, 0.004)
box("base_plate", -BP_W / 2, BP_W / 2, -BP_W / 2, BP_W / 2, PED + GROUT, Z_C0, M_STEEL, 0.0015)
for sx in (-1, 1):
    for sy in (-1, 1):
        x, y = sx * 0.135, sy * 0.135
        tube(f"anchor_rod_{sx}_{sy}", (x, y, PED), (x, y, Z_C0 + 0.050), 0.0095, M_ZINC, 20)
        tube(f"anchor_washer_{sx}_{sy}", (x, y, Z_C0), (x, y, Z_C0 + 0.004), 0.024, M_ZINC, 28)
        hexhead(f"anchor_nut_{sx}_{sy}", (x, y, Z_C0 + 0.004), (0, 0, 1), 0.0183, 0.0187, M_ZINC)

# ---------- the column: two flanges, a web and the four fillets between them, cut off square at the top ----------
def cpiece(name, outline, smooth=False):
    """a length of column with this outline in (x, y), and a thin slice of bare sawn steel on its cut top"""
    a = prism_z(name, outline, Z_C0, Z_CT, M_STEEL); c = prism_z(name + "_cut", outline, Z_CT, Z_CT + 0.0006, M_CUT_Z)
    if smooth: shade_smooth(a)
    return [a, c]
XCI = CD / 2 - CTF                                      # inside face of a column flange
column = cpiece("col_web", [(-XCI, -CTW / 2), (XCI, -CTW / 2), (XCI, CTW / 2), (-XCI, CTW / 2)])
for sx in (-1, 1):
    x0, x1 = sorted((sx * XCI, sx * CD / 2))
    column += cpiece(f"col_flange_{sx}", crect(x0, x1, -CF / 2, CF / 2))
    for sy in (-1, 1):
        column += cpiece(f"col_fillet_{sx}_{sy}", arc_fillet(sx * XCI, sy * CTW / 2, CRF, -sx, sy), True)

# ---------- the beam: the same five kinds of piece, lying down and cut off square at the far end ----------
def bpiece(name, outline, smooth=False):
    """a length of beam with this outline in (y, z), and a thin slice of bare sawn steel on its cut end"""
    a = prism(name, outline, XB0, XB1, M_STEEL, "x"); c = prism(name + "_cut", outline, XB1, XB1 + 0.0006, M_CUT_X, "x")
    if smooth: shade_smooth(a)
    return [a, c]
ZF0, ZF1 = Z_BB + TF, Z_BT - TF                         # inside faces of the bottom and top flanges
flanges = bpiece("flange_top", crect(-BF / 2, BF / 2, ZF1, Z_BT)) + bpiece("flange_bot", crect(-BF / 2, BF / 2, Z_BB, ZF0))
web = bpiece("web", [(-TW / 2, ZF0), (TW / 2, ZF0), (TW / 2, ZF1), (-TW / 2, ZF1)])
fillets = []
for sy in (-1, 1):
    fillets += bpiece(f"fillet_top_{sy}", arc_fillet(sy * TW / 2, ZF1, RF, sy, -1), True)
    fillets += bpiece(f"fillet_bot_{sy}", arc_fillet(sy * TW / 2, ZF0, RF, sy, 1), True)

# ---------- stiffeners: a plate each side of the web, fitted between the flanges, corners clipped to clear the fillets ----------
def bead(ca, cb, sa, sb, w):
    """outline of a fillet weld in the corner at (ca, cb): two legs of length w and a slightly rounded face"""
    return [(ca, cb), (ca + sa * w, cb), (ca + sa * 0.58 * w, cb + sb * 0.58 * w), (ca, cb + sb * w)]
stiff = []
SW = 0.1875 * IN                                        # 3/16 in welds
for sy in (-1, 1):
    y0, y1 = sy * TW / 2, sy * (BF / 2 - 0.25 * IN)
    prof = [(y0 + sy * SCL, ZF0), (y1, ZF0), (y1, ZF1), (y0 + sy * SCL, ZF1), (y0, ZF1 - SCL), (y0, ZF0 + SCL)]
    stiff.append(prism(f"stiffener_{sy}", prof, XS - ST / 2, XS + ST / 2, M_STEEL, "x", 0.0008))
    for sx in (-1, 1):
        xw = XS + sx * ST / 2
        prism_z(f"stiff_weld_web_{sy}_{sx}", bead(xw, y0, sx, sy, SW), ZF0 + SCL, ZF1 - SCL, M_WELD_Z)
        for nm, zc, sz in (("bot", ZF0, 1), ("top", ZF1, -1)):
            prism(f"stiff_weld_{nm}_{sy}_{sx}", bead(xw, zc, sx, sz, SW), y0 + sy * SCL, y1, M_WELD_Y, "y")

# ---------- the shear tab: a plate welded to the column flange down both sides, with three bolts through it and the beam's web ----------
tab = [box("shear_tab", XF, XF + TAB_W, Y_TAB - TAB_T, Y_TAB, ZC - TAB_H / 2, ZC + TAB_H / 2, M_STEEL, 0.001)]
welds = [prism_z("tab_weld_near", bead(XF, Y_TAB - TAB_T, 1, -1, WELD), ZC - TAB_H / 2, ZC + TAB_H / 2, M_WELD_Z),
         prism_z("tab_weld_far", bead(XF, Y_TAB, 1, 1, WELD), ZC - TAB_H / 2, ZC + TAB_H / 2, M_WELD_Z)]
def chamfer(ob, w=0.0016):
    """break the corners of a bolt head or nut"""
    bv = ob.modifiers.new("bevel", "BEVEL"); bv.width = w; bv.segments = 2; bv.limit_method = "ANGLE"
    return ob
bolts = []
HEX_R, HEAD_H, NUT_H, WASH_T = 0.625 * IN / math.cos(math.radians(30)), 15 / 32 * IN, 47 / 64 * IN, 0.0035   # heavy hex, 1 1/4 in across the flats
for k, zb in enumerate(BOLT_Z):
    yh = Y_TAB - TAB_T                                  # the head bears on the tab; washer and nut on the far side of the web
    bolts.append(chamfer(hexhead(f"bolt{k}_head", (BOLT_X, yh, zb), (0, -1, 0), HEX_R, HEAD_H, M_ZINC)))
    bolts.append(tube(f"bolt{k}_shank", (BOLT_X, yh, zb), (BOLT_X, TW / 2 + WASH_T + NUT_H + 0.006, zb), BOLT_R, M_ZINC, 24))
    bolts.append(tube(f"bolt{k}_washer", (BOLT_X, TW / 2, zb), (BOLT_X, TW / 2 + WASH_T, zb), 0.0186, M_ZINC, 28))
    bolts.append(chamfer(hexhead(f"bolt{k}_nut", (BOLT_X, TW / 2 + WASH_T, zb), (0, 1, 0), HEX_R, NUT_H, M_ZINC)))

PARTS = {
    "flanges": flanges,
    "web": web,
    "fillet": fillets,
    "stiffener": stiff,
    "tab": tab,
    "bolts": bolts,
    "weld": welds,
}

# ---------- shots: camera position, target, lens, parts in order (max 3) ----------
SHOT = {
    "hero":  dict(pos=(3.70, -4.55, 2.87), look=(0.62, 0.0, 1.34), lens=30, parts=[]),
    "end":   dict(pos=(2.95, -0.9, 1.82), look=(1.30, 0.0, 1.47), lens=44, parts=["flanges", "web"]),
    "fil":   dict(pos=(1.92, -0.42, 1.50), look=(1.50, -0.03, 1.345), lens=40, parts=["fillet"]),
    "stiff": dict(pos=(1.95, -1.45, 1.95), look=(0.92, 0.0, 1.46), lens=36, parts=["stiffener"]),
    "conn":  dict(pos=(1.0, -1.45, 1.78), look=(0.22, -0.02, 1.47), lens=34, parts=["tab", "bolts"]),
    "weld":  dict(pos=(0.60, -0.78, 1.62), look=(0.115, -0.02, 1.47), lens=40, parts=["weld"]),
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
    sun = [float(v) for v in os.environ.get("SUN", "6.5,-6.5,6.5").split(",")]
    light("sun", "SUN", tuple(sun), (0.9, 0.0, 0.5), 3.0, angle=math.radians(16))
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
        if s.get("mask_only"): continue
        r.filepath = os.path.join(OUT, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", name, MODE, flush=True)
json.dump({k: v["parts"] for k, v in SHOT.items()}, open(os.path.join(OUT, "shots.json"), "w"), indent=1)
