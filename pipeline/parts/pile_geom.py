"""Piles under a tower: shared dimensions, camera and the world -> pixel projection (metres, z up, the cut face is y = 0).

The camera looks straight at the cut face with a shifted lens, like fd_geom.py: a point on the face maps to a pixel
by plain arithmetic, so the video script places its masks, labels and arrows without a mask render.
"""
import numpy as np

R_P = 0.61                                  # a pile: 4 ft across
PX = [-7.2, -3.6, 0.0, 3.6, 7.2]            # the front row, 3.6 m (three diameters) apart
ROWS = [0.0, 3.6, 7.2, 10.8, 14.4]          # five rows; the front one lies in the cut
MID = 2                                     # the pile that is built in the video
CAP_X = 8.4                                 # the pile cap: 16.8 m square
CAP_Y0, CAP_Y1 = -1.2, 15.6                 # it runs 1.2 m out in front of the cut, over the front row
CAP_T = 2.4                                 # and is 2.4 m (8 ft) thick, its top at ground level
Z_FILL = -1.5                               # made ground down to here
Z_ROCK = -12.5                              # rock from here down: about 40 ft of soft clay above it
Z_TIP = -14.7                               # the piles go 2.2 m into the rock
Z_PT = -CAP_T + 0.10                        # top of a pile: 4 in up into the cap
Z_ST = Z_PT + 1.30                          # top of the bars that stand out of a pile
ROCK_Y = -0.15                              # the rock stands a little out of the cut, as a ledge

CAMX, CAMY, CAMZ = 0.0, -60.0, 2.5
Z_TOP, Z_BOT = 15.34, -27.27                # what the frame shows at the cut: the ground is 36% of the way down, the pile tips 70.5%
SENSOR = 36.0
TANH = (Z_TOP - Z_BOT) / 2 / (-CAMY)
LENS = SENSOR / 2 / TANH
TANW = TANH * 9 / 16
SHIFT_Y = ((Z_TOP + Z_BOT) / 2 - CAMZ) / (-CAMY) / (2 * TANH)
RW, RH = 1440, 2560                         # still size at scale 1

# the close picture: a window of the same view, 4.4 m wide, on the head of the middle pile
CL_X0, CL_X1 = -2.2, 2.2
CL_Z1 = 1.66
CL_Z0 = CL_Z1 - (CL_X1 - CL_X0) * 16 / 9
CL_W, CL_H = 1080, 1920


def proj(pts, w=RW, h=RH):
    """world points (N, 3) -> pixels (N, 2) of a full still w x h"""
    pts = np.atleast_2d(np.asarray(pts, dtype=float))
    dep = pts[:, 1] - CAMY
    u = (pts[:, 0] - CAMX) / dep / TANW
    v = ((pts[:, 2] - CAMZ) / dep - SHIFT_Y * 2 * TANH) / TANH
    return np.stack([(u + 1) / 2 * w, (1 - v) / 2 * h], 1)


def close_frame():
    """the full-frame size at which the close window is CL_W x CL_H, and the window's corner in it (x0, y0)"""
    k = CL_W / (CL_X1 - CL_X0)              # pixels per metre on the cut face
    wf = k * 2 * (-CAMY) * TANW
    hf = wf * 16 / 9
    p = proj([(CL_X0, 0.0, CL_Z1)], wf, hf)[0]
    return wf, hf, float(p[0]), float(p[1])


def proj_close(pts):
    """world points -> pixels of the close still"""
    wf, hf, x0, y0 = close_frame()
    return proj(pts, wf, hf) - (x0, y0)
