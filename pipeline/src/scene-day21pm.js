/* The Section Cut — Day 21 PM scene: What the tuned mass damper in Taipei 101 does. Taipei 101 is over 500 meters tall, and
   typhoon winds make it sway; so a giant steel ball hangs near the top, on cables from the 92nd floor; when the tower sways
   one way, the heavy ball lags behind and holds it back; giant shock absorbers turn that motion into heat; the ball cuts the
   tower's sway by up to 40 percent (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. One picture with two parts: the tower at the left, swaying, and a large window at
   the right that shows floors 87 to 92 cut open, with the ball on its cables and two of its dampers. The sway is drawn many
   times larger than it is, and the ball is drawn larger against the floors than it is. Not to scale. Everything that matters
   stays above y = 1620; below that the Instagram caption covers it. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA',
  slate: '#3A4462', slateL: '#5B6688', metal: '#C9CFDA', metalD: '#8792A8',
  hot: '#FF4B2B', green: '#2FB673', cold: '#2E7FD9',
  glass: '#56BDB1', glassD: '#3D9E93', glassDD: '#1F6F67', glassL: '#9FE0D8',
  gold: '#F6BE3A', goldD: '#B97F10', goldL: '#FFE08A',
  inside: '#EEF2F7', insideD: '#D5DDE8', skyIn: '#CDEBFC',
  city: '#B5D5EC', cityD: '#9FC6E2', grass: '#6CBF4B', grassL: '#93D276',
  shirt: '#35B0A8'
};
const FONT = "Poppins, 'Inter', sans-serif";

/* ---------- helpers ---------- */
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const f1 = v => v.toFixed(1);
const pts = a => a.map(p => f1(p[0]) + ',' + f1(p[1])).join(' ');

/* ---------- geometry (screen coordinates) ---------- */
const TX = 215, GY = 1560;                              // the middle of the tower, the ground
const TTOP = 730;                                       // the tip of the spire
const ZX0 = 430, ZX1 = 1040, ZY0 = 670, ZY1 = 1450;     // the large window on floors 87 to 92
const CX = 735, CY = 1118, R = 110;                     // the ball at rest
const FXL = 494, FXR = 976;                             // the inside faces of the glass walls
const SLT = ZY0 + 70, SLB = 1380;                       // the underside of the 92nd floor, the top of the 87th floor
const STUBS = [868, 996, 1124, 1252];                   // the floors in between, seen at their edges
const PERIOD = 2.6;                                     // seconds for one sway, back and forth
const CAB = [-(R + 26), -(R + 10), R + 10, R + 26];     // where the cables hang

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="700" fill="#000"/><rect x="-100" y="600" width="1300" height="30" fill="url(#fade${id})"/><rect x="-100" y="630" width="1300" height="1500" fill="#fff"/></mask>
  <clipPath id="zc${id}"><rect x="${ZX0}" y="${ZY0}" width="${ZX1 - ZX0}" height="${ZY1 - ZY0}" rx="28"/></clipPath>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}
function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

