"""Build a "Parts of ..." reel: photoreal stills + part masks + narration -> 1080x1920 video.

Usage:
  python3 -I compose.py <spec.json> <renders_dir> <vo_dir> <out_dir> [frames=t1,t2,...]

  spec.json     title, hook, narration segments and the parts (see specs/parts01-stair.json)
  renders_dir   <shot>.png and <shot>.mask.png from the scene script
  vo_dir        narration from tts.py (hook.wav, p1.wav ..., out1.wav, out2.wav, segments.json)
  out_dir       writes mix.wav, timeline.json, reel.video.mp4 (silent), or frame_<t>.jpg with frames=

Each part: the camera settles on it, a white glow traces it, an orange label points at it,
and the navy card on top gives its name and what it does. The brand look (navy cards,
orange accents, Poppins, logo and @the_section_cut) is the same as the section-cut reels.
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
WHITE = (1, 1, 1)
CARD_X, CARD_Y, CARD_W = 60, 250, 960
FOCUS_Y = 1040            # where a part's centre sits on screen (clear of the card and of Instagram's buttons)
HOOK_Z = spec.get("hook_zoom", 1.0)     # zoom on the hero still during the hook. Above 1, the hero can be framed
OUT_Z = spec.get("outro_zoom", 1.06)    # smaller and lower in its still, so the recap card does not cover its top in the outro
HERO_FX, HERO_FY = spec.get("hero_fx", 0.5), spec.get("hero_fy", 0.62)   # the point of the hero still that a zoom holds in place: move it when the object is off-centre, to keep it clear of the pill
OUT_FY = spec.get("outro_fy", HERO_FY)      # the same for the outro, when the hook zooms in on a tall object: the recap card is taller than the title card, so the object has to sit lower
SAFE_BOTTOM = 1470
HANDLE = "@the_section_cut"                    # the same handle on all three pages
PAGES = "Instagram \u00b7 TikTok \u00b7 YouTube"       # every video names them: on the pill and on the closing card

# ------------------------------------------------------------------ timeline and voice mix
seg = json.load(open(os.path.join(VO, "segments.json")))
dur = {k: v["dur"] for k, v in seg.items()}
sr = seg["hook"]["sr"]
parts = spec["parts"]
gp = {"lead": 0.20, "hook": 0.30, "part": 0.28, "fin": 0.35, "out": 0.30, "tail": 0.70}
gp.update(spec.get("gaps", {}))
A = {}
t = gp["lead"]; A["hook"] = t; t += dur["hook"] + gp["hook"]
for p in parts:
    A[p["key"]] = t; t += dur[p["key"]] + gp["part"]
t += gp["fin"] - gp["part"]
A["out1"] = t; t += dur["out1"] + gp["out"]
A["out2"] = t; t += dur["out2"] + gp["tail"]
LEN = round(t, 2)
S = [A[p["key"]] - 0.10 for p in parts]              # each part's visual start
S_OUT = A["out1"] - 0.15
E = S[1:] + [S_OUT]
T_CTA = A["out2"] - 0.05
NF = int(round(LEN * FPS))

n = int(LEN * sr) + 1
mix = np.zeros(n, dtype=np.float32)
for k, st in A.items():
    x, _ = sf.read(os.path.join(VO, f"{k}.wav"), dtype="float32")
    i = int(st * sr); mix[i:i + len(x)] += x[: max(0, n - i)]
sf.write(os.path.join(OUT, "mix.wav"), mix, sr)
json.dump({"len": LEN, "audio": {k: round(v, 3) for k, v in A.items()}, "part_start": [round(v, 3) for v in S],
           "outro": round(S_OUT, 3), "cta": round(T_CTA, 3)}, open(os.path.join(OUT, "timeline.json"), "w"), indent=1)
print("length", LEN, "frames", NF, flush=True)

# ------------------------------------------------------------------ stills, masks, outlines
# a gentle tone curve: brighter mid greys, a little more contrast
xs = np.arange(256) / 255.0
curve = xs ** 0.92                                         # lift the mid greys
curve = curve + 0.30 * (curve * curve * (3 - 2 * curve) - curve)   # then a mild S for contrast
curve = np.clip(curve * 1.02, 0, 1)
LUT = (curve * 255 + 0.5).astype(np.uint8)

stills, shot_of = {}, {}
def still(name):
    if name not in stills:
        im = cv2.imread(os.path.join(REN, f"{name}.png"), cv2.IMREAD_COLOR)
        if im is None: raise SystemExit(f"missing still {name}")
        stills[name] = cv2.LUT(im, LUT)
    return stills[name]

shots = json.load(open(os.path.join(REN, "shots.json")))
for p in parts:
    im = still(p["shot"]); hs, ws = im.shape[:2]
    mk = p.get("mask", p["shot"])                          # "mask": a mask from another shot with the same camera
    m = cv2.imread(os.path.join(REN, f"{mk}.mask.png"), cv2.IMREAD_COLOR)
    ch = shots[mk].index(p["part"])                        # 0, 1, 2 = red, green, blue
    b = (m[:, :, 2 - ch] > 127).astype(np.uint8)
    other = [c for c in range(3) if c != 2 - ch]
    b[(m[:, :, other[0]] > 127) | (m[:, :, other[1]] > 127)] = 0     # where two parts overlap, neither
    b = cv2.morphologyEx(b, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    cs, _ = cv2.findContours(b, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    cs = [cv2.approxPolyDP(c, 1.2, True).reshape(-1, 2).astype(np.float64) for c in cs if cv2.contourArea(c) > p.get("min_area", 120)]   # "min_area": leave out slivers seen through something in front
    if not cs: raise SystemExit(f"empty mask for {p['part']}")
    p["polys"] = cs
    ys, xs_ = np.nonzero(b)
    x0, x1, y0, y1 = xs_.min(), xs_.max(), ys.min(), ys.max()
    p["bbox"] = (x0, y0, x1, y1)
    cx, cy = xs_.mean(), ys.mean()
    if "anchor" in p:                                       # fraction of the bbox
        cx = x0 + p["anchor"][0] * (x1 - x0); cy = y0 + p["anchor"][1] * (y1 - y0)
    i = np.argmin((xs_ - cx) ** 2 + (ys - cy) ** 2)         # nearest point that is on the part
    p["anchor_px"] = (float(xs_[i]), float(ys[i]))
    # camera: scale and offset that put the part at the focus point
    bw, bh = x1 - x0 + 1, y1 - y0 + 1
    smin = max(W / ws, H / hs)
    s = p.get("zoom") or min(0.70 * W / bw, 0.40 * H / bh)
    s = float(np.clip(s, smin, 1.5))
    fx = p.get("focus", [0.5, 0.5])
    p["cam"] = (s, x0 + fx[0] * bw, y0 + fx[1] * bh, ws, hs)

def cam_at(p, u):
    """(s, tx, ty) for part p at progress u in 0..1: a slow push-in on the focus point."""
    s, cx, cy, ws, hs = p["cam"]
    s = s * (1 + 0.04 * u)
    tx = float(np.clip(W / 2 - s * cx, W - s * ws, 0)); ty = float(np.clip(FOCUS_Y - s * cy, H - s * hs, 0))
    return s, tx, ty

def hero_cam(u, ws, hs, zoom0=1.0, dz=0.06, fx=HERO_FX, fy=HERO_FY):
    s = max(W / ws, H / hs) * (zoom0 + dz * u)
    tx = float(np.clip(W / 2 - s * ws * fx, W - s * ws, 0)); ty = float(np.clip(H * 0.60 - s * hs * fy, H - s * hs, 0))
    return s, tx, ty

def warp(im, cam):
    s, tx, ty = cam
    M = np.float32([[s, 0, tx], [0, s, ty]])
    return cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_CUBIC if s > 1.02 else cv2.INTER_AREA if s < 0.7 else cv2.INTER_LINEAR)

# ------------------------------------------------------------------ drawing helpers (cairo)
def ease(x): x = min(1.0, max(0.0, x)); return x * x * (3 - 2 * x)
def back(x):                                               # pop with a small overshoot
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

def draw_hook(c, tt):
    a = 1.0
    card_frame(c, 330, a)
    lines = spec["hook_lines"]
    y = CARD_Y + 108
    for i, ln in enumerate(lines):
        font(c, 74 if i == len(lines) - 1 else 60, "bold")
        c.set_source_rgba(1, 1, 1, a); c.move_to(W / 2 - tw(c, ln) / 2, y); c.show_text(ln); y += 84
    font(c, 40, "medium"); hint = spec["hook_hint"]
    c.set_source_rgba(*HINT, a); c.move_to(W / 2 - tw(c, hint) / 2, y - 6); c.show_text(hint)
    c.restore()

def draw_part_card(c, k, tau):
    p = parts[k]
    font(c, 40, "medium"); lines = wrap(c, p["def"], CARD_W - 96)
    h = 56 + 76 + 22 + 54 * len(lines) + (58 if p.get("fact") else 0) + 34
    a = ease(tau / 0.16); dy = (1 - ease(tau / 0.2)) * 14
    card_frame(c, h, 1.0)
    # header row: number, name, counter
    bx, by = CARD_X + 48 + 38, CARD_Y + 56 + 36
    badge(c, bx, by + dy, 38, str(k + 1), a)
    cnt = f"{k + 1} / {len(parts)}"; font(c, 34, "semi"); wc = tw(c, cnt)
    size = 68; font(c, size, "bold")
    while tw(c, p["name"]) > CARD_X + CARD_W - 48 - wc - 28 - (bx + 38 + 26) and size > 44:   # a long name is set smaller, so it stays clear of the counter
        size -= 2; font(c, size, "bold")
    c.set_source_rgba(1, 1, 1, a); c.move_to(bx + 38 + 26, by + 25 + dy - (68 - size) * 0.18); c.show_text(p["name"])
    font(c, 34, "semi"); c.set_source_rgba(*HINT, 0.95 * a); c.move_to(CARD_X + CARD_W - 48 - wc, by + 13); c.show_text(cnt)
    y = CARD_Y + 56 + 76 + 22 + 40
    font(c, 40, "medium"); c.set_source_rgba(1, 1, 1, a)
    for ln in lines:
        c.move_to(CARD_X + 48, y + dy); c.show_text(ln); y += 54
    if p.get("fact"):
        font(c, 34, "medium"); c.set_source_rgba(*HINT, a); c.move_to(CARD_X + 48, y + 6 + dy); c.show_text(p["fact"])
    c.restore()

def draw_recap(c, tau):
    a = ease(tau / 0.25)
    rows = (len(parts) + 1) // 2
    h = 64 + 70 + 26 + rows * 84 + 26
    card_frame(c, h, a, (1 - a) * 16)
    size = 62; font(c, size, "bold"); ttl = spec["recap_title"]
    while tw(c, ttl) > CARD_W - 110 and size > 40:           # a long title is set smaller, so it stays inside the card
        size -= 2; font(c, size, "bold")
    c.set_source_rgba(*HINT, a); c.move_to(W / 2 - tw(c, ttl) / 2, CARD_Y + 64 + 44); c.show_text(ttl)
    for i, p in enumerate(parts):
        col, row = divmod(i, rows)
        ai = a * ease((tau - 0.10 - 0.05 * i) / 0.2)
        x = CARD_X + 64 + col * (CARD_W / 2 - 14); y = CARD_Y + 64 + 70 + 26 + row * 84 + 40
        badge(c, x + 30, y, 30, str(i + 1), ai)
        nm = p.get("recap", p["name"]); size = 44; font(c, size, "semi")                                  # "recap": a shorter name for this list, when the full one does not fit its column
        lim = (CARD_W / 2 - 14) - 80 - 34 if col == 0 else CARD_X + CARD_W - 40 - (x + 80)
        while tw(c, nm) > lim and size > 30:                 # and a name that is still too wide is set smaller
            size -= 1; font(c, size, "semi")
        c.set_source_rgba(1, 1, 1, ai); c.move_to(x + 30 + 30 + 20, y + 16 - (44 - size) * 0.3); c.show_text(nm)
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

def label_layout(p, cam, c):
    """where the orange label sits for this part (screen px), fixed for the whole part"""
    s, tx, ty = cam
    ax, ay = p["anchor_px"][0] * s + tx, p["anchor_px"][1] * s + ty
    x0, y0, x1, y1 = p["bbox"]
    font(c, 46, "bold"); w = tw(c, p["name"].upper()) + 76; h = 84
    side = p.get("label", "above")
    off = p.get("label_gap", 120)
    if side == "above": lx, ly = ax, min(ay, y0 * s + ty + 20) - off
    elif side == "below": lx, ly = ax, max(ay, y1 * s + ty - 20) + off
    elif side == "left": lx, ly = ax - off - w / 2, ay
    else: lx, ly = ax + off + w / 2, ay
    lx += p.get("label_dx", 0); ly += p.get("label_dy", 0)
    lx = float(np.clip(lx, 40 + w / 2, W - 40 - w / 2)); ly = float(np.clip(ly, 640, SAFE_BOTTOM - 140))   # clear of the pill, which is 92 px tall
    return lx, ly, w, h

def draw_highlight(c, g, p, cam, tau, lab):
    """outline + soft fill on the part, leader line and label. g is the quarter-size glow context."""
    s, tx, ty = cam
    a_line = ease((tau - 0.08) / 0.25)
    flash = max(0.0, 1 - abs(tau - 0.30) / 0.30)
    thin = p.get("thin", len(p["polys"]) > 4)
    a_fill = (0.10 if thin else 0.13) * a_line + (0.16 if thin else 0.26) * flash + 0.025 * math.sin(tau * 3.2) * a_line
    for ctx, k in ((c, 1.0), (g, 0.25)):
        ctx.new_path()
        for poly in p["polys"]:
            q = (poly * s + (tx, ty)) * k
            ctx.move_to(*q[0])
            for pt in q[1:]: ctx.line_to(*pt)
            ctx.close_path()
        if ctx is c:
            c.set_source_rgba(1, 1, 1, a_fill); c.fill_preserve()
            c.set_line_join(cairo.LINE_JOIN_ROUND); c.set_line_width(2.5 if thin else 4.5); c.set_source_rgba(1, 1, 1, a_line); c.stroke()
        else:
            g.set_line_width(1.2 if thin else 2.4); g.set_source_rgba(1, 1, 1, (0.55 if thin else 1.0) * a_line * p.get("glow", 1.0)); g.stroke()   # "glow": below 1 turns the glow down, for a white part or lines close together
    # leader + label
    lx, ly, w, h = lab
    ax, ay = p["anchor_px"][0] * s + tx, p["anchor_px"][1] * s + ty
    grow = ease((tau - 0.22) / 0.22)
    if grow > 0:
        # start the line at the label's edge nearest the anchor
        dx, dy = ax - lx, ay - ly
        if abs(dx) * h > abs(dy) * w: ex, ey = lx + math.copysign(w / 2, dx), ly + dy * (w / 2) / max(abs(dx), 1e-6)
        else: ex, ey = lx + dx * (h / 2) / max(abs(dy), 1e-6), ly + math.copysign(h / 2, dy)
        mx, my = ax + (ex - ax) * grow, ay + (ey - ay) * grow
        c.set_line_cap(cairo.LINE_CAP_ROUND)
        c.set_source_rgba(1, 1, 1, 0.95); c.set_line_width(10); c.move_to(ax, ay); c.line_to(mx, my); c.stroke()
        c.set_source_rgba(*NAVY, 1); c.set_line_width(5); c.move_to(ax, ay); c.line_to(mx, my); c.stroke()
        c.set_source_rgba(1, 1, 1, 1); c.arc(ax, ay, 15, 0, 2 * math.pi); c.fill()
        c.set_source_rgba(*ORANGE, 1); c.arc(ax, ay, 10, 0, 2 * math.pi); c.fill()
    pop = (tau - 0.36) / 0.24
    if pop > 0:
        sc = back(pop); a = ease(pop * 2)
        c.save(); c.translate(lx, ly); c.scale(sc, sc)
        shadow(c, -w / 2, -h / 2, w, h, h / 2, 0.22 * a)
        c.set_source_rgba(1, 1, 1, a); rrect(c, -w / 2 - 5, -h / 2 - 5, w + 10, h + 10, h / 2 + 5); c.fill()
        c.set_source_rgba(*ORANGE, a); rrect(c, -w / 2, -h / 2, w, h, h / 2); c.fill()
        font(c, 46, "bold"); s_ = p["name"].upper(); ex = c.text_extents(s_)
        c.set_source_rgba(1, 1, 1, a); c.move_to(-ex[2] / 2 - ex[0], -ex[3] / 2 - ex[1]); c.show_text(s_)
        c.restore()

# ------------------------------------------------------------------ one frame
_ui_raw = bytearray(W * H * 4)
ui_buf = np.frombuffer(_ui_raw, np.uint8).reshape(H, W, 4)
ui_surf = cairo.ImageSurface.create_for_data(_ui_raw, cairo.FORMAT_ARGB32, W, H, W * 4)
gw, gh = W // 4, H // 4
_g_raw = bytearray(gw * gh * 4)
g_buf = np.frombuffer(_g_raw, np.uint8).reshape(gh, gw, 4)
g_surf = cairo.ImageSurface.create_for_data(_g_raw, cairo.FORMAT_ARGB32, gw, gh, gw * 4)
labels = {}

def part_index(t):
    k = 0
    for i, s0 in enumerate(S):
        if t >= s0: k = i
    return k

def frame(t):
    ui_buf[:] = 0; g_buf[:] = 0
    c = cairo.Context(ui_surf); g = cairo.Context(g_surf)
    hero = still(spec["hero"]); hh, hw = hero.shape[:2]
    glow = False
    if t < S[0]:                                           # hook: the whole stair and the question
        img = warp(hero, hero_cam(t / S[0], hw, hh, zoom0=HOOK_Z))
        draw_hook(c, t)
    elif t < S_OUT:
        k = part_index(t); p = parts[k]; tau = t - S[k]; u = tau / (E[k] - S[k])
        cam = cam_at(p, u)
        prev = parts[k - 1] if k > 0 else None
        same = prev is not None and prev["shot"] == p["shot"]
        if same:                                           # glide from the last part's framing
            a = ease(tau / 0.55); pc = cam_at(prev, 1.0); cam = tuple(pc[i] + (cam[i] - pc[i]) * a for i in range(3))
        img = warp(still(p["shot"]), cam)
        if not same and tau < 0.2:                         # quick dissolve between camera angles
            if prev is None: old = warp(hero, hero_cam(1.0, hw, hh, zoom0=HOOK_Z))
            else: old = warp(still(prev["shot"]), cam_at(prev, 1.0))
            img = cv2.addWeighted(old, 1 - tau / 0.2, img, tau / 0.2, 0)
        if k not in labels: labels[k] = label_layout(p, cam_at(p, 0.5), c)
        draw_highlight(c, g, p, cam, tau, labels[k]); glow = True
        draw_part_card(c, k, tau)
    else:                                                  # outro: recap, then save/send + follow
        tau = t - S_OUT
        img = warp(hero, hero_cam(min(1.0, tau / (LEN - S_OUT)), hw, hh, zoom0=OUT_Z, dz=1.0 - OUT_Z, fy=OUT_FY))
        if tau < 0.2:
            old = warp(still(parts[-1]["shot"]), cam_at(parts[-1], 1.0)); img = cv2.addWeighted(old, 1 - tau / 0.2, img, tau / 0.2, 0)
        draw_recap(c, tau)
        if t >= T_CTA: draw_cta(c, t - T_CTA)
    if t < T_CTA: draw_handle(c)
    ui_surf.flush(); g_surf.flush()
    if glow:                                               # white glow around the outline, blurred at quarter size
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
