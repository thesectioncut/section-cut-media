"""Build the post-tensioned slab reel: stage stills + masks + narration -> 1080x1920 video.

Usage:
  python3 -I compose_pt.py <spec.json> <renders_dir> <vo_dir> <out_dir> [frames=t1,t2,...]

  renders_dir   D, B, E (.png: the corner of the slab on one camera, in three stages) and cl_D (.png: close on the
                anchor in the cut), each with its .mask.png, and shots.json and points.json, all from scene_pt.py

A build told in stages, like compose_piles.py, with its cards, tints, labels and arrows. The slab with the jack on
a tendon is the first frame, with the pull on it in red. Then: a dissolve back to the tendons lying in the form,
lit blue; the concrete wiped in across the picture and the jack lit, with its pull; close on the anchor in the cut
as the strand is pulled (red) and the wedges lock it (blue); wide on the finished slab, forms gone, lit blue and
squeezed by two arrows that face each other; then the payoff card, with the tendon in the cut lit. Red is what
pulls, blue is what holds.

The camera of these stills is not square to the cut, so nothing is placed by arithmetic as in compose_piles.py:
masks are rendered (`mask`), and labels and arrows go to named points of the model that scene_pt.py writes to
points.json (`pt`). New here: `reveal_x` (one still wiped in over another from left to right) and `cam` (a camera
on any still, by a named point).
"""
import sys, os, json, math, subprocess
import numpy as np, cv2, cairocffi as cairo, soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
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
ORDER = ["hook", "s1", "s2", "s3", "s4", "out1", "out2"]
GAP = {"hook": 0.28, "s1": 0.26, "s2": 0.26, "s3": 0.26, "s4": 0.30, "out1": 0.26, "out2": 0.60}
GAP.update(spec.get("gaps", {}))
A = {}
t = spec.get("lead", 0.12)
for k in ORDER:
    A[k] = t; t += dur[k] + GAP[k]
LEN = round(t, 2)
NF = int(round(LEN * FPS))
AT = spec.get("at", {})                                   # where in a line a thing happens, as a fraction of the line
T1 = A["s1"] - 0.10                                       # the tendons in the form
T2 = A["s2"] - 0.10                                       # the concrete is poured ...
T_JACK = A["s2"] + AT.get("jack", 0.50) * dur["s2"]      # "... a jack pulls each cable"
T3 = A["s3"] - 0.10                                       # close: the steel stretches ...
T_WEDGE = A["s3"] + AT.get("wedge", 0.45) * dur["s3"]    # "... wedges lock it"
T4 = A["s4"] - 0.10                                       # the slab is squeezed
T_THIN = A["s4"] + AT.get("thin", 0.55) * dur["s4"]      # "... thinner, and span farther"
T_OUT = A["out1"] - 0.15
T_CTA = A["out2"] - 0.05

n = int(LEN * sr) + 1
mix = np.zeros(n, dtype=np.float32)
for k, st in A.items():
    x, _ = sf.read(os.path.join(VO, f"{k}.wav"), dtype="float32")
    i = int(st * sr); mix[i:i + len(x)] += x[: max(0, n - i)]
sf.write(os.path.join(OUT, "mix.wav"), mix, sr)
json.dump({"len": LEN, "audio": {k: round(v, 3) for k, v in A.items()},
           "pictures": {"s1": round(T1, 3), "s2": round(T2, 3), "jack": round(T_JACK, 3), "s3": round(T3, 3), "wedge": round(T_WEDGE, 3),
                        "s4": round(T4, 3), "thin": round(T_THIN, 3), "outro": round(T_OUT, 3), "cta": round(T_CTA, 3)}},
          open(os.path.join(OUT, "timeline.json"), "w"), indent=1)
print("length", LEN, "frames", NF, flush=True)

# ------------------------------------------------------------------ stills, masks and points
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

SHOTS = json.load(open(os.path.join(REN, "shots.json")))
PTS = json.load(open(os.path.join(REN, "points.json")))
def size(shot): return still(shot).shape[1], still(shot).shape[0]

def mask(shot, part):
    """the rendered mask of one part of a shot, at the size of its still"""
    m = cv2.imread(os.path.join(REN, f"{shot}.mask.png"), cv2.IMREAD_COLOR)
    if m is None: raise SystemExit(f"missing mask {shot}")
    b = (m[:, :, 2 - SHOTS[shot].index(part)] > 127).astype(np.uint8) * 255
    w, h = size(shot)
    if b.shape[:2] != (h, w): b = cv2.resize(b, (w, h), interpolation=cv2.INTER_NEAREST)
    return b

def polys(m, min_area=150):
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    return [cv2.approxPolyDP(c_, 1.2, True).reshape(-1, 2).astype(np.float64) for c_ in cs if cv2.contourArea(c_) > min_area]

def pt(shot, name):
    """a named point of the model, in pixels of that shot's still"""
    p = PTS[shot][name]; k = size(shot)[0] / 1440.0
    return (p[0] * k, p[1] * k)

