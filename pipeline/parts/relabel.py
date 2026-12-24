"""Put the three-page label on a video that is already finished.

Usage:
  python3 -I relabel.py <in.mp4> <spec.json> <out.mp4> [pill=narrow] [frames=t1,t2,...]

  in.mp4      a finished video made with compose.py or compose_balcony.py (its sound is kept as it is)
  spec.json   that video's words; only "cta" is read (the orange line on the closing card)
  out.mp4     the same video with the new label; with frames= it writes <out>.frame_<t>.jpg instead
  pill=narrow the pill with a small logo beside the handle: 404 px wide instead of 484. For an old video
              in which a label sits just right of the old pill (the script says so when it finds one)

From December 24, 2026 every video names the three pages the owner posts on: Instagram, TikTok and
YouTube, all under @the_section_cut. compose.py and compose_balcony.py draw that themselves. This script
is for a video made before that date and about to be posted again (for example an Instagram hit going
to YouTube and TikTok): it covers the old "@the_section_cut" pill with the new two-line one, and the old
closing card with the new three-line one, and leaves every other pixel alone.

It finds the frame where the closing card starts by itself: that is the frame where the old pill goes.
It does not work on the flat section-cut videos made with render.mjs (they have no pill, and their
closing card sits lower): for those, change the scene file and render again.
"""
import sys, os, json, math, subprocess
import numpy as np, cv2, cairocffi as cairo

SRC, SPEC, DST = sys.argv[1:4]
FRAMES, NARROW = None, False
for a in sys.argv[4:]:
    if a.startswith("frames="): FRAMES = [float(x) for x in a[7:].split(",")]
    if a == "pill=narrow": NARROW = True
HERE = os.path.dirname(os.path.abspath(__file__))
spec = json.load(open(SPEC))
LOGO = spec.get("logo") or os.path.join(HERE, "..", "assets", "logo.png")

W, H, FPS = 1080, 1920, 30
NAVY = (0x14 / 255, 0x1B / 255, 0x34 / 255)
ORANGE = (0xF7 / 255, 0x94 / 255, 0x1D / 255)
HINT = (0xFF / 255, 0xC5 / 255, 0x6B / 255)
SAFE_BOTTOM = 1470
HANDLE = "@the_section_cut"
PAGES = "Instagram \u00b7 TikTok \u00b7 YouTube"

# ------------------------------------------------------------------ drawing helpers (the same as compose.py)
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
    fam = {"bold": "Poppins", "medium": "Poppins Medium"}[weight]
    c.select_font_face(fam, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD if weight == "bold" else cairo.FONT_WEIGHT_NORMAL)
    c.set_font_size(size)

def tw(c, s): return c.text_extents(s)[4]

def shadow(c, x, y, w, h, r, a=0.20):
    for i, k in enumerate((14, 9, 5)):
        c.set_source_rgba(0.03, 0.05, 0.12, a * (0.25 + 0.2 * i)); rrect(c, x - k / 2, y + 8 - k / 2, w + k, h + k, r + k / 2); c.fill()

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

# ------------------------------------------------------------------ the label (keep in step with compose.py)
def draw_cta(c, tau, a=None):
    """closing card: save or send, follow, and the three pages"""
    if a is None: a = ease(tau / 0.25)
    sc = 0.9 + 0.1 * back(tau / 0.3)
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

def pill_box(c):
    font(c, 30, "medium"); w1 = tw(c, HANDLE); font(c, 25, "medium"); w2 = tw(c, PAGES)
    if NARROW: return 48, SAFE_BOTTOM - 92, 20 + max(34 + 10 + w1, w2) + 24, 92
    return 48, SAFE_BOTTOM - 92, 14 + 64 + 16 + max(w1, w2) + 30, 92

def draw_handle_narrow(c):
    """the same words with a small logo beside the handle, for an old video with a label close to the pill"""
    x, y, w, h = pill_box(c)
    c.set_source_rgba(*NAVY, 1.0); rrect(c, x, y, w, h, 32); c.fill()
    c.save(); c.translate(x + 20, y + 13); c.scale(34 / 104, 34 / 104); rrect(c, 0, 0, 104, 104, 22); c.clip()
    c.set_source_surface(logo_surface(), 0, 0); c.paint(); c.restore()
    font(c, 30, "medium"); c.set_source_rgba(1, 1, 1, 1); c.move_to(x + 20 + 34 + 10, y + 41); c.show_text(HANDLE)
    font(c, 25, "medium"); c.set_source_rgba(*HINT, 1); c.move_to(x + 20, y + 75); c.show_text(PAGES)

