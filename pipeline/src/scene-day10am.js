/* The Section Cut — Day 10 AM scene: What control joints do in a concrete slab. Concrete shrinks as it dries and cracks at random;
   a control joint is a groove cut one quarter of the slab deep, so the crack forms under the groove (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. One picture: a driveway in front of a garage, cut open across its width. The top of the
   slab is drawn going back to the garage door, the cut face is at the front, with the gravel base and the soil under it.
   The picture can zoom in on the middle joint (steps 2 and 3); marks and labels are placed in screen coordinates on top.
   Not to scale. Everything that matters stays above y = 1620; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA', steel: '#2B3147',
  top: '#D7DCE3', topD: '#BCC4CE', wet: '#5E6B7D', groove: '#4A546B', crack: '#1B2238',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993',
  grass: '#6CBF4B', grassD: '#4E9E33', grassL: '#8ED36B',
  siding: '#52B3AC', sidingD: '#2C8580', board: '#E3E7EC', boardD: '#BFC6D0', door: '#F2F4F7',
  hot: '#FF4B2B', green: '#2FB673', greenL: '#5FE0A0', sun: '#FFC93C',
  gravelBg: '#56617A', stoneE: '#7C8799'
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
const ptsStr = a => a.map(p => `${f1(p[0])},${f1(p[1])}`).join(' ');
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
const stones = list => list.map(q => `<circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="${f1(q.r)}" fill="${STONE[q.c]}" stroke="${C.stoneE}" stroke-width="1.8"/>`).join('');
/* the first part (0..1 of its length) of a line through pts */
function partial(pts, p) {
  if (p <= 0) return [];
  const L = []; let tot = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(l); tot += l; }
  let left = tot * clamp(p); const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (left >= L[i - 1]) { out.push(pts[i]); left -= L[i - 1]; }
    else { const k = left / L[i - 1]; out.push([lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)]); break; }
  }
  return out;
}

/* ---------- geometry ---------- */
const YB = 890;                 // the back edge of the slab, at the garage door
const YT = 1190;                // the front edge: the top of the cut face
const TH = 150;                 // the slab on the cut face
const YS = YT + TH;             // the bottom of the slab
const YG = YS + 70;             // the bottom of the gravel
const SH = 0.30;                // how far the top leans to the right going back
const topX = (x, y) => x + (YT - y) * SH;
const EDGE = 120;               // the left edge of the driveway (lawn to the left of it)
const JX = [360, 640, 920];     // the joints that show on the cut face
const JY = 1040;                // the joint that crosses them on top
const ND = TH / 4, NW = 14;     // the groove: one quarter of the slab deep
const TOP = [[EDGE, YT], [1300, YT], [1300 + (YT - YB) * SH, YB], [topX(EDGE, YB), YB]];
const LAWN = [[-300, YT], [EDGE, YT], [topX(EDGE, YB), YB], [-300 + (YT - YB) * SH, YB]];
const ZC = [640, 1262], ZS = [540, 1190], ZM = 1.9;   // zoom: this point of the picture goes to that point of the screen

