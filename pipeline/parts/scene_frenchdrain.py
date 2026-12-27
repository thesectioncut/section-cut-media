"""French drain, built in five stages: path-traced stills for the reel (Blender Cycles on the CPU).

  python3 scene_frenchdrain.py --out R --stage 5 --scale 1.0 --samples 40     # one still: R/s5.png
  python3 scene_frenchdrain.py --out R --masks                                 # R/<part>.mask.png, no render

Stages: 1 the empty trench, 2 filter fabric, 3 gravel bed and pipe, 4 gravel fill, 5 river rock.
Every stage uses the same camera, light and random seeds, so the stills dissolve into one another.
"""
import argparse, math, os, sys
import numpy as np
import bpy, bmesh
from mathutils import Vector, Euler, noise
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fd_geom import *

ap = argparse.ArgumentParser()
ap.add_argument('--out', default='R')
ap.add_argument('--stage', type=int, default=5)
ap.add_argument('--scale', type=float, default=1.0)
ap.add_argument('--samples', type=int, default=40)
ap.add_argument('--exposure', type=float, default=0.0)
ap.add_argument('--seed', type=int, default=7)
ap.add_argument('--masks', action='store_true')
ap.add_argument('--border', type=float, nargs=4, default=None)
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
STAGE = 5 if args.masks else args.stage
LITE = args.masks                           # masks need only the pipe and the rocks


def stream(k):
    """a fresh random stream per component, so every stage places things identically"""
    return np.random.default_rng(args.seed * 1000 + k)


rng = stream(0)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection

# ------------------------------------------------------------------ materials
def new_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(b.outputs['BSDF'], out.inputs['Surface'])
    return m, nt, b, out


def N(nt, kind, **props):
    n = nt.nodes.new(kind)
    for k, v in props.items():
        setattr(n, k, v)
    return n


def noise_tex(nt, vec, scale, detail=6.0, rough=0.55, w=None):
    n = N(nt, 'ShaderNodeTexNoise')
    if w is not None:
        n.noise_dimensions = '4D'
        nt.links.new(w, n.inputs['W'])
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = detail
    n.inputs['Roughness'].default_value = rough
    if vec is not None:
        nt.links.new(vec, n.inputs['Vector'])
    return n


def ramp(nt, fac, stops, interp='LINEAR'):
    r = N(nt, 'ShaderNodeValToRGB')
    cr = r.color_ramp
    cr.interpolation = interp
    while len(cr.elements) < len(stops):
        cr.elements.new(0.5)
    for e, (p, c) in zip(cr.elements, stops):
        e.position = p
        e.color = (*c, 1.0)
    nt.links.new(fac, r.inputs['Fac'])
    return r


def mix(nt, fac, a, b, blend='MIX'):
    m = N(nt, 'ShaderNodeMix', data_type='RGBA', blend_type=blend)
    for sock, v in ((m.inputs[0], fac), (m.inputs[6], a), (m.inputs[7], b)):
        if hasattr(v, 'is_linked'):
            nt.links.new(v, sock)
        elif isinstance(v, (int, float)):
            sock.default_value = v
        else:
            sock.default_value = (*v, 1.0)
    return m.outputs[2]


def bump(nt, bsdf, height, strength=0.5, dist=0.01, chain=None):
    b = N(nt, 'ShaderNodeBump')
    b.inputs['Strength'].default_value = strength
    b.inputs['Distance'].default_value = dist
    nt.links.new(height, b.inputs['Height'])
    if chain is not None:
        nt.links.new(chain, b.inputs['Normal'])
    nt.links.new(b.outputs['Normal'], bsdf.inputs['Normal'])
    return b.outputs['Normal']


def obj_coords(nt):
    return N(nt, 'ShaderNodeTexCoord').outputs['Object']


