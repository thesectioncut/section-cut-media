/* The Section Cut — Day 14 PM scene: How a septic system works. With no sewer, everything drains through one pipe into a
   buried tank; inside, solids sink to the bottom as sludge and grease floats to the top as scum; the liquid in the middle
   flows out into pipes with holes, laid in gravel; it seeps down through the soil, which removes harmful bacteria and
   viruses; the sludge stays behind, so the tank is pumped every three to five years (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   One picture, drawn in its own coordinates (1 = 1 screen pixel when the camera is at "base"): a cut through a yard. The edge
   of the house is on the left, with a bathroom; the main drain runs under the lawn to the septic tank in the middle; the
   drainfield trench (gravel and a pipe with holes) is on the right. A camera places the picture on the 1080x1920 screen:
   wide for the hook, step 1 and the payoff, in on the tank for step 2, across to the drainfield for step 3 and down into the
   soil for step 4. In the hook the soil is not cut open yet; it is uncovered from left to right as step 1 begins.
   Not to scale. Everything that matters stays above y = 1620 on screen; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993',
  grass: '#6CBF4B', grassD: '#4E9E33', hill: '#93D276', hillD: '#7FC463',
  board: '#E3E7EC', boardD: '#BFC6D0', metal: '#C9CFDA', metalD: '#8792A8', slate: '#3A4462', slateL: '#5B6688',
  hot: '#FF4B2B', green: '#2FB673',
  water: '#3FA9EC', waterD: '#1E88E5', waterL: '#C9EBFD',
  cream: '#FFF6E2', creamD: '#EBDCB8', sun: '#FFC93C',
  pvc: '#F6F8FB', pvcD: '#A9B3C2', gravelBg: '#56617A', stoneE: '#7C8799',
  air: '#DCE2EA', eff: '#A9CACD', effD: '#5E9FB0', scum: '#C9A45A', scumL: '#E2C685', scumD: '#A6823A', sludge: '#5B4632', sludgeL: '#7C644A',
  lid: '#3E6B3A', lidL: '#5C9154', hose: '#2B3147', hoseL: '#5B6688', germ: '#E0384F', germ2: '#8A4FD0'
};
const FONT = "Poppins, 'Inter', sans-serif";
const STONE = [C.concrete, C.concreteL, '#B5BDC9', C.concreteD];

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
const h2 = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const pp = a => a.map(p => `${f1(p[0])},${f1(p[1])}`).join(' ');
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mixCol = (a, b, k) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], clamp(k)))).join(',')})`; };
/* the first part (0..1 of its length) of a line through pts */
function cutPath(pts, p) {
  if (p >= 1) return pts;
  let L = 0; const d = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); d.push(l); L += l; }
  let rest = L * clamp(p); const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) { if (rest >= d[i - 1]) { out.push(pts[i]); rest -= d[i - 1]; } else { const k = rest / d[i - 1]; out.push([lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)]); break; } }
  return out;
}
/* stones packed into an area: inside(x, y, r) says whether a stone fits there */
function pack(seed, tries, r0, r1, box, inside, list = []) {
  const r = rng(seed);
  for (let i = 0; i < tries; i++) {
    const rr = r0 + r() * (r1 - r0), x = box[0] + r() * (box[2] - box[0]), y = box[1] + r() * (box[3] - box[1]), c = Math.floor(r() * 4);
    if (!inside(x, y, rr)) continue;
    let ok = true;
    for (const q of list) if (Math.hypot(x - q.x, y - q.y) < (rr + q.r) * 0.94) { ok = false; break; }
    if (ok) list.push({ x, y, r: rr, c });
  }
  return list;
}