const SPECKS = (() => { const r = rng(61), out = []; for (let i = 0; i < 620; i++) out.push({ x: EDGE + 8 + r() * 1100, y: YT + 12 + r() * (TH - 22), r: 1.6 + r() * 2.8, l: r() > 0.5 }); return out; })();
const GRAVEL = pack(33, 2600, 5, 9, [EDGE - 16, YS, 1100, YG], (x, y, r) => x > EDGE - 16 + r && y > YS + 2 + r && y < YG - 2 - r);
const PEBBLES = (() => { const r = rng(7), out = []; for (let i = 0; i < 230; i++) { const x = r() * 1080, y = YT + 40 + r() * 760; if (x > EDGE - 30 && y < YG + 14) continue; out.push({ x, y, r: 2.5 + r() * 6.5, l: r() > 0.5 }); } return out; })();
/* the crack under each joint: from the bottom of the groove to the bottom of the slab */
const CRACKS = JX.map((x, i) => { const r = rng(90 + i), pts = [[x, YT + ND - 2]]; for (let k = 1; k <= 5; k++) pts.push([x + (k === 5 ? 3 : (r() - 0.5) * 13), YT + ND + (TH - ND) * k / 5]); return pts; });
/* the random crack of step 1: across the top, then down the face */
const RC_TOP = [[708, 890], [676, 928], [694, 962], [648, 1000], [662, 1040], [606, 1076], [618, 1114], [556, 1150], [528, 1190]];
const RC_FACE = [[528, 1190], [542, 1226], [514, 1262], [532, 1302], [516, 1340]];

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="720" fill="#000"/><rect x="-100" y="620" width="1300" height="80" fill="url(#fade${id})"/><rect x="-100" y="700" width="1300" height="1500" fill="#fff"/></mask>
  <clipPath id="topShape${id}"><polygon points="${ptsStr(TOP)}"/></clipPath>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}
function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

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
/* an orange arrow along a horizontal line, the head at x1 */
function arrow(x0, x1, y, a) {
  if (a <= 0.01) return '';
  const d = x1 > x0 ? 1 : -1, hx = x1 - d * 30;
  return `<g opacity="${a.toFixed(2)}"><line x1="${f1(x0)}" y1="${y}" x2="${f1(hx)}" y2="${y}" stroke="#fff" stroke-width="18" stroke-linecap="round"/><polygon points="${f1(x1 + d * 5)},${y} ${f1(hx - d * 4)},${y - 25} ${f1(hx - d * 4)},${y + 25}" fill="#fff" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><line x1="${f1(x0)}" y1="${y}" x2="${f1(hx)}" y2="${y}" stroke="${C.orange}" stroke-width="10" stroke-linecap="round"/><polygon points="${f1(x1 + d * 3)},${y} ${f1(hx - d * 2)},${y - 21} ${f1(hx - d * 2)},${y + 21}" fill="${C.orange}"/></g>`;
}
/* a measuring bar with a tick at each end: vertical (x, y0..y1) or horizontal (y, x0..x1) */
function vbar(x, y0, y1, a) {
  if (a <= 0.01) return '';
  const d = `M${f1(x)},${f1(y0)} L${f1(x)},${f1(y1)} M${f1(x - 15)},${f1(y0)} L${f1(x + 15)},${f1(y0)} M${f1(x - 15)},${f1(y1)} L${f1(x + 15)},${f1(y1)}`;
  return `<g opacity="${a.toFixed(2)}" fill="none" stroke-linecap="round"><path d="${d}" stroke="#fff" stroke-width="13"/><path d="${d}" stroke="${C.orange}" stroke-width="7"/></g>`;
}
function hbar(y, x0, x1, a) {
  if (a <= 0.01) return '';
  const d = `M${f1(x0)},${y} L${f1(x1)},${y} M${f1(x0)},${y - 17} L${f1(x0)},${y + 17} M${f1(x1)},${y - 17} L${f1(x1)},${y + 17}`;
  return `<g opacity="${a.toFixed(2)}" fill="none" stroke-linecap="round"><path d="${d}" stroke="#fff" stroke-width="13"/><path d="${d}" stroke="${C.orange}" stroke-width="7"/></g>`;
}
function clock(x, y, a, sc) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="35" fill="#fff"/><circle r="29" fill="#fff" stroke="${C.navy}" stroke-width="6"/><path d="M0,-17 L0,0 L12,8" fill="none" stroke="${C.orange}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle r="4" fill="${C.navy}"/></g>`;
}

