"""Build the slab reel: photoreal stills + masks + narration -> 1080x1920 video.

Usage:
  python3 -I compose_slab.py <spec.json> <renders_dir> <vo_dir> <out_dir> [frames=t1,t2,...]

A "why" explainer in the photoreal look, A against B, built on compose_columns.py: the same cards, labels, logo and
narrator. One way or two, where does a slab send its load: two floor panels under the same load, one on two beams
and one on four, each with a window sawn in it so the bars show. The beams light up blue, red arrows lie on the slab
in its own perspective (a plane fitted to the four corners of each panel, from points.json) and show which way the
load goes, then a push-in to the window with the bars lit blue. Red is what pushes, blue is what holds.
Stills may be rendered at different scales: cameras are set in the pixels of points.json (a still 1440 wide).
"""
import sys, os, json, math, subprocess
import numpy as np, cv2, cairocffi as cairo, soundfile as sf

SPEC, REN, VO, OUT = sys.argv[1:5]
FRAMES = None
for a in sys.argv[5:]:
    if a.startswith("frames="): FRAMES = [float(x) for x in a[7:].split(",")]
os.makedirs(OUT, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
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
ORDER = ["hook", "s1", "s2a", "s2b", "s3", "s4", "s5", "out1", "out2"]
GAP = {"hook": 0.28, "s1": 0.24, "s2a": 0.12, "s2b": 0.26, "s3": 0.24, "s4": 0.26, "s5": 0.30, "out1": 0.26, "out2": 0.60}
GAP.update(spec.get("gaps", {}))
A = {}
t = spec.get("lead", 0.12)
for k in ORDER:
    A[k] = t; t += dur[k] + GAP[k]
LEN = round(t, 2)
NF = int(round(LEN * FPS))
# where each picture starts
T1 = A["s1"] - 0.10                      # A: two beams, one way
T2 = A["s2a"] - 0.10                     # A: the main bars, beam to beam
T2B = A["s2b"] - 0.08                    # A: the thin bars across
T3 = A["s3"] - 0.10                      # B: four beams, two ways
T4 = A["s4"] - 0.10                      # B: main bars both ways
T5 = A["s5"] - 0.10                      # B: half each way
T_OUT = A["out1"] - 0.15
T_CTA = A["out2"] - 0.05

n = int(LEN * sr) + 1
mix = np.zeros(n, dtype=np.float32)
for k, st in A.items():
    x, _ = sf.read(os.path.join(VO, f"{k}.wav"), dtype="float32")
    i = int(st * sr); mix[i:i + len(x)] += x[: max(0, n - i)]
sf.write(os.path.join(OUT, "mix.wav"), mix, sr)
json.dump({"len": LEN, "audio": {k: round(v, 3) for k, v in A.items()},
           "pictures": {"s1": round(T1, 3), "s2": round(T2, 3), "s2_thin": round(T2B, 3), "s3": round(T3, 3), "s4": round(T4, 3),
                        "s5": round(T5, 3), "outro": round(T_OUT, 3), "cta": round(T_CTA, 3)}},
          open(os.path.join(OUT, "timeline.json"), "w"), indent=1)
print("length", LEN, "frames", NF, flush=True)

# ------------------------------------------------------------------ stills, masks, points
xs = np.arange(256) / 255.0
curve = xs ** 0.92
curve = curve + 0.42 * (curve * curve * (3 - 2 * curve) - curve)   # a mild S for contrast
curve = np.clip(curve * 1.02, 0, 1)
LUT = (curve * 255 + 0.5).astype(np.uint8)

_st = {}
def still(name):
    if name not in _st:
        im = cv2.imread(os.path.join(REN, f"{name}.png"), cv2.IMREAD_COLOR)
        if im is None: raise SystemExit(f"missing still {name}")
        _st[name] = cv2.LUT(im, LUT)
    return _st[name]

shots = json.load(open(os.path.join(REN, "shots.json")))
points = json.load(open(os.path.join(REN, "points.json")))
_mk = {}
def mask(shot, part):
    """the part's mask as a uint8 image the size of the still"""
    if (shot, part) not in _mk:
        m = cv2.imread(os.path.join(REN, f"{shot}.mask.png"), cv2.IMREAD_COLOR)
        ch = shots[shot].index(part)
        b = (m[:, :, 2 - ch] > 127).astype(np.uint8) * 255
        hs, ws = still(shot if os.path.exists(os.path.join(REN, f"{shot}.png")) else spec["same_camera"][shot]).shape[:2]
        if b.shape[:2] != (hs, ws): b = cv2.resize(b, (ws, hs), interpolation=cv2.INTER_LINEAR)
        _mk[(shot, part)] = b
    return _mk[(shot, part)]

_pl = {}
def polys(shot, part, min_area=150):
    if (shot, part) not in _pl:
        b = cv2.morphologyEx(mask(shot, part), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        cs, _ = cv2.findContours(b, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        _pl[(shot, part)] = [cv2.approxPolyDP(c, 1.2, True).reshape(-1, 2).astype(np.float64) for c in cs if cv2.contourArea(c) > min_area]
    return _pl[(shot, part)]

def pt(shot, name, img_shot=None):
    """a named 3D point in pixels of the still"""
    ws = still(img_shot or shot).shape[1]
    p = points[shot][name]
    return p[0] * ws / 1440.0, p[1] * ws / 1440.0

def cam(shot, s, cx, cy, sx=W / 2, sy=1040):
    """(s, tx, ty): scale s (1 = still pixels), the still's point (cx, cy) put at screen (sx, sy)"""
    hs, ws = still(shot).shape[:2]
    s = max(s, W / ws, H / hs)
    return (s, float(np.clip(sx - s * cx, W - s * ws, 0)), float(np.clip(sy - s * cy, H - s * hs, 0)))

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

def tint(img, m_still, c_, bgr, a, front=None, glow=0.35):
    """light the masked area in a colour, keeping the picture's detail. front: screen x up to which it has spread (None = all of it)."""
    if a <= 0.003: return img
    m = warp(m_still, c_, cv2.INTER_LINEAR)
    m = cv2.GaussianBlur(m, (0, 0), 3.0)
    if front is not None:
        ramp = np.clip((front - XS) / 90.0, 0, 1)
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

def draw_hook(c):
    card_frame(c, 330, 1.0)
    lines = spec["hook_lines"]
    y = CARD_Y + 108
    for i, ln in enumerate(lines):
        font(c, 74 if i == len(lines) - 1 else 60, "bold")
        c.set_source_rgba(1, 1, 1, 1); c.move_to(W / 2 - tw(c, ln) / 2, y); c.show_text(ln); y += 84
    font(c, 40, "medium"); hint = spec["hook_hint"]
    c.set_source_rgba(*HINT, 1); c.move_to(W / 2 - tw(c, hint) / 2, y - 6); c.show_text(hint)
    c.restore()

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
REFW = 1440.0                                    # points.json is in pixels of a still 1440 wide, whatever scale the still was rendered at

def rcam(shot, z, px, py, sx=W / 2, sy=1040):
    """a camera on a still: zoom z (1 = the still's width fills the screen), the reference point (px, py) put at screen (sx, sy).
    Returns (still-space cam for warp and masks, reference-space cam for points)."""
    hs, ws = still(shot).shape[:2]
    k = ws / REFW
    s = max(z, 1.0) * W / ws
    tx = float(np.clip(sx - s * px * k, W - s * ws, 0)); ty = float(np.clip(sy - s * py * k, H - s * hs, 0))
    return (s, tx, ty), (s * k, tx, ty)

def P_(shot, name): return tuple(points[shot][name])
def mix2(a, b, u): return tuple(a[i] + (b[i] - a[i]) * u for i in range(len(a)))

_hm = {}
def slab_h(shot, tag):
    """the top of a panel as a plane: (u, v) in 0..1, u from its left edge to its right, v from its front edge to its back -> reference pixels"""
    if (shot, tag) not in _hm:
        src = np.float32([[0, 0], [1, 0], [0, 1], [1, 1]])
        dst = np.float32([P_(shot, f"{tag}_fl"), P_(shot, f"{tag}_fr"), P_(shot, f"{tag}_bl"), P_(shot, f"{tag}_br")])
        _hm[(shot, tag)] = cv2.getPerspectiveTransform(src, dst)
    return _hm[(shot, tag)]

def uv(shot, tag, u, v, cr):
    q = slab_h(shot, tag) @ np.array([u, v, 1.0])
    return on(cr, (q[0] / q[2], q[1] / q[2]))

def flat_arrow(c, shot, tag, cr, u0, v0, u1, v1, color, a=1.0, wd=0.075, head=0.13):
    """a fat arrow lying on the slab, from (u0, v0) to (u1, v1) in panel units, drawn in the slab's own perspective"""
    if a <= 0: return
    L = math.hypot(u1 - u0, v1 - v0)
    if L < 0.02: return
    ux, uy = (u1 - u0) / L, (v1 - v0) / L; px, py = -uy, ux
    hl = min(head, L * 0.6); hw = wd * 1.15
    pts_ = [(u0 + px * wd / 2, v0 + py * wd / 2), (u1 - ux * hl + px * wd / 2, v1 - uy * hl + py * wd / 2), (u1 - ux * hl + px * hw, v1 - uy * hl + py * hw),
            (u1, v1), (u1 - ux * hl - px * hw, v1 - uy * hl - py * hw), (u1 - ux * hl - px * wd / 2, v1 - uy * hl - py * wd / 2), (u0 - px * wd / 2, v0 - py * wd / 2)]
    Q = [uv(shot, tag, p_[0], p_[1], cr) for p_ in pts_]
    c.new_path(); c.move_to(*Q[0])
    for q in Q[1:]: c.line_to(*q)
    c.close_path()
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.set_source_rgba(0.03, 0.05, 0.12, 0.25 * a); c.set_line_width(14); c.stroke_preserve()
    c.set_source_rgba(1, 1, 1, a); c.set_line_width(8); c.stroke_preserve()
    c.set_source_rgba(*color, a); c.fill()

# where the arrows go, in panel units. The pallet sits at u 0.38..0.62, v 0.38..0.68; the window at u 0.25..0.75, v 0.11..0.35
SIDE_A = [(0.5, 0.345, 0.075), (0.5, 0.655, 0.925), (0.84, 0.43, 0.075), (0.84, 0.57, 0.925)]        # (v, u from, u to): toward the left and right beams
SIDE_B = [(0.5, 0.345, 0.075), (0.5, 0.655, 0.925)]
FRONT_BACK = [(0.16, 0.34, 0.07), (0.84, 0.34, 0.07), (0.30, 0.72, 0.93), (0.70, 0.72, 0.93)]        # (u, v from, v to): toward the front and back beams

def arrows_side(c, shot, tag, cr, tau, a, rows=SIDE_A, color=RED):
    osc = 0.5 + 0.5 * math.sin(tau * 6.0)
    for i, (v, ua, ub) in enumerate(rows):
        g_ = ease((tau - 0.10 * (i // 2)) / 0.30) if tau >= 0 else 0.0
        d = 0.018 * osc * (1 if ub > ua else -1)
        flat_arrow(c, shot, tag, cr, ua + d, v, ua + (ub - ua) * g_ + d * (1 - 0.6), v, color, a * min(1.0, g_ * 3))

def arrows_fb(c, shot, tag, cr, tau, a, color=RED):
    osc = 0.5 + 0.5 * math.sin(tau * 6.0 + 1.3)
    for i, (u, va, vb) in enumerate(FRONT_BACK):
        g_ = ease((tau - 0.10 * (i // 2)) / 0.30) if tau >= 0 else 0.0
        d = 0.018 * osc * (1 if vb > va else -1)
        flat_arrow(c, shot, tag, cr, u, va + d, u, va + (vb - va) * g_ + d * (1 - 0.6), color, a * min(1.0, g_ * 3))

def centre(shot, tags=("a", "b")):
    ps = [P_(shot, f"{t_}_c") for t_ in tags]
    return sum(p[0] for p in ps) / len(ps), sum(p[1] for p in ps) / len(ps)

ZH = spec.get("hook_zoom", 1.0)
HERO_AT = spec.get("hero_anchor", [700, 1500])   # the point of the hero picture (screen px at zoom 1) that a zoom holds in place: low and to the right keeps the near panel clear of the pill

def cam_hero(z):
    return rcam("hero", z, HERO_AT[0] * REFW / W, HERO_AT[1] * REFW / W, HERO_AT[0], HERO_AT[1])

TAGS = spec.get("tags", {"a": [920, 965], "b": [250, 665]})        # where the tag of each panel sits on the hero picture (screen px), and what it points at
TAG_AT = spec.get("tag_at", {"a": "a_rf", "b": "b_b"})

def hero_tags(c, cr, names, t0, step=0.18):
    for k, (name, tag) in enumerate(names):
        ax, ay = on(cr, P_("hero", TAG_AT[tag]))
        label(c, name, ax, ay, TAGS[tag][0], TAGS[tag][1], t0 - step * k, size=44)

def pic_hook(t, c, g, ui):
    cs, cr = cam_hero(ZH + 0.03 * t / T1)
    img = warp(still("hero"), cs)
    if ui:
        hero_tags(c, cr, (("2 BEAMS", "a"), ("4 BEAMS", "b")), t - 0.35)
        draw_hook(c)
    return img

def cam_panel(shot, tag, z):
    """the whole panel: a zoom holds the centre of its top where it is in the still"""
    m = P_(shot, f"{tag}_c")
    return rcam(shot, z, m[0], m[1], m[0] * W / REFW, m[1] * W / REFW)

def cam_window(shot, tag, z, sy=1100):
    m = P_(shot, f"{tag}_w")
    return rcam(shot, z, m[0], m[1], W / 2, sy)

ZP = spec.get("panel_zoom", 1.0)                 # the whole panel
ZW = spec.get("window_zoom", 2.3)                # how far the panel still pushes in on its window before the close still takes over

def pic_s1(tau, T, c, g, ui):
    """A: on two beams the load goes one way"""
    cs, cr = cam_panel("a", "a", ZP + 0.03 * tau / T)
    img = warp(still("a"), cs)
    pulse = 0.85 + 0.15 * math.sin(tau * 5.0)
    img = tint(img, mask("a", "sup_a"), cs, BLUE_BGR, 0.80 * ease((tau - 0.15) / 0.3) * pulse, glow=0.6)
    if ui:
        arrows_side(c, "a", "a", cr, tau - 0.55, 1.0)
        for k, nm in enumerate(("a_lf", "a_rf")):
            x, y = on(cr, P_("a", nm))
            dx, dy = spec.get("beam_labels", [[-96, 96], [70, -150]])[k]
            label(c, "BEAM", x, y, min(max(x + dx, 110), W - 110), y + dy, tau - 0.25 - 0.12 * k, color=BLUE, size=40)
        m = on(cr, P_("a", "a_b"))
        label(c, "ONE WAY", 0, 0, W / 2, max(m[1] - spec.get("way_dy", 125), 690), tau - 0.50 * T, color=RED, size=48, dot=False)
        draw_card(c, 0, tau)
    return img

def window_pic(tau, T, tag, wshot):
    """the panel still pushing in on its window, then a dissolve to the long-lens still of that window (taken from the same place)"""
    u = ease(tau / 0.5)
    cs0, cr0 = cam_panel(tag, tag, ZP + 0.03); cs1, cr1 = cam_window(tag, tag, ZW)
    img = warp(still(tag), mix2(cs0, cs1, u))
    w_ = P_(wshot, f"{tag}_w")
    cs, cr = rcam(wshot, 1.0 + 0.05 * tau / T, w_[0], w_[1] + spec.get("window_dy", 0), W / 2, WIN_SY)
    k = ease((tau - 0.22) / 0.26)
    if k > 0: img = cv2.addWeighted(img, 1 - k, warp(still(wshot), cs), k, 0)
    return img, cs, cr, k

WIN_SY = spec.get("window_sy", 1010)

def pic_s2(tau, T, c, g, ui):
    """A: close on the window. The main bars run from beam to beam; the thin bars across them only control cracks"""
    img, cs, cr, k = window_pic(tau, T, "a", "a_w")
    t2 = tau - (T2B - T2)                          # the thin bars
    pulse = 0.85 + 0.15 * math.sin(tau * 5.0)
    k_main = ease((tau - 0.60) / 0.3) * (1.0 if t2 < 0 else 1.0 - 0.60 * ease(t2 / 0.3))
    img = tint(img, mask("a_w", "main_a"), cs, BLUE_BGR, 0.95 * k_main * pulse, front=-150 + (W + 400) * ease((tau - 0.60) / 0.8), glow=0.9)
    if ui:
        w_ = on(cr, P_("a_w", "a_w"))
        if t2 < 0:
            label(c, "MAIN BARS", w_[0] - 150, w_[1] + 10, W / 2 - 170, w_[1] + LAB_DY, tau - 0.85, color=BLUE, size=44)
        else:
            f1 = max(0.0, 1 - abs(t2 - 0.42) / 0.30); a1 = ease((t2 - 0.10) / 0.25) * (0.60 + 0.40 * max(f1, 1 - ease((t2 - 0.9) / 0.5)))
            outline(c, g, polys("a_w", "dist_a", 30), cs, a1, 0.12 + 0.3 * f1, thin=True, glow=0.9)
            label(c, "CRACK CONTROL", w_[0] + 150, w_[1] - 10, W / 2 + 150, w_[1] + LAB_DY, t2 - 0.30, size=42)
        draw_card(c, 1, tau)
    return img

LAB_DY = spec.get("window_label_dy", 290)

def pic_s3(tau, T, c, g, ui):
    """B: on four beams the load goes two ways"""
    cs, cr = cam_panel("b", "b", ZP + 0.03 * tau / T)
    img = warp(still("b"), cs)
    pulse = 0.85 + 0.15 * math.sin(tau * 5.0)
    img = tint(img, mask("b", "sup_b"), cs, BLUE_BGR, 0.80 * ease((tau - 0.15) / 0.3) * pulse, glow=0.6)
    if ui:
        arrows_side(c, "b", "b", cr, tau - 0.50, 1.0, SIDE_B)
        arrows_fb(c, "b", "b", cr, tau - 0.50 - 0.42 * T, 1.0)
        m = on(cr, P_("b", "b_b"))
        label(c, "TWO WAYS", 0, 0, W / 2, max(m[1] - spec.get("way_dy", 125), 690), tau - 0.52 * T, color=RED, size=48, dot=False)
        draw_card(c, 2, tau)
    return img

def pic_s4(tau, T, c, g, ui):
    """B: close on the window. Main bars in both directions, one layer across the other"""
    img, cs, cr, k = window_pic(tau, T, "b", "b_w")
    pulse = 0.85 + 0.15 * math.sin(tau * 5.0)
    t_b = tau - 0.52 * T                           # "... in both directions"
    img = tint(img, mask("b_w", "by_b"), cs, BLUE_BGR, 0.95 * ease((tau - 0.55) / 0.3) * pulse, front=-150 + (W + 400) * ease((tau - 0.55) / 0.7), glow=0.9)
    img = tint(img, mask("b_w", "bx_b"), cs, BLUE_BGR, 0.95 * ease(t_b / 0.3) * pulse, glow=0.9)
    if ui:
        w_ = on(cr, P_("b_w", "b_w"))
        label(c, "THIS WAY", w_[0] - 150, w_[1] + 10, W / 2 - 200, w_[1] + LAB_DY, tau - 0.80, color=BLUE, size=42)
        label(c, "AND THIS WAY", w_[0] + 150, w_[1] - 10, W / 2 + 175, w_[1] + LAB_DY, t_b - 0.10, color=BLUE, size=42)
        draw_card(c, 3, tau)
    return img

def pic_s5(tau, T, c, g, ui):
    """B, whole: in a square panel each direction carries half"""
    cs, cr = cam_panel("b", "b", ZP + 0.03 * tau / T)
    img = warp(still("b"), cs)
    img = tint(img, mask("b", "sup_b"), cs, BLUE_BGR, 0.70 * ease(tau / 0.4), glow=0.5)
    if ui:
        arrows_side(c, "b", "b", cr, tau - 0.30, 1.0, SIDE_B)
        arrows_fb(c, "b", "b", cr, tau - 0.30, 1.0)
        for k, h_ in enumerate(spec.get("half", [{"at": [0.21, 0.5], "pos": [170, 800]}, {"at": [0.84, 0.205], "pos": [880, 1330]}])):
            ax, ay = uv("b", "b", h_["at"][0], h_["at"][1], cr)                # one label on a pair of arrows each way
            label(c, "HALF", ax, ay, h_["pos"][0], h_["pos"][1], tau - 0.70 - 0.25 * k, color=NAVY, size=44)
        draw_card(c, 4, tau)
    return img

def pic_out(tau, T, c, g, ui):
    cs, cr = cam_hero(ZH + 0.05 - 0.05 * min(1.0, tau / T))
    img = warp(still("hero"), cs)
    a = ease((tau - 0.25) / 0.40) * (0.82 + 0.18 * math.sin(tau * 5.0))
    for part in ("sup_a", "sup_b"):
        img = tint(img, mask("hero", part), cs, BLUE_BGR, 0.85 * a, glow=0.7)       # the answer, glowing: count the beams
    if ui:
        hero_tags(c, cr, (("ONE WAY", "a"), ("TWO WAYS", "b")), tau - 0.9, 0.5)
        draw_payoff(c, tau)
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