/* ---------- geometry (picture coordinates) ---------- */
const G0 = 1040, FL = 1004;                          // the lawn; the bathroom floor
const yMain = x => 1090 + (x - 34) * (56 / 318);     // the main drain under the lawn
const TX0 = 330, TX1 = 650, TY0 = 1100, TY1 = 1400;  // the tank, outside
const IX0 = 344, IX1 = 636, IY0 = 1114, IY1 = 1386;  // the tank, inside
const PX0 = 530, PX1 = 544, PO0 = 1236, PO1 = 1262;  // the wall between its two chambers, and the opening in it
const LY = 1166;                                     // the liquid level, set by the outlet
const IN_X = 362, OUT_X = 618, TEE_B = 1244;         // the inlet and outlet tees, and how far down they reach
const FX0 = 732, FX1 = 1360, FY0 = 1118, FY1 = 1246; // the drainfield trench
const yP = x => 1164 + (x - FX0) * (16 / 600);       // the pipe with holes
const HOLES = Array.from({ length: 18 }, (_, i) => 762 + i * 34);
const T_IN = (x, y, r) => x > FX0 + 5 + r && x < FX1 - r && y > FY0 + 5 + r && y < FY1 - 5 - r && Math.abs(y - yP(x)) > 15 + r;
const T_STONES = pack(43, 4200, 4.5, 7, [FX0, FY0, FX1, FY1], T_IN, pack(41, 3200, 8, 13, [FX0, FY0, FX1, FY1], T_IN));
const stones = list => list.map(q => `<circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="${f1(q.r)}" fill="${STONE[q.c]}" stroke="${C.stoneE}" stroke-width="${q.r > 9 ? 2.2 : 1.6}"/>`).join('');
const inHole = (x, y) => (x > TX0 - 14 && x < TX1 + 14 && y > G0 && y < TY1 + 14) || (x > FX0 - 12 && y > FY0 - 12 && y < FY1 + 12) || (x < 240 && y < 1130) || (y < yMain(x) + 24 && y > yMain(x) - 24 && x < TX0);
const PEB = (() => { const r = rng(57), out = []; for (let i = 0; i < 520; i++) { const x = -30 + r() * 1420, y = G0 + 30 + r() * 1300; if (inHole(x, y)) continue; out.push({ x, y, r: 2.5 + r() * 6.5, l: r() > 0.5 }); } return out; })();
const CPEB = (() => { const r = rng(91), out = []; for (let i = 0; i < 420; i++) out.push({ x: 250 + r() * 1150, y: G0 + 34 + r() * 1300, r: 2.5 + r() * 6.5, l: r() > 0.5 }); return out; })();
const pebbles = (list, f) => list.filter(f || (() => true)).map(p => `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`).join('');
/* the hose of the pump truck: in from the right, over the lawn, down the open riser into the first chamber */
const HOSE = (() => { const a = [], B = [[1130, 900], [900, 800], [470, 820], [432, 1010]]; for (let i = 0; i <= 30; i++) { const u = i / 30, v = 1 - u; a.push([0, 1].map(k => v * v * v * B[0][k] + 3 * v * v * u * B[1][k] + 3 * v * u * u * B[2][k] + u * u * u * B[3][k])); } a.push([432, 1352]); return a; })();

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="700" fill="#000"/><rect x="-100" y="600" width="1300" height="50" fill="url(#fade${id})"/><rect x="-100" y="650" width="1300" height="1500" fill="#fff"/></mask>
  <clipPath id="tankIn${id}"><rect x="${IX0}" y="${IY0}" width="${IX1 - IX0}" height="${IY1 - IY0}"/></clipPath>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}
function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}
function sun(x, y, p, t) {
  if (p <= 0.01) return '';
  let rays = '';
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + t * 0.5; rays += `<line x1="${f1(Math.cos(a) * 60)}" y1="${f1(Math.sin(a) * 60)}" x2="${f1(Math.cos(a) * 80)}" y2="${f1(Math.sin(a) * 80)}" stroke="${C.sun}" stroke-width="9" stroke-linecap="round"/>`; }
  return `<g transform="translate(${x},${y})" opacity="${clamp(p).toFixed(2)}">${rays}<circle r="48" fill="${C.sun}"/><circle r="48" fill="none" stroke="${C.orange}" stroke-width="5"/></g>`;
}
/* beads that move along a line, from its first point toward its last */
function beads(pts, t, p, a, stroke = C.water, w = 13, gap = 30, speed = 120) {
  if (p <= 0.005 || a <= 0.01 || pts.length < 2) return '';
  const line = pp(cutPath(pts, p)), off = -((t * speed) % gap);
  const ln = (sw, col) => `<polyline points="${line}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.1 ${gap}" stroke-dashoffset="${f1(off)}"/>`;
  return `<g opacity="${a.toFixed(2)}">${ln(w + 6, '#fff')}${ln(w, stroke)}</g>`;
}
const pipe = (pts, w = 24, cap = 'butt') => `<polyline points="${pp(pts)}" fill="none" stroke="${C.pvcD}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="${cap}"/><polyline points="${pp(pts)}" fill="none" stroke="${C.pvc}" stroke-width="${w - 8}" stroke-linejoin="round" stroke-linecap="${cap}"/>`;

/* ---------- labels and marks (screen coordinates) ---------- */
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

