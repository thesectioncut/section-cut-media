"""Build the French drain reel: five stage stills + part masks + narration -> 1080x1920 video.

Usage:
  python3 -I compose_frenchdrain.py <spec.json> <renders_dir> <vo_dir> <out_dir> [frames=t1,t2,...] [only=3,4]

  renders_dir   s1.png ... s5.png and <part>.mask.png from scene_frenchdrain.py (s1 to s4 may be region renders:
                only the trench changes from stage to stage, so they are laid over s5)
  vo_dir        narration from ../tts.py (hook, s1 ... s6, out1, out2)
  out_dir       mix.wav, timeline.json, one file per beat (beat_<n>.mp4) and reel.video.mp4 (silent);
                frames= writes frame_<t>.jpg only; only= renders those beats again and joins the lot

A build told in steps, like compose_balcony.py: the same cards, labels, pill and closing card. Each step
dissolves to the next stage on one camera; the new part is outlined and labelled. Then the water is followed
down with blue arrows.
"""
import sys, os, json, math, subprocess
import numpy as np, cv2, cairocffi as cairo, soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from fd_geom import *

SPEC, REN, VO, OUT = sys.argv[1:5]
FRAMES, ONLY = None, None
for a in sys.argv[5:]:
    if a.startswith("frames="): FRAMES = [float(x) for x in a[7:].split(",")]
    if a.startswith("only="): ONLY = [int(x) for x in a[5:].split(",")]
os.makedirs(OUT, exist_ok=True)
spec = json.load(open(SPEC))
LOGO = spec.get("logo") or os.path.join(HERE, "..", "assets", "logo.png")

W, H, FPS = 1080, 1920, 30
NAVY = (0x14 / 255, 0x1B / 255, 0x34 / 255)
ORANGE = (0xF7 / 255, 0x94 / 255, 0x1D / 255)
HINT = (0xFF / 255, 0xC5 / 255, 0x6B / 255)
BLUE = (0.14, 0.45, 0.93)
BLUE_BGR = (240, 118, 30)
CARD_X, CARD_Y, CARD_W = 60, 250, 960
SAFE_BOTTOM = 1470
HANDLE = "@the_section_cut"
PAGES = "Instagram \u00b7 TikTok \u00b7 YouTube"

# ------------------------------------------------------------------ timeline and voice mix
seg = json.load(open(os.path.join(VO, "segments.json")))
dur = {k: v["dur"] for k, v in seg.items()}
sr = seg["hook"]["sr"]
ORDER = ["hook", "s1", "s2", "s3", "s4", "s5", "s6", "out1", "out2"]
GAP = {"hook": 0.30, "s1": 0.26, "s2": 0.26, "s3": 0.26, "s4": 0.26, "s5": 0.30, "s6": 0.40, "out1": 0.30, "out2": 0.75}
GAP.update(spec.get("gaps", {}))
A = {}
t = spec.get("lead", 0.15)
for k in ORDER:
    A[k] = t; t += dur[k] + GAP[k]
LEN = round(t, 2)
NF = int(round(LEN * FPS))
TS = [A[f"s{i}"] - 0.10 for i in range(1, 7)]          # where each step's picture starts
T_OUT = A["out1"] - 0.15
T_CTA = A["out2"] - 0.05
STARTS = [0.0] + TS + [T_OUT]                           # beats: hook, six steps, outro
ENDS = STARTS[1:] + [LEN]

n = int(LEN * sr) + 1
mix = np.zeros(n, dtype=np.float32)
for k, st in A.items():
    x, _ = sf.read(os.path.join(VO, f"{k}.wav"), dtype="float32")
    i = int(st * sr); mix[i:i + len(x)] += x[: max(0, n - i)]