/* ---------- labels and marks ---------- */
function label(id, x, y, text, a, sc, opt = {}) {
  if (a <= 0.01) return '';
  const size = opt.size ?? 26, w = opt.w ?? (text.length * size * 0.56 + 44), h = size * 1.7;
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${opt.fill ?? '#fff'}" ${opt.fill ? 'stroke="#fff" stroke-width="3"' : `stroke="${C.navy}" stroke-width="3"`} filter="url(#soft${id})"/><text x="0" y="${size * 0.35}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${opt.c ?? C.navy}">${esc(text)}</text></g>`;
}
function leader(x0, y0, x1, y1, a) {
  if (a <= 0.01) return '';
  return `<g opacity="${a.toFixed(2)}"><line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(x1)}" y2="${f1(y1)}" stroke="#fff" stroke-width="9" stroke-linecap="round"/><line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(x1)}" y2="${f1(y1)}" stroke="${C.navy}" stroke-width="4.5" stroke-linecap="round"/><circle cx="${f1(x1)}" cy="${f1(y1)}" r="7" fill="${C.navy}" stroke="#fff" stroke-width="3"/></g>`;
}
function check(x, y, a, sc) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="33" fill="#fff"/><circle r="28" fill="${C.green}"/><path d="M-13,1 L-4,10 L13,-9" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}
function cross(x, y, a, sc) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="33" fill="#fff"/><circle r="28" fill="${C.hot}"/><path d="M-11,-11 L11,11 M11,-11 L-11,11" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/></g>`;
}
/* an arrow from (x0,y0) to (x1,y1), the head at (x1,y1) */
function arrow(x0, y0, x1, y1, a, col = C.orange) {
  if (a <= 0.01) return '';
  const L = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI, hx = L - 30;
  if (L < 34) return '';
  return `<g opacity="${a.toFixed(2)}" transform="translate(${f1(x0)},${f1(y0)}) rotate(${ang.toFixed(2)})"><line x1="0" y1="0" x2="${f1(hx)}" y2="0" stroke="#fff" stroke-width="18" stroke-linecap="round"/><polygon points="${f1(L + 5)},0 ${f1(hx - 4)},-25 ${f1(hx - 4)},25" fill="#fff" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><line x1="0" y1="0" x2="${f1(hx)}" y2="0" stroke="${col}" stroke-width="10" stroke-linecap="round"/><polygon points="${f1(L + 3)},0 ${f1(hx - 2)},-21 ${f1(hx - 2)},21" fill="${col}"/></g>`;
}
/* a small arrowhead at (x,y), pointing along ang (radians) */
function head(x, y, ang, col, a = 1) {
  if (a <= 0.01) return '';
  return `<g opacity="${a.toFixed(2)}" transform="translate(${f1(x)},${f1(y)}) rotate(${(ang * 180 / Math.PI).toFixed(1)})"><polygon points="20,0 -14,-19 -14,19" fill="#fff" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><polygon points="18,0 -12,-16 -12,16" fill="${col}"/></g>`;
}

function speckle(r, x0, y0, w, h, n) {
  let s = '';
  for (let i = 0; i < n; i++) s += `<circle cx="${f1(x0 + r() * w)}" cy="${f1(y0 + r() * h)}" r="${f1(1.5 + r() * 3)}" fill="${r() > 0.5 ? C.concreteD : C.concreteL}"/>`;
  return s;
}

/* ---------- the city and the tower ---------- */
const CITY = (() => {
  const r = rng(404); let s = '';
  for (let x = -20; x < 1100; ) { const w = 44 + r() * 60, h = 30 + r() * 110; s += `<rect x="${f1(x)}" y="${f1(GY - h)}" width="${f1(w)}" height="${f1(h)}" fill="${r() > 0.5 ? C.city : C.cityD}"/>`; x += w + 4 + r() * 22; }
  s += `<rect x="-20" y="${GY}" width="1120" height="400" fill="${C.grassL}"/>`;
  for (let i = 0; i < 5; i++) s += `<rect x="-20" y="${GY + 52 + i * 76}" width="1120" height="38" fill="${C.grass}" opacity=".22"/>`;
  s += `<polygon points="${TX - 20},${GY} ${TX + 20},${GY} ${TX + 190},1940 ${TX - 150},1940" fill="#DDEBCF"/>`;
  s += `<rect x="-20" y="${GY}" width="1120" height="16" fill="${C.grass}"/>`;
  for (let i = 0; i < 16; i++) { const x = 20 + r() * 1040, rr = 13 + r() * 12; if (Math.abs(x - TX) < 110) continue; s += `<circle cx="${f1(x)}" cy="${f1(GY - rr * 0.5)}" r="${f1(rr)}" fill="${r() > 0.5 ? C.grass : '#4E9E33'}"/>`; }
  return s;
})();
/* the left half of the tower's outline, from the ground up: [half width, y] */
const PROFILE = (() => {
  const p = [[78, GY], [60, 1380]];
  for (let k = 0; k < 8; k++) { p.push([50, 1380 - k * 56]); p.push([62, 1324 - k * 56]); }
  p.push([40, 932], [34, 888], [24, 888], [24, 862], [14, 862], [14, 840], [5, 840], [5, 760], [0, TTOP]);
  return p;
})();
const OUTLINE = PROFILE.map(p => `${TX - p[0]},${p[1]}`).concat(PROFILE.slice().reverse().map(p => `${TX + p[0]},${p[1]}`)).join(' ');
const TOWER = (() => {
  let s = `<polygon points="${OUTLINE}" fill="${C.glass}" stroke="${C.glassDD}" stroke-width="4" stroke-linejoin="round"/>`;
  // the base
  s += `<polygon points="${TX - 78},${GY} ${TX + 78},${GY} ${TX + 60},1380 ${TX - 60},1380" fill="${C.glassD}" stroke="${C.glassDD}" stroke-width="4" stroke-linejoin="round"/>`;
  for (let y = 1410; y < GY - 30; y += 30) { const hw = 60 + (y - 1380) / 180 * 18; s += `<line x1="${f1(TX - hw + 5)}" y1="${y}" x2="${f1(TX + hw - 5)}" y2="${y}" stroke="${C.glassDD}" stroke-width="2.5" opacity=".6"/>`; }
  s += `<rect x="${TX - 16}" y="${GY - 34}" width="32" height="34" rx="3" fill="${C.navy2}"/>`;
  // eight sections, each wider at its top
  for (let k = 0; k < 8; k++) {
    const yb = 1380 - k * 56, yt = yb - 56;
    s += `<polygon points="${TX - 50},${yb} ${TX + 50},${yb} ${TX + 62},${yt} ${TX - 62},${yt}" fill="${C.glass}" stroke="${C.glassDD}" stroke-width="3.5" stroke-linejoin="round"/>`;
    s += `<polygon points="${TX - 50},${yb} ${TX - 30},${yb} ${TX - 40},${yt} ${TX - 62},${yt}" fill="${C.glassL}" opacity=".55"/>`;
    for (let j = 1; j < 4; j++) { const y = yb - j * 14, hw = 50 + j * 3; s += `<line x1="${TX - hw + 4}" y1="${y}" x2="${TX + hw - 4}" y2="${y}" stroke="${C.glassDD}" stroke-width="2" opacity=".5"/>`; }
    s += `<rect x="${TX - 64}" y="${yt - 3}" width="128" height="7" rx="3" fill="${C.glassD}" stroke="${C.glassDD}" stroke-width="2"/>`;
  }
  // the top and the spire
  s += `<polygon points="${TX - 40},932 ${TX + 40},932 ${TX + 34},888 ${TX - 34},888" fill="${C.glassD}" stroke="${C.glassDD}" stroke-width="3.5" stroke-linejoin="round"/>`;
  s += `<rect x="${TX - 24}" y="862" width="48" height="26" fill="${C.glass}" stroke="${C.glassDD}" stroke-width="3.5"/><rect x="${TX - 14}" y="840" width="28" height="22" fill="${C.glassD}" stroke="${C.glassDD}" stroke-width="3.5"/>`;
  s += `<rect x="${TX - 5}" y="760" width="10" height="80" fill="${C.metal}" stroke="${C.slate}" stroke-width="3"/><line x1="${TX}" y1="760" x2="${TX}" y2="${TTOP}" stroke="${C.slate}" stroke-width="4" stroke-linecap="round"/>`;
  return s;
})();
/* k: how far the tower leans (sideways shift per pixel of height); rel: where the ball is in its window; glow: the window glows */
const lean = k => `matrix(1,0,${(-k).toFixed(5)},1,${(k * GY).toFixed(2)},0)`;
function tower(k, rel, glow) {
  let w = '';
  if (glow > 0.01) w += `<rect x="${TX - 46}" y="928" width="92" height="64" rx="12" fill="${C.orange}" opacity="${(glow * 0.8).toFixed(2)}"/>`;
  w += `<rect x="${TX - 34}" y="938" width="68" height="44" rx="5" fill="${C.inside}" stroke="#fff" stroke-width="4"/><line x1="${TX - 12}" y1="940" x2="${f1(TX - 6 + rel)}" y2="962" stroke="${C.navy}" stroke-width="2"/><line x1="${TX + 12}" y1="940" x2="${f1(TX + 6 + rel)}" y2="962" stroke="${C.navy}" stroke-width="2"/><circle cx="${f1(TX + rel)}" cy="963" r="11" fill="${C.gold}" stroke="${C.goldD}" stroke-width="3"/>`;
  return `<g transform="${lean(k)}">${TOWER}${w}</g>`;
}
function ghost(k, a) {
  if (a <= 0.01) return '';
  return `<polygon points="${OUTLINE}" transform="${lean(k)}" fill="${C.hot}" fill-opacity=".10" stroke="${C.hot}" stroke-width="4" stroke-dasharray="12 10" stroke-linejoin="round" opacity="${a.toFixed(2)}"/>`;
}
function wind(t, a) {
  if (a <= 0.01) return '';
  let s = '';
  for (let i = 0; i < 12; i++) {
    const u = (t * 0.55 + i * 0.381) % 1, x = -80 + u * 560, y = 690 + ((i * 197) % 800), L = 70 + (i % 4) * 22;
    s += `<line x1="${f1(x)}" y1="${y}" x2="${f1(x + L)}" y2="${y}" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity="${(a * 0.8 * Math.sin(Math.PI * u)).toFixed(2)}"/>`;
  }
  return s;
}

/* ---------- floors 87 to 92, cut open ---------- */
function figure(x, y, col) {
  return `<rect x="${x - 7}" y="${y - 18}" width="14" height="18" rx="4" fill="${C.navy}"/><rect x="${x - 9}" y="${y - 42}" width="18" height="28" rx="8" fill="${col}"/><circle cx="${x}" cy="${y - 51}" r="9" fill="#EDB98F"/>`;
}
const ROOM = (() => {
  const r = rng(101); let s = '';
  s += `<rect x="${FXL}" y="${ZY0 - 40}" width="${FXR - FXL}" height="${ZY1 - ZY0 + 80}" fill="${C.inside}"/>`;
  for (let x = FXL + 62; x < FXR - 20; x += 60) s += `<line x1="${x}" y1="${SLT}" x2="${x}" y2="${SLB}" stroke="${C.insideD}" stroke-width="3"/>`;
  for (const x of [FXL - 14, FXR]) s += `<rect x="${x}" y="${ZY0 - 40}" width="14" height="${ZY1 - ZY0 + 80}" fill="${C.glass}" stroke="${C.glassDD}" stroke-width="3"/>`;
  for (const y of STUBS) {
    s += `<rect x="${FXL - 14}" y="${y}" width="76" height="14" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="3"/><rect x="${FXR - 62}" y="${y}" width="76" height="14" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="3"/>`;
    s += `<path d="M${FXL + 58},${y} v-32 M${FXL + 4},${y - 32} h54 M${FXR - 58},${y} v-32 M${FXR - 4},${y - 32} h-54" fill="none" stroke="${C.slate}" stroke-width="4" stroke-linecap="round"/>`;
  }
  s += `<rect x="${FXL - 14}" y="${ZY0 - 40}" width="${FXR - FXL + 28}" height="110" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>` + speckle(r, FXL - 6, ZY0 + 6, FXR - FXL + 12, 58, 60);
  s += `<rect x="${FXL - 14}" y="${SLB}" width="${FXR - FXL + 28}" height="${ZY1 + 40 - SLB}" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>` + speckle(r, FXL - 6, SLB + 6, FXR - FXL + 12, 58, 60);
  for (const dx of CAB) s += `<rect x="${CX + dx - 7}" y="${SLT}" width="14" height="12" fill="${C.slate}"/>`;
  for (const dx of [-230, 230]) s += `<path d="M${CX + dx - 30},${SLB} h60 l-12,-20 h-36 z" fill="${C.slate}" stroke="${C.navy}" stroke-width="3" stroke-linejoin="round"/>`;
  s += figure(FXL + 28, 1252, C.shirt) + figure(FXR - 26, 1124, C.orangeD) + figure(FXR - 40, 1252, C.slateL);
  return s;
})();
/* one damper, from the floor (x0,y0) to the cradle under the ball (x1,y1): a cylinder and a rod that slides in it */
function piston(x0, y0, x1, y1, glow, heat, t, k) {
  const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L, LC = 150;
  const mx = x0 + ux * LC, my = y0 + uy * LC;
  let s = '';
  if (glow > 0.01) s += `<line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(mx)}" y2="${f1(my)}" stroke="${C.hot}" stroke-width="62" stroke-linecap="round" opacity="${(glow * 0.45).toFixed(2)}"/>`;
  s += `<line x1="${f1(x0 + ux * (LC - 30))}" y1="${f1(y0 + uy * (LC - 30))}" x2="${f1(x1)}" y2="${f1(y1)}" stroke="${C.navy}" stroke-width="16" stroke-linecap="round"/><line x1="${f1(x0 + ux * (LC - 30))}" y1="${f1(y0 + uy * (LC - 30))}" x2="${f1(x1)}" y2="${f1(y1)}" stroke="${C.metal}" stroke-width="9" stroke-linecap="round"/>`;
  s += `<line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(mx)}" y2="${f1(my)}" stroke="${C.navy}" stroke-width="36"/><line x1="${f1(x0 + ux * 4)}" y1="${f1(y0 + uy * 4)}" x2="${f1(mx - ux * 4)}" y2="${f1(my - uy * 4)}" stroke="${glow > 0.3 ? '#E8694A' : C.slateL}" stroke-width="28"/>`;
  s += `<line x1="${f1(x0 + ux * 22 - uy * 8)}" y1="${f1(y0 + uy * 22 + ux * 8)}" x2="${f1(mx - ux * 22 - uy * 8)}" y2="${f1(my - uy * 22 + ux * 8)}" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".45"/>`;
  s += `<circle cx="${f1(x0)}" cy="${f1(y0)}" r="13" fill="${C.metal}" stroke="${C.navy}" stroke-width="4"/><circle cx="${f1(x1)}" cy="${f1(y1)}" r="11" fill="${C.metal}" stroke="${C.navy}" stroke-width="4"/>`;
  if (heat > 0.01) for (let i = 0; i < 3; i++) {
    const u = (t * 0.7 + i / 3) % 1, q = 0.25 + 0.25 * i, px = x0 + ux * LC * q - k * 22, py = y0 + uy * LC * q - 26 - 70 * u, w = 9 * Math.sin(t * 5 + i * 2);
    const d = `M${f1(px)},${f1(py)} q${f1(-12 + w)},-14 0,-28 t0,-28`, al = (heat * Math.sin(Math.PI * u)).toFixed(2);
    s += `<path d="${d}" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity="${al}"/><path d="${d}" fill="none" stroke="${C.hot}" stroke-width="6" stroke-linecap="round" opacity="${al}"/>`;
  }
  return s;
}
function ballSvg(cx, cy, glow) {
  let s = '';
  if (glow > 0.01) s += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${R + 24}" fill="${C.orange}" opacity="${(glow * 0.55).toFixed(2)}"/>`;
  s += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${R}" fill="${C.gold}" stroke="${C.goldD}" stroke-width="5"/>`;
  s += `<path d="M${f1(cx - R + 3)},${f1(cy)} A${R - 3},${R - 3} 0 0 0 ${f1(cx + R - 3)},${f1(cy)} A${R - 3},${f1(R * 0.62)} 0 0 1 ${f1(cx - R + 3)},${f1(cy)} Z" fill="${C.goldD}" opacity=".28"/>`;
  for (let k = -7; k <= 7; k++) { const dy = k * 14, hw = Math.sqrt(R * R - dy * dy) - 4; s += `<line x1="${f1(cx - hw)}" y1="${f1(cy + dy)}" x2="${f1(cx + hw)}" y2="${f1(cy + dy)}" stroke="${C.goldD}" stroke-width="2.5" opacity=".6"/>`; }
  s += `<ellipse cx="${f1(cx - 40)}" cy="${f1(cy - 50)}" rx="34" ry="17" transform="rotate(-38 ${f1(cx - 40)} ${f1(cy - 50)})" fill="${C.goldL}" opacity=".8"/>`;
  return s;
}
/* xb: how far the floors have moved; xm: how far the ball has moved; o: {glowBall, glowDamp, heat, dim} */
function zoom(id, t, xb, xm, o) {
  const cx = CX + xm, rel = xm - xb, cy = CY - rel * rel / 900;
  let s = `<rect x="${ZX0}" y="${ZY0}" width="${ZX1 - ZX0}" height="${ZY1 - ZY0}" fill="${C.skyIn}"/>`;
  s += `<g transform="translate(${f1(xb)},0)">${ROOM}</g>`;
  for (const dx of CAB) s += `<line x1="${f1(CX + dx + xb)}" y1="${SLT + 8}" x2="${f1(cx + dx)}" y2="${f1(cy + 36)}" stroke="${C.navy}" stroke-width="5" stroke-linecap="round"/>`;
  for (const k of [-1, 1]) s += piston(CX + k * 230 + xb, SLB - 16, cx + k * (R + 14), cy + 54, o.glowDamp, o.heat, t, k);
  s += ballSvg(cx, cy, o.glowBall);
  s += `<rect x="${f1(cx - R - 34)}" y="${f1(cy + 30)}" width="${2 * R + 68}" height="26" rx="9" fill="${C.slate}" stroke="${C.navy}" stroke-width="3.5"/>`;
  for (let j = -3; j <= 3; j++) s += `<circle cx="${f1(cx + j * 40)}" cy="${f1(cy + 43)}" r="4" fill="${C.metal}"/>`;
  if (o.dim > 0.01) s += `<rect x="${ZX0}" y="${ZY0}" width="${ZX1 - ZX0}" height="${ZY1 - ZY0}" fill="${C.skyBot}" opacity="${o.dim.toFixed(2)}"/>`;
  return `<g clip-path="url(#zc${id})">${s}</g><rect x="${ZX0}" y="${ZY0}" width="${ZX1 - ZX0}" height="${ZY1 - ZY0}" rx="28" fill="none" stroke="#fff" stroke-width="14"/><rect x="${ZX0}" y="${ZY0}" width="${ZX1 - ZX0}" height="${ZY1 - ZY0}" rx="28" fill="none" stroke="${C.navy}" stroke-width="6"/>`;
}