def mat_soil():
    m, nt, b, _ = new_mat('soil')
    oc = obj_coords(nt)
    n1 = noise_tex(nt, oc, 7.0, 8.0, 0.6)
    n2 = noise_tex(nt, oc, 90.0, 5.0, 0.7)
    n3 = noise_tex(nt, oc, 28.0, 6.0, 0.6)
    c = ramp(nt, n1.outputs['Fac'], [(0.30, (0.040, 0.022, 0.012)), (0.52, (0.085, 0.047, 0.026)),
                                     (0.74, (0.150, 0.088, 0.048))])
    grain = ramp(nt, n2.outputs['Fac'], [(0.28, (0.42, 0.42, 0.42)), (0.5, (1.0, 1.0, 1.0)), (0.72, (1.45, 1.38, 1.3))])
    c2 = mix(nt, 1.0, c.outputs['Color'], grain.outputs['Color'], 'MULTIPLY')
    # darker, richer topsoil band
    sep = N(nt, 'ShaderNodeSeparateXYZ')
    nt.links.new(oc, sep.inputs[0])
    mr = N(nt, 'ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = -0.30
    mr.inputs['From Max'].default_value = -0.06
    nt.links.new(sep.outputs['Z'], mr.inputs['Value'])
    c3 = mix(nt, mr.outputs['Result'], c2, (0.028, 0.018, 0.011))
    c4 = mix(nt, 0.55, c2, c3)
    nt.links.new(c4, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.95
    h1 = bump(nt, b, n3.outputs['Fac'], 0.9, 0.012)
    bump(nt, b, n2.outputs['Fac'], 1.0, 0.008, chain=h1)
    return m


def mat_gravel():
    m, nt, b, _ = new_mat('gravel')
    oi = N(nt, 'ShaderNodeObjectInfo')
    oc = obj_coords(nt)
    base = ramp(nt, oi.outputs['Random'], [(0.0, (0.115, 0.118, 0.125)), (0.25, (0.21, 0.21, 0.215)),
                                           (0.5, (0.165, 0.158, 0.145)), (0.72, (0.29, 0.29, 0.295)),
                                           (0.88, (0.085, 0.088, 0.098)), (1.0, (0.24, 0.215, 0.185))])
    n1 = noise_tex(nt, oc, 2.2, 5.0, 0.6, w=oi.outputs['Random'])
    n2 = noise_tex(nt, oc, 22.0, 4.0, 0.7, w=oi.outputs['Random'])
    mot = ramp(nt, n1.outputs['Fac'], [(0.3, (0.62, 0.62, 0.62)), (0.7, (1.25, 1.25, 1.25))])
    spk = ramp(nt, n2.outputs['Fac'], [(0.35, (0.8, 0.8, 0.8)), (0.7, (1.15, 1.15, 1.15))])
    c = mix(nt, 1.0, base.outputs['Color'], mot.outputs['Color'], 'MULTIPLY')
    c = mix(nt, 1.0, c, spk.outputs['Color'], 'MULTIPLY')
    nt.links.new(c, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.82
    h = bump(nt, b, n2.outputs['Fac'], 0.45, 0.05)
    bump(nt, b, n1.outputs['Fac'], 0.35, 0.15, chain=h)
    return m


def mat_river():
    m, nt, b, _ = new_mat('river')
    oi = N(nt, 'ShaderNodeObjectInfo')
    oc = obj_coords(nt)
    base = ramp(nt, oi.outputs['Random'], [(0.00, (0.36, 0.265, 0.165)), (0.14, (0.15, 0.148, 0.145)),
                                           (0.28, (0.036, 0.038, 0.046)), (0.42, (0.43, 0.35, 0.25)),
                                           (0.56, (0.19, 0.115, 0.07)), (0.70, (0.26, 0.25, 0.245)),
                                           (0.84, (0.075, 0.065, 0.058)), (1.00, (0.38, 0.32, 0.24))])
    n1 = noise_tex(nt, oc, 1.6, 6.0, 0.62, w=oi.outputs['Random'])
    n2 = noise_tex(nt, oc, 14.0, 5.0, 0.7, w=oi.outputs['Random'])
    n3 = noise_tex(nt, oc, 60.0, 2.0, 0.5, w=oi.outputs['Random'])
    mot = ramp(nt, n1.outputs['Fac'], [(0.28, (0.55, 0.52, 0.5)), (0.5, (1.0, 1.0, 1.0)), (0.72, (1.35, 1.3, 1.22))])
    spk = ramp(nt, n2.outputs['Fac'], [(0.3, (0.78, 0.78, 0.78)), (0.72, (1.18, 1.18, 1.18))])
    c = mix(nt, 1.0, base.outputs['Color'], mot.outputs['Color'], 'MULTIPLY')
    c = mix(nt, 1.0, c, spk.outputs['Color'], 'MULTIPLY')
    nt.links.new(c, b.inputs['Base Color'])
    rr = ramp(nt, n2.outputs['Fac'], [(0.3, (0.38, 0.38, 0.38)), (0.7, (0.6, 0.6, 0.6))])
    nt.links.new(rr.outputs['Color'], b.inputs['Roughness'])
    b.inputs['Specular IOR Level'].default_value = 0.55
    h = bump(nt, b, n3.outputs['Fac'], 0.12, 0.02)
    bump(nt, b, n2.outputs['Fac'], 0.18, 0.05, chain=h)
    return m


def mat_fabric():
    m, nt, b, _ = new_mat('fabric')
    oc = obj_coords(nt)
    n1 = noise_tex(nt, oc, 260.0, 4.0, 0.7)
    n2 = noise_tex(nt, oc, 18.0, 4.0, 0.6)
    c = ramp(nt, n2.outputs['Fac'], [(0.3, (0.23, 0.23, 0.225)), (0.7, (0.35, 0.35, 0.34))])
    f = ramp(nt, n1.outputs['Fac'], [(0.3, (0.8, 0.8, 0.8)), (0.7, (1.12, 1.12, 1.12))])
    nt.links.new(mix(nt, 1.0, c.outputs['Color'], f.outputs['Color'], 'MULTIPLY'), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 1.0
    b.inputs['Sheen Weight'].default_value = 0.4
    b.inputs['Sheen Roughness'].default_value = 0.6
    h = bump(nt, b, n1.outputs['Fac'], 0.8, 0.003)
    bump(nt, b, n2.outputs['Fac'], 0.5, 0.01, chain=h)
    return m


def mat_pvc():
    m, nt, b, _ = new_mat('pvc')
    oc = obj_coords(nt)
    n1 = noise_tex(nt, oc, 35.0, 3.0, 0.5)
    c = ramp(nt, n1.outputs['Fac'], [(0.3, (0.20, 0.205, 0.21)), (0.7, (0.25, 0.255, 0.26))])
    nt.links.new(c.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.38
    bump(nt, b, n1.outputs['Fac'], 0.05, 0.002)
    return m


def mat_grass():
    m, nt, b, out = new_mat('grass')
    at = N(nt, 'ShaderNodeAttribute', attribute_name='blade')
    sep = N(nt, 'ShaderNodeSeparateColor')
    nt.links.new(at.outputs['Color'], sep.inputs[0])
    g = ramp(nt, sep.outputs[1], [(0.0, (0.020, 0.040, 0.008)), (0.35, (0.055, 0.135, 0.016)),
                                  (0.8, (0.13, 0.27, 0.030)), (1.0, (0.20, 0.34, 0.045))])
    var = ramp(nt, sep.outputs[0], [(0.0, (0.80, 0.95, 0.75)), (0.6, (1.0, 1.0, 1.0)), (0.9, (1.25, 1.12, 0.85)),
                                    (1.0, (1.6, 1.35, 0.8))])
    c = mix(nt, 1.0, g.outputs['Color'], var.outputs['Color'], 'MULTIPLY')
    nt.links.new(c, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.42
    tr = N(nt, 'ShaderNodeBsdfTranslucent')
    nt.links.new(c, tr.inputs['Color'])
    ms = N(nt, 'ShaderNodeMixShader')
    ms.inputs[0].default_value = 0.30
    nt.links.new(b.outputs['BSDF'], ms.inputs[1])
    nt.links.new(tr.outputs['BSDF'], ms.inputs[2])
    nt.links.new(ms.outputs[0], out.inputs['Surface'])
    return m


def mat_ground():
    m, nt, b, _ = new_mat('ground')
    oc = obj_coords(nt)
    n1 = noise_tex(nt, oc, 3.0, 6.0, 0.6)
    n2 = noise_tex(nt, oc, 120.0, 3.0, 0.6)
    c = ramp(nt, n1.outputs['Fac'], [(0.3, (0.028, 0.060, 0.012)), (0.7, (0.060, 0.125, 0.020))])
    nt.links.new(c.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.9
    bump(nt, b, n2.outputs['Fac'], 1.0, 0.02)
    return m


def mat_concrete():
    m, nt, b, _ = new_mat('concrete')
    oc = obj_coords(nt)
    geo = N(nt, 'ShaderNodeNewGeometry')
    n1 = noise_tex(nt, oc, 5.0, 7.0, 0.65)
    n2 = noise_tex(nt, oc, 140.0, 4.0, 0.7)
    c = ramp(nt, n1.outputs['Fac'], [(0.3, (0.17, 0.168, 0.16)), (0.7, (0.27, 0.265, 0.255))])
    g = ramp(nt, n2.outputs['Fac'], [(0.3, (0.82, 0.82, 0.82)), (0.75, (1.12, 1.12, 1.12))])
    formed = mix(nt, 1.0, c.outputs['Color'], g.outputs['Color'], 'MULTIPLY')
    vor = N(nt, 'ShaderNodeTexVoronoi')
    vor.inputs['Scale'].default_value = 48.0
    vor.inputs['Randomness'].default_value = 1.0
    nt.links.new(oc, vor.inputs['Vector'])
    sepc = N(nt, 'ShaderNodeSeparateColor')
    nt.links.new(vor.outputs['Color'], sepc.inputs[0])
    agg = ramp(nt, sepc.outputs[0], [(0.0, (0.07, 0.07, 0.075)), (0.35, (0.20, 0.19, 0.18)),
                                     (0.65, (0.30, 0.25, 0.19)), (1.0, (0.36, 0.35, 0.34))])
    msk = ramp(nt, vor.outputs['Distance'], [(0.30, (1, 1, 1)), (0.37, (0, 0, 0))])
    cut = mix(nt, msk.outputs['Color'], (0.235, 0.232, 0.225), agg.outputs['Color'])
    cut = mix(nt, 1.0, cut, g.outputs['Color'], 'MULTIPLY')
    sn = N(nt, 'ShaderNodeSeparateXYZ')
    nt.links.new(geo.outputs['True Normal'], sn.inputs[0])
    face = N(nt, 'ShaderNodeMath', operation='LESS_THAN')
    nt.links.new(sn.outputs['Y'], face.inputs[0])
    face.inputs[1].default_value = -0.5
    nt.links.new(mix(nt, face.outputs[0], formed, cut), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.85
    h = bump(nt, b, n2.outputs['Fac'], 0.5, 0.003)
    bump(nt, b, n1.outputs['Fac'], 0.25, 0.01, chain=h)
    return m


def mat_ledge():
    m, nt, b, _ = new_mat('ledge')
    oi = N(nt, 'ShaderNodeObjectInfo')
    pos = N(nt, 'ShaderNodeNewGeometry').outputs['Position']
    base = ramp(nt, oi.outputs['Random'], [(0.0, (0.085, 0.080, 0.072)), (0.25, (0.25, 0.225, 0.185)),
                                           (0.5, (0.155, 0.15, 0.145)), (0.75, (0.32, 0.285, 0.235)),
                                           (1.0, (0.19, 0.172, 0.15))])
    n1 = noise_tex(nt, pos, 22.0, 7.0, 0.7)
    n2 = noise_tex(nt, pos, 110.0, 4.0, 0.7)
    mot = ramp(nt, n1.outputs['Fac'], [(0.28, (0.66, 0.66, 0.66)), (0.72, (1.3, 1.28, 1.22))])
    nt.links.new(mix(nt, 1.0, base.outputs['Color'], mot.outputs['Color'], 'MULTIPLY'), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.88
    h = bump(nt, b, n1.outputs['Fac'], 1.0, 0.03)
    bump(nt, b, n2.outputs['Fac'], 0.6, 0.004, chain=h)
    return m


def mat_stone_veneer():
    m, nt, b, _ = new_mat('veneer')
    oc = obj_coords(nt)
    sep = N(nt, 'ShaderNodeSeparateXYZ')
    nt.links.new(oc, sep.inputs[0])
    add = N(nt, 'ShaderNodeMath', operation='ADD')
    nt.links.new(sep.outputs['X'], add.inputs[0])
    nt.links.new(sep.outputs['Y'], add.inputs[1])
    cmb = N(nt, 'ShaderNodeCombineXYZ')
    nt.links.new(add.outputs[0], cmb.inputs['X'])
    nt.links.new(sep.outputs['Z'], cmb.inputs['Y'])
    br = N(nt, 'ShaderNodeTexBrick')
    nt.links.new(cmb.outputs[0], br.inputs['Vector'])
    br.offset = 0.5
    br.inputs['Scale'].default_value = 1.0
    br.inputs['Mortar Size'].default_value = 0.008
    br.inputs['Mortar Smooth'].default_value = 0.3
    br.inputs['Bias'].default_value = 0.0
    br.inputs['Brick Width'].default_value = 0.42
    br.inputs['Row Height'].default_value = 0.095
    br.inputs['Color1'].default_value = (0.0, 0.0, 0.0, 1)
    br.inputs['Color2'].default_value = (1.0, 1.0, 1.0, 1)
    br.inputs['Mortar'].default_value = (0.5, 0.5, 0.5, 1)
    tone = ramp(nt, br.outputs['Color'], [(0.0, (0.13, 0.12, 0.108)), (0.35, (0.29, 0.265, 0.23)),
                                          (0.7, (0.19, 0.185, 0.18)), (1.0, (0.36, 0.33, 0.28))])
    n1 = noise_tex(nt, oc, 30.0, 6.0, 0.65)
    g = ramp(nt, n1.outputs['Fac'], [(0.3, (0.72, 0.72, 0.72)), (0.72, (1.2, 1.2, 1.2))])
    c = mix(nt, 1.0, tone.outputs['Color'], g.outputs['Color'], 'MULTIPLY')
    c = mix(nt, br.outputs['Fac'], c, (0.03, 0.028, 0.026))
    nt.links.new(c, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.85
    inv = N(nt, 'ShaderNodeMath', operation='SUBTRACT')
    inv.inputs[0].default_value = 1.0
    nt.links.new(br.outputs['Fac'], inv.inputs[1])
    h = bump(nt, b, inv.outputs[0], 1.0, 0.05)
    bump(nt, b, n1.outputs['Fac'], 0.8, 0.012, chain=h)
    return m


def mat_plain(name, color, rough=0.6, noise_scale=None, bump_s=0.2, metallic=0.0):
    m, nt, b, _ = new_mat(name)
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metallic
    if noise_scale:
        n1 = noise_tex(nt, obj_coords(nt), noise_scale, 5.0, 0.65)
        bump(nt, b, n1.outputs['Fac'], bump_s, 0.004)
    return m


def mat_glass():
    m, nt, b, _ = new_mat('glass')
    b.inputs['Base Color'].default_value = (0.02, 0.03, 0.035, 1)
    b.inputs['Roughness'].default_value = 0.03
    b.inputs['Specular IOR Level'].default_value = 1.0
    b.inputs['Coat Weight'].default_value = 1.0
    return m


def mat_emit(name, color, strength):
    m, nt, b, _ = new_mat(name)
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Emission Color'].default_value = (*color, 1)
    b.inputs['Emission Strength'].default_value = strength
    return m


def mat_foliage():
    m, nt, b, _ = new_mat('foliage')
    pos = N(nt, 'ShaderNodeNewGeometry').outputs['Position']
    oi = N(nt, 'ShaderNodeObjectInfo')
    n1 = noise_tex(nt, pos, 34.0, 7.0, 0.72)
    n2 = noise_tex(nt, pos, 1.4, 3.0, 0.5)
    c = ramp(nt, n1.outputs['Fac'], [(0.30, (0.014, 0.030, 0.008)), (0.48, (0.045, 0.100, 0.018)),
                                     (0.64, (0.095, 0.185, 0.034)), (0.82, (0.19, 0.31, 0.06))])
    t = ramp(nt, oi.outputs['Random'], [(0.0, (0.75, 0.85, 0.8)), (0.5, (1.0, 1.0, 1.0)), (1.0, (1.2, 1.1, 0.8))])
    c2 = mix(nt, 1.0, c.outputs['Color'], t.outputs['Color'], 'MULTIPLY')
    sh = ramp(nt, n2.outputs['Fac'], [(0.3, (0.6, 0.6, 0.6)), (0.7, (1.15, 1.15, 1.15))])
    c2 = mix(nt, 1.0, c2, sh.outputs['Color'], 'MULTIPLY')
    nt.links.new(c2, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.55
    bump(nt, b, n1.outputs['Fac'], 1.0, 0.12)
    return m


def mat_conifer():
    m, nt, b, _ = new_mat('conifer')
    pos = N(nt, 'ShaderNodeNewGeometry').outputs['Position']
    oi = N(nt, 'ShaderNodeObjectInfo')
    mp = N(nt, 'ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1.0, 1.0, 0.33)
    nt.links.new(pos, mp.inputs['Vector'])
    n1 = noise_tex(nt, mp.outputs[0], 58.0, 6.0, 0.7)
    n2 = noise_tex(nt, pos, 2.2, 3.0, 0.5)
    c = ramp(nt, n1.outputs['Fac'], [(0.30, (0.016, 0.036, 0.010)), (0.50, (0.050, 0.105, 0.024)),
                                     (0.68, (0.10, 0.185, 0.045)), (0.85, (0.18, 0.29, 0.08))])
    t = ramp(nt, oi.outputs['Random'], [(0.0, (0.82, 0.9, 0.85)), (0.5, (1.0, 1.0, 1.0)), (1.0, (1.12, 1.06, 0.85))])
    c2 = mix(nt, 1.0, c.outputs['Color'], t.outputs['Color'], 'MULTIPLY')
    sh = ramp(nt, n2.outputs['Fac'], [(0.3, (0.7, 0.7, 0.7)), (0.7, (1.15, 1.15, 1.15))])
    nt.links.new(mix(nt, 1.0, c2, sh.outputs['Color'], 'MULTIPLY'), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.6
    bump(nt, b, n1.outputs['Fac'], 1.0, 0.07)
    return m


def mat_gravel_far():
    """gravel seen from a distance: one grey per cell"""
    m, nt, b, _ = new_mat('gravel_far')
    pos = N(nt, 'ShaderNodeNewGeometry').outputs['Position']
    vor = N(nt, 'ShaderNodeTexVoronoi')
    vor.inputs['Scale'].default_value = 36.0
    nt.links.new(pos, vor.inputs['Vector'])
    sepc = N(nt, 'ShaderNodeSeparateColor')
    nt.links.new(vor.outputs['Color'], sepc.inputs[0])
    base = ramp(nt, sepc.outputs[0], [(0.0, (0.115, 0.118, 0.125)), (0.25, (0.21, 0.21, 0.215)),
                                      (0.5, (0.165, 0.158, 0.145)), (0.72, (0.29, 0.29, 0.295)),
                                      (0.88, (0.085, 0.088, 0.098)), (1.0, (0.24, 0.215, 0.185))])
    edge = ramp(nt, vor.outputs['Distance'], [(0.25, (1, 1, 1)), (0.55, (0.25, 0.25, 0.25))])
    nt.links.new(mix(nt, 1.0, base.outputs['Color'], edge.outputs['Color'], 'MULTIPLY'), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.85
    inv = N(nt, 'ShaderNodeMath', operation='SUBTRACT')
    inv.inputs[0].default_value = 1.0
    nt.links.new(vor.outputs['Distance'], inv.inputs[1])
    bump(nt, b, inv.outputs[0], 1.0, 0.02)
    return m


M = dict(conifer=mat_conifer(), gravel_far=mat_gravel_far(), soil=mat_soil(), gravel=mat_gravel(), river=mat_river(), fabric=mat_fabric(), pvc=mat_pvc(),
         grass=mat_grass(), ground=mat_ground(), concrete=mat_concrete(), veneer=mat_stone_veneer(),
         stucco=mat_plain('stucco', (0.40, 0.37, 0.32), 0.9, 260.0, 0.35),
         sill=mat_plain('sill', (0.30, 0.285, 0.26), 0.7, 60.0, 0.25),
         frame=mat_plain('frame', (0.012, 0.012, 0.014), 0.35),
         wood=mat_plain('wood', (0.16, 0.085, 0.04), 0.55, 40.0, 0.2),
         glass=mat_glass(), lamp=mat_emit('lamp', (1.0, 0.62, 0.28), 14.0),
         filler=mat_plain('filler', (0.035, 0.035, 0.037), 1.0, 70.0, 1.0), ledge=mat_ledge(),
         flower=mat_plain('flower', (0.50, 0.53, 0.50), 0.8, 30.0, 0.8),
         foliage=mat_foliage())


# -------------------------------------------------------------------- helpers
def mesh_obj(name, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    return ob


def grid_obj(name, pts, mat, smooth=True):
    """a sheet from an (rows, cols, 3) array of points"""
    nr, nc = pts.shape[:2]
    idx = np.arange(nr * nc).reshape(nr, nc)
    q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new(name)
    me.vertices.add(nr * nc)
    me.vertices.foreach_set('co', pts.astype(np.float32).ravel())
    me.loops.add(q.size)
    me.loops.foreach_set('vertex_index', q.astype(np.int32).ravel())
    me.polygons.add(len(q))
    me.polygons.foreach_set('loop_start', (np.arange(len(q)) * 4).astype(np.int32))
    me.update(calc_edges=True)
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(q))
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    return ob


def box(name, x0, x1, y0, y1, z0, z1, mat):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)]
    return mesh_obj(name, v, f, mat)


def rock_variants(kind, count, subdiv, seed):
    out, cos = [], []
    r = np.random.default_rng(seed)
    for k in range(count):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
        bm.verts.ensure_lookup_table()
        co = np.array([v.co[:] for v in bm.verts])
        off = r.uniform(0, 100, 3)
        if kind == 'crushed':
            co *= r.uniform(0.78, 1.22, 3)
            for _ in range(int(r.integers(8, 13))):
                n = r.normal(size=3)
                n /= np.linalg.norm(n)
                d = r.uniform(0.5, 0.82)
                s = co @ n - d
                msk = s > 0
                co[msk] -= np.outer(s[msk], n) * 0.93
            for i, c in enumerate(co):
                co[i] = c * (1 + 0.05 * noise.noise(Vector(c * 2.2 + off)))
        else:
            co *= r.uniform(0.85, 1.18, 3)
            for i, c in enumerate(co):
                co[i] = c * (1 + 0.16 * noise.noise(Vector(c * 0.85 + off)) + 0.03 * noise.noise(Vector(c * 2.5 + off)))
        for v, c in zip(bm.verts, co):
            v.co = c
        me = bpy.data.meshes.new(f'{kind}{k}')
        bm.to_mesh(me)
        bm.free()
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.materials.append(M['gravel' if kind == 'crushed' else 'river'])
        out.append(me)
        cos.append(co)
    return out, cos


def relax(pos, rad, clamp, iters, gravity=0.0, zs=1.0):
    """push overlapping spheres apart; zs squashes z for flattened stones"""
    p = pos.copy()
    p[:, 2] /= zs
    rmax = rad.max()
    for it in range(iters):
        tree = cKDTree(p)
        pr = tree.query_pairs(2 * rmax, output_type='ndarray')
        if len(pr):
            i, j = pr[:, 0], pr[:, 1]
            dv = p[j] - p[i]
            dist = np.linalg.norm(dv, axis=1) + 1e-9
            ov = rad[i] + rad[j] - dist
            msk = ov > 0
            push = dv[msk] / dist[msk, None] * (ov[msk, None] * 0.5)
            np.add.at(p, i[msk], -push)
            np.add.at(p, j[msk], push)
        if gravity and it < iters - 12:
            p[:, 2] -= gravity / zs
        q = p.copy()
        q[:, 2] *= zs
        q = clamp(q, rad)
        p = q
        p[:, 2] /= zs
    p[:, 2] *= zs
    return p


def scatter(meshes, pos, rad, r, name):
    for i in range(len(pos)):
        ob = bpy.data.objects.new(name, meshes[i % len(meshes)])
        ob.location = pos[i]
        ob.rotation_euler = Euler(r.uniform(0, 2 * math.pi, 3))
        ob.scale = (rad[i],) * 3
        col.objects.link(ob)


crushed, _ = rock_variants('crushed', 18, 4, 11)

# ------------------------------------------------------------- soil cut face
if not LITE:
    STEP = 0.005
    xs = np.arange(-1.30, 0.72 + 1e-6, STEP)
    zs_ = np.arange(-1.90, 0.0 + 1e-6, STEP)
    nx, nz = len(xs), len(zs_)
    verts = np.zeros((nz, nx, 3))
    for iz, z in enumerate(zs_):
        hz = float(hw(max(z, -D)))
        for ix, x in enumerate(xs):
            v = noise.fractal(Vector((x * 5.0, 3.1, z * 5.0)), 1.0, 2.0, 5)
            f = noise.noise(Vector((x * 38.0, 7.7, z * 38.0)))
            f2 = noise.noise(Vector((x * 95.0, 2.2, z * 95.0)))
            cl = noise.voronoi(Vector((x * 16.0, 1.0, z * 16.0)))[0][0]
            full = max(0.002, 0.022 + 0.020 * v + 0.008 * f + 0.004 * f2 + 0.014 * (cl - 0.45))
            away = max(abs(x) - hz, -D - z)                  # distance outside the trench outline
            k = min(1.0, max(0.0, away / 0.05))
            verts[iz, ix] = (x, 0.002 + k * (full - 0.002), z)
    faces = []
    for iz in range(nz - 1):
        zc = zs_[iz] + STEP / 2
        h = float(hw(max(zc, -D))) if zc > -D else -1
        for ix in range(nx - 1):
            xc = xs[ix] + STEP / 2
            if zc > -D and abs(xc) < h:
                continue
            a = iz * nx + ix
            faces.append((a, a + 1, a + nx + 1, a + nx))
    mesh_obj('soil_face', verts.reshape(-1, 3), faces, M['soil'], smooth=True)

    # ground, and the dug trench itself (walls and floor all the way back)
    mesh_obj('ground', [(-60, 0.0, 0), (-WT, 0.0, 0), (-WT, 70, 0), (-60, 70, 0)], [(0, 1, 2, 3)], M['ground'])
    mesh_obj('ground_far', [(-WT, LEN + 1.0, 0), (60, LEN + 1.0, 0), (60, 70, 0), (-WT, 70, 0)], [(0, 1, 2, 3)], M['ground'])
    tp, tn = profile(0.012, 0.0, -0.003)
    ty = np.arange(0.003, LEN + 0.04, 0.04)
    tube = np.zeros((len(ty), len(tp), 3))
    for i, y in enumerate(ty):
        for j, (p, n) in enumerate(zip(tp, tn)):
            d = 0.007 * noise.fractal(Vector((j * 0.05, y * 2.4, 4.4)), 1.0, 2.0, 4) + 0.003 * noise.noise(Vector((j * 0.4, y * 22.0, 0.3)))
            edge = min(1.0, (y - 0.003) / 0.08)             # true to the outline at the cut
            tube[i, j] = (p[0] + n[0] * d * edge, y, p[1] + n[1] * d * edge)
    grid_obj('trench', tube, M['soil'])
    box('trench_end', -WT - 0.02, WT + 0.02, LEN, LEN + 0.05, -D - 0.05, 0.0, M['soil'])

# ------------------------------------------------------------------- fabric
if STAGE >= 2 and not LITE:
    fp, fn = profile(0.004, -0.015, 0.0)
    npf = len(fp)
    fv, ff = [], []
    inner_front = np.zeros((npf, 3))
    thick = np.zeros(npf)
    for i, (p, n) in enumerate(zip(fp, fn)):
        wob = 0.003 * noise.noise(Vector((i * 0.05, 0.0, 1.3)))
        th = FAB - 0.002 + 0.003 * noise.noise(Vector((i * 0.03, 5.0, 0.0)))
        o = p - n * 0.005
        q = p + n * th
        yfr = YF - 0.010 + wob
        fv += [(o[0], yfr, o[1]), (q[0], yfr - 0.002, q[1]), (o[0], 0.02, o[1])]
        inner_front[i] = (q[0], yfr - 0.002, q[1])
        thick[i] = th
    for i in range(npf - 1):
        a, b_ = 3 * i, 3 * (i + 1)
        ff += [(a, b_, b_ + 1, a + 1), (a + 2, b_ + 2, b_, a)]
    mesh_obj('fabric_cap', fv, ff, M['fabric'], smooth=True)
    ly = np.concatenate([[0.0], np.arange(0.04, LEN - 0.02, 0.04)])
    liner = np.zeros((len(ly), npf, 3))
    for r_, y in enumerate(ly):
        if r_ == 0:
            liner[0] = inner_front
            continue
        k = min(1.0, y / 0.30)
        for i, (p, n) in enumerate(zip(fp, fn)):
            fold = abs(noise.noise(Vector((i * 0.006, y * 3.3, 9.0))))          # creases running across
            sag = noise.noise(Vector((i * 0.015, y * 1.1, 2.0)))
            fine = noise.noise(Vector((i * 0.05, y * 21.0, 5.0)))
            d = thick[i] + k * (0.016 * fold + 0.007 * sag + 0.0025 * fine)
            liner[r_, i] = (p[0] + n[0] * d, y, p[1] + n[1] * d)
    grid_obj('fabric_liner', liner, M['fabric'])

# --------------------------------------------------------------------- pipe
pipe_hull_pts = None
if STAGE >= 3:
    NA, RING = 96, 0.005
    ys = np.arange(PIPE_FRONT, 2.0 + 1e-6, RING)
    pv, pf = [], []
    for y in ys:
        for a in range(NA):
            t = 2 * math.pi * a / NA
            pv.append((PIPE_R * math.cos(t), y, PIPE_Z + PIPE_R * math.sin(t)))
    for k in range(len(ys) - 1):
        slot_ring = (k % 7 == 3)
        stag = 8 if (k // 7) % 2 else 0
        for a in range(NA):
            if slot_ring and ((a + stag) % 16) < 8:
                continue
            a2 = (a + 1) % NA
            pf.append((k * NA + a, k * NA + a2, (k + 1) * NA + a2, (k + 1) * NA + a))
    pipe_hull_pts = np.array(pv)
    if not LITE:
        pipe = mesh_obj('pipe', pv, pf, M['pvc'])
        sol = pipe.modifiers.new('sol', 'SOLIDIFY')
        sol.thickness = 0.0048
        sol.offset = -1.0
        dg = bpy.context.evaluated_depsgraph_get()
        pm = bpy.data.meshes.new_from_object(pipe.evaluated_get(dg))
        pipe.modifiers.clear()
        pipe.data = pm
        bm = bmesh.new()
        bm.from_mesh(pm)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle() > math.radians(35):
                e.smooth = False
        for f in bm.faces:
            f.smooth = True
        bm.to_mesh(pm)
        bm.free()
        # the rest of the run: a plain tube
        ang = np.linspace(0, 2 * math.pi, 49)
        far = np.zeros((2, 49, 3))
        for r_, y in enumerate((2.0, LEN - 0.05)):
            far[r_] = np.stack([PIPE_R * np.cos(ang), np.full(49, y), PIPE_Z + PIPE_R * np.sin(ang)], 1)
        grid_obj('pipe_far', far, M['pvc'])

# ------------------------------------------------------------------- gravel
def gravel_clamp(p, r, y0=YF, y1=0.115, z0=-D + FAB, z1=GRAVEL_TOP, pipe=True):
    re = r * 0.80
    p[:, 1] = np.clip(p[:, 1], y0 + re, y1 - re)
    p[:, 2] = np.clip(p[:, 2], z0 + re, z1 - re * 0.6)
    lim = np.maximum(hw(p[:, 2]) - FAB - re, 0.0)
    p[:, 0] = np.clip(p[:, 0], -lim, lim)
    if pipe:
        dx, dz = p[:, 0], p[:, 2] - PIPE_Z
        dist = np.sqrt(dx * dx + dz * dz) + 1e-9
        m = dist < PIPE_R + re
        s = (PIPE_R + re[m]) / dist[m]
        p[m, 0] = dx[m] * s
        p[m, 2] = PIPE_Z + dz[m] * s
    return p


def pack_gravel(r, y0, y1, z0, z1, pipe, fill, iters):
    """stones filling the lined trench between y0..y1 and z0..z1"""
    mc = r.uniform([-WT, z0], [WT, z1], (300000, 2))
    ok = np.abs(mc[:, 0]) < hw(mc[:, 1]) - FAB
    if pipe:
        ok &= np.hypot(mc[:, 0], mc[:, 1] - PIPE_Z) > PIPE_R
    area = ok.mean() * (2 * WT) * (z1 - z0)
    rad = r.uniform(0.014, 0.026, 40000)
    cnt = int(np.searchsorted(np.cumsum(4 / 3 * math.pi * (rad * 0.80) ** 3), area * (y1 - y0) * fill))
    rad = rad[:cnt]
    pts = mc[ok]
    pts = pts[r.integers(0, len(pts), cnt)]
    pos = np.stack([pts[:, 0], r.uniform(y0 + 0.02, y1 - 0.02, cnt), pts[:, 1]], 1)
    pos = relax(pos, rad * 0.80, lambda p, q: gravel_clamp(p, q / 0.80, y0, y1, z0, z1, pipe), iters)
    return pos, rad


if STAGE >= 3 and not LITE:
    r = stream(1)
    g_p, g_r = pack_gravel(r, YF, 0.115, -D + FAB, GRAVEL_TOP, True, 0.66, 220)     # the cut face
    keep = np.ones(len(g_p), bool) if STAGE >= 4 else (g_p[:, 2] < BED_TOP + 0.004)
    scatter(crushed, g_p[keep], g_r[keep], stream(2), 'g')
    print('gravel on the cut face', int(keep.sum()))
    if STAGE == 3:        # the bed under the pipe, along the trench
        b_p, b_r = pack_gravel(stream(3), 0.115, 4.6, -D + FAB, BED_TOP + 0.004, False, 0.62, 90)
        scatter(crushed, b_p, b_r, stream(4), 'gb')
        box('bed_far', -0.165, 0.165, 4.5, LEN - 0.05, -D + FAB, BED_TOP - 0.006, M['gravel_far'])
        print('bed stones', len(b_p))
    if STAGE >= 4:
        box('filler', -0.3155, 0.3155, 0.10, LEN - 0.03, -D + 0.0, GRAVEL_TOP - 0.014, M['gravel_far'])
    if STAGE == 4:        # the top of the fill, along the trench
        t_p, t_r = pack_gravel(stream(5), 0.115, 4.6, GRAVEL_TOP - 0.065, GRAVEL_TOP, False, 0.62, 90)
        scatter(crushed, t_p, t_r, stream(6), 'gt')
        print('top stones', len(t_p))

# small stones caught in the soil face
if not LITE:
    r = stream(7)
    for i in range(200):
        x, z = r.uniform(-1.3, 0.7), r.uniform(-1.85, -0.06)
        s = r.uniform(0.004, 0.009) * (2.0 if r.random() < 0.06 else 1.0)
        rot = r.uniform(0, 2 * math.pi, 3)
        if z > -D - 0.06 and abs(x) < float(hw(max(z, -D))) + 0.06:
            continue
        ob = bpy.data.objects.new(f'p{i}', crushed[i % len(crushed)])
        ob.location = (x, 0.014, z)
        ob.rotation_euler = Euler(rot)
        ob.scale = (s, s, s)
        col.objects.link(ob)

# --------------------------------------------------------------- river rock
ZS = 0.62
rock_polys = []
if STAGE >= 5:
    def river_clamp(p, r):
        p[:, 1] = np.clip(p[:, 1], YF + r * 0.9, LEN - r)
        p[:, 2] = np.maximum(p[:, 2], GRAVEL_TOP + r * ZS)
        lim = hw(np.minimum(p[:, 2], -0.02)) - FAB - r * 0.9
        p[:, 0] = np.clip(p[:, 0], -lim, lim)
        return p

    r = stream(8)
    r_r = r.uniform(0.038, 0.082, 9000)
    box_vol = 2 * (WT - FAB) * (LEN - YF) * 0.135
    cnt_r = int(np.searchsorted(np.cumsum(4 / 3 * math.pi * r_r ** 3 * ZS), box_vol * 0.60))
    r_r = r_r[:cnt_r]
    r_p = np.stack([r.uniform(-WT + 0.08, WT - 0.08, cnt_r), r.uniform(0.05, LEN - 0.1, cnt_r),
                    r.uniform(GRAVEL_TOP + 0.03, 0.02, cnt_r)], 1)
    r_p = relax(r_p, r_r, river_clamp, 260, gravity=0.0012, zs=ZS)
    river, river_co = rock_variants('river', 14, 4, 23)
    r = stream(9)
    for i in range(cnt_r):
        eul = Euler((r.uniform(-0.22, 0.22), r.uniform(-0.22, 0.22), r.uniform(0, 2 * math.pi)))
        sc = np.array([r_r[i] * r.uniform(0.9, 1.12), r_r[i] * r.uniform(0.82, 1.0), r_r[i] * ZS * r.uniform(0.9, 1.1)])
        if LITE:
            w = (np.array(eul.to_matrix()) @ (river_co[i % len(river_co)] * sc).T).T + r_p[i]
            rock_polys.append(w)
            continue
        ob = bpy.data.objects.new(f'r{i}', river[i % len(river)])
        ob.location = r_p[i]
        ob.rotation_euler = eul
        ob.scale = sc
        col.objects.link(ob)
    print('river rocks', cnt_r, 'top z', round(float(r_p[:, 2].max()), 3))

# ------------------------------------------------------------- masks (no render)
if args.masks:
    import cv2
    W_, H_ = RW, RH

    def poly_mask(world_pts):
        m = np.zeros((H_, W_), np.uint8)
        cv2.fillPoly(m, [np.round(proj(world_pts, W_, H_)).astype(np.int32)], 255, lineType=cv2.LINE_AA)
        return m

    def at_cut(p2):
        return np.stack([p2[:, 0], np.full(len(p2), YF - 0.012), p2[:, 1]], 1)

    outer, _ = profile(0.004, 0.0, 0.0)
    f_out, _ = profile(0.004, -0.015, -0.005)
    f_in, _ = profile(0.004, -0.015, FAB)
    trench = poly_mask(at_cut(outer))
    fabric = poly_mask(at_cut(np.concatenate([f_out, f_in[::-1]])))
    ang = np.linspace(0, 2 * math.pi, 49)
    far_ring = np.stack([PIPE_R * np.cos(ang), np.full(49, LEN - 0.05), PIPE_Z + PIPE_R * np.sin(ang)], 1)
    stub = pipe_hull_pts[pipe_hull_pts[:, 1] <= 0.0]
    pipe_m = np.zeros((H_, W_), np.uint8)
    cv2.fillConvexPoly(pipe_m, cv2.convexHull(np.round(proj(np.concatenate([stub, far_ring]), W_, H_)).astype(np.int32)), 255, lineType=cv2.LINE_AA)
    stub_m = np.zeros((H_, W_), np.uint8)
    cv2.fillConvexPoly(stub_m, cv2.convexHull(np.round(proj(stub, W_, H_)).astype(np.int32)), 255, lineType=cv2.LINE_AA)
    inner = f_in[f_in[:, 1] <= GRAVEL_TOP]
    gravel = poly_mask(at_cut(inner))
    gravel[stub_m > 0] = 0
    rock = np.zeros((H_, W_), np.uint8)
    for w in rock_polys:
        cv2.fillConvexPoly(rock, cv2.convexHull(np.round(proj(w, W_, H_)).astype(np.int32)), 255, lineType=cv2.LINE_AA)
    for name, m in (('trench', trench), ('fabric', fabric), ('pipe', pipe_m), ('stub', stub_m), ('gravel', gravel), ('rock', rock)):
        cv2.imwrite(os.path.join(args.out, f'{name}.mask.png'), m)
    print('masks written')
    sys.exit(0)

# -------------------------------------------------------------------- grass
r = stream(10)


def lawn_points():
    out = []
    bands = [(0.0, 1.2, 11000), (1.2, 3.0, 6500), (3.0, 6.0, 3000), (6.0, 10.0, 1400), (10.0, 16.0, 650)]
    for y0, y1, dens in bands:
        xl = CAMX - TANW * (y1 - CAMY) - 0.2
        a = (-WT - xl) * (y1 - y0)
        n = int(a * dens)
        out.append((np.stack([r.uniform(xl, -WT - 0.004, n), r.uniform(y0, y1, n)], 1), y0))
    n = int(22 * 5 * 420)
    out.append((np.stack([r.uniform(-14, 8, n), r.uniform(LEN + 1.0, 19, n)], 1), 14.0))
    return out


LV = np.array([0.0, 0.3, 0.6, 0.85, 1.0])
allv, allc = [], []
for pts, ynear in lawn_points():
    n = len(pts)
    far = 1.0 + max(0.0, ynear - 1.0) * 0.22
    h = np.clip(r.normal(0.088, 0.02, n), 0.04, 0.14)
    w0 = r.uniform(0.0022, 0.0038, n) * far
    th = r.uniform(0, 2 * math.pi, n)
    wd = np.stack([np.cos(th), np.sin(th), np.zeros(n)], 1)
    ld = np.stack([-np.sin(th), np.cos(th), np.zeros(n)], 1)
    lean = r.uniform(0.05, 0.75, n) * h
    base = np.concatenate([pts, np.zeros((n, 1))], 1)
    rv = r.random(n)
    v = np.zeros((n, len(LV), 2, 3))
    c = np.zeros((n, len(LV), 2, 4))
    for li, t in enumerate(LV):
        cen_ = base + ld * (lean * t * t)[:, None]
        cen_[:, 2] = h * t * (1 - 0.12 * t)
        half = w0 * max(1 - t ** 1.6, 0.06)
        v[:, li, 0] = cen_ - wd * half[:, None]
        v[:, li, 1] = cen_ + wd * half[:, None]
        c[:, li, :, 0] = rv[:, None]
        c[:, li, :, 1] = t
        c[:, li, :, 3] = 1
    allv.append(v.reshape(-1, 3))
    allc.append(c.reshape(-1, 4))
gv = np.concatenate(allv)
gc = np.concatenate(allc)
nb = len(gv) // 10
idx = (np.arange(nb) * 10)[:, None, None]
quad = np.array([[0, 1, 3, 2]])[None] + (np.arange(4) * 2)[None, :, None]
loops = (idx + quad).reshape(-1)
gm = bpy.data.meshes.new('grass')
gm.vertices.add(len(gv))
gm.vertices.foreach_set('co', gv.astype(np.float32).ravel())
gm.loops.add(len(loops))
gm.loops.foreach_set('vertex_index', loops.astype(np.int32))
gm.polygons.add(nb * 4)
gm.polygons.foreach_set('loop_start', (np.arange(nb * 4) * 4).astype(np.int32))
gm.update(calc_edges=True)
gm.polygons.foreach_set('use_smooth', [True] * (nb * 4))
at = gm.attributes.new('blade', 'FLOAT_COLOR', 'POINT')
at.data.foreach_set('color', gc.astype(np.float32).ravel())
gm.materials.append(M['grass'])
col.objects.link(bpy.data.objects.new('grass', gm))
print('grass blades', nb)

# -------------------------------------------------------------------- house
r = stream(11)
Y0 = YF - 0.006
TH = 0.36
box('foundation', HX, HX + TH, Y0, LEN, -0.92, 0.30, M['concrete'])
box('footing', HX - 0.10, HX + TH + 0.12, Y0, LEN, -1.30, -0.92, M['concrete'])
box('veneer_back', HX - 0.012, HX + 0.004, Y0 + 0.004, LEN, 0.30, 1.22, M['filler'])
box('wall_core', HX + 0.004, HX + TH, Y0, LEN, 0.30, 1.22, M['concrete'])
cube = bpy.data.meshes.new('stone')
cube.from_pydata([(0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0), (0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)], [],
                 [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)])
cube.materials.append(M['ledge'])
zc = 0.30
while zc < 1.22 - 1e-4:
    rh = min(r.uniform(0.055, 0.105), 1.22 - zc)
    if 1.22 - (zc + rh) < 0.05:
        rh = 1.22 - zc
    yc = Y0
    while yc < LEN:
        ln = r.uniform(0.16, 0.58)
        dep = r.uniform(0.0, 0.024)
        ob = bpy.data.objects.new('stone', cube)
        ob.location = (HX - 0.028 - dep, yc, zc + 0.0015)
        ob.scale = (0.06 + dep, min(ln, LEN - yc) - 0.003, rh - 0.003)
        col.objects.link(ob)
        yc += ln
    zc += rh
box('sill', HX - 0.06, HX + TH, Y0, LEN, 1.22, 1.29, M['sill'])
box('wall', HX - 0.005, HX + TH, Y0, LEN, 1.29, 3.60, M['stucco'])
box('eave', HX - 0.65, HX + TH, Y0 - 0.4, LEN + 0.4, 3.60, 3.80, M['wood'])
box('fascia', HX - 0.67, HX - 0.65, Y0 - 0.4, LEN + 0.4, 3.56, 3.84, M['frame'])
box('roof', HX - 0.70, HX + 6.0, Y0 - 0.45, LEN + 0.45, 3.80, 3.92, M['frame'])
for wy in (1.9, 4.5, 7.1, 9.7):
    a, b_, z0, z1 = wy, wy + 1.75, 1.50, 3.15
    fx = HX - 0.035
    box('glass', fx + 0.02, fx + 0.04, a, b_, z0, z1, M['glass'])
    for (ya, yb, za, zb) in ((a - 0.05, b_ + 0.05, z0 - 0.05, z0), (a - 0.05, b_ + 0.05, z1, z1 + 0.05),
                             (a - 0.05, a, z0, z1), (b_, b_ + 0.05, z0, z1),
                             ((a + b_) / 2 - 0.02, (a + b_) / 2 + 0.02, z0, z1)):
        box('frame', fx, fx + 0.06, ya, yb, za, zb, M['frame'])
    box('sconce', HX - 0.07, HX - 0.005, wy - 0.42, wy - 0.30, 1.95, 2.25, M['frame'])
    box('sconce_l', HX - 0.075, HX - 0.07, wy - 0.40, wy - 0.32, 1.98, 2.20, M['lamp'])
box('porch', -1.6, HX + 0.3, LEN, LEN + 2.5, 0.0, 0.36, M['sill'])
box('step', -1.9, HX, LEN - 0.0, LEN + 2.5, 0.0, 0.18, M['sill'])

# ---------------------------------------------------------------- planting
r = stream(12)


def foliage_obj(name, me, loc, scale, rotz=0.0):
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    ob.scale = scale
    ob.rotation_euler = (0, 0, rotz)
    col.objects.link(ob)
    return ob


def blob_mesh(name, sub, amp, freq, mat='foliage'):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    off = r.uniform(0, 50, 3)
    for v in bm.verts:
        c = np.array(v.co[:])
        v.co = c * (1 + amp * noise.fractal(Vector(c * freq + off), 1.0, 2.0, 5))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.materials.append(M[mat])
    return me


def conifer_mesh(name):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1.0)
    off = r.uniform(0, 50, 3)
    for v in bm.verts:
        x, y, z = v.co
        t = (z + 1) / 2
        ang = math.atan2(y, x)
        ca, sa = math.cos(ang), math.sin(ang)
        rr = 0.5 * (1 - t) ** 0.85 * min(1.0, t / 0.08) ** 0.35
        lo = noise.fractal(Vector((ca * 2.0 + off[0], sa * 2.0 + off[1], t * 6)), 1.0, 2.0, 4)
        hi = noise.fractal(Vector((ca * 10 + off[1], sa * 10 + off[2], t * 46)), 1.0, 2.0, 4)
        rr *= 1 + 0.13 * lo + 0.11 * hi
        v.co = (ca * rr, sa * rr, t)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.materials.append(M['conifer'])
    return me


def hedge(name, x0, x1, y0, y1, z1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = (x0 + (v.co.x + 0.5) * (x1 - x0), y0 + (v.co.y + 0.5) * (y1 - y0), (v.co.z + 0.5) * z1)
    for _ in range(6):
        bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.12], cuts=1, use_grid_fill=True)
    bm.normal_update()
    for v in bm.verts:
        if v.co.z > 0.02:
            v.co += v.normal * (0.05 * noise.fractal(v.co * 2.2, 1.0, 2.0, 5) + 0.02 * noise.noise(v.co * 9))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.materials.append(M['foliage'])
    col.objects.link(bpy.data.objects.new(name, me))


def at_frac(fr, y):
    """world x for a fraction of the half frame width at depth y"""
    return CAMX + fr * TANW * (y - CAMY)


blobs = [blob_mesh(f'blob{i}', 3, 0.30, 1.9) for i in range(6)]
fblobs = [blob_mesh(f'fblob{i}', 2, 0.22, 2.4, 'flower') for i in range(4)]
conifers = [conifer_mesh(f'conifer{i}') for i in range(4)]
hedge('hedge_back', -24, 14, 18.6, 19.8, 2.9)
for i in range(30):       # tall evergreen screen behind the hedge
    x = -27 + i * 1.45 + r.uniform(-0.25, 0.25)
    hgt = r.uniform(5.2, 7.6)
    wd = r.uniform(1.9, 2.5)
    foliage_obj('screen', conifers[i % 4], (x, 21.5 + r.uniform(-0.6, 0.6), 0), (wd, wd, hgt), r.uniform(0, 6.28))
for i in range(12):       # arborvitae row on the left
    y = 3.2 + i * 1.3 + r.uniform(-0.15, 0.15)
    hgt = r.uniform(2.7, 3.5)
    wd = r.uniform(1.0, 1.25)
    foliage_obj('arb', conifers[i % 4], (at_frac(-0.62, y) - r.uniform(0, 0.15), y, 0), (wd, wd, hgt), r.uniform(0, 6.28))
for i in range(9):        # hydrangea-style shrubs in front of them
    y = 3.6 + i * 1.45 + r.uniform(-0.3, 0.3)
    rr = r.uniform(0.34, 0.46)
    sx = at_frac(-0.44, y) + r.uniform(-0.1, 0.1)
    foliage_obj('shrub', blobs[i % 6], (sx, y, rr * 0.72), (rr, rr, rr * 0.85), r.uniform(0, 6.28))
    for k in range(46):
        d = r.normal(size=3)
        d[2] = abs(d[2]) * 0.8 + 0.15
        d /= np.linalg.norm(d)
        fr_ = r.uniform(0.045, 0.07)
        foliage_obj('flower', fblobs[k % 4], (sx + d[0] * rr, y + d[1] * rr, rr * 0.72 + d[2] * rr * 0.85),
                    (fr_, fr_, fr_ * 0.7), r.uniform(0, 6.28))

# -------------------------------------------------------------------- light
world = bpy.data.worlds.new('world')
scene.world = world
world.use_nodes = True
wn = world.node_tree
wn.nodes.clear()
sky = wn.nodes.new('ShaderNodeTexSky')
sky.sky_type = 'MULTIPLE_SCATTERING'
sky.sun_disc = False
sky.sun_elevation = math.radians(34)
sky.sun_rotation = math.radians(200)
bg = wn.nodes.new('ShaderNodeBackground')
bg.inputs['Strength'].default_value = 0.20
wn.links.new(sky.outputs[0], bg.inputs['Color'])
# thin cloud, for the camera only
tc = wn.nodes.new('ShaderNodeTexCoord')
mp = wn.nodes.new('ShaderNodeMapping')
mp.inputs['Scale'].default_value = (1.0, 1.0, 4.0)
wn.links.new(tc.outputs['Generated'], mp.inputs['Vector'])
cn = wn.nodes.new('ShaderNodeTexNoise')
cn.inputs['Scale'].default_value = 2.4
cn.inputs['Detail'].default_value = 8.0
cn.inputs['Roughness'].default_value = 0.62
cn.inputs['Distortion'].default_value = 0.5
wn.links.new(mp.outputs[0], cn.inputs['Vector'])
cr = ramp(wn, cn.outputs['Fac'], [(0.50, (0, 0, 0)), (0.74, (0.62, 0.62, 0.62))])
bw = wn.nodes.new('ShaderNodeRGBToBW')
wn.links.new(sky.outputs[0], bw.inputs[0])
gain = wn.nodes.new('ShaderNodeMath')
gain.operation = 'MULTIPLY'
gain.inputs[1].default_value = 2.1
wn.links.new(bw.outputs[0], gain.inputs[0])
grey = wn.nodes.new('ShaderNodeCombineColor')
for i in range(3):
    wn.links.new(gain.outputs[0], grey.inputs[i])
cloud = mix(wn, cr.outputs['Color'], sky.outputs[0], grey.outputs[0])
bg2 = wn.nodes.new('ShaderNodeBackground')
bg2.inputs['Strength'].default_value = 0.20
wn.links.new(cloud, bg2.inputs['Color'])
lp = wn.nodes.new('ShaderNodeLightPath')
ms = wn.nodes.new('ShaderNodeMixShader')
wn.links.new(lp.outputs['Is Camera Ray'], ms.inputs[0])
wn.links.new(bg.outputs[0], ms.inputs[1])
wn.links.new(bg2.outputs[0], ms.inputs[2])
wo = wn.nodes.new('ShaderNodeOutputWorld')
wn.links.new(ms.outputs[0], wo.inputs['Surface'])

sd = bpy.data.lights.new('sun', 'SUN')
sd.energy = 3.7
sd.angle = math.radians(2.0)
sd.color = (1.0, 0.87, 0.70)
so = bpy.data.objects.new('sun', sd)
L = Vector((0.70, 0.42, -0.50)).normalized()
so.rotation_euler = L.to_track_quat('-Z', 'Y').to_euler()
col.objects.link(so)

# ------------------------------------------------------------------- camera
cd = bpy.data.cameras.new('cam')
cd.lens = LENS
cd.sensor_width = SENSOR
cd.shift_y = SHIFT_Y
cd.dof.use_dof = True
cd.dof.focus_distance = -CAMY + 0.02
cd.dof.aperture_fstop = 2.5
cam = bpy.data.objects.new('cam', cd)
cam.location = (CAMX, CAMY, CAMZ)
cam.rotation_euler = (math.radians(90), 0, 0)
col.objects.link(cam)
scene.camera = cam

# ------------------------------------------------------------------- render
rd = scene.render
rd.engine = 'CYCLES'
rd.resolution_x, rd.resolution_y = RW, RH
rd.resolution_percentage = int(round(args.scale * 100))
rd.image_settings.file_format = 'PNG'
rd.image_settings.color_mode = 'RGB'
rd.filepath = os.path.join(args.out, f's{STAGE}.part.png')
rd.threads_mode = 'AUTO'
cy = scene.cycles
cy.device = 'CPU'
cy.samples = args.samples
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.03
cy.use_denoising = True
cy.denoiser = 'OPENIMAGEDENOISE'
cy.max_bounces = 5
cy.diffuse_bounces = 3
cy.glossy_bounces = 3
cy.transmission_bounces = 3
cy.transparent_max_bounces = 4
cy.caustics_reflective = False
cy.caustics_refractive = False
cy.sample_clamp_indirect = 8.0
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = args.exposure
if args.border:                      # pixels of the full still: x0 x1 y0 y1 (y down)
    x0, x1, y0, y1 = args.border
    rd.use_border = True
    rd.use_crop_to_border = False
    rd.border_min_x, rd.border_max_x = x0 / RW, x1 / RW
    rd.border_min_y, rd.border_max_y = 1 - y1 / RH, 1 - y0 / RH
bpy.ops.render.render(write_still=True)
os.replace(rd.filepath, os.path.join(args.out, f's{STAGE}.png'))
print('done stage', STAGE)