sf.write(os.path.join(OUT, "mix.wav"), mix, sr)
json.dump({"len": LEN, "audio": {k: round(v, 3) for k, v in A.items()}, "steps": [round(v, 3) for v in TS],
           "outro": round(T_OUT, 3), "cta": round(T_CTA, 3)}, open(os.path.join(OUT, "timeline.json"), "w"), indent=1)
print("length", LEN, "frames", NF, flush=True)

# ------------------------------------------------------------------ stills and masks
def grade(im):
    """the look of the approved test frame: a mild S curve, a little warmer, a little more colour, a light sharpen"""
    x = np.arange(256) / 255.0
    cv = np.clip(x - 0.045 * np.sin(2 * np.pi * (x - 0.5)), 0, 1)
    lut = np.stack([np.clip(cv * 0.965, 0, 1), cv, np.clip(cv * 1.02 + 0.004, 0, 1)], 1)
    im = cv2.LUT(im, (lut * 255 + 0.5).astype(np.uint8).reshape(256, 1, 3))
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    hsv[..., 1] = cv2.LUT(hsv[..., 1], np.clip(np.arange(256) * 1.14, 0, 255).astype(np.uint8))
    im = cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)
    return cv2.addWeighted(im, 1.35, cv2.GaussianBlur(im, (0, 0), 1.2), -0.35, 0)

BORDER = spec.get("border", [470, 1150, 720, 1830])     # the region rendered for stages 1 to 4 (x0, x1, y0, y1)
full = cv2.imread(os.path.join(REN, "s5.png"), cv2.IMREAD_COLOR)
if full is None: raise SystemExit("missing still s5")
HS, WS = full.shape[:2]
KS = WS / RW
feather = np.zeros((HS, WS), np.float32)
x0, x1, y0, y1 = [int(round(v * KS)) for v in BORDER]
feather[y0 + 14:y1 - 14, x0 + 14:x1 - 14] = 1.0
feather = cv2.GaussianBlur(feather, (0, 0), 6.0)[..., None]
STILL = {5: grade(full)}
for k in (1, 2, 3, 4):
    im = cv2.imread(os.path.join(REN, f"s{k}.png"), cv2.IMREAD_COLOR)
    if im is None: raise SystemExit(f"missing still s{k}")
    if im[:64, :64].max() <= 3:                         # a region render (black outside it): lay it over the full still
        im = (im.astype(np.float32) * feather + full.astype(np.float32) * (1 - feather) + 0.5).astype(np.uint8)
    STILL[k] = grade(im)

_mk, _pl = {}, {}
def mask(name):
    if name not in _mk:
        m = cv2.imread(os.path.join(REN, f"{name}.mask.png"), cv2.IMREAD_GRAYSCALE)
        if m.shape[:2] != (HS, WS): m = cv2.resize(m, (WS, HS), interpolation=cv2.INTER_LINEAR)
        _mk[name] = m
    return _mk[name]