/* ---------- the fixed parts of the picture ---------- */
/* the bathroom at the edge of the house: a sink and a toilet */
const HOUSE = (() => {
  let s = `<rect x="-60" y="540" width="250" height="${FL - 540}" fill="${C.cream}"/><rect x="-60" y="${FL - 16}" width="250" height="16" fill="#fff"/><rect x="-60" y="${FL - 18}" width="250" height="3" fill="${C.creamD}"/>`;
  // a mirror, the sink and its pedestal
  s += `<rect x="4" y="776" width="60" height="92" rx="8" fill="${C.waterL}" stroke="${C.navy}" stroke-width="5"/><line x1="16" y1="800" x2="34" y2="788" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`;
  s += `<path d="M18,930 v-20 h18" fill="none" stroke="${C.metalD}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><rect x="24" y="946" width="20" height="${FL - 946}" fill="#fff" stroke="${C.boardD}" stroke-width="4"/><rect x="0" y="930" width="68" height="20" rx="7" fill="#fff" stroke="${C.boardD}" stroke-width="4"/>`;
  // the toilet
  s += `<rect x="94" y="878" width="38" height="78" rx="6" fill="#fff" stroke="${C.boardD}" stroke-width="4"/><rect x="89" y="868" width="48" height="14" rx="6" fill="#fff" stroke="${C.boardD}" stroke-width="4"/><rect x="118" y="894" width="10" height="5" rx="2" fill="${C.metalD}"/>`;
  s += `<path d="M124,950 L180,950 Q182,986 156,992 L156,${FL} L130,${FL} L130,992 Q122,976 124,950 Z" fill="#fff" stroke="${C.boardD}" stroke-width="4" stroke-linejoin="round"/><rect x="120" y="942" width="64" height="12" rx="6" fill="#fff" stroke="${C.boardD}" stroke-width="4"/>`;
  // the wall (cut), the slab and its thick edge
  s += `<rect x="188" y="540" width="24" height="${FL - 540}" fill="${C.pine}"/>`;
  for (let y = 640; y < FL; y += 72) s += `<rect x="192" y="${y}" width="16" height="4" fill="${C.pineD}" opacity=".45"/>`;
  s += `<rect x="208" y="540" width="12" height="${FL - 536}" fill="${C.cream}" stroke="${C.creamD}" stroke-width="2"/>`;
  for (let y = 650; y < FL; y += 26) s += `<line x1="208" y1="${y}" x2="220" y2="${y}" stroke="${C.creamD}" stroke-width="3"/>`;
  s += `<rect x="180" y="1040" width="48" height="50" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/><rect x="-60" y="${FL}" width="288" height="42" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/><rect x="-60" y="${FL}" width="288" height="6" fill="${C.concreteL}"/>`;
  return s;
})();
/* the drains: the sink and the toilet join one pipe that leaves the house and falls toward the tank */
const DRAINS = (() => {
  let s = pipe([[34, FL - 2], [34, 1090], [TX0 + 6, yMain(TX0 + 6)]]) + pipe([[143, FL - 2], [143, yMain(143)]]);
  s += `<circle cx="143" cy="${f1(yMain(143))}" r="12" fill="${C.pvc}"/>`;
  return s;
})();
const TRENCH = (() => {
  let s = `<rect x="${FX0}" y="${FY0}" width="${FX1 - FX0}" height="${FY1 - FY0}" rx="16" fill="${C.gravelBg}"/>` + stones(T_STONES);
  s += `<rect x="${FX0}" y="${FY0}" width="${FX1 - FX0}" height="${FY1 - FY0}" rx="16" fill="none" stroke="${C.navy}" stroke-width="5" opacity=".55"/>`;
  return s;
})();
const FIELD_PIPE = (() => {
  let s = pipe([[OUT_X, 1158], [FX0, yP(FX0)], [FX1 + 20, yP(FX1 + 20)]], 24);
  for (const x of HOLES) s += `<circle cx="${x}" cy="${f1(yP(x) + 7)}" r="4.5" fill="${C.slate}"/>`;
  return s;
})();
const LAWN = (() => {
  let s = `<rect x="212" y="${G0}" width="1300" height="18" fill="${C.grass}"/><rect x="212" y="${G0}" width="1300" height="5" fill="${C.hill}"/>`;
  for (let i = 0; i < 30; i++) { const x = 250 + i * 37 + ((i * 13) % 9); if ((x > 392 && x < 472) || (x > 556 && x < 626)) continue; s += `<path d="M${x},${G0 + 2} l-5,-14 M${x + 7},${G0 + 2} l1,-18 M${x + 14},${G0 + 2} l6,-13" fill="none" stroke="${C.grassD}" stroke-width="4" stroke-linecap="round"/>`; }
  [[986, C.orange], [1026, C.hot], [1060, C.sun]].forEach(([x, col], i) => { const h = 34 + i * 9; s += `<line x1="${x}" y1="${G0 + 2}" x2="${x}" y2="${G0 - h}" stroke="${C.grassD}" stroke-width="5" stroke-linecap="round"/><circle cx="${x}" cy="${G0 - h}" r="12" fill="${col}" stroke="#fff" stroke-width="3"/><circle cx="${x}" cy="${G0 - h}" r="4" fill="#fff"/>`; });
  return s;
})();

