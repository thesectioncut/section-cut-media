"""Build the piles reel: stage stills + narration -> 1080x1920 video.

Usage:
  python3 -I compose_piles.py <spec.json> <renders_dir> <vo_dir> <out_dir> [frames=t1,t2,...]

  renders_dir   A, B, D5, E, F (.png: the whole view) and cl_B, cl_C, cl_D (.png: the window on the head of the
                middle pile) from scene_piles.py. B and E may be region renders (black outside the region): they are
                laid over A and D5.

A build told in stages, like compose_frenchdrain.py, with the cards, tints, labels and arrows of compose_frost.py.
The tower on its piles is the first frame. Then: a dissolve back to the bare ground, the soft clay lit red and the
rock blue; a hole drilled down through the clay into the rock (the new still wipes in from the top down); close on
the head of the hole as the cage goes in (top down) and the concrete comes up (bottom up); wide again for every pile
and the cap over them; the tower going up (bottom up), its load lit red down the piles and the rock blue where it
holds them; then the payoff card. Red is what pushes, blue is what holds.

The camera of the stills looks straight at the cut (pile_geom.py), so every mask, label and arrow is placed from the
model's own dimensions, with no mask render. New here: `reveal` (one still wiped in over another, down or up) and
`wmask` (a mask drawn from world rectangles).
"""
import sys, os, json, math, subprocess
import numpy as np, cv2, cairocffi as cairo, soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from pile_geom import *

SPEC, REN, VO, OUT = sys.argv[1:5]
FRAMES = None
for a in sys.argv[5:]:
    if a.startswith("frames="): FRAMES = [float(x) for x in a[7:].split(",")]
os.makedirs(OUT, exist_ok=True)
spec = json.load(open(SPEC))
LOGO = spec.get("logo") or os.path.join(HERE, "..", "assets", "logo.png")

W, H, FPS = 1080, 1920, 30
NAVY = (0x14 / 255, 0x1B / 255, 0x34 / 255)
ORANGE = (0xF7 / 255, 0x94 / 255, 0x1D / 255)
HINT = (0xFF / 255, 0xC5 / 255, 0x6B / 255)
RED = (0.90, 0.16, 0.13)
BLUE = (0.14, 0.45, 0.93)
RED_BGR = (34, 40, 232)
BLUE_BGR = (240, 118, 30)
CARD_X, CARD_Y, CARD_W = 60, 250, 960
SAFE_BOTTOM = 1470
HANDLE = "@the_section_cut"                    # the same handle on all three pages
PAGES = "Instagram \u00b7 TikTok \u00b7 YouTube"       # every video names them: on the pill and on the closing card

# ------------------------------------------------------------------ timeline and voice mix
seg = json.load(open(os.path.join(VO, "segments.json")))
dur = {k: v["dur"] for k, v in seg.items()}
sr = seg["hook"]["sr"]
ORDER = ["hook", "s1", "s2", "s3", "s4", "s5", "out1", "out2"]
GAP = {"hook": 0.28, "s1": 0.26, "s2": 0.26, "s3": 0.26, "s4": 0.26, "s5": 0.30, "out1": 0.26, "out2": 0.60}
GAP.update(spec.get("gaps", {}))
A = {}
t = spec.get("lead", 0.12)
for k in ORDER:
    A[k] = t; t += dur[k] + GAP[k]
LEN = round(t, 2)
NF = int(round(LEN * FPS))
AT = spec.get("at", {})                                   # where in a line a thing happens, as a fraction of the line
T1 = A["s1"] - 0.10                                       # the bare ground: soft clay, and rock under it
T_ROCK = A["s1"] + AT.get("rock", 0.50) * dur["s1"]      # "... the rock under it"
T2 = A["s2"] - 0.10                                       # the hole is drilled
T3 = A["s3"] - 0.10                                       # close: the cage goes in ...
T_CONC = A["s3"] + AT.get("concrete", 0.42) * dur["s3"]  # "... then concrete"
T_PILE = A["s3"] + AT.get("pile", 0.72) * dur["s3"]      # "... that is a pile"
T4 = A["s4"] - 0.10                                       # wide: every pile
T_CAP = A["s4"] + AT.get("cap", 0.45) * dur["s4"]        # "... a thick concrete cap"
T5 = A["s5"] - 0.10                                       # the tower goes up
T_DOWN = A["s5"] + AT.get("down", 0.36) * dur["s5"]      # "... down the piles"
T_HOLD = A["s5"] + AT.get("hold", 0.80) * dur["s5"]      # "... into the rock"
T_OUT = A["out1"] - 0.15
T_CTA = A["out2"] - 0.05

n = int(LEN * sr) + 1
mix = np.zeros(n, dtype=np.float32)
for k, st in A.items():
    x, _ = sf.read(os.path.join(VO, f"{k}.wav"), dtype="float32")
    i = int(st * sr); mix[i:i + len(x)] += x[: max(0, n - i)]
sf.write(os.path.join(OUT, "mix.wav"), mix, sr)
json.dump({"len": LEN, "audio": {k: round(v, 3) for k, v in A.items()},
           "pictures": {"s1": round(T1, 3), "rock": round(T_ROCK, 3), "s2": round(T2, 3), "s3": round(T3, 3), "concrete": round(T_CONC, 3), "pile": round(T_PILE, 3),
                        "s4": round(T4, 3), "cap": round(T_CAP, 3), "s5": round(T5, 3), "down": round(T_DOWN, 3), "hold": round(T_HOLD, 3), "outro": round(T_OUT, 3), "cta": round(T_CTA, 3)}},
          open(os.path.join(OUT, "timeline.json"), "w"), indent=1)
