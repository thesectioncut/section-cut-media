"""Build the balcony reel: photoreal stills + masks + narration -> 1080x1920 video.

Usage:
  python3 -I compose_balcony.py <spec.json> <renders_dir> <vo_dir> <out_dir> [frames=t1,t2,...]

An explainer in the photoreal look of the "Parts of ..." reels: the same cards, labels, logo and narrator, with
two things added for a "why" video: a red wash where the concrete is stretched and a blue one where it is
squeezed (taken from the scene's masks), and a short dissolve from the whole balcony to the cracked one.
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
ORDER = ["hook", "s1", "s2a", "s2b", "s3a", "s3b", "s4", "s5", "out1", "out2"]
GAP = {"hook": 0.32, "s1": 0.26, "s2a": 0.14, "s2b": 0.28, "s3a": 0.10, "s3b": 0.60, "s4": 0.26, "s5": 0.36, "out1": 0.30, "out2": 0.75}
GAP.update(spec.get("gaps", {}))
A = {}
t = spec.get("lead", 0.15)
for k in ORDER:
    A[k] = t; t += dur[k] + GAP[k]
LEN = round(t, 2)
NF = int(round(LEN * FPS))
# where each picture starts
T1 = A["s1"] - 0.10                      # held at one end
T2 = A["s2a"] - 0.10                     # the weight bends it
T2Z = A["s2b"] - 0.14                    # close on the slab: stretched and squeezed
T3 = A["s3a"] - 0.10                     # plain concrete
T_CRACK = A["s3b"] + 0.30 * dur["s3b"]   # it cracks
T4 = A["s4"] - 0.10                      # the bars, in the stretched part
T4Z = A["s4"] + 0.46 * dur["s4"]         # ... "right where the stretch is": the bars in the red part
T5 = A["s5"] - 0.10                      # the bars run back inside
T_OUT = A["out1"] - 0.15
T_CTA = A["out2"] - 0.05

n = int(LEN * sr) + 1
mix = np.zeros(n, dtype=np.float32)
for k, st in A.items():
    x, _ = sf.read(os.path.join(VO, f"{k}.wav"), dtype="float32")
    i = int(st * sr); mix[i:i + len(x)] += x[: max(0, n - i)]
sf.write(os.path.join(OUT, "mix.wav"), mix, sr)
json.dump({"len": LEN, "audio": {k: round(v, 3) for k, v in A.items()},
           "pictures": {"s1": round(T1, 3), "s2": round(T2, 3), "s2_close": round(T2Z, 3), "s3": round(T3, 3), "crack": round(T_CRACK, 3),
                        "s4": round(T4, 3), "s5": round(T5, 3), "outro": round(T_OUT, 3), "cta": round(T_CTA, 3)}},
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
    font(c, 92, "bold"); l1 = spec["payoff"][0]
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
def hero_pts():
    a = pt("hero", "sup_top"); b = pt("hero", "tip_bot"); w0 = pt("hero", "wall_mid")
    return a, b, w0

def cam_hero(u, z0, z1):
    hs, ws = still("hero").shape[:2]
    cx = (pt("hero", "sup_top")[0] + pt("hero", "tip_top")[0]) / 2 - 0.04 * ws
    cy = pt("hero", "sup_bot")[1] + 0.02 * hs
    return cam("hero", z0 + (z1 - z0) * u, cx, cy, W / 2, 1060)

def pic_hook(t, c, g, ui):
    c_ = cam_hero(t / T1, spec.get("hook_zoom", 0.90), spec.get("hook_zoom", 0.90) + 0.035)
    img = warp(still("hero"), c_)
    a = ease((t - 0.30) / 0.35) * (1 - ease((t - (T1 - 0.30)) / 0.30)) * (0.82 + 0.18 * math.sin(t * 5.0))
    img = tint(img, mask("hero_bars", "main"), c_, RED_BGR, 0.95 * a, glow=0.9)       # the answer, glowing, from the first second
    if ui: draw_hook(c)
    return img

def pic_s1(tau, T, c, g, ui):
    z = spec.get("hook_zoom", 0.90) + 0.035
    c_ = cam_hero(tau / T, z, z + 0.03)
    img = warp(still("hero"), c_)
    if ui:
        a = ease((tau - 0.15) / 0.25)
        outline(c, g, polys("hero", "wall"), c_, a, 0.16)
        wx, wy = on(c_, pt("hero", "wall_mid"))
        label(c, "HELD HERE", wx, wy, min(max(wx - 120, 250), W - 250), wy + 140, tau - 0.45)
        t2 = tau - 0.56 * T                       # "with nothing under it"
        if t2 > 0:
            tb = on(c_, pt("hero", "tip_bot")); ux, uy = tb[0] - 110, tb[1] + 215      # in the air under the balcony
            label(c, "NOTHING UNDER IT", ux, uy, min(max(ux - 40, 290), W - 290), uy + 170, t2)
        draw_card(c, 0, tau)
    return img

def cam_side(u):
    a = pt("side", "sup_bot"); b = pt("side", "tip_top")
    cx = (a[0] + b[0]) / 2 - 0.02 * still("side").shape[1]; cy = (a[1] + b[1]) / 2
    return cam("side", 0.90 + 0.03 * u, cx, cy, W / 2, 1090)

def pic_s2a(tau, T, c, g, ui):
    """the whole balcony from the side: the weight pushes it down and it bends (drawn much larger than life)"""
    c_ = cam_side(tau / (T + 0.4))
    img = warp(still("side"), c_)
    sx, sy = on(c_, pt("side", "sup_top")); tx_, ty_ = on(c_, pt("side", "tip_top")); by = on(c_, pt("side", "sup_bot"))[1]
    k = ease((tau - 0.25) / 0.55) + 0.10 * math.sin(max(0.0, tau - 0.8) * 5.0) * math.exp(-max(0.0, tau - 0.8) * 2.2)
    amp = 34.0 * k
    u = np.clip((XS - sx) / (tx_ - sx), 0, 1.2); d = amp * u * u
    win = np.clip((YS - (sy - 760)) / 160.0, 0, 1) * np.clip(((by + 150) - YS) / 110.0, 0, 1)
    img = cv2.remap(img, XS, YS - d * win, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    if ui:
        for i, f in enumerate((0.42, 0.70, 0.98)):
            ai = ease((tau - 0.10 - 0.10 * i) / 0.22)
            x = sx + f * (tx_ - sx) - 22; ytop = sy + amp * f * f
            bob = 10 * math.sin(tau * 5.0 + i)
            arrow(c, x, ytop - 330 + bob - (1 - ai) * 40, x, ytop - 150 + bob, ORANGE, ai, 34, 70)
        w, h = pill_size(c, "WEIGHT")
        label(c, "WEIGHT", 0, 0, sx + 0.70 * (tx_ - sx) - 22, sy - 395, tau - 0.20, dot=False)
        draw_card(c, 1, tau)
    return img

def cam_zone(u, z0=0.86, z1=0.90, fx=0.36):
    a = pt("zone", "sup_top"); b = pt("zone", "sup_bot"); m = pt("zone", "mid_top")
    cx = a[0] + fx * (m[0] - a[0]); cy = (a[1] + b[1]) / 2
    return cam("zone", z0 + (z1 - z0) * u, cx, cy, W / 2, 1060)

def flank(c, text, x, y, tau, color, outward, w_gap=30):
    """a pill with an arrow on each side, moving apart (stretched) or together (squeezed)"""
    w, h = pill_size(c, text, 50)
    a = ease((tau - 0.10) / 0.25)
    label(c, text, 0, 0, x, y, tau, color=color, size=50, dot=False)
    if a > 0:
        osc = 14 * math.sin(tau * 5.2)
        L = 120
        for sgn in (-1, 1):
            if outward:
                x0 = x + sgn * (w / 2 + w_gap + osc * 0.5 + 8); x1 = x0 + sgn * L
            else:
                x1 = x + sgn * (w / 2 + w_gap - osc * 0.5 + 12); x0 = x1 + sgn * L
            arrow(c, x0, y, x1, y, color, a, 30, 62)

def pic_zone(tau, T, c, g, ui, bars):
    """close on the slab by the wall. bars False: the top lights up red, then the bottom blue. bars True: the bars in the red part."""
    if not bars: c_ = cam_zone(tau / T)
    else: c_ = cam_zone(tau / T, 0.93, 0.99, 0.30)
    img = warp(still("zone"), c_)
    s_top = on(c_, pt("zone", "sup_top")); s_bot = on(c_, pt("zone", "sup_bot"))
    if not bars:
        t_red = tau - 0.30; t_blue = tau - (0.14 + 0.50 * dur["s2b"])
        pulse = 0.88 + 0.12 * math.sin(tau * 4.0)
        img = tint(img, mask("zone", "tension"), c_, RED_BGR, 0.92 * ease(t_red / 0.25) * pulse, front=-200 + (W + 500) * ease(t_red / 0.7))
        img = tint(img, mask("zone", "squeeze"), c_, BLUE_BGR, 0.90 * ease(t_blue / 0.25) * pulse, front=-200 + (W + 500) * ease(t_blue / 0.7))
        if ui:
            if t_red > 0.05: flank(c, "STRETCHED", W * 0.60, s_top[1] - 150, t_red - 0.05, RED, True)
            if t_blue > 0.05: flank(c, "SQUEEZED", W * 0.66, s_bot[1] + 150, t_blue - 0.05, BLUE, False)
            draw_card(c, 1, 9.0)
    else:
        img = tint(img, mask("zone", "tension"), c_, RED_BGR, 0.80 + 0.08 * math.sin(tau * 4.0), glow=0.3)
        if ui:
            a = ease((tau - 0.20) / 0.25)
            flash = max(0.0, 1 - abs(tau - 0.45) / 0.30)
            outline(c, g, polys("zone_bars", "main"), c_, a, 0.10 + 0.30 * flash, thin=True, glow=0.8)
            bx = W * 0.56; by = s_top[1] + (pt("zone", "bar_sup")[1] - pt("zone", "sup_top")[1]) * c_[0]
            ys_ = np.nonzero(warp(mask("zone_bars", "main"), c_, cv2.INTER_LINEAR)[:, int(bx)])[0]
            if len(ys_): by = float(ys_.mean())
            label(c, "MAIN BARS", bx, by, W * 0.62, by - 215, tau - 0.35)
            draw_card(c, 3, 9.0)
    return img

def pic_macro(tau, T, c, g, ui):
    """close on the mat of bars, seen from above the tip"""
    p = pt("macro", "bar_mid")
    c_ = cam("macro", 0.86 + 0.05 * tau / T, p[0] - 40, p[1] + 20, W / 2, 1080)
    img = warp(still("macro"), c_)
    if ui:
        flash = max(0.0, 1 - abs(tau - 0.40) / 0.30)
        a = ease((tau - 0.12) / 0.25) * (0.50 + 0.50 * max(flash, 1 - ease((tau - 0.7) / 0.5)))   # a flash, then it settles so the steel shows
        outline(c, g, polys("macro", "main"), c_, a, 0.03 + 0.30 * flash, thin=True, glow=0.6)
        k = on(c_, pt("macro", "bar_mid"))
        label(c, "MAIN BARS", k[0], k[1], min(max(k[0] - 60, 240), W - 240), k[1] - 260, tau - 0.40)
        draw_card(c, 3, tau)
    return img

def cam_crack(u, hit):
    a = pt("plain", "solid_sup_bot"); b = pt("plain", "solid_tip")
    return cam("plain", 0.88 + 0.03 * u + 0.05 * hit, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 40 * hit, W / 2, 1090)

_soft = {}
def soft_mask(shot, part, sigma):
    if (shot, part) not in _soft: _soft[(shot, part)] = cv2.GaussianBlur(mask(shot, part), (0, 0), sigma)
    return _soft[(shot, part)]

def pic_s3(tau, T, c, g, ui):
    """the same balcony with no steel in it: whole, then cracked at the top by the wall"""
    tc = tau - (T_CRACK - T3)
    hit = ease(tc / 0.35) if tc > 0 else 0.0
    c_ = cam_crack(tau / T, hit)
    if tc > 0 and tc < 0.5:                   # a short shake as it gives way
        k = (1 - tc / 0.5) ** 2 * 9
        c_ = (c_[0], c_[1] + k * math.sin(tc * 70), c_[2] + k * math.cos(tc * 55))
    if tc <= 0: img = warp(still("plain"), c_)
    elif tc < 0.16: img = cv2.addWeighted(warp(still("plain"), c_), 1 - tc / 0.16, warp(still("crack"), c_), tc / 0.16, 0)
    else: img = warp(still("crack"), c_)
    if tc > 0:
        img = tint(img, soft_mask("crack", "crack", 13.0), c_, RED_BGR, 1.0 * ease(tc / 0.2) * (0.85 + 0.15 * math.sin(tc * 6)), glow=1.3)
    if ui:
        if tc <= 0.02:
            p = on(c_, pt("plain", "solid_mid")); a_out = 1.0
            label(c, "PLAIN CONCRETE, NO STEEL", p[0], p[1], W / 2, p[1] + 250, tau - 0.30, color=NAVY, size=42)
        else:
            k = on(c_, pt("crack", "crack_mid", "plain"))
            label(c, "IT CRACKS", k[0], k[1], min(W - 220, k[0] + 270), k[1] - 240, tc - 0.12, color=RED, size=54)
        draw_card(c, 2, tau)
    return img

def cam_anchor(u):
    a = pt("anchor", "bar_in"); b = pt("anchor", "bar_back")
    return cam("anchor", 0.88 + 0.04 * u, (a[0] + b[0]) / 2 + 60, a[1] + 40, W / 2, 1080)

def pic_s5(tau, T, c, g, ui):
    c_ = cam_anchor(tau / T)
    img = warp(still("anchor"), c_)
    if ui:
        flash = max(0.0, 1 - abs(tau - 0.40) / 0.30)
        a = ease((tau - 0.15) / 0.25) * (0.50 + 0.50 * max(flash, 1 - ease((tau - 0.7) / 0.5)))
        outline(c, g, polys("anchor", "main"), c_, a, 0.03 + 0.28 * flash, thin=True, glow=0.6)
        a2 = ease((tau - 0.9) / 0.3)
        outline(c, g, polys("anchor", "back"), c_, a2 * 0.9, 0.10, glow=0.7)
        k = on(c_, pt("anchor", "bar_back"))
        label(c, "ANCHORED IN THE FLOOR", k[0], k[1], min(max(k[0] + 40, 330), W - 330), k[1] - 250, tau - 0.75, size=42)
        draw_card(c, 4, tau)
    return img

def pic_out(tau, T, c, g, ui):
    c_ = cam_hero(min(1.0, tau / T), 0.955, 0.90)
    img = warp(still("hero"), c_)
    a = ease((tau - 0.25) / 0.40) * (0.82 + 0.18 * math.sin(tau * 5.0))
    img = tint(img, mask("hero_bars", "main"), c_, RED_BGR, 0.95 * a, glow=0.9)
    if ui:
        draw_payoff(c, tau)
    return img

BEATS = [(0.0, None), (T1, pic_s1), (T2, pic_s2a), (T2Z, lambda tau, T, c, g, ui: pic_zone(tau, T, c, g, ui, False)), (T3, pic_s3),
         (T4, pic_macro), (T4Z, lambda tau, T, c, g, ui: pic_zone(tau, T, c, g, ui, True)), (T5, pic_s5), (T_OUT, pic_out)]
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