/* the tank, cut open. o.sl: how much sludge and scum (1 = before pumping), o.liq: how full, hiSl/hiSc/hiMid: orange glows, glowT */
function tank(id, t, o) {
  const L = lerp(1344, LY, o.liq), full = o.liq > 0.98;
  const slA = Math.max(L + 8, lerp(IY1 - 12, 1300, o.sl)), slB = Math.max(L + 8, lerp(IY1 - 8, 1356, o.sl)), scA = L + 38 * o.sl, scB = L + 12 * o.sl;
  let s = '';
  if (o.glowT > 0.01) s += `<rect x="${TX0 - 12}" y="${TY0 - 12}" width="${TX1 - TX0 + 24}" height="${TY1 - TY0 + 24}" rx="20" fill="none" stroke="${C.orange}" stroke-width="22" opacity="${(o.glowT * 0.75).toFixed(2)}"/>`;
  // the two risers up to the lids at the lawn
  s += `<rect x="410" y="${G0 + 10}" width="44" height="${TY0 - G0 - 6}" fill="${C.concreteL}" stroke="${C.concreteD}" stroke-width="4"/><rect x="570" y="${G0 + 10}" width="40" height="${TY0 - G0 - 6}" fill="${C.concreteL}" stroke="${C.concreteD}" stroke-width="4"/>`;
  s += `<rect x="${TX0}" y="${TY0}" width="${TX1 - TX0}" height="${TY1 - TY0}" rx="10" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="5"/>`;
  const r = rng(12);
  for (let i = 0; i < 60; i++) { const k = Math.floor(r() * 4), u = r(), v = r(); const x = k === 0 ? TX0 + 3 + v * 8 : k === 1 ? TX1 - 11 + v * 8 : TX0 + u * (TX1 - TX0), y = k === 2 ? TY0 + 3 + v * 8 : k === 3 ? TY1 - 11 + v * 8 : TY0 + u * (TY1 - TY0); s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(1.2 + r() * 2)}" fill="${r() > 0.5 ? C.concreteD : C.concreteL}"/>`; }
  s += `<rect x="${IX0}" y="${IY0}" width="${IX1 - IX0}" height="${IY1 - IY0}" fill="${C.air}"/><rect x="412" y="${TY0 - 2}" width="40" height="18" fill="${C.air}"/><rect x="572" y="${TY0 - 2}" width="36" height="18" fill="${C.air}"/>`;
  s += `<g clip-path="url(#tankIn${id})">`;
  // the liquid, the sludge on the bottom and the scum on top, in each chamber
  s += `<rect x="${IX0}" y="${f1(L)}" width="${IX1 - IX0}" height="${f1(IY1 - L)}" fill="${C.eff}"/>`;
  const bumpy = (x0, x1, y, seed) => { let d = `M${x0},${IY1 + 2} L${x0},${f1(y)}`; const n = Math.round((x1 - x0) / 22); for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; d += ` Q${f1(x - (x1 - x0) / n / 2)},${f1(y - 5 - 6 * h2(i, seed))} ${f1(x)},${f1(y)}`; } return d + ` L${x1},${IY1 + 2} Z`; };
  s += `<path d="${bumpy(IX0, PX0, slA, 3)}" fill="${C.sludge}"/><path d="${bumpy(PX1, IX1, slB, 5)}" fill="${C.sludge}"/>`;
  for (let i = 0; i < 26; i++) { const x = IX0 + 6 + h2(i, 11) * (PX0 - IX0 - 12), y = slA + 8 + h2(i, 13) * (IY1 - slA - 10); if (y < IY1 - 3) s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(2 + 3 * h2(i, 17))}" fill="${C.sludgeL}"/>`; }
  if (o.hiSl > 0.01) s += `<path d="${bumpy(IX0, PX0, slA, 3)}" fill="${C.orange}" opacity="${(o.hiSl * 0.45).toFixed(2)}"/>`;
  if (o.sl > 0.03) {
    s += `<rect x="${IX0}" y="${f1(L)}" width="${PX0 - IX0}" height="${f1(scA - L)}" fill="${C.scum}"/><rect x="${PX1}" y="${f1(L)}" width="${IX1 - PX1}" height="${f1(scB - L)}" fill="${C.scum}"/>`;
    for (let i = 0; i < 16; i++) { const x = IX0 + 10 + h2(i, 21) * (PX0 - IX0 - 20), y = L + 6 + h2(i, 23) * (scA - L - 10); s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(5 + 6 * h2(i, 27))}" ry="${f1(3 + 2 * h2(i, 29))}" fill="${i % 2 ? C.scumL : C.scumD}"/>`; }
    s += `<rect x="${IX0}" y="${f1(scA - 3)}" width="${PX0 - IX0}" height="3" fill="${C.scumD}"/><rect x="${PX1}" y="${f1(scB - 2)}" width="${IX1 - PX1}" height="2" fill="${C.scumD}"/>`;
    if (o.hiSc > 0.01) s += `<rect x="${IX0}" y="${f1(L)}" width="${PX0 - IX0}" height="${f1(scA - L)}" fill="${C.orange}" opacity="${(o.hiSc * 0.5).toFixed(2)}"/>`;
  }
  if (o.hiMid > 0.01) s += `<rect x="${PX1}" y="${f1(scB)}" width="${IX1 - PX1}" height="${f1(slB - scB - 6)}" fill="${C.orange}" opacity="${(o.hiMid * 0.4).toFixed(2)}"/>`;
  s += `<rect x="${IX0}" y="${f1(L - 2)}" width="${IX1 - IX0}" height="3" fill="#fff" opacity=".7"/>`;
  // solids sinking and grease rising from the bottom of the inlet tee
  if (full && o.solids > 0.01) for (let i = 0; i < 12; i++) { const u = (t * 0.3 + i / 12 + 0.3 * h2(i, 31)) % 1, x = IN_X + 6 + (20 + 120 * h2(i, 33)) * easeOut(u), y = lerp(TEE_B + 4, slA - 2, Math.pow(u, 1.4)); s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(4 + 3 * h2(i, 37))}" fill="${C.sludge}" stroke="${C.sludgeL}" stroke-width="1.5" opacity="${(o.solids * clamp(u * 8) * clamp((1 - u) * 6)).toFixed(2)}"/>`; }
  if (full && o.grease > 0.01) for (let i = 0; i < 10; i++) { const u = (t * 0.33 + i / 10 + 0.3 * h2(i, 41)) % 1, x = IN_X + 10 + (24 + 120 * h2(i, 43)) * easeOut(u) + 3 * Math.sin(t * 4 + i), y = lerp(TEE_B + 2, scA + 3, Math.pow(u, 0.8)); s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(5 + 3 * h2(i, 47))}" ry="${f1(3.5 + 2 * h2(i, 49))}" fill="${C.scumL}" stroke="${C.scumD}" stroke-width="1.5" opacity="${(o.grease * clamp(u * 8) * clamp((1 - u) * 6)).toFixed(2)}"/>`; }
  s += `</g>`;
  // the wall between the chambers, with its opening in the clear middle
  s += `<rect x="${PX0}" y="${IY0}" width="${PX1 - PX0}" height="${PO0 - IY0}" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="3"/><rect x="${PX0}" y="${PO1}" width="${PX1 - PX0}" height="${IY1 - PO1}" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="3"/>`;
  // the inlet and outlet tees
  s += pipe([[IN_X, 1126], [IN_X, TEE_B]], 22) + pipe([[OUT_X, 1136], [OUT_X, TEE_B]], 22);
  return s;
}
/* the lids of the two risers. open: the first one is lifted aside for the pump hose */
function lids(open) {
  const dx = -74 * open, dy = -10 * open, rot = -14 * open;
  return `<g transform="translate(${f1(dx)},${f1(dy)}) rotate(${f1(rot)} 432 ${G0})"><rect x="400" y="${G0 - 6}" width="64" height="20" rx="7" fill="${C.lid}"/><rect x="406" y="${G0 - 3}" width="52" height="5" rx="2.5" fill="${C.lidL}"/></g><rect x="560" y="${G0 - 6}" width="60" height="20" rx="7" fill="${C.lid}"/><rect x="566" y="${G0 - 3}" width="48" height="5" rx="2.5" fill="${C.lidL}"/>`;
}
/* a germ: a small spiky dot */
function germ(x, y, r, col, a) {
  if (a <= 0.02) return '';
  let s = `<g transform="translate(${f1(x)},${f1(y)})" opacity="${a.toFixed(2)}">`;
  for (let i = 0; i < 6; i++) { const k = i * Math.PI / 3; s += `<line x1="0" y1="0" x2="${f1(Math.cos(k) * (r + 5))}" y2="${f1(Math.sin(k) * (r + 5))}" stroke="${col}" stroke-width="3" stroke-linecap="round"/>`; }
  return s + `<circle r="${r}" fill="${col}" stroke="#fff" stroke-width="2"/></g>`;
}