print("length", LEN, "frames", NF, flush=True)

# ------------------------------------------------------------------ stills
xs = np.arange(256) / 255.0
curve = xs ** 0.92
curve = curve + 0.42 * (curve * curve * (3 - 2 * curve) - curve)   # a mild S for contrast
curve = np.clip(curve * 1.02, 0, 1)
LUT = (curve * 255 + 0.5).astype(np.uint8)
UNDER = {"B": "A", "E": "D5"}                             # a still of which only a region was rendered is laid over the still it differs from
REGION = spec.get("regions", {})                          # that region, in pixels of a still at scale 1: x0, x1, y0, y1 (the BORDER given to scene_piles.py)

_raw, _st = {}, {}
def raw(name):
    if name not in _raw:
        im = cv2.imread(os.path.join(REN, f"{name}.png"), cv2.IMREAD_COLOR)
        if im is None: raise SystemExit(f"missing still {name}")
        if name.startswith("cl_") and im.shape[:2] != (CL_H, CL_W): im = cv2.resize(im, (CL_W, CL_H), interpolation=cv2.INTER_AREA)
        if name in REGION:
            base = raw(UNDER[name]); k = base.shape[1] / RW
            x0, x1, y0, y1 = [int(round(v * k)) for v in REGION[name]]
            m = np.zeros(base.shape[:2], np.float32); m[y0 + 8:y1 - 8, x0 + 8:x1 - 8] = 1.0
            m = cv2.GaussianBlur(m, (0, 0), 3.0)[..., None]
            im = (im.astype(np.float32) * m + base.astype(np.float32) * (1 - m) + 0.5).astype(np.uint8)
        _raw[name] = im
    return _raw[name]

def still(name):
    if name not in _st: _st[name] = cv2.LUT(raw(name), LUT)
    return _st[name]

HS, WS = still("F").shape[:2]
S0 = W / WS                                                # the whole still across the screen

def px(x, z, y=0.0):
    """a point of the model in pixels of a wide still"""
    return proj([(x, y, z)], WS, HS)[0]
def pxc(x, z, y=0.0):
    """... and of a close still"""
    return proj_close([(x, y, z)])[0]

def wmask(rects, close=False, minus=()):
    """a mask from rectangles on the cut face: (x0, x1, z0, z1) or (x0, x1, z0, z1, y). minus: rectangles taken out again"""
    m = np.zeros((CL_H, CL_W) if close else (HS, WS), np.uint8)
    f = pxc if close else px
    for val, rs in ((255, rects), (0, minus)):
        for r_ in rs:
            y = r_[4] if len(r_) > 4 else 0.0
            a, b = f(r_[0], r_[3], y), f(r_[1], r_[2], y)
            cv2.rectangle(m, (int(round(a[0])), int(round(a[1]))), (int(round(b[0])), int(round(b[1]))), val, -1, lineType=cv2.LINE_AA)
    return m

XL, XR = -14.0, 14.0
PILES = [(x - R_P, x + R_P, Z_TIP, -CAP_T) for x in PX]
SOCKETS = [(x - R_P, x + R_P, Z_TIP, Z_ROCK) for x in PX]
PIT = [(-CAP_X, CAP_X, -CAP_T, 0.5)]
M_CLAY_BARE = wmask([(XL, XR, Z_ROCK, Z_FILL)], minus=PIT)                      # the clay, before anything is in it
M_CLAY = wmask([(XL, XR, Z_ROCK, Z_FILL)], minus=PIT + PILES)                   # and around the piles
M_ROCK_BARE = wmask([(XL, XR, Z_BOT - 2, Z_ROCK, ROCK_Y)])
M_ROCK = wmask([(XL, XR, Z_BOT - 2, Z_ROCK, ROCK_Y)], minus=SOCKETS)
M_PILES = wmask(PILES)
M_SOCKETS = wmask(SOCKETS)
M_HOLE = wmask([PILES[MID]])
M_CAP = wmask([(-CAP_X, CAP_X, -CAP_T, 0.0, CAP_Y0)])
M_CL_PILE = wmask([(PX[MID] - R_P, PX[MID] + R_P, CL_Z0 - 1, Z_PT)], close=True)
def rect_poly(x0, x1, z0, z1, y=0.0, f=None):
    f = f or px
    return [np.array([f(x0, z1, y), f(x1, z1, y), f(x1, z0, y), f(x0, z0, y)], dtype=np.float64)]

def camw(zoom, x, z, sx=W / 2, sy=960):
    """(s, tx, ty) for a wide still: zoom 1 shows it whole; the model's point (x, z) is put at screen (sx, sy)"""
    p = px(x, z); s = max(S0 * zoom, W / WS, H / HS)
    return (s, float(np.clip(sx - s * p[0], W - s * WS, 0)), float(np.clip(sy - s * p[1], H - s * HS, 0)))
def camc(zoom, x, z, sx=W / 2, sy=960):
    p = pxc(x, z); s = max(zoom, 1.0)
    return (s, float(np.clip(sx - s * p[0], W - s * CL_W, 0)), float(np.clip(sy - s * p[1], H - s * CL_H, 0)))