def cam(shot, zoom, at, sx=W / 2, sy=960):
    """(s, tx, ty) for a still: zoom 1 shows its whole width; its point `at` (a name, or pixels) is put at screen (sx, sy)"""
    w, h = size(shot)
    p = pt(shot, at) if isinstance(at, str) else at
    s = max(W / w * zoom, W / w, H / h)
    return (s, float(np.clip(sx - s * p[0], W - s * w, 0)), float(np.clip(sy - s * p[1], H - s * h, 0)))

M_TENDONS_B = mask("B", "tendons")
M_JACK = mask("D", "jack"); P_JACK = polys(M_JACK, 400)
M_SLAB_E = mask("E", "slab"); M_T0_E = mask("E", "tendon0"); P_T0_E = polys(M_T0_E, 60)
M_WEDGES = mask("cl_D", "wedges"); P_WEDGES = polys(M_WEDGES, 60)
M_STRAND = mask("cl_D", "strand")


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

def reveal_x(old, new, front, soft=110.0):
    """new wiped in over old, from the left as far as screen x = front"""
    ramp = np.clip((front - XS) / soft, 0.0, 1.0)[..., None]
    return (old.astype(np.float32) * (1 - ramp) + new.astype(np.float32) * ramp + 0.5).astype(np.uint8)

VIEW = spec.get("view", {})
def V(name, key, default): return VIEW.get(name, {}).get(key, default)
def wcam(name, u=0.0, zoom=1.0, at="corner_top", sy=1040, push=0.03):
    return cam("D", V(name, "zoom", zoom) + V(name, "push", push) * u, V(name, "at", at), V(name, "sx", W / 2), V(name, "sy", sy))
def S(c_, shot, name): return on(c_, pt(shot, name))
def off(p, d): return (p[0] + d[0], p[1] + d[1])
def pulse(tau, lo=0.84): return lo + (1 - lo) * math.sin(tau * 5.0)

def pull(c, c_, shot, a, tau, k0=0.0, k1=1.0, wd=30, head=62, names=("pull_0", "pull_1"), shift=(0, 0)):
    """the pull on the strand: a red arrow beside it, pointing away from the slab"""
    p0, p1 = off(S(c_, shot, names[0]), shift), off(S(c_, shot, names[1]), shift)
    osc = 0.5 + 0.5 * math.sin(tau * 7.0)
    d = (p1[0] - p0[0], p1[1] - p0[1])
    q0 = (p0[0] + d[0] * (k0 + 0.06 * osc), p0[1] + d[1] * (k0 + 0.06 * osc)); q1 = (p0[0] + d[0] * (k1 + 0.06 * osc), p0[1] + d[1] * (k1 + 0.06 * osc))
    arrow(c, q0[0], q0[1], q1[0], q1[1], RED, a, wd, head)

def pic_hook(t, c, g, ui):
    """the slab, cut open along a tendon, with the jack pulling on it"""
    c_ = wcam("hook", t / T1)
    img = warp(still("D"), c_)
    if ui:
        pull(c, c_, "D", ease((t - 0.30) / 0.25), t)
        j = S(c_, "D", "jack_top")
        label(c, spec.get("force", "33,000 LB"), j[0], j[1], *off(j, V("hook", "label", [150, -190])), t - 0.40, color=RED, size=50)
        draw_hook(c)
    return img

def pic_s1(tau, T, c, g, ui):
    """back to before the pour: the tendons lying in the form"""
    c_ = wcam("s1", tau / T)
    k = ease(tau / 0.6)
    img = warp(still("B"), c_)
    if k < 1: img = cv2.addWeighted(warp(still("D"), c_), 1 - k, img, k, 0)
    img = tint(img, M_TENDONS_B, c_, BLUE_BGR, 0.50 * ease((tau - 0.45) / 0.35) * pulse(tau), glow=0.35)
    if ui:
        p = off(S(c_, "B", "anchor"), V("s1", "point", [-230, -31]))          # a point on the tendon that lies in the cut, a little way back from its anchor
        label(c, "TENDON", p[0], p[1], *off(p, V("s1", "label", [70, 250])), tau - 0.55, color=BLUE, size=46)
        draw_card(c, 0, tau)
    return img

def pic_s2(tau, T, c, g, ui):
    """the concrete is poured (the cast slab wipes in across the picture), then the jack pulls"""
    c_ = wcam("s2", tau / T)
    d = ease((tau - 0.10) / V("s2", "pour", 1.1))
    img = reveal_x(warp(still("B"), c_), warp(still("D"), c_), -140 + (W + 280) * d)
    tj = tau - (T_JACK - T2)
    if ui:
        if tj > 0:
            fl = max(0.0, 1 - abs(tj - 0.35) / 0.35)
            outline(c, g, P_JACK, c_, ease(tj / 0.25) * (0.55 + 0.45 * fl), fill=0.05 + 0.18 * fl, glow=0.8)
            pull(c, c_, "D", ease((tj - 0.15) / 0.25), tau)
            j = S(c_, "D", "jack_top")
            label(c, "JACK", j[0], j[1], *off(j, V("s2", "label", [150, -190])), tj - 0.10, color=ORANGE, size=46)
            q = S(c_, "D", "pull_1")
            label(c, spec.get("force", "33,000 LB"), 0, 0, *off(q, V("s2", "force", [-150, 320])), tj - 0.45, color=RED, size=44, dot=False)
        draw_card(c, 1, tau)
    return img

