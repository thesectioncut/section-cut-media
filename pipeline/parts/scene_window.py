"""Parts of a Window: 3D scene for the "Parts of..." format (Blender as a Python module, Cycles on CPU).

A double-hung wood window seen from inside the room, with the lower sash raised: the two sashes (stiles,
rails and double glazing), the frame (head, two side jambs with their stops, and the sloped sill), and the
inside trim (casing, the stool and the apron under it). The wall is a short piece of a wood-framed house
wall: painted drywall inside, studs, sheathing and lap siding outside.

Usage:
  python3 scene_window.py <out_dir> <mode> <shots> [scale] [samples]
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

# ---------- window dimensions (metres). x runs along the wall, y goes from the room to the outside, z is up ----------
FW = 0.800                               # clear width between the two side jambs (about 31 1/2 in)
XJ = FW / 2
JT, JW = 0.019, 0.116                    # jamb: 3/4 in thick, 4 9/16 in deep. y = 0 is its inside edge, flush with the drywall
ZH = 2.030                               # underside of the head (6 ft 8 in above the floor)
ZST, STT = 0.700, 0.022                  # top of the stool, and its thickness
ZS0 = 0.690                              # top of the sill at its high (inside) edge
SLOPE = math.tan(math.radians(14))       # the sill falls to the outside
Y_NOSE = 0.170                           # outside edge of the sill, past the siding
Y_IS = 0.019                             # the inside stop: y = 0 .. Y_IS
SASH_T = 0.035                           # a sash is 1 3/8 in thick
Y_L0 = Y_IS + 0.001; Y_L1 = Y_L0 + SASH_T        # the lower sash runs in the inside track
Y_PB0 = Y_L1 + 0.001; Y_PB1 = Y_PB0 + 0.012      # the parting bead between the two tracks
Y_U0 = Y_PB1 + 0.001; Y_U1 = Y_U0 + SASH_T       # the upper sash runs in the outside track
Y_BS0 = Y_U1 + 0.001; Y_BS1 = JW                 # the blind stop outside
STOP = 0.011                             # how far the stops stand out from the jamb
MR = 0.032                               # the two meeting rails
SASH_H = (ZH - ZS0 + MR) / 2             # height of one sash: the two overlap at the meeting rails
LIFT = float(os.environ.get("SASH_LIFT", 0.27))   # how far the lower sash is raised
RO = XJ + JT + 0.012                     # half the rough opening: a 1/2 in gap each side for shims
ZRS = 0.628                              # top of the rough sill (framing)
ZRO = ZH + JT + 0.012                    # top of the rough opening
CW, CT = 0.083, 0.019                    # inside casing: 3 1/4 in wide, 3/4 in thick
CX0 = XJ + 0.005; CX1 = CX0 + CW         # casing: a 3/16 in reveal on the jamb
ZC0 = ZH + 0.005; ZC1 = ZC0 + 0.095      # head casing
E, NC = 0.1385, 17                       # siding exposure and number of courses
WX, WH = 0.78, NC * E                    # the piece of wall: half width and height
Y_DW, Y_ST, Y_SH = 0.0127, 0.1016, 0.1127   # drywall 0..Y_DW, studs Y_DW..Y_ST, sheathing Y_ST..Y_SH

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

def glass(name, tint=(0.94, 0.975, 0.965)):
    """one pane of clear glass as a single face: see-through, with a mirror reflection that grows at a glancing angle"""
    m = bpy.data.materials.new(name)
    nt, n, l = nodes_of(m); n.clear()
    out = n.new("ShaderNodeOutputMaterial"); mix = n.new("ShaderNodeMixShader")
    tr = n.new("ShaderNodeBsdfTransparent"); tr.inputs[0].default_value = (*tint, 1)
    try: gl = n.new("ShaderNodeBsdfGlossy")
    except Exception: gl = n.new("ShaderNodeBsdfAnisotropic")
    gl.inputs["Roughness"].default_value = 0.0
    lw = n.new("ShaderNodeLayerWeight"); lw.inputs["Blend"].default_value = 0.5
    pw = n.new("ShaderNodeMath"); pw.operation = "POWER"; l.new(lw.outputs["Facing"], pw.inputs[0]); pw.inputs[1].default_value = 5.0
    fr = n.new("ShaderNodeMath"); fr.operation = "MULTIPLY_ADD"; fr.use_clamp = True
    l.new(pw.outputs[0], fr.inputs[0]); fr.inputs[1].default_value = 0.90; fr.inputs[2].default_value = 0.075
    l.new(fr.outputs[0], mix.inputs[0]); l.new(tr.outputs[0], mix.inputs[1]); l.new(gl.outputs[0], mix.inputs[2])
    l.new(mix.outputs[0], out.inputs[0])
    return m

BLACK = emission("black", (0, 0, 0))
KEY = [emission("key_r", (1, 0, 0)), emission("key_g", (0, 1, 0)), emission("key_b", (0, 0, 1))]
M_FLOOR = concrete("floor")
M_ROOM = paint("room", (0.86, 0.86, 0.86), 0.9)
M_TRIM = paint("trim", (0.80, 0.80, 0.78), 0.42, grain=0.05)             # inside trim (casing, stool, apron, baseboard): white semi-gloss
M_WALL = paint("wallpaint", (0.185, 0.285, 0.345), 0.85, grain=0.04)     # the room side of the wall: dusty blue
M_DRYWALL = paint("drywall", (0.80, 0.80, 0.78), 0.9)
M_SIDING = siding_paint("siding", (0.215, 0.225, 0.205))
M_WOOD_Z = wood("wood_z", (0, 0, 1))
M_WOOD_X = wood("wood_x", (1, 0, 0))
M_OSB = osb("osb", (1, 0, 0))
M_SASH_Z = wood("sash_z", (0, 0, 1), light=(0.64, 0.42, 0.20), dark=(0.43, 0.26, 0.115), rough=0.40)   # the sashes: clear-finished wood
M_SASH_X = wood("sash_x", (1, 0, 0), light=(0.64, 0.42, 0.20), dark=(0.43, 0.26, 0.115), rough=0.40)
M_FRAME_Z = wood("frame_z", (0, 0, 1), light=(0.50, 0.31, 0.14), dark=(0.33, 0.19, 0.08), rough=0.42)   # the frame: the same wood, a shade darker
M_FRAME_X = wood("frame_x", (1, 0, 0), light=(0.50, 0.31, 0.14), dark=(0.33, 0.19, 0.08), rough=0.42)
M_BRASS = metal("brass", (0.83, 0.62, 0.30), 0.30)
M_SPACER = metal("spacer", (0.50, 0.51, 0.52), 0.45)
M_GLASS = glass("glass")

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

# ---------- room ----------
box("floor", -9, 12, -14, 10, -0.2, 0.0, M_FLOOR)
box("wall_side", -5.25, -5.0, -14, 10, 0.0, 18.0, M_ROOM)
box("wall_back", -5.25, 14, 3.4, 3.65, 0.0, 18.0, M_ROOM)

# ---------- the piece of wall: painted drywall inside, studs, sheathing and lap siding outside ----------
for nm, x0, x1, z0, z1 in (("l", -WX, -RO, 0.0, WH), ("r", RO, WX, 0.0, WH), ("t", -RO, RO, ZRO, WH), ("b", -RO, RO, 0.0, ZRS)):
    box(f"drywall_{nm}", x0, x1, 0.0, Y_DW, z0, z1, M_DRYWALL)
    box(f"wallpaint_{nm}", x0, x1, -0.0008, 0.0, z0, z1, M_WALL)
    box(f"sheath_{nm}", x0, x1, Y_ST, Y_SH, z0, z1, M_OSB)
T2 = 0.038
for k in range(2):
    box(f"top_plate_{k}", -WX, WX, Y_DW, Y_ST, WH - (k + 1) * T2, WH - k * T2, M_WOOD_X, 0.002)
box("bottom_plate", -WX, WX, Y_DW, Y_ST, 0.0, T2, M_WOOD_X, 0.002)
for sx in (-1, 1):
    for k, x in enumerate((WX - T2, RO + T2, RO)):             # end stud, king stud, jack stud
        top = ZRO if k == 2 else WH - 2 * T2
        box(f"stud_{sx}_{k}", sx * x, sx * (x + T2), Y_DW, Y_ST, T2, top, M_WOOD_Z, 0.002)
box("header", -RO - T2, RO + T2, Y_DW, Y_ST, ZRO, ZRO + 0.184, M_WOOD_X, 0.002)
box("rough_sill", -RO, RO, Y_DW, Y_ST, ZRS - T2, ZRS, M_WOOD_X, 0.002)
XF = XJ + JT + 0.003
for k in range(NC):
    z0, z1 = k * E, (k + 1) * E
    prof = [(Y_SH, z0), (Y_SH + 0.014, z0), (Y_SH + 0.005, z1), (Y_SH, z1)]
    spans = [(-WX, WX)] if (z0 >= ZH + JT - 1e-6 or z1 <= 0.622) else [(-WX, -XF), (XF, WX)]
    for j, (a, b) in enumerate(spans):
        prism(f"siding_{k}_{j}", prof, a, b, M_SIDING, "x", 0.0012)
box("baseboard", -WX, WX, -0.014, 0.0, 0.0, 0.095, M_TRIM, 0.003)

# ---------- the frame: two side jambs and the head, with the stops that make the two sash tracks ----------
jambs = [box(f"jamb_{nm}", sx * XJ, sx * (XJ + JT), 0.0, JW, 0.640, ZH + JT, M_FRAME_Z) for nm, sx in (("l", -1), ("r", 1))]
head = box("head", -XJ, XJ, 0.0, JW, ZH, ZH + JT, M_FRAME_X)
side_stops, head_stops = [], []
for nm, y0, y1, zb in (("stop", 0.0, Y_IS, ZST), ("parting", Y_PB0, Y_PB1, 0.66), ("blind", Y_BS0, Y_BS1, 0.65)):
    for sx in (-1, 1):
        side_stops.append(box(f"{nm}_{sx}", sx * (XJ - STOP), sx * XJ, y0, y1, zb, ZH, M_FRAME_Z, 0.001))
    head_stops.append(box(f"{nm}_h", -(XJ - STOP), XJ - STOP, y0, y1, ZH - STOP, ZH, M_FRAME_X, 0.001))

# ---------- the sill: the bottom of the frame, sloped to the outside so water runs off ----------
sill_prof = [(0.0, 0.640), (0.0, ZST - STT), (Y_IS, ZST - STT), (Y_IS, ZS0), (Y_NOSE, ZS0 - (Y_NOSE - Y_IS) * SLOPE),
             (Y_NOSE, 0.622), (0.120, 0.628), (0.120, 0.640)]
sill = prism("sill", sill_prof, -(XJ + 0.006), XJ + 0.006, M_FRAME_X, "x", 0.0015)

# ---------- inside trim: the stool (the ledge), the apron under it, and the casing round the frame ----------
SXO, YN = CX1 + 0.022, -(CT + 0.022)
stool = prism_z("stool", [(-SXO, YN), (SXO, YN), (SXO, 0.0), (XJ, 0.0), (XJ, Y_IS), (-XJ, Y_IS), (-XJ, 0.0), (-SXO, 0.0)],
                ZST - STT, ZST, M_TRIM, 0.004)
apron = box("apron", -CX1, CX1, -0.017, 0.0, ZST - STT - 0.080, ZST - STT, M_TRIM, 0.003)
casing = [box("casing_l", -CX1, -CX0, -CT, 0.0, ZST, ZC0, M_TRIM, 0.002),
          box("casing_r", CX0, CX1, -CT, 0.0, ZST, ZC0, M_TRIM, 0.002),
          box("casing_h", -CX1 - 0.006, CX1 + 0.006, -CT - 0.003, 0.0, ZC0, ZC1, M_TRIM, 0.002)]

# ---------- the two sashes: stiles, rails, and two panes of glass with a spacer between them ----------
SXH, SWD = XJ - 0.002, 0.052
def make_sash(nm, y0, zb, top_rail, bottom_rail):
    zt = zb + SASH_H; yc = y0 + SASH_T / 2; xi = SXH - SWD
    s = dict(zb=zb, zt=zt, yc=yc)
    s["stiles"] = [box(f"{nm}_stile_{sx}", sx * xi, sx * SXH, y0, y0 + SASH_T, zb, zt, M_SASH_Z, 0.002) for sx in (-1, 1)]
    s["rails"] = [box(f"{nm}_rail_top", -xi, xi, y0, y0 + SASH_T, zt - top_rail, zt, M_SASH_X, 0.002),
                  box(f"{nm}_rail_bottom", -xi, xi, y0, y0 + SASH_T, zb, zb + bottom_rail, M_SASH_X, 0.002)]
    gx, g0, g1 = xi + 0.008, zb + bottom_rail - 0.008, zt - top_rail + 0.008
    s["glass"] = [add(f"{nm}_pane_{j}", [(-gx, yc + dy, g0), (gx, yc + dy, g0), (gx, yc + dy, g1), (-gx, yc + dy, g1)], [(0, 1, 2, 3)], M_GLASS)
                  for j, dy in enumerate((-0.007, 0.007))]
    a, b = yc - 0.0064, yc + 0.0064           # the spacer shows as a thin metal line just inside the wood
    s["spacer"] = [box(f"{nm}_spacer_l", -gx, -xi + 0.005, a, b, g0, g1, M_SPACER), box(f"{nm}_spacer_r", xi - 0.005, gx, a, b, g0, g1, M_SPACER),
                   box(f"{nm}_spacer_b", -gx, gx, a, b, g0, zb + bottom_rail + 0.005, M_SPACER), box(f"{nm}_spacer_t", -gx, gx, a, b, zt - top_rail - 0.005, g1, M_SPACER)]
    return s
lo = make_sash("lower", Y_L0, ZS0 + LIFT, MR, 0.078)
up = make_sash("upper", Y_U0, ZH - SASH_H, 0.052, MR)

# hardware: a lift on the lower sash, the lock on its meeting rail and the keeper on the upper sash's
zl = lo["zb"] + 0.044; yl = Y_L0 - 0.014
hardware = [tube("lift_bar", (-0.055, yl, zl), (0.055, yl, zl), 0.005, M_BRASS)]
for sx in (-1, 1):
    hardware.append(tube(f"lift_post_{sx}", (sx * 0.045, Y_L0, zl), (sx * 0.045, yl, zl), 0.004, M_BRASS))
    hardware.append(ball(f"lift_end_{sx}", (sx * 0.055, yl, zl), 0.005, M_BRASS))
zt = lo["zt"]
hardware += [box("lock_base", -0.030, 0.030, Y_L0 + 0.006, Y_L1 - 0.004, zt, zt + 0.005, M_BRASS, 0.001),
             tube("lock_cam", (0.0, lo["yc"], zt + 0.005), (0.0, lo["yc"], zt + 0.012), 0.011, M_BRASS),
             box("lock_lever", -0.004, 0.034, lo["yc"] - 0.004, lo["yc"] + 0.004, zt + 0.012, zt + 0.017, M_BRASS, 0.001)]
zk = up["zb"] + MR
box("keeper", -0.022, 0.022, Y_U0 + 0.003, Y_U0 + 0.018, zk, zk + 0.008, M_BRASS, 0.001)

# The stops count as part of the jamb or the head they are fixed to when those are lit up: on many
# windows they are cut into the frame itself, and the frame reads as one piece.
PARTS = {
    "sash": lo["stiles"] + lo["rails"] + lo["glass"] + lo["spacer"] + hardware,
    "stiles": lo["stiles"],
    "rails": lo["rails"],
    "glass": lo["glass"],
    "head": [head] + head_stops,
    "jamb": jambs + side_stops,
    "sill": [sill],
    "stool": [stool],
    "apron": [apron],
    "casing": casing,
}

# ---------- shots: camera position, target, lens, parts in order (max 3) ----------
WIN = dict(pos=(1.25, -2.9, 1.45), look=(0.0, 0.03, 1.28), lens=26)
SHOT = {
    "hero":   dict(pos=(1.7, -6.0, 1.5), look=(0.03, 0.0, 1.80), lens=30, parts=[]),
    "win":    dict(parts=["stiles", "rails"], **WIN),
    # the same camera as "win", for a second mask: the sash is its stiles, rails and glass together, so they cannot share one
    "win_sash": dict(parts=["sash"], mask_only=True, **WIN),
    "glass":  dict(pos=(-1.05, -1.60, 1.42), look=(0.06, 0.04, 1.367), lens=30, parts=["glass"]),
    "top":    dict(pos=(0.70, -1.95, 0.80), look=(-0.22, 0.04, 1.93), lens=42, parts=["head"]),
    "jamb":   dict(pos=(0.55, -0.85, 1.05), look=(-0.36, 0.06, 0.93), lens=30, parts=["jamb"]),
    "bottom": dict(pos=(0.62, -1.05, 1.55), look=(-0.12, 0.08, 0.69), lens=30, parts=["sill", "stool"]),
}
if os.environ.get("SHOTS_JSON"):          # try camera angles without editing this file
    for k_, v_ in json.loads(os.environ["SHOTS_JSON"]).items():
        SHOT.setdefault(k_, dict(parts=[])).update(v_)
scene.cycles.transparent_max_bounces = 16     # a view through both sashes crosses four panes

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