def draw_handle(c, a=0.9, solid=False):
    """logo, handle and the three pages, bottom left, on every frame before the closing card"""
    if NARROW: return draw_handle_narrow(c)
    x, y, w, h = pill_box(c)
    c.set_source_rgba(*NAVY, 1.0 if solid else 0.82 * a); rrect(c, x, y, w, h, 32); c.fill()
    c.save(); c.translate(x + 14, y + 14); c.scale(64 / 104, 64 / 104); rrect(c, 0, 0, 104, 104, 22); c.clip()
    c.set_source_surface(logo_surface(), 0, 0); c.paint_with_alpha(1.0 if solid else a); c.restore()
    font(c, 30, "medium"); c.set_source_rgba(1, 1, 1, 1.0 if solid else a); c.move_to(x + 14 + 64 + 16, y + 41); c.show_text(HANDLE)
    font(c, 25, "medium"); c.set_source_rgba(*HINT, 1.0 if solid else a); c.move_to(x + 14 + 64 + 16, y + 75); c.show_text(PAGES)

# ------------------------------------------------------------------ where the old closing card starts
def old_logo_patch():
    """the old pill's logo as it was drawn: 44 px, at (60, 1416)"""
    im = cv2.imread(LOGO, cv2.IMREAD_UNCHANGED)
    return cv2.cvtColor(cv2.resize(im[:, :, :3], (44, 44), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY).astype(np.float32)

def find_cta(path):
    """also looks at the strip the new pill adds around the old one: a label there would end up under the pill"""
    cap = cv2.VideoCapture(path); ref = old_logo_patch()[6:38, 6:38]; ref = ref - ref.mean()
    _c = cairo.Context(cairo.ImageSurface(cairo.FORMAT_ARGB32, 8, 8)); px, py, pw, ph = (int(round(v)) for v in pill_box(_c))
    n, first_gone, seen, hit = 0, None, 0, []
    while True:
        ok, fr = cap.read()
        if not ok: break
        roi = cv2.cvtColor(fr[1422:1454, 66:98], cv2.COLOR_BGR2GRAY).astype(np.float32); roi -= roi.mean()
        ncc = float((roi * ref).sum() / (np.sqrt((roi ** 2).sum() * (ref ** 2).sum()) + 1e-6))
        if ncc > 0.6:
            seen += 1; first_gone = None
            hsv = cv2.cvtColor(fr[py:py + ph, px:px + pw], cv2.COLOR_BGR2HSV)
            vivid = (hsv[:, :, 1] > 140) & (hsv[:, :, 2] > 140)          # label colours: orange, red, blue
            vivid[1406 - py:, :410 - px] = False                         # the old pill itself (its logo is orange)
            if int(vivid.sum()) > 120: hit.append(n)
        elif first_gone is None: first_gone = n
        n += 1
    cap.release()
    if hit:
        print(f"CHECK: something coloured sits where the new pill goes, {hit[0] / FPS:.2f} s to {hit[-1] / FPS:.2f} s ({len(hit)} frames)."
              + ("" if NARROW else " Try pill=narrow.") + " Look at those frames before posting.")
    if seen < n * 0.5 or first_gone is None or first_gone < n * 0.6:
        raise SystemExit(f"could not find the old pill and closing card (pill seen in {seen} of {n} frames, gone from frame {first_gone})")
    return n, first_gone

NF, N_CTA = find_cta(SRC)
print(f"{NF} frames; closing card from frame {N_CTA} ({N_CTA / FPS:.2f} s)")

_ui_raw = bytearray(W * H * 4)
ui_buf = np.frombuffer(_ui_raw, np.uint8).reshape(H, W, 4)
ui_surf = cairo.ImageSurface.create_for_data(_ui_raw, cairo.FORMAT_ARGB32, W, H, W * 4)

def overlay(img, i):
    ui_buf[:] = 0
    c = cairo.Context(ui_surf)
    if i < N_CTA: draw_handle(c, solid=True)               # solid, so the old pill under it cannot show through
    else:
        tau = (i - N_CTA) / FPS
        draw_cta(c, tau, a=ease(tau / 0.10))               # the same pop as the old card, but solid sooner, so it hides it
    ui_surf.flush()
    y0 = 1200                                              # nothing is drawn above this line
    inv = 255 - ui_buf[y0:, :, 3]
    part = cv2.multiply(img[y0:], cv2.merge([inv, inv, inv]), scale=1 / 255.0)
    img[y0:] = cv2.add(part, ui_buf[y0:, :, :3])
    return img

cap = cv2.VideoCapture(SRC)
if FRAMES:
    for tt in FRAMES:
        i = int(round(tt * FPS)); cap.set(cv2.CAP_PROP_POS_FRAMES, i); ok, fr = cap.read()
        if not ok: raise SystemExit(f"no frame at {tt}")
        cv2.imwrite(f"{DST}.frame_{tt:05.2f}.jpg", overlay(fr, i), [cv2.IMWRITE_JPEG_QUALITY, 92])
    print("frames written")
else:
    tmp = DST + ".part.mp4"
    ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                           "-i", SRC, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
                           "-c:a", "copy", "-movflags", "+faststart", tmp], stdin=subprocess.PIPE)
    i = 0
    while True:
        ok, fr = cap.read()
        if not ok: break
        ff.stdin.write(cv2.cvtColor(overlay(fr, i), cv2.COLOR_BGR2RGB).tobytes()); i += 1
    ff.stdin.close()
    if ff.wait() != 0: raise SystemExit("ffmpeg failed")
    os.replace(tmp, DST)
    print(f"video written: {i} frames")