/* o: {flow, flowP: water in the house drain; glowP, glowT; solids, grease, hiSl, hiSc, hiMid; out, outP: liquid leaving the tank;
       drip: out of the holes into the gravel; perc: down through the soil; germs; hose, lid, suck; sl, liq; coverX: the soil is
       still closed from here to the right} */
function picture(id, t, o) {
  let s = HOUSE;
  s += `<rect x="212" y="${G0}" width="1300" height="1700" fill="${C.soil}"/><rect x="-60" y="1044" width="280" height="1700" fill="${C.soil}"/>` + pebbles(PEB);
  // water soaking down through the soil under the trench: murky at the top, clear lower down; the germs stay near the top
  if (o.perc > 0.01) {
    for (let i = 0; i < 30; i++) {
      const u = (t * 0.26 + i * 0.173 + 0.2 * h2(i, 3)) % 1, x = 752 + ((i * 67) % 560) + 5 * Math.sin(t * 2 + i), y = lerp(FY1 + 8, FY1 + 350, u);
      s += `<path d="M${f1(x)},${f1(y - 12)} q8,11 8,16 a8,8 0 0 1 -16,0 q0,-5 8,-16 Z" fill="${mixCol(C.effD, C.water, u * 2.4)}" stroke="#fff" stroke-width="2.5" opacity="${(o.perc * clamp(u * 10) * clamp((1 - u) * 5)).toFixed(2)}"/>`;
    }
  }
  if (o.germs > 0.01) for (let i = 0; i < 16; i++) { const u = (t * 0.36 + i * 0.211 + 0.3 * h2(i, 7)) % 1, x = 766 + ((i * 89) % 540), y = lerp(FY1 + 14, FY1 + 60 + 90 * h2(i, 9), easeOut(u)); s += germ(x, y, 6.5, i % 3 ? C.germ : C.germ2, o.germs * clamp(u * 8) * (1 - seg(u, 0.5, 0.95))); }
  s += tank(id, t, o) + TRENCH;
  // liquid dripping from the holes down through the gravel
  if (o.drip > 0.01) for (let i = 0; i < HOLES.length; i++) { const u = (t * 0.9 + i * 0.37) % 1, x = HOLES[i] + (i % 2 ? 4 : -4), y = lerp(yP(x) + 14, FY1 - 6, u); s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="5.5" fill="${C.effD}" stroke="#fff" stroke-width="2.5" opacity="${(o.drip * clamp(u * 6) * clamp((1 - u) * 5)).toFixed(2)}"/>`; }
  if (o.glowP > 0.01) s += `<polyline points="${pp([[143, 1012], [143, yMain(143)], [TX0 + 6, yMain(TX0 + 6)]])}" fill="none" stroke="${C.orange}" stroke-width="44" stroke-linejoin="round" stroke-linecap="round" opacity="${(o.glowP * 0.6).toFixed(2)}"/><polyline points="${pp([[34, 1050], [34, 1090], [143, yMain(143)]])}" fill="none" stroke="${C.orange}" stroke-width="44" stroke-linejoin="round" stroke-linecap="round" opacity="${(o.glowP * 0.6).toFixed(2)}"/>`;
  s += DRAINS + FIELD_PIPE;
  // water in the drains, down the inlet tee, and out through the outlet tee to the field
  if (o.flow > 0.01) {
    s += beads([[143, FL + 6], [143, yMain(143)], [TX0 + 10, yMain(TX0 + 10)], [IN_X, 1150], [IN_X, TEE_B - 8]], t, o.flowP, o.flow, C.effD, 11, 28, 150);
    s += beads([[34, FL + 6], [34, 1090], [136, yMain(136)]], t, o.flowP, o.flow * 0.9, C.effD, 11, 28, 150);
  }
  if (o.out > 0.01) s += beads([[OUT_X, TEE_B - 6], [OUT_X, 1158], [FX0, yP(FX0)], [FX1 + 20, yP(FX1 + 20)]], t, o.outP, o.out, C.effD, 11, 28, 110);
  // the pump hose, down the first riser
  if (o.hose > 0.01) {
    const hp = pp(cutPath(HOSE, o.hose));
    s += `<polyline points="${hp}" fill="none" stroke="${C.hose}" stroke-width="30" stroke-linejoin="round" stroke-linecap="round"/><polyline points="${hp}" fill="none" stroke="${C.hoseL}" stroke-width="30" stroke-linejoin="round" stroke-dasharray="5 15"/><polyline points="${hp}" fill="none" stroke="${C.hose}" stroke-width="14" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (o.suck > 0.01) s += beads(HOSE.slice().reverse(), t, 1, o.suck, C.sludgeL, 10, 34, 260);
  }
  s += LAWN + lids(o.lid);
  // the soil that is not cut open yet
  if (o.coverX < 1400) {
    s += `<rect x="${f1(o.coverX)}" y="${G0 + 18}" width="${f1(1500 - o.coverX)}" height="1700" fill="${C.soil}"/>` + pebbles(CPEB, p => p.x > o.coverX + 8);
    if (o.coverX > 264) s += `<line x1="${f1(o.coverX)}" y1="${G0 + 18}" x2="${f1(o.coverX)}" y2="2000" stroke="${C.orange}" stroke-width="10" opacity=".9"/><line x1="${f1(o.coverX)}" y1="${G0 + 18}" x2="${f1(o.coverX)}" y2="2000" stroke="#fff" stroke-width="3"/>`;
  }
  return s;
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
  { n: '1', title: 'One pipe, one tank', reel: ['With no sewer, everything drains', 'through one pipe, into a buried tank.'] },
  { n: '2', title: 'Sink or float', reel: ['Solids sink to the bottom as sludge.', 'Grease floats to the top as scum.'] },
  { n: '3', title: 'The liquid flows out', reel: ['The liquid in the middle flows out,', 'into pipes with holes, laid in gravel.'] },
  { n: '4', title: 'The soil cleans it', reel: ['It seeps down through the soil, which', 'removes harmful bacteria and viruses.'] }
];
const HOOK = [{ t: 'Where does it go', size: 66 }, { t: 'when you flush?', size: 84, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> maybe your own backyard.`, size: 40, w: 500, gap: 24 }];

/* the camera: [scale, x, y]; screen = scale * picture + (x, y) */
const CAM = { base: [1, 0, 0], tank: [2.4, -636, -1870], field: [1.7, -820, -924], soil: [1.7, -820, -1110] };

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29.79;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.45, s1: 3.75, s2: 8.039, s3: 13.115, s4: 17.266, fin: 22.088, cta: 26.578, len: 29.79 };
  const pre = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  const pulse = 0.75 + 0.25 * Math.sin(t * 9);
  let a, sc, p;

  /* ----- the camera ----- */
  const z2 = easeInOut(seg(d2, 0, 0.8)), z3 = easeInOut(seg(d3, 0, 0.8)), z4 = easeInOut(seg(d4, 0, 0.6)), zf = easeInOut(seg(df, 0, 0.9));
  const mix = (A, B, k) => A.map((v, i) => lerp(v, B[i], k));
  const cam = mix(mix(mix(mix(CAM.base, CAM.tank, z2), CAM.field, z3), CAM.soil, z4), CAM.base, zf);
  const S = (q) => [cam[0] * q[0] + cam[1], cam[0] * q[1] + cam[2]];

  /* ----- the state of the system ----- */
  const o = { flow: 1, flowP: 1, glowP: 0, glowT: 0, solids: 0, grease: 0, hiSl: 0, hiSc: 0, hiMid: 0, out: 0, outP: 0, drip: 0, perc: 0, germs: 0, hose: 0, lid: 0, suck: 0, sl: 1, liq: 1,
    coverX: lerp(262, 1420, easeInOut(seg(t, T.tear0, T.s1 + 0.6))) };
  if (pre) {
    o.flowP = seg(t, 0.25, 1.2);
  } else if (t < T.s2) {
    // step 1: the soil opens; one pipe from the house, into the tank
    o.glowP = seg(d1, 0.7, 0.9) * (1 - seg(d1, 1.9, 2.2)) * pulse;
    o.glowT = seg(d1, 2.4, 2.6) * (1 - seg(d1, 3.6, 4.0)) * pulse;
    o.solids = seg(d1, 1.5, 2.0) * 0.8;
  } else if (t < T.s3) {
    // step 2: in on the tank. Solids sink, grease floats
    o.solids = 1; o.grease = seg(d2, 2.3, 2.7);
    o.hiSl = seg(d2, 1.4, 1.6) * (1 - seg(d2, 2.5, 2.8)) * pulse;
    o.hiSc = seg(d2, 3.5, 3.7) * (1 - seg(d2, 4.6, 4.9)) * pulse;
  } else if (t < T.s4) {
    // step 3: the liquid in the middle leaves through the outlet, into the pipe with holes in the gravel
    o.solids = 1 - seg(d3, 0.4, 0.9); o.grease = o.solids;
    o.hiMid = seg(d3, 0.3, 0.5) * (1 - seg(d3, 1.3, 1.6)) * pulse;
    o.out = seg(d3, 0.6, 0.9); o.outP = easeInOut(seg(d3, 0.7, 2.3)); o.drip = seg(d3, 2.0, 2.5);
  } else if (!post) {
    // step 4: down through the soil; the germs are left behind
    o.out = 1; o.outP = 1; o.drip = 1; o.perc = seg(d4, 0.3, 0.8); o.germs = seg(d4, 0.6, 1.1);
  } else {
    // the payoff: the tank is pumped out
    const pump = easeInOut(seg(df, 2.1, 3.9));
    o.flow = 1 - seg(df, 0, 0.4); o.out = 1 - seg(df, 0.2, 0.7); o.outP = 1; o.drip = o.out; o.perc = 1 - seg(df, 0.2, 0.9); o.germs = 1 - seg(df, 0, 0.4);
    o.lid = easeInOut(seg(df, 0.8, 1.2)); o.hose = easeInOut(seg(df, 1.1, 2.0));
    o.suck = seg(df, 2.0, 2.3) * (1 - seg(df, 3.9, 4.3)); o.sl = 1 - 0.9 * pump; o.liq = 1 - 0.82 * pump;
  }
    const sky = sun(930, 770, (1 - z2) * (t < T.s2 + 1 ? 1 : 0), t);
  const pic = `<g mask="url(#topMask${id})">${sky}<g transform="translate(${f1(cam[1])},${f1(cam[2])}) scale(${cam[0].toFixed(4)})">${picture(id, t, o)}</g></g>`;

  /* ----- marks on the picture (screen coordinates) ----- */
  let ov = '';
  if (pre) {
    const out = 1 - seg(t, T.tear0 - 0.1, T.tear0 + 0.2);
    // the flush
    for (let i = 0; i < 3; i++) { const u = seg(t, 0.05 + i * 0.08, 0.5 + i * 0.08); if (u > 0 && u < 1) ov += `<path d="M${196 + i * 16},${934 - i * 14} q14,-8 26,-2" fill="none" stroke="${C.water}" stroke-width="6" stroke-linecap="round" opacity="${(Math.sin(Math.PI * u)).toFixed(2)}" transform="translate(${f1(u * 12)},${f1(-u * 10)})"/>`; }
    [[560, 1290, 46, 0.45], [880, 1210, 36, 0.65], [330, 1420, 30, 0.85]].forEach(([x, y, r, t0], i) => { const q = easeBack(seg(t, t0, t0 + 0.35)); ov += badge(x, y, '?', r, clamp(q * 2) * out, Math.max(0.001, q) * (1 + 0.06 * Math.sin(t * 6 + i * 2))); });
    [a, sc] = pop(2.1); ov += leader(650, 934, 650, G0 - 4, a * out) + label(id, 650, 900, 'your backyard', a * out, sc, { size: 34, w: 310, fill: C.orangeD, c: '#fff' });
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.2, T.s2), o2 = 1 - seg(t, T.s3 - 0.2, T.s3), o3 = 1 - seg(t, T.s4 - 0.2, T.s4), o4 = 1 - seg(t, T.fin - 0.2, T.fin);
    if (t < T.s2) {
      // step 1
      [a, sc] = pop(T.s1 + 0.9); ov += leader(330, 936, 262, yMain(262) - 14, a * o1) + label(id, 372, 910, 'one pipe', a * o1, sc, { size: 34, w: 210, fill: C.orangeD, c: '#fff' });
      [a, sc, p] = pop(T.s1 + 1.0); if (p > 0) ov += badge(232, 910, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 2.5); ov += label(id, 490, 1466, 'septic tank', a * o1, sc, { size: 34, w: 250 });
      [a, sc] = pop(T.s1 + 3.2); ov += leader(860, 944, 860, FY0 + 6, a * o1) + label(id, 860, 910, 'drainfield', a * o1, sc, { size: 32, w: 220 });
    } else if (t < T.s3) {
      // step 2 (the camera is in on the tank)
      const f = seg(d2, 0.7, 0.9);
      [a, sc, p] = pop(T.s2 + 0.9); if (p > 0) ov += badge(84, 1010, '2', 30, a * o2, sc);
      [a, sc] = pop(T.s2 + 0.8); ov += label(id, 250, 716, 'from the house', a * o2 * f, sc, { size: 30, w: 290 }) + leader(250, 744, 232, 870, a * o2 * f);
      [a, sc] = pop(T.s2 + 1.3); ov += arrow(520, 1100, 520, 1236, a * o2 * (1 - seg(d2, 2.6, 2.9)));
      [a, sc] = pop(T.s2 + 1.6); ov += label(id, 400, 1368, 'sludge', a * o2, sc, { size: 36, w: 190 });
      [a, sc] = pop(T.s2 + 3.4); ov += arrow(520, 1200, 520, 1040, a * o2, C.scumD);
      [a, sc] = pop(T.s2 + 3.7); ov += label(id, 400, 974, 'scum', a * o2, sc, { size: 36, w: 160 });
    } else if (t < T.s4) {
      // step 3 (across to the outlet and the drainfield)
      const f = seg(d3, 0.7, 0.9);
      [a, sc] = pop(T.s3 + 0.8); ov += label(id, 172, 1300, 'liquid', a * o3 * f, sc, { size: 32, w: 160 });
      [a, sc, p] = pop(T.s3 + 1.0); if (p > 0) ov += badge(470, 912, '3', 30, a * o3, sc);
      [a, sc] = pop(T.s3 + 2.0); { const e = S([900, yP(900) - 10]); ov += leader(720, 940, e[0], e[1], a * o3) + label(id, 720, 912, 'pipe with holes', a * o3, sc, { size: 32, w: 320, fill: C.orangeD, c: '#fff' }); }
      [a, sc] = pop(T.s3 + 2.8); { const e = S([1010, FY1 - 26]); ov += leader(830, 1236, e[0], e[1], a * o3) + label(id, 800, 1262, 'gravel', a * o3, sc, { size: 32, w: 170 }); }
    } else {
      // step 4 (down into the soil under the trench)
      const f = seg(d4, 0.5, 0.7);
      [a, sc, p] = pop(T.s4 + 0.7); if (p > 0) ov += badge(390, 1090, '4', 30, a * o4, sc);
      [a, sc] = pop(T.s4 + 0.7); ov += label(id, 510, 1090, 'soil', a * o4 * f, sc, { size: 34, w: 130 });
      [a, sc] = pop(T.s4 + 2.0); ov += cross(440, 1310, a * o4, sc) + label(id, 728, 1310, 'bacteria + viruses removed', a * o4, sc, { size: 32, w: 490, fill: C.hot, c: '#fff' });
      [a, sc] = pop(T.s4 + 3.2); ov += check(520, 1548, a * o4, sc) + label(id, 734, 1548, 'cleaner water', a * o4, sc, { size: 32, w: 290, fill: C.green, c: '#fff' });
    }
  } else {
    [a, sc] = pop(T.fin + 1.9); ov += label(id, 800, 760, 'pump truck hose', a, sc, { size: 30, w: 310 });
    [a, sc] = pop(T.fin + 2.6); ov += leader(330, 1440, 420, 1376, a) + label(id, 232, 1446, 'sludge pumped out', a, sc, { size: 32, w: 350, fill: C.orangeD, c: '#fff' });
    [a, sc] = pop(T.fin + 3.5); ov += check(610, 950, a, sc) + label(id, 822, 950, 'every 3 to 5 years', a, sc, { size: 32, w: 340, fill: C.green, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 21 ? 58 : s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `The sludge stays behind.`, size: 54 }, { raw: `<tspan fill="${C.hint}">Pump the tank every 3 to 5 years.</tspan>`, size: 50, gap: 18 }], { center: true, pad: 50 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const s2 = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${s2})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a homeowner</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pic + ov + cards + cta;
  stage(W, H, inner, id);
};