/* ---------- the picture (its own coordinates; the reel zooms it) ---------- */
const GROUND = (() => {
  let s = `<rect x="-400" y="${YT}" width="1900" height="1200" fill="${C.soil}"/>`;
  for (const p of PEBBLES) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`;
  s += `<rect x="${EDGE - 16}" y="${YS}" width="1400" height="${YG - YS}" fill="${C.gravelBg}"/>` + stones(GRAVEL);
  return s;
})();
const GARAGE = (() => {
  const dx0 = 340, dx1 = 1020, dy0 = 600, rows = 4, rh = (YB - dy0) / rows, cols = 4, cw = (dx1 - dx0) / cols;
  let s = `<rect x="-400" y="380" width="1900" height="${YB - 380}" fill="${C.siding}"/>`;
  for (let y = 404; y < YB; y += 36) s += `<rect x="-400" y="${y}" width="1900" height="6" fill="${C.sidingD}" opacity="0.55"/>`;
  s += `<rect x="${dx0 - 18}" y="${dy0 - 18}" width="${dx1 - dx0 + 36}" height="${YB - dy0 + 18}" fill="#fff"/><rect x="${dx0}" y="${dy0}" width="${dx1 - dx0}" height="${YB - dy0}" fill="${C.door}"/>`;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) s += `<rect x="${f1(dx0 + c * cw + 16)}" y="${f1(dy0 + r * rh + 13)}" width="${f1(cw - 32)}" height="${f1(rh - 26)}" rx="7" fill="none" stroke="${C.boardD}" stroke-width="4"/>`;
    if (r) s += `<rect x="${dx0}" y="${f1(dy0 + r * rh - 2)}" width="${dx1 - dx0}" height="4" fill="${C.boardD}"/>`;
  }
  s += `<rect x="${dx0}" y="${YB - 10}" width="${dx1 - dx0}" height="10" fill="${C.steel}" opacity="0.5"/>`;
  // a wall lamp beside the door
  s += `<rect x="252" y="716" width="30" height="46" rx="6" fill="${C.sun}" stroke="${C.steel}" stroke-width="5"/><rect x="246" y="704" width="42" height="14" rx="5" fill="${C.steel}"/>`;
  return s;
})();
const LAWNTOP = (() => {
  let s = `<polygon points="${ptsStr(LAWN)}" fill="${C.grass}"/>`;
  const r = rng(5);
  for (let i = 0; i < 26; i++) { const y = YB + 16 + r() * (YT - YB - 30), x = topX(-40 + r() * (EDGE - 10 + 40), y) - 14; s += `<path d="M${f1(x)},${f1(y)} q4,-10 2,-18 M${f1(x + 9)},${f1(y)} q5,-8 9,-14" stroke="${r() > 0.5 ? C.grassD : C.grassL}" stroke-width="4" fill="none" stroke-linecap="round"/>`; }
  // a bush against the wall
  s += `<g><circle cx="50" cy="${YB - 2}" r="44" fill="${C.grassD}"/><circle cx="108" cy="${YB - 16}" r="54" fill="${C.grass}"/><circle cx="166" cy="${YB + 4}" r="40" fill="${C.grassD}"/><circle cx="92" cy="${YB - 36}" r="9" fill="${C.grassL}"/><circle cx="136" cy="${YB - 4}" r="7" fill="${C.grassL}"/></g>`;
  return s;
})();
const LAWNFACE = (() => {
  let blades = ''; const r = rng(15);
  for (let i = 0; i < 12; i++) { const x = 4 + i * 9.6 + r() * 4, h = 10 + r() * 14; blades += `<path d="M${f1(x)},${YT + 4} q${f1(-3 + r() * 6)},${f1(-h * 0.6)} ${f1(-4 + r() * 8)},${f1(-h)}" stroke="${r() > 0.5 ? C.grassL : C.grassD}" stroke-width="4" fill="none" stroke-linecap="round"/>`; }
  return `<rect x="-400" y="${YT}" width="${EDGE + 400}" height="24" fill="${C.grass}"/><rect x="-400" y="${YT + 18}" width="${EDGE + 400}" height="8" fill="${C.grassD}"/>${blades}`;
})();
const BROOM = (() => { let s = ''; for (let y = YB + 12; y < YT - 4; y += 15) s += `<line x1="0" y1="${y}" x2="1500" y2="${y}" stroke="${C.topD}" stroke-width="2.5" opacity="0.5"/>`; return s; })();
const FACE = `<rect x="${EDGE}" y="${YT}" width="1300" height="${TH}" fill="${C.concrete}"/>` + SPECKS.map(p => `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.concreteL : C.concreteD}"/>`).join('');

function vapor(t, a) {
  if (a <= 0.01) return '';
  let s = '';
  [300, 520, 800, 990].forEach((x, i) => { const u = (t * 0.5 + i * 0.27) % 1, y = 1110 - (i % 2) * 80 - u * 90; s += `<path d="M${x},${f1(y)} q18,-22 0,-44 t0,-44" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity="${(a * 0.85 * clamp(u * 5) * clamp((1 - u) * 4)).toFixed(2)}"/>`; });
  return s;
}
/* the saw: a walk-behind concrete saw seen from the front, coming toward us along the joint. Its blade is edge-on, on the joint line */
function saw(u, a, t) {
  if (a <= 0.01) return '';
  const y = lerp(YB + 34, YT, u), x = topX(JX[1], y) + Math.sin(t * 46) * 1.2;
  let dust = '';
  for (let i = 0; i < 7; i++) { const v = (t * 2.2 + i / 7) % 1, side = i % 2 ? 1 : -1; dust += `<circle cx="${f1(side * (10 + v * 44) + 4)}" cy="${f1(-4 - v * 30 - (i % 3) * 5)}" r="${f1(6 + v * 10)}" fill="#fff" opacity="${(0.8 * (1 - v)).toFixed(2)}"/>`; }
  const two = (d, w1, c1, w2, c2) => `<path d="${d}" fill="none" stroke="${c1}" stroke-width="${w1}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${c2}" stroke-width="${w2}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(1.3)" opacity="${a.toFixed(2)}">
    ${two('M-66,-70 L-50,-150 M-18,-70 L-2,-150', 15, '#fff', 8, C.steel)}${two('M-64,-152 L12,-152', 20, '#fff', 12, C.orange)}
    <ellipse cx="-70" cy="-8" rx="10" ry="14" fill="${C.steel}" stroke="#fff" stroke-width="3"/><ellipse cx="-24" cy="-8" rx="10" ry="14" fill="${C.steel}" stroke="#fff" stroke-width="3"/>
    <rect x="-86" y="-78" width="76" height="62" rx="12" fill="${C.orange}" stroke="#fff" stroke-width="4"/><rect x="-74" y="-62" width="52" height="10" rx="5" fill="${C.orangeD}"/><rect x="-74" y="-44" width="52" height="10" rx="5" fill="${C.orangeD}"/>
    <rect x="-70" y="-104" width="44" height="30" rx="8" fill="${C.steel}" stroke="#fff" stroke-width="4"/>
    <rect x="-4.5" y="-30" width="9" height="40" fill="${C.concreteL}" stroke="${C.steel}" stroke-width="3"/>
    <rect x="-14" y="-92" width="28" height="70" rx="14" fill="${C.navy2}" stroke="#fff" stroke-width="4"/><circle cx="0" cy="-46" r="6" fill="${C.orange}"/>
    ${dust}</g>`;
}

/* o: {g:[..] how far each joint is cut (back to front), ga:[..] how solid, n:[..] the groove on the face, c:[..] the crack under it,
       cross: the joint across the top, hi:[..] orange highlight, wet 0..1, rc: the random crack 0..1, rcA, vapor, saw:{u,a}} */
function picture(id, t, o) {
  let s = GROUND + LAWNFACE;
  // the cut face
  s += FACE + `<rect x="${EDGE}" y="${YT}" width="1300" height="${TH}" fill="none" stroke="${C.concreteD}" stroke-width="5"/>`;
  if (o.wet > 0.01) s += `<rect x="${EDGE}" y="${YT}" width="1300" height="${TH}" fill="${C.wet}" opacity="${(0.5 * o.wet).toFixed(2)}"/>`;
  // the garage behind, the lawn, the top of the slab
  s += GARAGE + LAWNTOP + `<polygon points="${ptsStr(TOP)}" fill="${C.top}"/><g clip-path="url(#topShape${id})">${BROOM}</g>`;
  if (o.wet > 0.01) s += `<polygon points="${ptsStr(TOP)}" fill="${C.wet}" opacity="${(0.5 * o.wet).toFixed(2)}"/>`;
  s += `<line x1="${EDGE}" y1="${YT}" x2="${f1(topX(EDGE, YB))}" y2="${YB}" stroke="${C.concreteD}" stroke-width="5"/><rect x="${EDGE}" y="${YT - 3}" width="1300" height="7" fill="${C.concreteL}"/>`;
  // the joints: lines on top, grooves on the face, cracks under the grooves
  if (o.cross > 0.005) { const x0 = topX(EDGE, JY) + 3, x1 = lerp(x0, 1200, o.cross), al = (o.ga[1]).toFixed(2); s += `<g opacity="${al}"><line x1="${f1(x0)}" y1="${JY}" x2="${f1(x1)}" y2="${JY}" stroke="${C.groove}" stroke-width="7"/><line x1="${f1(x0)}" y1="${JY + 4.5}" x2="${f1(x1)}" y2="${JY + 4.5}" stroke="#fff" stroke-width="2" opacity="0.6"/></g>`; }
  JX.forEach((x, i) => {
    if (o.ga[i] <= 0.01) return;
    let j = '';
    if (o.g[i] > 0.005) { const y1 = lerp(YB, YT, o.g[i]); j += `<line x1="${f1(topX(x, YB))}" y1="${YB}" x2="${f1(topX(x, y1))}" y2="${f1(y1)}" stroke="${C.groove}" stroke-width="8"/><line x1="${f1(topX(x, YB) + 5)}" y1="${YB}" x2="${f1(topX(x, y1) + 5)}" y2="${f1(y1)}" stroke="#fff" stroke-width="2" opacity="0.6"/>`; }
    if (o.n[i] > 0.01) j += `<rect x="${x - NW / 2}" y="${YT - 4}" width="${NW}" height="${f1(4 + ND * o.n[i])}" fill="${C.groove}"/><rect x="${x - NW / 2}" y="${YT - 4}" width="4" height="${f1(4 + ND * o.n[i])}" fill="${C.crack}" opacity="0.55"/>`;
    if (o.c[i] > 0.01) { const pts = partial(CRACKS[i], o.c[i]); j += `<polyline points="${ptsStr(pts)}" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" opacity="0.55"/><polyline points="${ptsStr(pts)}" fill="none" stroke="${C.crack}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`; }
    if (o.hi[i] > 0.01) j += `<line x1="${f1(topX(x, YB))}" y1="${YB}" x2="${x}" y2="${YT}" stroke="${C.orange}" stroke-width="16" stroke-linecap="round" opacity="${(0.85 * o.hi[i]).toFixed(2)}"/><line x1="${x}" y1="${YT}" x2="${x + 3}" y2="${YS}" stroke="${C.orange}" stroke-width="16" stroke-linecap="round" opacity="${(0.45 * o.hi[i]).toFixed(2)}"/>`;
    s += `<g opacity="${o.ga[i].toFixed(2)}">${j}</g>`;
  });
  // the random crack
  if (o.rc > 0.005 && o.rcA > 0.01) {
    const tl = 0.72, a = partial(RC_TOP, seg(o.rc, 0, tl)), b = partial(RC_FACE, seg(o.rc, tl, 1));
    const line = (pts, w) => (pts.length > 1 ? `<polyline points="${ptsStr(pts)}" fill="none" stroke="#fff" stroke-width="${w + 5}" stroke-linejoin="round" stroke-linecap="round" opacity="0.6"/><polyline points="${ptsStr(pts)}" fill="none" stroke="${C.crack}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>` : '');
    s += `<g opacity="${o.rcA.toFixed(2)}">${line(a, 6)}${line(b, 6)}</g>`;
  }
  s += vapor(t, o.vapor);
  if (o.saw) s += saw(o.saw.u, o.saw.a, t);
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
  { n: '1', title: 'Concrete shrinks', reel: ['As it dries, it pulls apart', 'and cracks at random.'] },
  { n: '2', title: 'Control joint', reel: ['A groove cut one quarter', 'of the slab deep.'] },
  { n: '3', title: 'The crack hides', reel: ['It forms under the groove.', 'Straight, and out of sight.'] },
  { n: '4', title: 'Every 8 to 12 ft', reel: ['On a typical 4-inch slab.', 'Cut within hours of the pour.'] }
];
const HOOK = [{ t: 'Why is your driveway', size: 62 }, { t: 'cut into squares?', size: 80, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it's cracking on purpose.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29.72;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 4.569, s1: 4.919, s2: 9.395, s3: 13.556, s4: 17.191, fin: 22.457, cta: 26.345, len: 29.72 };
  const pre = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  let a, sc, p;

  /* ----- the zoom on the middle joint (in during step 2, out at step 4) ----- */
  const kz = easeInOut(seg(d2, 1.7, 2.4)) * (1 - easeInOut(seg(d4, -0.15, 0.5)));
  const Z = lerp(1, ZM, kz), sx = lerp(ZC[0], ZS[0], kz), sy = lerp(ZC[1], ZS[1], kz);
  const mz = (x, y) => [(x - ZC[0]) * Z + sx, (y - ZC[1]) * Z + sy];

  /* ----- the state of the slab ----- */
  const o = { g: [0, 0, 0], ga: [1, 1, 1], n: [0, 0, 0], c: [0, 0, 0], cross: 0, hi: [0, 0, 0], wet: 0, rc: 0, rcA: 1, vapor: 0, saw: null };
  if (pre) {
    const out = 1 - seg(t, T.tear0, T.s1 - 0.02);
    o.g = [1, 1, 1]; o.n = [1, 1, 1]; o.cross = 1; o.ga = [out, out, out];
    o.c = [0, 1, 2].map(i => easeOut(seg(t, 2.5 + i * 0.25, 3.0 + i * 0.25)));
    o.hi = [0, 1, 2].map(i => seg(t, 0.5 + i * 0.2, 0.7 + i * 0.2) * (1 - seg(t, 1.5 + i * 0.2, 1.9 + i * 0.2)) * (0.75 + 0.25 * Math.sin(t * 9)));
    o.wet = seg(t, T.tear0, T.s1 + 0.05);
  } else if (t < T.s2) {
    // step 1: fresh concrete dries, shrinks and cracks at random
    o.wet = Math.max(1 - easeInOut(seg(d1, 0.3, 1.9)), seg(t, T.s2 - 0.2, T.s2));
    o.vapor = seg(d1, 0.2, 0.5) * (1 - seg(d1, 1.9, 2.3));
    o.rc = easeInOut(seg(d1, 1.9, 3.0)); o.rcA = 1 - seg(t, T.s2 - 0.25, T.s2 - 0.05);
  } else if (t < T.s3) {
    // step 2: a fresh slab again, and the saw cuts the joint
    o.wet = 1;
    const u = seg(d2, 0.3, 1.5);
    o.g[1] = u; o.n[1] = easeOut(seg(d2, 1.4, 1.7));
    o.saw = { u, a: seg(d2, 0.12, 0.32) * (1 - seg(d2, 1.5, 1.75)) };
  } else if (t < T.s4) {
    // step 3: it dries and shrinks, and cracks under the groove
    o.wet = 1 - easeInOut(seg(d3, 0.1, 1.3));
    o.g[1] = 1; o.n[1] = 1; o.c[1] = easeInOut(seg(d3, 0.7, 1.6));
  } else {
    // step 4 and the payoff: the other joints
    o.g = [easeInOut(seg(d4, 1.2, 1.9)), 1, easeInOut(seg(d4, 1.35, 2.05))];
    o.cross = easeInOut(seg(d4, 1.3, 2.1));
    o.n = [seg(d4, 1.85, 2.1), 1, seg(d4, 2.0, 2.25)];
    o.c = [easeInOut(seg(d4, 2.3, 2.9)), 1, easeInOut(seg(d4, 2.45, 3.05))];
    if (post) o.hi = [0, 1, 2].map(i => seg(df, 0.5 + i * 0.25, 0.65 + i * 0.25) * (1 - seg(df, 1.0 + i * 0.25, 1.5 + i * 0.25)));
  }
  const pic = `<g mask="url(#topMask${id})"><g transform="translate(${f1(sx)},${f1(sy)}) scale(${Z.toFixed(4)}) translate(${-ZC[0]},${-ZC[1]})">${picture(id, t, o)}</g></g>`;

  /* ----- marks on the picture (screen coordinates) ----- */
  let ov = '';
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.25);
    JX.forEach((x, i) => {
      const q = easeBack(seg(t, 0.45 + i * 0.14, 0.8 + i * 0.14)), pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6);
      ov += badge(f1(topX(x, JY)), JY, '?', 28, qa * clamp(q * 2), Math.max(0.001, q) * pulse);
    });
    [a, sc] = pop(1.3); ov += leader(300, 1452, JX[0], YT + 16, a * qa) + label(id, 270, 1478, 'saw-cut lines', a * qa, sc, { size: 30, w: 264 });
    [a, sc] = pop(3.0); ov += leader(800, 1452, JX[2] + 2, YT + 96, a * qa) + label(id, 800, 1478, 'hidden cracks', a * qa, sc, { size: 30, w: 270 });
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.25, T.s2 - 0.05), o2 = 1 - seg(t, T.s3 - 0.15, T.s3 + 0.05), o3 = 1 - seg(t, T.s4 - 0.2, T.s4);
    if (t < T.s2) {
      // step 1
      [a, sc, p] = pop(T.s1 + 0.3); if (p > 0) ov += badge(232, 1265, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 0.2); ov += label(id, 700, 1265, 'fresh concrete', a * (1 - seg(d1, 1.3, 1.55)), sc, { size: 30, w: 290 });
      const ar = seg(d1, 1.5, 1.75) * o1, push = 6 * Math.sin(t * 8);
      ov += arrow(470, 300 - push, 1265, ar) + arrow(588, 758 + push, 1265, ar);
      [a, sc] = pop(T.s1 + 1.75); ov += label(id, 385, 1198 - 46, 'shrinks', a * o1, sc, { size: 28, w: 160 }) + label(id, 673, 1198 - 46, 'shrinks', a * o1, sc, { size: 28, w: 160 });
      [a, sc] = pop(T.s1 + 3.05); ov += leader(790, 1010, 668, 1030, a * o1) + cross(742, 1010, a * o1, sc) + label(id, 906, 1010, 'random crack', a * o1, sc, { size: 28, w: 250, fill: C.hot, c: '#fff' });
    } else if (t < T.s4) {
      // steps 2 and 3: the badge rides on the top of the slab, beside the joint
      const three = t >= T.s3, b3 = seg(t, T.s3, T.s3 + 0.3), m = mz(806, 1104);
      [a, sc, p] = pop(T.s2 + 0.3); if (p > 0) ov += badge(f1(m[0]), f1(m[1]), three ? '3' : '2', 30, a * o3, sc * (three ? Math.max(0.6, easeBack(b3)) : 1));
      [a, sc] = pop(T.s2 + 0.4); { const su = seg(d2, 0.3, 1.5), yy = lerp(YB + 34, YT, su); ov += label(id, topX(JX[1], yy) - 210, yy - 96, 'saw', a * (1 - seg(d2, 1.4, 1.65)), sc, { size: 30, w: 120 }); }
      // step 2: the groove is one quarter of the slab
      const t0 = mz(0, YT)[1], t1 = mz(0, YS)[1], n1 = mz(0, YT + ND)[1];
      [a, sc] = pop(T.s2 + 2.5); ov += vbar(330, t0 + 5, t1 - 5, a * o2) + label(id, 196, (t0 + t1) / 2, '4 in. slab', a * o2, sc, { size: 30, w: 216 });
      [a, sc] = pop(T.s2 + 3.1); ov += vbar(596, t0 + 5, n1 - 3, a * o2) + label(id, 730, (t0 + n1) / 2 + 1, '1 in. deep', a * o2, sc, { size: 30, w: 216, fill: C.orangeD, c: '#fff' });
      // step 3: it shrinks, and the crack forms under the groove
      if (three) {
        const ar = seg(d3, 0.15, 0.4) * o3, push = 6 * Math.sin(t * 8);
        ov += arrow(456, 256 - push, 1216, ar) + arrow(624, 824 + push, 1216, ar);
        [a, sc] = pop(T.s3 + 0.3); ov += label(id, 356, 1150, 'shrinks', a * o3, sc, { size: 28, w: 160 }) + label(id, 724, 1150, 'shrinks', a * o3, sc, { size: 28, w: 160 });
        [a, sc] = pop(T.s3 + 1.6); ov += leader(700, 1296, 554, 1286, a * o3) + label(id, 836, 1296, 'crack forms here', a * o3, sc, { size: 28, w: 300, fill: C.green, c: '#fff' });
        [a, sc] = pop(T.s3 + 2.4); ov += leader(440, 884, 584, 884, a * o3) + check(70, 884, a * o3, sc) + label(id, 272, 884, 'straight line on top', a * o3, sc, { size: 28, w: 340 });
      }
    } else {
      // step 4: how far apart, and when
      [a, sc, p] = pop(T.s4 + 0.55); if (p > 0) ov += badge(500, 1238, '4', 30, a, sc);
      [a, sc] = pop(T.s4 + 0.6); ov += vbar(790, YT + 8, YS - 8, a) + label(id, 868, 1265, '4 in.', a, sc, { size: 30, w: 116 });
      [a, sc] = pop(T.s4 + 2.0); ov += hbar(1304, JX[0] + 12, JX[1] - 12, a) + label(id, 500, 1304, '8 to 12 ft', a, sc, { size: 30, w: 196, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s4 + 3.3); ov += clock(400, 1490, a, sc) + label(id, 614, 1490, 'cut within hours', a, sc, { size: 30, w: 314 });
    }
    ov = `<g opacity="${(1 - seg(t, T.fin, T.fin + 0.2)).toFixed(2)}">${ov}</g>`;
  }
  if (post) {
    JX.forEach((x, i) => { [a, sc] = pop(T.fin + 0.65 + i * 0.25); ov += check(topX(x, 1118) + 48, 1118, a, sc); });
    [a, sc] = pop(T.fin + 1.7); ov += label(id, 540, 1462, 'the cracks stay in the joints', a, sc, { size: 30, w: 510, fill: C.green, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `Those lines aren't decoration.`, size: 50 }, { raw: `They <tspan fill="${C.hint}">tell the crack where to go.</tspan>`, size: 50, gap: 18 }], { center: true, pad: 50 });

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