/* ---------- UI pieces (same as Day 1) ---------- */
function badge(x, y, label, r = 32, a = 1, sc = 1) {
  return `<g transform="translate(${x},${y}) scale(${sc})" opacity="${a}"><circle r="${r + 6}" fill="#fff"/><circle r="${r}" fill="${C.orange}"/><text x="0" y="${r * 0.36}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${r * 1.05}" fill="#fff">${esc(label)}</text></g>`;
}
/* card: lines = [{t, size, w, c, gap}] ; returns {svg,h} */
function card(id, x, y, w, lines, opt = {}) {
  const pad = opt.pad ?? 44; const bx = opt.badge ? 96 : 0;
  let cy = pad; let txt = '';
  lines.forEach((ln, i) => {
    cy += (i ? (ln.gap ?? 14) : 0) + ln.size * 0.82;
    const tx = (opt.center ? w / 2 : pad + (ln.indent === false ? 0 : (i < (opt.badgeLines ?? 1) ? bx : 0)));
    txt += `<text x="${tx}" y="${cy}" ${opt.center ? 'text-anchor="middle"' : ''} font-family="${FONT}" font-weight="${ln.w ?? 700}" font-size="${ln.size}" fill="${ln.c ?? '#fff'}" letter-spacing="${ln.ls ?? -0.5}">${ln.raw ?? esc(ln.t)}</text>`;
    cy += ln.size * 0.22;
  });
  const h = cy + pad - 6;
  const b = opt.badge ? badge(pad + 36, pad + (lines[0].size * 0.5), opt.badge, 36) : '';
  const a = opt.a ?? 1; const dy = opt.dy ?? 0; const sc = opt.sc ?? 1;
  const svg = `<g opacity="${a}" transform="translate(${x + w / 2},${y + h / 2 + dy}) scale(${sc}) translate(${-w / 2},${-h / 2})"><rect width="${w}" height="${h}" rx="40" fill="${C.navy}" filter="url(#shadow${id})"/>${b}${txt}</g>`;
  return { svg, h };
}
function stage(W, H, inner, id) {
  const el = document.getElementById('stage');
  el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('width', W); el.setAttribute('height', H);
  el.innerHTML = defs(id) + `<rect width="${W}" height="${H}" fill="url(#sky${id})"/>` + inner;
}

