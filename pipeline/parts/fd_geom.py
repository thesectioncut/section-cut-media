"""French drain: shared dimensions, camera and the world -> pixel projection (metres, z up, trench along +y)."""
import numpy as np

WT, WB, D, RC = 0.35, 0.20, 0.90, 0.12     # trench half-widths (top, bottom), depth, bottom corner radius
FAB = 0.012                                 # fabric thickness
BED = 0.05                                  # gravel bed under the pipe
GRAVEL_TOP = -0.135
PIPE_R = 0.055                              # 4 in pipe
PIPE_Z = -D + FAB + BED + PIPE_R
BED_TOP = -D + FAB + BED
PIPE_FRONT = -0.17
LEN = 13.0
YF = -0.006                                 # the cut plane
HX = WT                                     # face of the foundation wall

CAMX, CAMY, CAMZ = -0.22, -1.40, 0.36
LENS, SENSOR, SHIFT_Y = 16.09, 36.0, -0.157
TANH = SENSOR / 2 / LENS
TANW = TANH * 9 / 16
RW, RH = 1296, 2304                         # still size at scale 1


def hw(z):
    """trench half width at height z"""
    z = np.asarray(z, dtype=float)
    line = WB + (WT - WB) * (z + D) / D
    u = np.clip((-D + RC - z) / RC, 0.0, 1.0)
    return line - RC * (1 - np.sqrt(1 - u * u))


def profile(step=0.004, z_top=0.0, inset=0.0):
    """(x, z) points down the left side, across the bottom and up the right side; inset > 0 moves them inward"""
    zz = np.arange(z_top, -D, -step)
    left = np.stack([-hw(zz), zz], 1)
    bx = np.arange(-float(hw(-D)), float(hw(-D)) + 1e-6, step)
    bot = np.stack([bx, np.full_like(bx, -D)], 1)
    right = np.stack([hw(zz[::-1]), zz[::-1]], 1)
    p = np.concatenate([left, bot, right])
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
    n = np.stack([-t[:, 1], t[:, 0]], 1)
    flip = np.sum(n * (np.array([0.0, -0.45]) - p), axis=1) < 0
    n[flip] *= -1
    return p + n * inset, n


def proj(pts, w=RW, h=RH):
    """world points (N, 3) -> pixels (N, 2) of a still w x h"""
    pts = np.atleast_2d(np.asarray(pts, dtype=float))
    dep = pts[:, 1] - CAMY
    u = (pts[:, 0] - CAMX) / dep / TANW
    v = ((pts[:, 2] - CAMZ) / dep - SHIFT_Y * 2 * TANH) / TANH
    return np.stack([(u + 1) / 2 * w, (1 - v) / 2 * h], 1)
