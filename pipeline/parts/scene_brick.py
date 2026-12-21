"""Parts of a Brick Wall: 3D scene for the "Parts of..." format (Blender as a Python module, Cycles on CPU).

A piece of brick veneer on a wood-framed wall, the way most new houses in North America are bricked:
one wythe of modular brick in running bond, a 1 in air space, house wrap and sheathing over 2x4 studs,
on a concrete foundation. The veneer has a window opening with a steel angle lintel and a cast sill.
It is left off at the left end, so the flashing and the wall behind show, and it steps down to the right:
the courses over the right half of the lintel are left off to show the steel angle, and the last few feet
stop lower still, where a wall tie lies across the air space onto the brick.

Usage:
  python3 scene_brick.py <out_dir> <mode> <shots> [scale] [samples]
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

# ---------- dimensions (metres) ----------
BL, BW, BH = 0.19368, 0.092075, 0.05715   # a modular brick: 7 5/8 x 3 5/8 x 2 1/4 in
J = 0.009525                        # 3/8 in mortar joints
M = BL + J                          # a brick and a head joint: 8 in
C = BH + J                          # a course: three courses make 8 in
NC = 30                             # courses
W = 12 * M                          # the wall: 8 ft long
H = NC * C                          # and 6 ft 8 in of brick
XV = 1.5 * M                        # the veneer starts here; left of it the wall behind is left bare
OX0, OX1, OC0, OC1 = 4.5 * M, 8.5 * M, 10, 25  # the window opening: x from/to, courses from/to (to is the first course above)
TX = 6.5 * M                        # the courses above the window stop here, so the right half of the lintel shows
LX, LC = 10 * M, 18                 # right of LX the veneer stops at course LC: a ledge where a tie and the air space show
AIR = 0.0254                        # the 1 in air space
YW = BW + AIR                       # face of the house wrap
YF = YW + 0.0008                    # the flashing turned up the wall, behind the wrap
YS = YF + 0.0015                    # face of the sheathing
YT = YS + 0.011                     # face of the studs
YD = YT + 0.089                     # face of the drywall
T = 0.038                           # a 2x4 is 1 1/2 in by 3 1/2 in
HF = H + 0.06                       # top of the framed wall
FLOOR = -0.40                       # the room floor: the wall stands on 16 in of foundation
RC = 0.004                          # how far the mortar is raked back from the face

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

def osb_v(name):
    """oriented strand board on a wall: flakes pressed flat in two directions, in the x-z plane"""
    b = NB(name, 0.68)
    u, v = b.dot((1, 0, 0)), b.dot((0, 0, 1))
    c1, d1 = b.voronoi(b.xyz(b.math("MULTIPLY", u, 0.30), v, 0.0), 42.0)
    c2, d2 = b.voronoi(b.xyz(u, b.math("MULTIPLY", v, 0.30), 0.0), 38.0)
    pick = b.math("GREATER_THAN", b.noise(b.xyz(u, v, 0.0), 26.0, 0.0), 0.5)
    val = b.math("ADD", b.math("MULTIPLY", c1, pick), b.math("MULTIPLY", c2, b.math("SUBTRACT", 1.0, pick)))
    tone = b.math("ADD", val, b.mrange(b.noise(b.xyz(u, v, 0.0), 150.0, 1.0), 0.3, 0.7, -0.10, 0.10))
    b.color(b.lerp3(tone, (0.34, 0.20, 0.08), (0.80, 0.60, 0.32)))
    b.bump(val, 0.18, 0.001)
    return b.m

def brick_mat(name):
    """fired clay brick. Every brick is its own object, so each gets its own tone; blotches and dark specks on top."""
    b = NB(name, 0.88)
    rnd = b.n.new("ShaderNodeObjectInfo").outputs["Random"]
    blotch = b.mrange(b.noise(b.P, 16.0, 3.0), 0.30, 0.70, -0.22, 0.22)
    speck = b.mrange(b.noise(b.P, 420.0, 1.0), 0.64, 0.80, 0.0, 0.45)
    f = b.math("SUBTRACT", b.math("ADD", b.mrange(rnd, 0.0, 1.0, 0.05, 0.95), blotch), speck)
    f = b.math("MAXIMUM", f, -0.25)
    b.color(b.lerp3(f, (0.27, 0.070, 0.045), (0.56, 0.185, 0.105)))
    b.bump(b.math("ADD", b.math("MULTIPLY", b.noise(b.P, 300.0, 2.0), 0.6), b.math("MULTIPLY", b.noise(b.P, 45.0, 2.0), 0.4)), 0.45, 0.0025)
    return b.m

def tie_mat(name):
    """a corrugated galvanized steel strap: ridges across it, every 1/2 in or so"""
    b = NB(name, 0.38)
    sep = b.n.new("ShaderNodeSeparateXYZ"); b.l.new(b.P, sep.inputs[0])
    wave = b.math("SINE", b.math("MULTIPLY", b.math("ADD", sep.outputs[1], sep.outputs[2]), 2 * math.pi / 0.012))
    b.color(b.grey(b.math("MULTIPLY_ADD", wave, 0.13, 0.66), (0.97, 0.99, 1)))
    b.bsdf.inputs["Metallic"].default_value = 1.0
    b.bump(wave, 0.9, 0.002)
    return b.m

BLACK = emission("black", (0, 0, 0))
KEY = [emission("key_r", (1, 0, 0)), emission("key_g", (0, 1, 0)), emission("key_b", (0, 0, 1))]
M_FLOOR = concrete("floor")
M_WALL = paint("wall", (0.86, 0.86, 0.86), 0.9)
M_BRICK = brick_mat("brick")
M_MORTAR = concrete("mortar", base=0.50, rough=0.92, grain=1.3)
M_FOUND = concrete("foundation", base=0.27, rough=0.7)
M_SILL = concrete("cast_sill", base=0.60, rough=0.75, grain=0.35)
M_WOOD_Z = wood("wood_z", (0, 0, 1))
M_WOOD_X = wood("wood_x", (1, 0, 0))
M_OSB = osb_v("osb")
M_WRAP = paint("house_wrap", (0.80, 0.83, 0.86), 0.55)
M_FLASH = paint("flashing", (0.022, 0.024, 0.028), 0.42)
M_STEEL = paint("steel_angle", (0.085, 0.10, 0.125), 0.48)
M_DRYWALL = paint("drywall", (0.84, 0.84, 0.82), 0.9)
M_FRAME = paint("window_frame", (0.90, 0.90, 0.89), 0.38)
M_GLASS = paint("glass", (0.018, 0.026, 0.034), 0.03)
M_TIE = tie_mat("tie")
M_NAIL = metal("nail", (0.45, 0.46, 0.48), 0.4)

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
box("floor", -9, 12, -14, 10, FLOOR - 0.2, FLOOR, M_FLOOR)
box("wall_side", -5.25, -5.0, -14, 10, FLOOR, 18.0, M_WALL)
box("wall_back", -5.25, 14, 3.4, 3.65, FLOOR, 18.0, M_WALL)

# ---------- foundation and the framed wall behind the brick ----------
box("foundation", 0.0, W, -0.03, YD + 0.06, FLOOR, -0.0025, M_FOUND, 0.004)
box("bottom_plate", 0.0, W, YT, YD, 0.0, T, M_WOOD_X, 0.002)
for k in range(2):
    box(f"top_plate_{k}", 0.0, W, YT, YD, HF - (2 - k) * T, HF - (1 - k) * T, M_WOOD_X, 0.002)
XS = [0.0] + [k * M - T / 2 for k in range(1, 12, 2)] + [W - T]      # studs 16 in on centre, plus one at each end
for k, x in enumerate(XS):
    box(f"stud_{k}", x, x + T, YT, YD, T, HF - 2 * T, M_WOOD_Z, 0.002)
box("drywall", 0.0, W, YD, YD + 0.0127, 0.0, HF, M_DRYWALL)
box("sheathing", 0.0, W, YS, YT, 0.0, HF, M_OSB)
wrap = box("house_wrap", 0.11, W, YW, YF, 0.12, HF, M_WRAP)          # cut back at the left end; it laps over the flashing
flashing = [box("flashing_flat", 0.0, W, -0.008, YS, -0.0025, 0.0, M_FLASH),      # on the foundation, under the first course, out past the face
            box("flashing_up", 0.0, W, YF, YS, 0.0, 0.20, M_FLASH)]               # and up the sheathing, behind the wrap

# ---------- the brick veneer ----------
def laid(c):
    """the stretches of course c that are laid: (x0, x1, left end toothed?, right end toothed?)"""
    out = [(XV, W, True, False)]
    cuts = []                                                        # (from, to, is it a cut-away?)
    if OC0 <= c < OC1: cuts.append((OX0, OX1, False))                # the window opening
    if OC0 - 2 <= c < OC0: cuts.append((OX0 - M / 2, OX1 + M / 2, False))   # the sill, built half a brick into each jamb
    if c >= OC1: cuts.append((TX, W + 1.0, True))                    # left off above the right half of the lintel
    elif c >= LC: cuts.append((LX, W + 1.0, True))                   # and above the ledge at the right end
    for a, b, cut in cuts:
        nxt = []
        for x0, x1, tl, tr in out:
            if b <= x0 or a >= x1: nxt.append((x0, x1, tl, tr)); continue
            if a > x0: nxt.append((x0, a, tl, cut))
            if b < x1: nxt.append((b, x1, False, tr))
        out = nxt
    return out

WEEPS = [3 * M, 6 * M, 9 * M]           # open head joints in the first course, 24 in apart
bricks, brick_at = [], {}
for c in range(NC):
    z0, z1 = c * C + J, (c + 1) * C
    off = 0.0 if c % 2 == 0 else M / 2
    for (a, b, tl, tr) in laid(c):
        xs = []
        k = int(math.floor((a - off) / M)) - 1
        while off + k * M < b:
            g = off + k * M; k += 1
            x0, x1 = g + J / 2, g + M - J / 2
            if x1 <= a or x0 >= b: continue
            if (tl and x0 < a - J) or (tr and x1 > b + J): continue  # a toothed end: the brick that would be cut is left out
            if x0 < a + J: x0 = a + (J / 2 if tl else 0.0)           # a finished end: flush with the edge
            if x1 > b - J: x1 = b - (J / 2 if tr else 0.0)
            if x1 - x0 < 0.03: continue
            ob = box(f"brick_{c}_{len(bricks)}", x0, x1, 0.0, BW, z0, z1, M_BRICK, 0.0015)
            bricks.append(ob); brick_at[(c, round((x0 + x1) / M))] = ob; xs.append((x0, x1))
        if not xs: continue
        # mortar: one block per stretch, raked back from both faces, a little short of the brick ends and tops
        mz0 = max(0.0, c * C - 0.002); mz1 = z1 - 0.002
        if c == OC1: mz0 = c * C + 0.0076                            # the first course over the window sits on the steel angle
        pts = [xs[0][0] + 0.002, xs[-1][1] - 0.002]
        if c == 0:                                                   # leave the weep holes open: no mortar in those head joints
            pts += [w + d for w in WEEPS for d in (-J / 2, J / 2) if xs[0][0] < w < xs[-1][1]]
        pts.sort()
        for i in range(0, len(pts) - 1, 2):
            box(f"mortar_{c}_{int(a * 100)}_{i}", pts[i], pts[i + 1], RC, BW - RC, mz0, mz1, M_MORTAR)

# the bed joint under the first course above the window, left of the steel angle
LB = 0.152                              # the angle bears 6 in on the brick at each end (the code minimum is 4 in)
box("mortar_bed_l", XV + 0.006, OX0 - LB - 0.004, RC, BW - RC, OC1 * C - 0.002, OC1 * C + 0.0076, M_MORTAR)

# the lintel: a steel angle 3 1/2 x 3 1/2 x 1/4 in, one leg under the brick and one leg up the back of it
LT = 0.00635
lintel = prism("lintel", [(BW + LT - 0.089, 0.0), (BW + LT, 0.0), (BW + LT, 0.089), (BW, 0.089), (BW, LT), (BW + LT - 0.089, LT)],
               OX0 - LB, OX1 + LB, M_STEEL, axis="x")
lintel.location = (0, 0, OC1 * C + 0.001)

# the sill: one cast piece with a sloped top, two courses high, on a bed of mortar
SZ0, SZ1 = (OC0 - 2) * C + J, OC0 * C
SX0, SX1 = OX0 - M / 2 + J, OX1 + M / 2 - J
prism("sill", [(-0.030, SZ0), (0.100, SZ0), (0.100, SZ1 + 0.016), (-0.030, SZ1 - 0.020)], SX0, SX1, M_SILL, axis="x", bevel=0.003)
box("mortar_sill_bed", SX0 - J + 0.002, SX1 + J - 0.002, RC, BW - RC, SZ0 - J - 0.002, SZ0, M_MORTAR)
box("mortar_sill_l", SX0 - J, SX0, RC, BW - RC, SZ0, SZ1 - 0.012, M_MORTAR)
box("mortar_sill_r", SX1, SX1 + J, RC, BW - RC, SZ0, SZ1 - 0.012, M_MORTAR)

# the window: a plain white frame with one rail across the middle, and dark glass, set back from the face of the brick
WX0, WX1, WZ0, WZ1 = OX0 + 0.005, OX1 - 0.005, OC0 * C + 0.020, OC1 * C - 0.010
FY0, FY1, FW = 0.068, 0.148, 0.050
box("win_jamb_l", WX0, WX0 + FW, FY0, FY1, WZ0, WZ1, M_FRAME, 0.003)
box("win_jamb_r", WX1 - FW, WX1, FY0, FY1, WZ0, WZ1, M_FRAME, 0.003)
box("win_head", WX0 + FW, WX1 - FW, FY0, FY1, WZ1 - FW, WZ1, M_FRAME, 0.003)
box("win_sill", WX0 + FW, WX1 - FW, FY0, FY1, WZ0, WZ0 + FW, M_FRAME, 0.003)
box("win_rail", WX0 + FW, WX1 - FW, FY0 + 0.012, FY1 - 0.02, (WZ0 + WZ1) / 2 - 0.022, (WZ0 + WZ1) / 2 + 0.022, M_FRAME, 0.003)
box("win_glass", WX0 + FW, WX1 - FW, 0.104, 0.110, WZ0 + FW, WZ1 - FW, M_GLASS)

# wall ties: corrugated steel straps, nailed to a stud through the sheathing and bedded in a mortar joint
def tie(name, xc, z):
    """one tie on the stud line at xc, for the bed joint at height z"""
    hw = 0.011                          # 7/8 in wide
    return [box(f"px_{name}_up", xc - hw, xc + hw, YW - 0.0009, YW - 0.0001, z + 0.0008, z + 0.055, M_TIE),
            box(f"px_{name}_out", xc - hw, xc + hw, 0.030, YW - 0.0001, z + 0.0008, z + 0.0017, M_TIE),
            box(f"px_{name}_nail", xc - 0.004, xc + 0.004, YW - 0.0022, YW - 0.0009, z + 0.036, z + 0.044, M_NAIL)]
ties_l = []
for k, n in enumerate((6, 12, 18, 24)):                # on the bare strip at the left: every 16 in up the stud
    ties_l += tie(f"tie_a{k}", M, n * C)
ties_r = tie("tie_b0", 11 * M, LC * C)                 # lying on the brick at the ledge
ties_r += tie("tie_b1", 11 * M, 24 * C)                # and the next one up, waiting for its course

# ---------- stand-ins: the joints, the weep holes and the air space are places, not objects ----------
YP0, YP1 = -0.0030, -0.0015
the_stretcher = brick_at[(16, 7)]                      # a whole brick in the middle of the pier left of the window
px_bed = [proxy(box("px_bed", XV + J / 2, OX0, YP0, YP1, 13 * C, 13 * C + J, BLACK))]
px_head = [proxy(box(f"px_head_{k}", x - J / 2, x + J / 2, YP0, YP1, n * C + J, (n + 1) * C, BLACK))
           for k, (x, n) in enumerate(((3 * M, 10), (4 * M, 10), (2.5 * M, 11), (3.5 * M, 11)))]
px_weep = [proxy(box(f"px_weep_{k}", x - J / 2 - 0.001, x + J / 2 + 0.001, YP0, YP1, 0.0, C, BLACK)) for k, x in enumerate(WEEPS)]
px_air = [proxy(box("px_air_top", LX + J / 2, W, BW + 0.001, YW - 0.001, LC * C + 0.0002, LC * C + 0.0006, BLACK)),
          proxy(box("px_air_end", W + 0.0005, W + 0.0015, BW + 0.001, YW - 0.001, 0.0, LC * C, BLACK))]

PARTS = {
    "stretcher": [the_stretcher],
    "bed_joint": px_bed,
    "head_joint": px_head,
    "lintel": [lintel],
    "tie": ties_r,
    "air_space": px_air,
    "flashing": flashing,
    "weep": px_weep,
}

# ---------- shots: camera position, target, lens, parts in order (max 3) ----------
# The lens is given for the frame's width: at lens 30 the view is about 25 degrees wide.
SHOT = {
    "hero":   dict(pos=(3.8, -7.0, 1.5), look=(1.25, 0.0, 1.66), lens=30, parts=[]),
    "bond":   dict(pos=(0.38, -1.5, 0.98), look=(0.62, 0.0, 0.90), lens=30, parts=["stretcher", "bed_joint", "head_joint"]),
    "lintel": dict(pos=(3.3, -1.9, 1.95), look=(1.72, 0.05, 1.68), lens=30, parts=["lintel"]),
    "tie":    dict(pos=(3.1, -1.0, 1.72), look=(2.24, 0.05, 1.18), lens=30, parts=["tie", "air_space"]),
    "base":   dict(pos=(-1.0, -1.7, 0.42), look=(0.25, 0.03, 0.08), lens=30, parts=["flashing"]),
    "weep":   dict(pos=(0.92, -0.72, 0.25), look=(0.635, 0.0, 0.04), lens=30, parts=["weep"]),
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
    light("sun", "SUN", (5.5, -4.2, 9.0), (0.4, 1.4, 0.8), 3.0, angle=math.radians(16))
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