const STEPS = [
  { n: '1', title: 'The tower sways', reel: ['Taipei 101 is over 500 meters tall.', 'Typhoon winds make it sway.'] },
  { n: '2', title: 'The steel ball', reel: ['A giant steel ball hangs near the top,', 'on cables from the 92nd floor.'] },
  { n: '3', title: 'The ball lags behind', reel: ['When the tower sways one way, the heavy', 'ball lags behind and holds it back.'] },
  { n: '4', title: 'Motion into heat', reel: ['Giant shock absorbers turn', 'that motion into heat.'] }
];
const HOOK = [{ t: 'Why is there a 660-tonne ball', size: 56 }, { t: 'inside this skyscraper?', size: 66, gap: 8 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> typhoons.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
// The three pages the owner posts on, all under one handle. Every video names them twice:
// on this pill (bottom left, on every frame before the closing card) and on the closing card.
const HANDLE = '@the_section_cut', PAGES = 'Instagram \u00b7 TikTok \u00b7 YouTube';
function pagesPill(a = 0.9) {
  const logo = window.LOGO ? `<clipPath id="pgc"><rect x="62" y="1392" width="64" height="64" rx="14"/></clipPath><image href="${window.LOGO}" x="62" y="1392" width="64" height="64" clip-path="url(#pgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
  return `<g opacity="${a}"><rect x="48" y="1378" width="484" height="92" rx="32" fill="${C.navy}" opacity="0.82"/>${logo}
    <text x="142" y="1419" font-family="${FONT}" font-weight="500" font-size="30" fill="#fff">${HANDLE}</text>
    <text x="142" y="1453" font-family="${FONT}" font-weight="500" font-size="25" fill="${C.hint}">${PAGES}</text></g>`;
}

window.REEL_LEN = 29.67;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 5.597, s1: 5.897, s2: 11.003, s3: 15.963, s4: 20.469, fin: 23.544, cta: 26.835, len: 29.67 };
  const pre_ = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  const pulse = 0.75 + 0.25 * Math.sin(t * 9);
  let a, sc, p;

  /* ----- the sway ----- */
  const th = 2 * Math.PI * (t + 0.35) / PERIOD;
  // how far the tip of the tower moves, in pixels: more when the wind picks up, less once the dampers have done their work
  const A = 24 + 10 * easeInOut(seg(d1, 1.8, 3.0)) - 4 * seg(d2, 0, 1) - 10 * easeInOut(seg(d4, 0.4, 2.6)) - 2 * seg(df, 0, 0.5);
  const k = A * Math.sin(th) / (GY - TTOP);
  const xb = 1.45 * A * Math.sin(th), xm = 1.25 * A * Math.sin(th - 1.35);   // the floors in the window, and the ball: the ball is late
  const dir = Math.cos(th) >= 0 ? 1 : -1, speed = clamp(Math.abs(Math.cos(th)) * 2.4 - 0.35);
  const cx = CX + xm, rel = xm - xb, cy = CY - rel * rel / 900;

  /* ----- the state of the picture ----- */
  const zo = { glowBall: 0, glowDamp: 0, heat: 0, dim: 0 };
  let winGlow = 0, ghostA = 0, windA = 0.55;
  if (pre_) {
    winGlow = seg(t, 0.2, 0.5) * (1 - seg(t, 2.2, 2.6)) * pulse;
    windA = 0.55 + 0.45 * seg(t, 4.0, 4.6);
  } else if (t < T.s2) {
    zo.dim = 0.55 * seg(d1, 0, 0.4) * (1 - seg(t, T.s2 - 0.3, T.s2)); windA = 1;
  } else if (t < T.s3) {
    zo.glowBall = seg(d2, 0.2, 0.4) * (1 - seg(d2, 1.6, 2.0)) * pulse; winGlow = zo.glowBall; windA = 0.7;
  } else if (t < T.s4) {
    windA = 0.7;
  } else if (!post) {
    zo.glowDamp = seg(d4, 0.1, 0.4) * pulse; zo.heat = seg(d4, 0.5, 0.9); windA = 0.7;
  } else {
    zo.glowDamp = 0.5 * (1 - seg(df, 0, 0.6)); zo.heat = 1 - seg(df, 0, 0.8); ghostA = seg(df, 0.4, 0.9); windA = 0.7;
  }
  const kG = 30 / (GY - TTOP);
  let pic = wind(t, windA) + CITY + ghost(kG, ghostA) + ghost(-kG, ghostA) + tower(k, rel * 0.1, winGlow);
  // the lines from the small window in the tower to the large one
  const wx = y => TX + 34 + k * (GY - y);
  pic += `<path d="M${f1(wx(938))},938 L${ZX0},${ZY0 + 24} M${f1(wx(982))},982 L${ZX0},${ZY1 - 24}" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/><path d="M${f1(wx(938))},938 L${ZX0},${ZY0 + 24} M${f1(wx(982))},982 L${ZX0},${ZY1 - 24}" fill="none" stroke="${C.navy}" stroke-width="3.5" stroke-dasharray="10 9" stroke-linecap="round"/>`;
  pic += zoom(id, t, xb, xm, zo);
  pic = `<g mask="url(#topMask${id})">${pic}</g>`;

  /* ----- marks on the picture ----- */
  let ov = '';
  ov += label(id, ZX0 + 150, ZY0, 'floors 87 to 92', 1, 1, { size: 26, w: 250, fill: C.navy, c: '#fff' });
  const under = cy + R + 42;   // just under the ball
  // the wind, from the end of the hook to the end of step 1
  { const w0 = 4.3, wo = 1 - seg(t, T.s2 - 0.3, T.s2);
    [850, 960, 1070].forEach((y, i) => { const [aa] = pop(w0 + i * 0.15); const sh = 8 * Math.sin(t * 5 + i); ov += arrow(14 + sh, y, 118 + sh, y, aa * wo); }); }
  if (pre_) {
    const out = 1 - seg(t, T.tear0, T.s1);
    { const q = easeBack(seg(t, 0.15, 0.5)); ov += badge(f1(cx), f1(cy - 14), '?', 40, clamp(q * 2) * out, Math.max(0.001, q) * (1 + 0.06 * Math.sin(t * 6))); }
    [a, sc] = pop(0.8); ov += label(id, 104, 800, 'Taipei 101', a * out, sc, { size: 26, w: 190 });
    [a, sc] = pop(1.8); ov += label(id, cx, under, '660 tonnes', a, sc, { size: 30, w: 220, fill: C.orangeD, c: '#fff' });
    [a, sc] = pop(3.0); ov += leader(CX - 66, 880, CX + CAB[1] + (xb + xm) / 2, 880, a * out) + label(id, CX, 880, 'cables', a * out, sc, { size: 28, w: 132 });
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.2, T.s2), o2 = 1 - seg(t, T.s3 - 0.2, T.s3), o3 = 1 - seg(t, T.s4 - 0.2, T.s4), o4 = 1 - seg(t, T.fin - 0.2, T.fin);
    if (t < T.s3) ov += label(id, cx, under, '660 tonnes', o2, 1, { size: 30, w: 220, fill: C.orangeD, c: '#fff' });
    if (t < T.s2) {
      // step 1: how tall, and the wind
      const dm = seg(d1, 0.2, 0.5) * o1;
      if (dm > 0.01) { const x = 330; ov += `<g opacity="${dm.toFixed(2)}"><path d="M${x},${TTOP} L${x},${GY} M${x - 16},${TTOP} L${x + 16},${TTOP} M${x - 16},${GY} L${x + 16},${GY}" stroke="#fff" stroke-width="11" stroke-linecap="round" fill="none"/><path d="M${x},${TTOP} L${x},${GY} M${x - 16},${TTOP} L${x + 16},${TTOP} M${x - 16},${GY} L${x + 16},${GY}" stroke="${C.navy}" stroke-width="5" stroke-linecap="round" fill="none"/></g>`; }
      [a, sc, p] = pop(T.s1 + 0.4); if (p > 0) ov += badge(356, 1036, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 0.4); ov += label(id, 356, 1100, '508 m', a * o1, sc, { size: 32, w: 140, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s1 + 0.9); ov += label(id, 356, 1156, '1,667 ft', a * o1, sc, { size: 26, w: 140 });
      [a, sc] = pop(T.s1 + 2.5); ov += label(id, 108, 772, 'typhoon wind', a * o1, sc, { size: 24, w: 204, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s1 + 3.2); ov += label(id, 215, 1500, 'it sways', a * o1, sc, { size: 28, w: 160 });
    } else if (t < T.s3) {
      // step 2: the ball, its cables, the floors
      [a, sc, p] = pop(T.s2 + 0.3); if (p > 0) ov += badge(f1(cx - 84), f1(cy - 84), '2', 30, a * o2, sc);
      [a, sc] = pop(T.s2 + 0.3); ov += label(id, cx, cy - 10, 'steel ball', a * o2, sc, { size: 30, w: 200 });
      [a, sc] = pop(T.s2 + 2.3); ov += leader(CX - 66, 880, CX + CAB[1] + (xb + xm) / 2, 880, a * o2) + label(id, CX, 880, 'cables', a * o2, sc, { size: 28, w: 132, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s2 + 3.2); ov += label(id, CX + 110 + xb, 714, '92nd floor', a * o2, sc, { size: 26, w: 190, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s2 + 3.7); ov += label(id, CX + xb, 1416, '87th floor', a * o2, sc, { size: 26, w: 190 });
    } else if (t < T.s4) {
      // step 3: the tower goes one way, the ball is late
      [a, sc, p] = pop(T.s3 + 0.3); if (p > 0) ov += badge(f1(cx - 84), f1(cy - 84), '3', 30, a * o3, sc);
      [a, sc] = pop(T.s3 + 0.3);
      ov += arrow(CX + dir * 64, 812, CX + dir * 214, 812, a * o3 * speed, C.navy) + label(id, CX, 812, 'tower', a * o3, sc, { size: 28, w: 128, fill: C.navy, c: '#fff' });
      [a, sc] = pop(T.s3 + 1.6);
      ov += arrow(cx + dir * 70, cy - 8, cx - dir * 82, cy - 8, a * o3 * speed) + label(id, cx, under, 'the ball lags behind', a * o3, sc, { size: 26, w: 318, fill: C.orangeD, c: '#fff' });
    } else {
      // step 4: the dampers
      [a, sc, p] = pop(T.s4 + 0.3); if (p > 0) ov += badge(CX - 176 + xb, 1416, '4', 30, a * o4, sc);
      [a, sc] = pop(T.s4 + 0.3); ov += label(id, CX + 10 + xb, 1416, 'shock absorbers', a * o4, sc, { size: 26, w: 280, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s4 + 1.3); ov += label(id, cx, under, 'heat', a * o4, sc, { size: 30, w: 120, fill: C.hot, c: '#fff' });
    }
  } else {
    [a, sc] = pop(T.fin + 0.3); ov += label(id, cx, under, '660 tonnes', a, sc, { size: 30, w: 220, fill: C.orangeD, c: '#fff' });
    [a, sc] = pop(T.fin + 1.0); ov += check(44, 688, a, sc) + label(id, 248, 688, 'up to 40% less sway', a, sc, { size: 26, w: 326, fill: C.green, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const kk = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, kk)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 21 ? 58 : s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, j) => ({ t: ln, size: Math.max(...s.reel.map(x => x.length)) > 37 ? 42 : 44, w: 500, gap: j ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `The ball cuts the tower's sway`, size: 48 }, { raw: `<tspan fill="${C.hint}">by up to 40 percent.</tspan>`, size: 64, gap: 18 }], { center: true, pad: 50 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const s2 = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-75" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-75" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${s2})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-120" width="820" height="200" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-52" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to an engineer</text>
      <text x="-244" y="0" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow ${HANDLE}</text>
      <text x="-244" y="46" font-family="${FONT}" font-weight="500" font-size="32" fill="${C.hint}">on ${PAGES}</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pic + ov + cards + (t < T.cta ? pagesPill() : '') + cta;
  stage(W, H, inner, id);
};