def polys(name, min_area=150):
    if name not in _pl:
        b = cv2.morphologyEx((mask(name) > 127).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        cs, _ = cv2.findContours(b, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        _pl[name] = [cv2.approxPolyDP(c, 1.2, True).reshape(-1, 2).astype(np.float64) for c in cs if cv2.contourArea(c) > min_area]
    return _pl[name]

# ------------------------------------------------------------------ cameras: (s, tx, ty), still pixels -> screen
def px(wx, wy, wz):
    """a world point in pixels of the still"""
    return proj([(wx, wy, wz)], WS, HS)[0]

def cam_fit(s, world, sx, sy):
    """scale s, with the world point put at screen (sx, sy); the still always covers the screen"""
    p = px(*world)
    s = max(s, W / WS, H / HS)
    return (s, float(np.clip(sx - s * p[0], W - s * WS, 0)), float(np.clip(sy - s * p[1], H - s * HS, 0)))

def mixcam(a, b, u): return tuple(a[i] + (b[i] - a[i]) * u for i in range(3))
def on(c_, p): return (p[0] * c_[0] + c_[1], p[1] * c_[0] + c_[2])
def scr(c_, wx, wy, wz): return on(c_, px(wx, wy, wz))

TOP = (0.0, YF, 0.05)                                   # top of the river rock, at the cut
TIP = (0.0, PIPE_FRONT, PIPE_Z)                         # the open end of the pipe
def cam_hero(u, a=0.86, b=0.885): return cam_fit(a + (b - a) * u, TOP, 663 - 40 * u, 778 - 30 * u)
def cam_work(u, a=0.92, b=0.945): return cam_fit(a + (b - a) * u, TOP, 620, 726 - 6 * u)
def cam_pipe(u): return cam_fit(1.24 + 0.05 * u, TIP, 610, 1170)

def ease(x): x = min(1.0, max(0.0, x)); return x * x * (3 - 2 * x)

CAMS = [lambda u: cam_hero(u), lambda u: cam_work(u, 0.92, 0.935), lambda u: cam_work(u, 0.935, 0.95), cam_pipe,
        lambda u: cam_work(u, 0.93, 0.945), lambda u: cam_work(u, 0.945, 0.96), lambda u: cam_work(u, 0.92, 0.94),
        lambda u: cam_hero(1 - u, 0.86, 0.90)]
GLIDE = [0, 0.70, 0.0, 0.70, 0.80, 0.0, 0.5, 0.8]       # seconds to travel from the beat before

def cam_at(i, t):
    u = (t - STARTS[i]) / (ENDS[i] - STARTS[i])
    c_ = CAMS[i](u)
    if i > 0 and GLIDE[i] > 0:
        a = ease((t - STARTS[i]) / GLIDE[i])
        if a < 1: c_ = mixcam(CAMS[i - 1](1.0), c_, a)
    return c_

def warp(im, c_, flags=None):
    s, tx, ty = c_
    M = np.float32([[s, 0, tx], [0, s, ty]])
    if flags is None: flags = cv2.INTER_CUBIC if s > 1.02 else cv2.INTER_AREA
    return cv2.warpAffine(im, M, (W, H), flags=flags, borderMode=cv2.BORDER_REPLICATE)

YS = np.arange(H, dtype=np.float32).reshape(-1, 1)
yy, xx = np.mgrid[0:H // 4, 0:W // 4].astype(np.float32)
_d = np.sqrt(((xx - W / 8) / (W / 8)) ** 2 + ((yy - H / 8) / (H / 8)) ** 2) / 1.414
VIG = cv2.merge([cv2.resize((np.clip(1.0 - 0.24 * _d ** 2.4, 0, 1) * 255).astype(np.uint8), (W, H), interpolation=cv2.INTER_LINEAR)] * 3)

def tint(img, m_still, c_, a, glow=0.5):
    """light the masked area blue, keeping the picture's detail"""
    if a <= 0.003: return img
    m = cv2.GaussianBlur(warp(m_still, c_, cv2.INTER_LINEAR), (0, 0), 3.0)
    al = cv2.convertScaleAbs(m, alpha=min(1.0, a)); inv = 255 - al
    gn, off = (1.55, 0.72, 0.28), (38, 6, 0)
    lit = cv2.merge([cv2.convertScaleAbs(ch, alpha=gn[i], beta=off[i]) for i, ch in enumerate(cv2.split(img))])
    out = cv2.multiply(img, cv2.merge([inv, inv, inv]), scale=1 / 255.0)
    out = cv2.add(out, cv2.multiply(lit, cv2.merge([al, al, al]), scale=1 / 255.0))
    col = np.empty_like(img); col[:] = BLUE_BGR
    q = cv2.GaussianBlur(cv2.resize(m, (W // 4, H // 4), interpolation=cv2.INTER_AREA), (0, 0), 7.0)
    q = cv2.convertScaleAbs(cv2.resize(q, (W, H), interpolation=cv2.INTER_LINEAR), alpha=glow * a)
    return cv2.add(out, cv2.multiply(col, cv2.merge([q, q, q]), scale=1 / 255.0))

# ------------------------------------------------------------------ drawing helpers (cairo), as in compose_balcony.py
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
    while tw(c, l2) > CARD_W - 90 and size > 30: size -= 2; font(c, size, "semi")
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

def outline(c, g, pl, c_, a_line, fill=0.12, thin=False, glow=1.0, clip_top=0):
    """white outline and soft fill on a masked part; g is the quarter-size glow context"""
    if a_line <= 0: return
    s, tx, ty = c_
    for ctx, k in ((c, 1.0), (g, 0.25)):
        ctx.save()
        if clip_top: ctx.rectangle(0, clip_top * k, W * k, (H - clip_top) * k); ctx.clip()
        ctx.new_path()
        for poly in pl:
            q = (poly * s + (tx, ty)) * k
            ctx.move_to(*q[0])
            for p_ in q[1:]: ctx.line_to(*p_)
            ctx.close_path()
        if ctx is c:
            c.set_source_rgba(1, 1, 1, fill); c.fill_preserve()
            c.set_line_join(cairo.LINE_JOIN_ROUND); c.set_line_width(2.5 if thin else 4.5); c.set_source_rgba(1, 1, 1, a_line); c.stroke()
        else:
            g.set_line_width(1.2 if thin else 2.4); g.set_source_rgba(1, 1, 1, (0.55 if thin else 1.0) * a_line * glow); g.stroke()
        ctx.restore()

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
    ux, uy = (x1 - x0) / L, (y1 - y0) / L; qx, qy = -uy, ux
    hl = min(head, L * 0.7); hw_ = wd * 1.15
    P = [(x0 + qx * wd / 2, y0 + qy * wd / 2), (x1 - ux * hl + qx * wd / 2, y1 - uy * hl + qy * wd / 2), (x1 - ux * hl + qx * hw_, y1 - uy * hl + qy * hw_),
         (x1, y1), (x1 - ux * hl - qx * hw_, y1 - uy * hl - qy * hw_), (x1 - ux * hl - qx * wd / 2, y1 - uy * hl - qy * wd / 2), (x0 - qx * wd / 2, y0 - qy * wd / 2)]
    c.new_path(); c.move_to(*P[0])
    for p_ in P[1:]: c.line_to(*p_)
    c.close_path()
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.set_source_rgba(0.03, 0.05, 0.12, 0.25 * a); c.set_line_width(16); c.stroke_preserve()
    c.set_source_rgba(1, 1, 1, a); c.set_line_width(9); c.stroke_preserve()
    c.set_source_rgba(*color, a); c.fill()

# ------------------------------------------------------------------ the pictures
# each step: the stage it shows, the part it outlines, where the label sits (screen) and what it points at (world)
STEP = [
    dict(stage=1, part="trench", lab=(190, 1010), at=(-0.10, YF, -0.52), fill=0.07),
    dict(stage=2, part="fabric", lab=(178, 1010), at=(-float(hw(-0.50)) + 0.004, YF - 0.012, -0.50), thin=True, fill=0.30),
    dict(stage=3, part="pipe", lab=(215, 960), at=(-0.035, -0.11, PIPE_Z + 0.03), fill=0.10),
    dict(stage=4, part="gravel", lab=(184, 1010), at=(-0.13, YF, -0.42), fill=0.08, delay=0.65),
    dict(stage=5, part="rock", lab=(214, 672), at=(-0.17, YF + 0.03, -0.02), fill=0.08),
]
for i, st in enumerate(STEP): st.update(spec.get("layout", {}).get(str(i + 1), {}))

def card_bottom(k):
    st = spec["steps"][k]
    cs = cairo.Context(cairo.ImageSurface(cairo.FORMAT_ARGB32, 8, 8)); font(cs, 40, "medium")
    return CARD_Y + 56 + 76 + 22 + 54 * len(wrap(cs, st["line"], CARD_W - 96)) + (58 if st.get("fact") else 0) + 34

def base(i, t, c_):
    """the photo for beat i at time t: the stage still, with the change from the stage before"""
    tau = t - STARTS[i]
    stage = 5 if i in (0, 6, 7) else STEP[i - 1]["stage"]
    img = warp(STILL[stage], c_)
    prev = None if i == 0 else (5 if i - 1 in (0, 6) else STEP[i - 2]["stage"])
    if prev is None or prev == stage: return img
    if i == 4:                                            # the stone fills the trench from the bottom up
        T = 0.95
        if tau < T:
            old = warp(STILL[prev], c_)
            yb = scr(c_, 0, YF, -D)[1] + 30; yt = scr(c_, 0, YF, GRAVEL_TOP)[1] - 60
            front = yb + (yt - yb) * ease(tau / T)
            m = np.clip((YS - front) / 46.0, 0, 1)        # 1 below the front: the new picture
            m = np.repeat((m * 255).astype(np.uint8), W, axis=1)
            m3 = cv2.merge([m, m, m]); inv = 255 - m3
            img = cv2.add(cv2.multiply(img, m3, scale=1 / 255.0), cv2.multiply(old, inv, scale=1 / 255.0))
        return img
    T = 0.42
    if tau < T:
        a = ease(tau / T)
        img = cv2.addWeighted(warp(STILL[prev], c_), 1 - a, img, a, 0)
    return img

def water(c, c_, tau, a_all=1.0):
    """rain into the rock, down through the stone, into the pipe"""
    for j, x in enumerate((-0.20, 0.0, 0.20)):
        g = ease((tau - 0.15 - 0.10 * j) / 0.35)
        if g > 0:
            p0 = scr(c_, x, YF, 0.36); p1 = scr(c_, x, YF, 0.36 - 0.30 * g)
            arrow(c, p0[0], p0[1], p1[0], p1[1], BLUE, a_all, wd=24, head=52)
    for j, (xa, xb) in enumerate(((-0.17, -0.075), (0.17, 0.075))):
        g = ease((tau - 1.05 - 0.12 * j) / 0.45)
        if g > 0:
            p0 = scr(c_, xa, YF, -0.22); p1 = scr(c_, xa + (xb - xa) * g, YF, -0.22 - 0.40 * g)
            arrow(c, p0[0], p0[1], p1[0], p1[1], BLUE, a_all, wd=24, head=52)

def frame_img(i, t, c, g):
    tau = t - STARTS[i]; T = ENDS[i] - STARTS[i]
    c_ = cam_at(i, t)
    img = base(i, t, c_)
    if i == 0:
        draw_hook(c)
    elif 1 <= i <= 5:
        st = STEP[i - 1]
        d0 = st.get("delay", 0.0)                         # step 4 waits for the stone to fill
        a_line = ease((tau - d0 - 0.30) / 0.25)
        flash = max(0.0, 1 - abs(tau - d0 - 0.55) / 0.30)
        outline(c, g, polys(st["part"]), c_, a_line, fill=st.get("fill", 0.1) * a_line + 0.16 * flash, thin=st.get("thin", False),
                glow=st.get("glow", 1.0), clip_top=card_bottom(i - 1) + 6)
        ax, ay = scr(c_, *st["at"])
        label(c, spec["steps"][i - 1]["label"], ax, ay, st["lab"][0], st["lab"][1], tau - d0 - 0.50)
        draw_card(c, i - 1, tau)
    elif i == 6:
        a_p = ease((tau - 1.75) / 0.4) * (0.85 + 0.15 * math.sin(tau * 5.0))
        img = tint(img, mask("stub"), c_, 0.95 * a_p, glow=0.8)
        water(c, c_, tau)
        if tau > 2.2:
            ax, ay = scr(c_, 0.0, PIPE_FRONT, PIPE_Z)
            label(c, "TO AN OUTLET", ax, ay, 232, 1262, tau - 2.2, color=BLUE, size=40)
        draw_card(c, 5, tau)
    else:
        fade = 1 - ease(tau / 0.35)
        img = tint(img, mask("stub"), c_, 0.95 * fade, glow=0.8)
        if fade > 0: water(c, c_, 9.0, fade)
        draw_payoff(c, tau)
    return img

# ------------------------------------------------------------------ one frame
_ui_raw = bytearray(W * H * 4)
ui_buf = np.frombuffer(_ui_raw, np.uint8).reshape(H, W, 4)
ui_surf = cairo.ImageSurface.create_for_data(_ui_raw, cairo.FORMAT_ARGB32, W, H, W * 4)
gw, gh = W // 4, H // 4
_g_raw = bytearray(gw * gh * 4)
g_buf = np.frombuffer(_g_raw, np.uint8).reshape(gh, gw, 4)
g_surf = cairo.ImageSurface.create_for_data(_g_raw, cairo.FORMAT_ARGB32, gw, gh, gw * 4)

def frame(t):
    ui_buf[:] = 0; g_buf[:] = 0
    c = cairo.Context(ui_surf); g = cairo.Context(g_surf)
    i = max(k for k, s0 in enumerate(STARTS) if t >= s0)
    img = frame_img(i, t, c, g)
    if t >= T_CTA: draw_cta(c, t - T_CTA)
    else: draw_handle(c)
    ui_surf.flush(); g_surf.flush()
    img = cv2.multiply(img, VIG, scale=1 / 255.0)
    if g_buf[:, :, 3].any():                               # white glow around outlines, blurred at quarter size
        gl = cv2.GaussianBlur(g_buf[:, :, 3], (0, 0), 2.6)
        gl = cv2.convertScaleAbs(cv2.resize(gl, (W, H), interpolation=cv2.INTER_LINEAR), alpha=1.15)
        img = cv2.add(img, cv2.merge([gl, gl, gl]))
    inv = 255 - ui_buf[:, :, 3]
    img = cv2.multiply(img, cv2.merge([inv, inv, inv]), scale=1 / 255.0)
    return cv2.add(img, ui_buf[:, :, :3])

if FRAMES:
    for tt in FRAMES:
        cv2.imwrite(os.path.join(OUT, f"frame_{tt:05.2f}.jpg"), frame(tt), [cv2.IMWRITE_JPEG_QUALITY, 90])
    print("frames written")
else:
    # one file per beat, all with the same settings, then joined without encoding again
    edges = [int(round(s0 * FPS)) for s0 in STARTS] + [NF]
    for i in range(len(STARTS)):
        dst = os.path.join(OUT, f"beat_{i}.mp4")
        if ONLY is not None and i not in ONLY and os.path.exists(dst): continue
        tmp = os.path.join(OUT, f"beat_{i}.part.mp4")
        ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                               "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", tmp], stdin=subprocess.PIPE)
        for f in range(edges[i], edges[i + 1]):
            ff.stdin.write(cv2.cvtColor(frame(f / FPS), cv2.COLOR_BGR2RGB).tobytes())
        ff.stdin.close()
        if ff.wait() != 0: raise SystemExit("ffmpeg failed")
        os.replace(tmp, dst)
        print("beat", i, "written", flush=True)
    lst = os.path.join(OUT, "beats.txt")
    open(lst, "w").write("".join(f"file 'beat_{i}.mp4'\n" for i in range(len(STARTS))))
    tmp = os.path.join(OUT, "reel.video.part.mp4")
    if subprocess.call(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", "-movflags", "+faststart", tmp]) != 0:
        raise SystemExit("join failed")
    os.replace(tmp, os.path.join(OUT, "reel.video.mp4"))
    print("video written")