def pic_s3(tau, T, c, g, ui):
    """close on the anchor in the cut: the strand is pulled, then the wedges hold it"""
    c_ = cam("cl_D", V("s3", "zoom", 1.15) + 0.04 * tau / T, V("s3", "at", "anchor"), V("s3", "sx", W / 2), V("s3", "sy", 1150))
    img = warp(still("cl_D"), c_)
    tw_ = tau - (T_WEDGE - T3)
    img = tint(img, M_STRAND, c_, RED_BGR, 0.55 * ease((tau - 0.15) / 0.3) * (1 - ease((tw_ + 0.1) / 0.3)) * pulse(tau), glow=0.3)
    img = tint(img, M_WEDGES, c_, BLUE_BGR, 0.70 * ease(tw_ / 0.3) * pulse(tau), glow=0.5)
    if ui:
        pull(c, c_, "cl_D", ease((tau - 0.15) / 0.25) * (1 - ease((tw_ + 0.1) / 0.3)), tau, V("s3", "k0", 0.0), V("s3", "k1", 1.0), 34, 66, names=("cpull_0", "cpull_1"), shift=V("s3", "pull_shift", [0, -600]))
        if tw_ > 0:
            fl = max(0.0, 1 - abs(tw_ - 0.35) / 0.35)
            outline(c, g, P_WEDGES, c_, ease(tw_ / 0.25) * (0.6 + 0.4 * fl), fill=0.05 + 0.2 * fl)
            p = S(c_, "cl_D", "wedge")
            label(c, "WEDGES", p[0], p[1], *off(p, V("s3", "wedge_label", [-170, -250])), tw_ - 0.10, color=BLUE, size=46)
            q = S(c_, "cl_D", "anchor")
            label(c, "ANCHOR", *off(q, V("s3", "anchor_pt", [0, -130])), *off(q, V("s3", "anchor_label", [190, -330])), tw_ - 0.55, color=ORANGE, size=40)
        draw_card(c, 2, tau)
    return img

def squeeze(c, c_, a, tau, wd=34, head=66):
    """two blue arrows on the slab that face each other"""
    osc = 0.5 + 0.5 * math.sin(tau * 6.0)
    for n0, n1, f0 in V("s4", "arrows", [["sq_a0", "sq_a1", 0.58], ["sq_b1", "top_mid", 0.45]]):      # from the fraction f0 of the way along the line to its end
        a0, a1 = S(c_, "E", n0), S(c_, "E", n1)
        p0 = (a0[0] + (a1[0] - a0[0]) * f0, a0[1] + (a1[1] - a0[1]) * f0); p1 = a1
        d = (p1[0] - p0[0], p1[1] - p0[1])
        arrow(c, p0[0] + d[0] * 0.10 * osc, p0[1] + d[1] * 0.10 * osc, p1[0] + d[0] * 0.10 * osc, p1[1] + d[1] * 0.10 * osc, BLUE, a, wd, head)

def pic_s4(tau, T, c, g, ui):
    """the finished slab, forms gone: the stretched steel squeezes it"""
    c_ = wcam("s4", tau / T)
    img = warp(still("E"), c_)
    img = tint(img, M_SLAB_E, c_, BLUE_BGR, 0.40 * ease((tau - 0.30) / 0.4) * pulse(tau), glow=0.22)
    tt = tau - (T_THIN - T4)
    if ui:
        squeeze(c, c_, ease((tau - 0.40) / 0.25), tau)
        p = S(c_, "E", "top_mid")
        label(c, "SQUEEZED", 0, 0, *off(p, V("s4", "label", [260, 27])), tau - 0.60, color=BLUE, size=48, dot=False)
        if tt > 0:
            q = S(c_, "E", "corner_bot")
            label(c, spec.get("gain", "THINNER, LONGER SPANS"), 0, 0, *off(q, V("s4", "gain", [-120, 195])), tt, color=ORANGE, size=42, dot=False)
        draw_card(c, 3, tau)
    return img

def pic_out(tau, T, c, g, ui):
    """the payoff: the tendon inside the finished slab"""
    c_ = wcam("out", 1.0 - ease(min(1.0, tau / T)))
    img = warp(still("E"), c_)
    img = tint(img, M_T0_E, c_, BLUE_BGR, 0.75 * pulse(tau), glow=0.6)
    if ui:
        outline(c, g, P_T0_E, c_, 0.55 + 0.25 * math.sin(tau * 5.0), fill=0.0, thin=True, glow=1.0)
        p = off(S(c_, "E", "anchor"), V("out", "point", [-230, -31]))
        label(c, "TENDON INSIDE", p[0], p[1], *off(p, V("out", "label", [40, -200])), tau - 0.45, color=BLUE, size=42)      # above the cut, clear of the closing card
        draw_payoff(c, tau)
    return img

BEATS = [(0.0, None), (T1, pic_s1), (T2, pic_s2), (T3, pic_s3), (T4, pic_s4), (T_OUT, pic_out)]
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