def mixcam(a, b, u): return tuple(a[i] + (b[i] - a[i]) * u for i in range(3))
def on(c_, p): return (p[0] * c_[0] + c_[1], p[1] * c_[0] + c_[2])

def warp(im, c_, flags=None):
    s, tx, ty = c_
    M = np.float32([[s, 0, tx], [0, s, ty]])
    if flags is None: flags = cv2.INTER_CUBIC if s > 1.02 else cv2.INTER_AREA if s < 0.7 else cv2.INTER_LINEAR
    return cv2.warpAffine(im, M, (W, H), flags=flags, borderMode=cv2.BORDER_REPLICATE)

XS = np.tile(np.arange(W, dtype=np.float32), (H, 1))
YS = np.tile(np.arange(H, dtype=np.float32).reshape(-1, 1), (1, W))

GAIN = {RED_BGR: ((0.30, 0.30, 1.55), (0, 0, 38)), BLUE_BGR: ((1.55, 0.72, 0.28), (38, 6, 0))}

def tint(img, m_still, c_, bgr, a, front=None, glow=0.35, front_y=None):
    """light the masked area in a colour, keeping the picture's detail. front: screen x up to which it has spread (None = all of it);
    front_y: the same downward, the screen y it has reached."""
    if a <= 0.003: return img
    m = warp(m_still, c_, cv2.INTER_LINEAR)
    m = cv2.GaussianBlur(m, (0, 0), 3.0)
    if front is not None:
        ramp = np.clip((front - XS) / 90.0, 0, 1)
        m = (m * ramp).astype(np.uint8)
    if front_y is not None:
        ramp = np.clip((front_y - YS) / 90.0, 0, 1)
        m = (m * ramp).astype(np.uint8)
    al = cv2.convertScaleAbs(m, alpha=min(1.0, a))
    inv = 255 - al
    gn, off = GAIN[bgr]
    lit = cv2.merge([cv2.convertScaleAbs(ch, alpha=gn[i], beta=off[i]) for i, ch in enumerate(cv2.split(img))])
    out = cv2.multiply(img, cv2.merge([inv, inv, inv]), scale=1 / 255.0)
    out = cv2.add(out, cv2.multiply(lit, cv2.merge([al, al, al]), scale=1 / 255.0))
    if glow:
        col = np.empty_like(img); col[:] = bgr
        q = cv2.resize(m, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
        q = cv2.GaussianBlur(q, (0, 0), 7.0)
        q = cv2.resize(q, (W, H), interpolation=cv2.INTER_LINEAR)
        q = cv2.convertScaleAbs(q, alpha=glow * a)
        out = cv2.add(out, cv2.multiply(col, cv2.merge([q, q, q]), scale=1 / 255.0))
    return out

# ------------------------------------------------------------------ drawing helpers (cairo)
def ease(x): x = min(1.0, max(0.0, x)); return x * x * (3 - 2 * x)
def back(x):
    x = min(1.0, max(0.0, x)); c = 1.70158
    return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2

def rrect(c, x, y, w, h, r):
    r = min(r, w / 2, h / 2)
    c.new_sub_path()
    c.arc(x + w - r, y + r, r, -math.pi / 2, 0); c.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    c.arc(x + r, y + h - r, r, math.pi / 2, math.pi); c.arc(x + r, y + r, r, math.pi, 1.5 * math.pi)
    c.close_path()

def font(c, size, weight="bold"):
    fam = {"bold": "Poppins", "semi": "Poppins SemiBold", "medium": "Poppins Medium"}[weight]
    c.select_font_face(fam, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD if weight == "bold" else cairo.FONT_WEIGHT_NORMAL)
    c.set_font_size(size)

def tw(c, s): return c.text_extents(s)[4]

def wrap(c, text, width):
    lines, cur = [], ""
    for wd in text.split():
        trial = (cur + " " + wd).strip()
        if tw(c, trial) <= width or not cur: cur = trial
        else: lines.append(cur); cur = wd
    if cur: lines.append(cur)
    return lines

def shadow(c, x, y, w, h, r, a=0.20):
    for i, k in enumerate((14, 9, 5)):
        c.set_source_rgba(0.03, 0.05, 0.12, a * (0.25 + 0.2 * i)); rrect(c, x - k / 2, y + 8 - k / 2, w + k, h + k, r + k / 2); c.fill()

def badge(c, x, y, r, label, a=1.0):
    c.set_source_rgba(1, 1, 1, a); c.arc(x, y, r + 4, 0, 2 * math.pi); c.fill()
    c.set_source_rgba(*ORANGE, a); c.arc(x, y, r, 0, 2 * math.pi); c.fill()
    font(c, r * 1.12, "bold"); ex = c.text_extents(label)
    c.set_source_rgba(1, 1, 1, a); c.move_to(x - ex[2] / 2 - ex[0], y - ex[3] / 2 - ex[1]); c.show_text(label)

_logo = None
def logo_surface():
    global _logo
    if _logo is None:
        im = cv2.imread(LOGO, cv2.IMREAD_UNCHANGED)
        if im.shape[2] == 3: im = cv2.cvtColor(im, cv2.COLOR_BGR2BGRA)
        im = cv2.resize(im, (104, 104), interpolation=cv2.INTER_AREA)
        im[:, :, :3] = (im[:, :, :3].astype(np.uint16) * im[:, :, 3:4] // 255).astype(np.uint8)
        buf = bytearray(im.tobytes())
        _logo = (cairo.ImageSurface.create_for_data(buf, cairo.FORMAT_ARGB32, 104, 104, 104 * 4), buf)
    return _logo[0]

def card_frame(c, h, a=1.0, dy=0.0):
    c.save(); c.translate(0, dy)
    if a > 0.6: shadow(c, CARD_X, CARD_Y, CARD_W, h, 44, 0.22 * a)
    c.set_source_rgba(*NAVY, a); rrect(c, CARD_X, CARD_Y, CARD_W, h, 44); c.fill()

def draw_card(c, k, tau):
    """the navy card for step k: number, title, one or two lines, an optional checked fact"""
    st = spec["steps"][k]
    font(c, 40, "medium"); lines = wrap(c, st["line"], CARD_W - 96)
    h = 56 + 76 + 22 + 54 * len(lines) + (58 if st.get("fact") else 0) + 34
    a = ease(tau / 0.16); dy = (1 - ease(tau / 0.2)) * 14
    card_frame(c, h, 1.0)
    bx, by = CARD_X + 48 + 38, CARD_Y + 56 + 36
    badge(c, bx, by + dy, 38, str(k + 1), a)
    size = 62; font(c, size, "bold")
    while tw(c, st["title"]) > CARD_W - 48 - 76 - 26 - 44 and size > 40:
        size -= 2; font(c, size, "bold")
    c.set_source_rgba(1, 1, 1, a); c.move_to(bx + 38 + 26, by + size * 0.36 + dy); c.show_text(st["title"])
    y = CARD_Y + 56 + 76 + 22 + 40
    font(c, 40, "medium"); c.set_source_rgba(1, 1, 1, a)
    for ln in lines:
        c.move_to(CARD_X + 48, y + dy); c.show_text(ln); y += 54
    if st.get("fact"):
        font(c, 34, "medium"); c.set_source_rgba(*HINT, a); c.move_to(CARD_X + 48, y + 6 + dy); c.show_text(st["fact"])
    c.restore()

def draw_payoff(c, tau):
    a = ease(tau / 0.25)
    card_frame(c, 290, a, (1 - a) * 16)
    size = 92; font(c, size, "bold"); l1 = spec["payoff"][0]
    while tw(c, l1) > CARD_W - 90 and size > 56: size -= 2; font(c, size, "bold")
    c.set_source_rgba(*HINT, a); c.move_to(W / 2 - tw(c, l1) / 2, CARD_Y + 128); c.show_text(l1)
    a2 = a * ease((tau - 0.55) / 0.3)
    size = 50; font(c, size, "semi"); l2 = spec["payoff"][1]
    while tw(c, l2) > CARD_W - 90 and size > 36: size -= 2; font(c, size, "semi")
    c.set_source_rgba(1, 1, 1, a2); c.move_to(W / 2 - tw(c, l2) / 2, CARD_Y + 220); c.show_text(l2)
    c.restore()

def draw_cta(c, tau):
    """closing card: save or send, follow, and the three pages (Instagram, TikTok, YouTube)"""
    a = ease(tau / 0.25); sc = 0.9 + 0.1 * back(tau / 0.3)
    l1, l2, l3 = spec["cta"], "Follow " + HANDLE, "on " + PAGES
    font(c, 46, "bold"); w1 = tw(c, l1); font(c, 40, "medium"); w2 = tw(c, l2); font(c, 32, "medium"); w3 = tw(c, l3)
    w = 28 + 104 + 28 + max(w1, w2, w3) + 52; h = 200; x = W / 2 - w / 2; y = SAFE_BOTTOM - 6 - h
    c.save(); c.translate(W / 2, y + h / 2); c.scale(sc, sc); c.translate(-W / 2, -(y + h / 2))
    shadow(c, x, y, w, h, 80, 0.25 * a)
    c.set_source_rgba(*NAVY, a); rrect(c, x, y, w, h, 80); c.fill()
    c.save(); rrect(c, x + 28, y + 48, 104, 104, 22); c.clip(); c.set_source_surface(logo_surface(), x + 28, y + 48); c.paint_with_alpha(a); c.restore()
    font(c, 46, "bold"); c.set_source_rgba(*ORANGE, a); c.move_to(x + 160, y + 68); c.show_text(l1)
    font(c, 40, "medium"); c.set_source_rgba(1, 1, 1, a); c.move_to(x + 160, y + 120); c.show_text(l2)
    font(c, 32, "medium"); c.set_source_rgba(*HINT, a); c.move_to(x + 160, y + 166); c.show_text(l3)
    c.restore()

def draw_handle(c, a=0.9):
    """logo, handle and the three pages, bottom left, on every frame before the closing card"""
    font(c, 30, "medium"); w1 = tw(c, HANDLE); font(c, 25, "medium"); w2 = tw(c, PAGES)
    w = 14 + 64 + 16 + max(w1, w2) + 30; h = 92; x = 48; y = SAFE_BOTTOM - h
    c.set_source_rgba(*NAVY, 0.82 * a); rrect(c, x, y, w, h, 32); c.fill()
    c.save(); c.translate(x + 14, y + 14); c.scale(64 / 104, 64 / 104); rrect(c, 0, 0, 104, 104, 22); c.clip()
    c.set_source_surface(logo_surface(), 0, 0); c.paint_with_alpha(a); c.restore()
    font(c, 30, "medium"); c.set_source_rgba(1, 1, 1, a); c.move_to(x + 14 + 64 + 16, y + 41); c.show_text(HANDLE)
    font(c, 25, "medium"); c.set_source_rgba(*HINT, a); c.move_to(x + 14 + 64 + 16, y + 75); c.show_text(PAGES)

def outline(c, g, pl, c_, a_line, fill=0.12, thin=False, glow=1.0):
    """white outline and soft fill on a masked part; g is the quarter-size glow context"""
    if a_line <= 0: return
    s, tx, ty = c_
    for ctx, k in ((c, 1.0), (g, 0.25)):
        ctx.new_path()
        for poly in pl:
            q = (poly * s + (tx, ty)) * k
            ctx.move_to(*q[0])
            for p_ in q[1:]: ctx.line_to(*p_)
            ctx.close_path()
        if ctx is c:
            c.set_source_rgba(1, 1, 1, fill * a_line); c.fill_preserve()
            c.set_line_join(cairo.LINE_JOIN_ROUND); c.set_line_width(2.5 if thin else 4.5); c.set_source_rgba(1, 1, 1, a_line); c.stroke()
        else:
            g.set_line_width(1.2 if thin else 2.4); g.set_source_rgba(1, 1, 1, (0.55 if thin else 1.0) * a_line * glow); g.stroke()

def pill_size(c, text, size=46):
    font(c, size, "bold"); return tw(c, text) + 76, size * 1.83

def label(c, text, ax, ay, lx, ly, tau, color=ORANGE, size=46, dot=True):
    """a pill label at (lx, ly) with a leader line to (ax, ay); tau = seconds since it started"""
    w, h = pill_size(c, text, size)
    grow = ease(tau / 0.22)
    if grow > 0 and dot:
        dx, dy = ax - lx, ay - ly
        if abs(dx) * h > abs(dy) * w: ex, ey = lx + math.copysign(w / 2, dx), ly + dy * (w / 2) / max(abs(dx), 1e-6)
        else: ex, ey = lx + dx * (h / 2) / max(abs(dy), 1e-6), ly + math.copysign(h / 2, dy)
        mx, my = ax + (ex - ax) * grow, ay + (ey - ay) * grow
        c.set_line_cap(cairo.LINE_CAP_ROUND)
        c.set_source_rgba(1, 1, 1, 0.95); c.set_line_width(10); c.move_to(ax, ay); c.line_to(mx, my); c.stroke()
        c.set_source_rgba(*NAVY, 1); c.set_line_width(5); c.move_to(ax, ay); c.line_to(mx, my); c.stroke()
        c.set_source_rgba(1, 1, 1, 1); c.arc(ax, ay, 15, 0, 2 * math.pi); c.fill()
        c.set_source_rgba(*color, 1); c.arc(ax, ay, 10, 0, 2 * math.pi); c.fill()
    pop = (tau - 0.14) / 0.24
    if pop > 0:
        sc = back(pop); a = ease(pop * 2)
        c.save(); c.translate(lx, ly); c.scale(sc, sc)
        shadow(c, -w / 2, -h / 2, w, h, h / 2, 0.22 * a)
        c.set_source_rgba(1, 1, 1, a); rrect(c, -w / 2 - 5, -h / 2 - 5, w + 10, h + 10, h / 2 + 5); c.fill()
        c.set_source_rgba(*color, a); rrect(c, -w / 2, -h / 2, w, h, h / 2); c.fill()
        font(c, size, "bold"); ex = c.text_extents(text)
        c.set_source_rgba(1, 1, 1, a); c.move_to(-ex[2] / 2 - ex[0], -ex[3] / 2 - ex[1]); c.show_text(text)
        c.restore()

def arrow(c, x0, y0, x1, y1, color, a=1.0, wd=26, head=58):
    """a fat arrow from (x0, y0) to (x1, y1), white edge"""
    if a <= 0: return
    L = math.hypot(x1 - x0, y1 - y0)
    if L < 4: return
    ux, uy = (x1 - x0) / L, (y1 - y0) / L; px, py = -uy, ux
    hl = min(head, L * 0.7); hw = wd * 1.15
    P = [(x0 + px * wd / 2, y0 + py * wd / 2), (x1 - ux * hl + px * wd / 2, y1 - uy * hl + py * wd / 2), (x1 - ux * hl + px * hw, y1 - uy * hl + py * hw),
         (x1, y1), (x1 - ux * hl - px * hw, y1 - uy * hl - py * hw), (x1 - ux * hl - px * wd / 2, y1 - uy * hl - py * wd / 2), (x0 - px * wd / 2, y0 - py * wd / 2)]
    c.new_path(); c.move_to(*P[0])
    for p_ in P[1:]: c.line_to(*p_)
    c.close_path()
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.set_source_rgba(0.03, 0.05, 0.12, 0.25 * a); c.set_line_width(16); c.stroke_preserve()
    c.set_source_rgba(1, 1, 1, a); c.set_line_width(9); c.stroke_preserve()
    c.set_source_rgba(*color, a); c.fill()


# ------------------------------------------------------------------ the pictures
def draw_hook(c):
    """the opening card; a line that is too wide for the card is set smaller"""
    card_frame(c, 330, 1.0)
    lines = spec["hook_lines"]
    y = CARD_Y + 108
    for i, ln in enumerate(lines):
        size = 74 if i == len(lines) - 1 else 60
        font(c, size, "bold")
        while tw(c, ln) > CARD_W - 80 and size > 44: size -= 2; font(c, size, "bold")
        c.set_source_rgba(1, 1, 1, 1); c.move_to(W / 2 - tw(c, ln) / 2, y); c.show_text(ln); y += 84
    font(c, 40, "medium"); hint = spec["hook_hint"]
    c.set_source_rgba(*HINT, 1); c.move_to(W / 2 - tw(c, hint) / 2, y - 6); c.show_text(hint)
    c.restore()

def dashed(c, p0, p1, a=1.0, wd=7, dash=(26, 18)):
    if a <= 0: return
    c.save(); c.set_line_cap(cairo.LINE_CAP_BUTT)
    c.set_dash(dash); c.set_source_rgba(0.03, 0.05, 0.12, 0.55 * a); c.set_line_width(wd + 6); c.move_to(*p0); c.line_to(*p1); c.stroke()
    c.set_dash(dash); c.set_source_rgba(1, 1, 1, a); c.set_line_width(wd); c.move_to(*p0); c.line_to(*p1); c.stroke()
    c.restore()

def dim(c, p0, p1, text, color, tau, side=1, size=42, off=None):
    """a dimension: a line from p0 down to p1 with a tick at each end and its size in a pill beside it"""
    a = ease(tau / 0.25)
    if a <= 0: return
    x = p0[0]; y0, y1 = p0[1], p0[1] + (p1[1] - p0[1]) * a
    for wd, col_, al in ((13, (1, 1, 1), 0.95), (7, color, 1.0)):
        c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_source_rgba(*col_, al * a); c.set_line_width(wd)
        c.move_to(x, y0); c.line_to(x, y1); c.stroke()
        for yy in (y0, y1):
            c.move_to(x - 22, yy); c.line_to(x + 22, yy); c.stroke()
    if text:
        w, h = pill_size(c, text, size)
        off = off if off is not None else (w / 2 + 44)
        label(c, text, 0, 0, x + side * off, (p0[1] + p1[1]) / 2, tau - 0.15, color=color, size=size, dot=False)

def reveal(old, new, front, up=False, soft=70.0):
    """new wiped in over old: from the top down as far as screen y = front, or (up) from the bottom up to it"""
    ramp = np.clip(((YS - front) if up else (front - YS)) / soft, 0.0, 1.0)[..., None]
    return (old.astype(np.float32) * (1 - ramp) + new.astype(np.float32) * ramp + 0.5).astype(np.uint8)

VIEW = spec.get("view", {})
def V(name, key, default): return VIEW.get(name, {}).get(key, default)
def wide(name, u=0.0, zoom=1.0, x=0.0, z=-6.0, sy=960, push=0.02):
    return camw(V(name, "zoom", zoom) + V(name, "push", push) * u, V(name, "x", x), V(name, "z", z), W / 2, V(name, "sy", sy))
def scr(c_, x, z, y=0.0): return on(c_, px(x, z, y))
def scrc(c_, x, z, y=0.0): return on(c_, pxc(x, z, y))
def pulse(tau, lo=0.84): return lo + (1 - lo) * math.sin(tau * 5.0)

def pic_hook(t, c, g, ui):
    """the tower on its piles, the clay lit red"""
    c_ = wide("hook", t / T1, push=0.03)
    img = warp(still("F"), c_)
    img = tint(img, M_CLAY, c_, RED_BGR, 0.30 * ease((t - 0.25) / 0.4) * pulse(t), glow=0.15)
    if ui: draw_hook(c)
    return img

def pic_s1(tau, T, c, g, ui):
    """back to the bare ground: soft clay, and rock under it"""
    c_ = wide("s1", tau / T)
    k = ease(tau / 0.7)
    img = warp(still("A"), c_)
    if k < 1: img = cv2.addWeighted(warp(still("F"), c_), 1 - k, img, k, 0)
    tr = tau - (T_ROCK - T1)
    img = tint(img, M_CLAY_BARE, c_, RED_BGR, 0.36 * ease((tau - 0.15) / 0.3) * pulse(tau), glow=0.2)
    img = tint(img, M_ROCK_BARE, c_, BLUE_BGR, 0.50 * ease(tr / 0.3) * pulse(tau), glow=0.3)
    if ui:
        x0 = V("s1", "dim_x", -9.6)
        dim(c, scr(c_, x0, 0.0), scr(c_, x0, Z_ROCK), spec.get("dim_text", "40 FT"), RED, tau - 0.45, side=1, size=40)
        lx, lz = V("s1", "clay_label", [2.0, -6.6])
        label(c, "SOFT CLAY", 0, 0, scr(c_, lx, lz)[0], scr(c_, lx, lz)[1], tau - 0.30, color=RED, size=46, dot=False)
        rx, rz = V("s1", "rock_label", [3.2, -13.75])
        label(c, "ROCK", 0, 0, scr(c_, rx, rz)[0], scr(c_, rx, rz)[1], tr - 0.05, color=BLUE, size=46, dot=False)
        draw_card(c, 0, tau)
    return img

def pic_s2(tau, T, c, g, ui):
    """a hole is drilled down through the clay and into the rock: the still with the hole wipes in from the top"""
    u = ease(tau / T)
    c_ = mixcam(wide("s1", 1.0), wide("s2", 1.0, zoom=1.10, z=-8.2, sy=1030), ease(tau / 0.8))
    d = ease((tau - 0.35) / V("s2", "drill", 0.62 * T))
    y0, y1 = scr(c_, 0, -CAP_T)[1] - 60, scr(c_, 0, Z_TIP)[1] + 90
    img = reveal(warp(still("A"), c_), warp(still("B"), c_), y0 + (y1 - y0) * d)
    if ui:
        a = ease((tau - 0.35) / 0.2)
        outline(c, g, rect_poly(*PILES[MID]), c_, 0.75 * ease((d - 0.97) / 0.03), fill=0.05, glow=0.8)
        if d < 1.0:                                                        # an arrow goes down with the drill
            ax, ay = scr(c_, 0.0, -CAP_T + (Z_TIP + CAP_T) * d)
            arrow(c, ax, ay - 170, ax, ay - 8, ORANGE, a, 30, 62)
        lx, lz = V("s2", "label", [4.6, -7.2])
        label(c, "DRILLED HOLE", *scr(c_, R_P, lz), *scr(c_, lx, lz), tau - 0.35 - 0.5 * V("s2", "drill", 0.62 * T), color=ORANGE, size=44)
        dashed(c, scr(c_, XL, Z_ROCK), scr(c_, XR, Z_ROCK), 0.85 * ease(tau / 0.3), wd=5)
        rx, rz = V("s2", "rock_label", [-6.4, -13.75])
        label(c, "ROCK", 0, 0, *scr(c_, rx, rz), tau - 0.1, color=BLUE, size=40, dot=False)
        draw_card(c, 1, tau)
    return img

def pic_s3(tau, T, c, g, ui):
    """close on the head of the hole: the cage goes in from the top, then the concrete comes up"""
    c_ = camc(V("s3", "zoom", 1.0) + 0.03 * tau / T, 0.0, V("s3", "z", -2.6), W / 2, V("s3", "sy", 960))
    tc = tau - (T_CONC - T3); tp = tau - (T_PILE - T3)
    d1 = ease((tau - 0.20) / V("s3", "cage", 1.0))
    img = reveal(warp(still("cl_B"), c_), warp(still("cl_C"), c_), -80 + (H + 160) * d1)
    if tc > 0:
        d2 = ease(tc / V("s3", "pour", 0.9))
        img = reveal(img, warp(still("cl_D"), c_), H + 80 - (H + 160) * d2, up=True)
        if tp > 0: img = tint(img, M_CL_PILE, c_, BLUE_BGR, 0.22 * ease(tp / 0.3) * pulse(tau), glow=0.25)
    if ui:
        lx, lz = V("s3", "cage_label", [1.45, -1.55])
        if tc <= 0.25: label(c, "STEEL CAGE", *scrc(c_, R_P * 0.72, lz), *scrc(c_, lx, lz), tau - 0.45, color=ORANGE, size=44)
        px_, pz = V("s3", "pile_label", [1.35, -3.3])
        if tc > 0.25: label(c, "CONCRETE" if tp <= 0 else "PILE", *scrc(c_, R_P * 0.8, pz), *scrc(c_, px_, pz), (tc - 0.3) if tp <= 0 else 1.0, color=ORANGE if tp <= 0 else BLUE, size=44)
        draw_card(c, 2, tau)
    return img

def pic_s4(tau, T, c, g, ui):
    """wide: every pile, then the cap cast over them"""
    c_ = wide("s4", tau / T)
    tcap = tau - (T_CAP - T4)
    img = warp(still("D5"), c_)
    if tcap > 0:
        k = ease(tcap / 0.5)
        img = cv2.addWeighted(img, 1 - k, warp(still("E"), c_), k, 0)
    else:
        img = tint(img, M_PILES, c_, BLUE_BGR, 0.30 * ease((tau - 0.15) / 0.3) * pulse(tau), glow=0.3)
    if ui:
        if tcap > 0:
            fl = max(0.0, 1 - abs(tcap - 0.45) / 0.45)
            outline(c, g, rect_poly(-CAP_X, CAP_X, -CAP_T, 0.0, CAP_Y0), c_, ease(tcap / 0.25) * (0.55 + 0.45 * fl), fill=0.10 + 0.25 * fl)
            lx, lz = V("s4", "cap_label", [0.0, -1.2])
            label(c, "PILE CAP", 0, 0, *scr(c_, lx, lz, CAP_Y0), tcap - 0.25, color=ORANGE, size=46, dot=False)
        else:
            lx, lz = V("s4", "piles_label", [5.4, -7.4])
            label(c, f"{len(PX) * len(ROWS)} PILES", 0, 0, *scr(c_, lx, lz), tau - 0.3, color=BLUE, size=44, dot=False)
        draw_card(c, 3, tau)
    return img

def load_path(img, c_, td, th, tau, k=1.0):
    """red down the piles as far as it has got, blue where the rock holds them"""
    if td > 0:
        y0, y1 = scr(c_, 0, -CAP_T)[1] - 40, scr(c_, 0, Z_TIP)[1] + 100
        img = tint(img, M_PILES, c_, RED_BGR, 0.55 * k * pulse(tau), glow=0.45, front_y=y0 + (y1 - y0) * ease(td / V("s5", "run", 1.1)))
    if th > 0: img = tint(img, M_ROCK, c_, BLUE_BGR, 0.55 * k * ease(th / 0.3) * pulse(tau), glow=0.35)
    return img

def pic_s5(tau, T, c, g, ui):
    """the tower goes up, and its weight goes into the cap, down the piles, past the clay, into the rock"""
    c_ = wide("s5", tau / T)
    up = ease(tau / V("s5", "rise", 0.9))
    y_cap = scr(c_, 0, 0.0)[1]
    img = reveal(warp(still("E"), c_), warp(still("F"), c_), y_cap + 60 - (y_cap + 200) * up, up=True)
    td, th = tau - (T_DOWN - T5), tau - (T_HOLD - T5)
    img = load_path(img, c_, td, th, tau)
    if ui:
        a = ease((tau - 0.55) / 0.25); osc = 0.5 + 0.5 * math.sin(tau * 7.0)
        for x in V("s5", "arrows", [-5.4, -1.8, 1.8, 5.4]):               # the weight comes down into the cap: short arrows, between the card and the cap
            ax, ay = scr(c_, x, 0.0, CAP_Y0); by = scr(c_, x, -CAP_T * 0.62, CAP_Y0)[1]
            arrow(c, ax, ay - 78 - 10 * osc, ax, by - 10 * osc, RED, a, 30, 58)
        if th > 0:                                                         # and the rock pushes back on every pile: an arrow up the part that is in the rock
            for x in PX:
                ax, ay = scr(c_, x, Z_TIP); by = scr(c_, x, Z_ROCK)[1]
                arrow(c, ax, ay - 4 - 5 * osc, ax, by + 6 - 5 * osc, BLUE, ease(th / 0.25), 20, 40)
            rx, rz = V("s5", "rock_label", [9.3, -13.6])
            label(c, "ROCK", 0, 0, *scr(c_, rx, rz), th - 0.15, color=BLUE, size=38, dot=False)
        draw_card(c, 4, tau)
    return img

def pic_out(tau, T, c, g, ui):
    c_ = wide("out", 1.0 - ease(min(1.0, tau / T)))
    img = load_path(warp(still("F"), c_), c_, 9.0, 9.0, tau, 0.75)
    if ui: draw_payoff(c, tau)
    return img

BEATS = [(0.0, None), (T1, pic_s1), (T2, pic_s2), (T3, pic_s3), (T4, pic_s4), (T5, pic_s5), (T_OUT, pic_out)]
ENDS = [b[0] for b in BEATS[1:]] + [LEN]


# ------------------------------------------------------------------ one frame
_ui_raw = bytearray(W * H * 4)
ui_buf = np.frombuffer(_ui_raw, np.uint8).reshape(H, W, 4)
ui_surf = cairo.ImageSurface.create_for_data(_ui_raw, cairo.FORMAT_ARGB32, W, H, W * 4)
gw, gh = W // 4, H // 4
_g_raw = bytearray(gw * gh * 4)
g_buf = np.frombuffer(_g_raw, np.uint8).reshape(gh, gw, 4)
g_surf = cairo.ImageSurface.create_for_data(_g_raw, cairo.FORMAT_ARGB32, gw, gh, gw * 4)

def picture(i, t, c, g, ui):
    if i == 0: return pic_hook(t, c, g, ui)
    return BEATS[i][1](t - BEATS[i][0], ENDS[i] - BEATS[i][0], c, g, ui)

def frame(t):
    ui_buf[:] = 0; g_buf[:] = 0
    c = cairo.Context(ui_surf); g = cairo.Context(g_surf)
    i = max(k for k, b in enumerate(BEATS) if t >= b[0])
    img = picture(i, t, c, g, True)
    tau = t - BEATS[i][0]
    if i > 0 and tau < 0.2:                                # quick dissolve from the picture before
        old = picture(i - 1, BEATS[i][0], None, None, False)
        img = cv2.addWeighted(old, 1 - tau / 0.2, img, tau / 0.2, 0)
    if t >= T_CTA: draw_cta(c, t - T_CTA)
    else: draw_handle(c)
    ui_surf.flush(); g_surf.flush()
    if g_buf[:, :, 3].any():                               # white glow around outlines, blurred at quarter size
        gl = cv2.GaussianBlur(g_buf[:, :, 3], (0, 0), 2.6)
        gl = cv2.resize(gl, (W, H), interpolation=cv2.INTER_LINEAR)
        gl = cv2.convertScaleAbs(gl, alpha=1.15)
        img = cv2.add(img, cv2.merge([gl, gl, gl]))
    inv = 255 - ui_buf[:, :, 3]
    img = cv2.multiply(img, cv2.merge([inv, inv, inv]), scale=1 / 255.0)
    return cv2.add(img, ui_buf[:, :, :3])

if FRAMES:
    for tt in FRAMES:
        cv2.imwrite(os.path.join(OUT, f"frame_{tt:05.2f}.jpg"), frame(tt), [cv2.IMWRITE_JPEG_QUALITY, 90])
    print("frames written")
else:
    tmp = os.path.join(OUT, "reel.video.part.mp4")
    ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                           "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", tmp], stdin=subprocess.PIPE)
    for i in range(NF):
        ff.stdin.write(frame(i / FPS).tobytes())
    ff.stdin.close()
    if ff.wait() != 0: raise SystemExit("ffmpeg failed")
    os.replace(tmp, os.path.join(OUT, "reel.video.mp4"))
    print("video written")
