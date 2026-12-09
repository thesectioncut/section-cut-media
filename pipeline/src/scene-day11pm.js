/* The Section Cut — Day 11 PM scene: How a roof truss carries the load. The roof's weight pushes down on the two top chords and
   squeezes them; that tries to push the walls apart, so the bottom chord ties the two ends together and is pulled; the webs in
   between make triangles, and a triangle cannot change shape; the load travels out to the two outside walls
   (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. One picture: a small house cut open across its width, with one truss (the common "W"
   or Fink shape) sitting on the two outside walls. The left half is drawn once and mirrored for the right half.
   Not to scale. Everything that matters stays above y = 1620; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA', steel: '#2B3147',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993',
  grass: '#6CBF4B', grassD: '#4E9E33', grassL: '#8ED36B',
  siding: '#52B3AC', sidingD: '#2C8580', board: '#F2F4F7', boardD: '#BFC6D0',
  room: '#FCF3E3', roomD: '#EBDDC4', insul: '#F6C3CC', insulD: '#E08FA0',
  shingle: '#4A546B', shingleD: '#2B3147', plate: '#DCE1E8', plateD: '#7C8799', glass: '#BFE6FB',
  hot: '#FF4B2B', green: '#2FB673', blue: '#2E9BE6', blueD: '#1A73C0', sofa: '#8DB4E2', sofaD: '#5F8CC4'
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
const ptsStr = a => a.map(p => `${f1(p[0])},${f1(p[1])}`).join(' ');
const mix = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];

/* ---------- geometry ---------- */
const GY = 1340;                  // the floor, and the ground outside
const WTOP = 1010;                // the top of the walls = the underside of the bottom chord
const WL = 160;                   // the middle of the left wall (the right wall is its mirror image, at 920)
const WH = GY - WTOP;
const TH = 26, WEB = 18;          // how thick the chords and the webs are drawn
const RISE = 250, HALF = 540 - WL, L0 = Math.hypot(HALF, RISE);
const TAIL = 74;                  // the overhang at the eave
const SPREAD = 44;                // how far each wall top moves out when nothing ties the two ends together
/* the left half of the truss for a given spread (0..1): the lean of the wall, the heel, the peak, the angle of the top chord */
function geo(s) {
  const th = Math.asin(SPREAD * s / WH), hx = WL - WH * Math.sin(th), hy = GY - WH * Math.cos(th) - TH / 2;
  const half = 540 - hx, py = hy - Math.sqrt(L0 * L0 - half * half);
  return { th, H: [hx, hy], P: [540, py], M: [(hx + 540) / 2, (hy + py) / 2], B: [hx + half * 2 / 3, hy], ang: Math.atan2(py - hy, half) };
}
const G0 = geo(0);
const mir = p => [1080 - p[0], p[1]];
const NODE = { H: G0.H, P: G0.P, M: G0.M, B: G0.B, H2: mir(G0.H), M2: mir(G0.M), B2: mir(G0.B) };
const TRI = [[NODE.H, NODE.M, NODE.B], [NODE.M, NODE.P, NODE.B], [NODE.B, NODE.P, NODE.B2], [NODE.P, NODE.M2, NODE.B2], [NODE.M2, NODE.H2, NODE.B2]];
const onL = f => [NODE.H[0] + HALF * f, NODE.H[1] - RISE * f];      // a point on the left top chord, 0 = heel, 1 = peak
const onR = f => mir(onL(f));

const PEBBLES = (() => { const r = rng(7), out = []; for (let i = 0; i < 330; i++) { const x = -20 + r() * 1120, y = GY + 40 + r() * 560; if (x > 90 && x < 990 && y < GY + 96) continue; out.push({ x, y, r: 2.5 + r() * 6.5, l: r() > 0.5 }); } return out; })();
const SPECK = (seed, n, x0, y0, x1, y1) => { const r = rng(seed); let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${f1(x0 + r() * (x1 - x0))}" cy="${f1(y0 + r() * (y1 - y0))}" r="${f1(1.6 + r() * 2.6)}" fill="${r() > 0.5 ? C.concreteL : C.concreteD}"/>`; return s; };

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <clipPath id="half${id}"><rect x="-300" y="0" width="840" height="1920"/></clipPath>
  <clipPath id="face${id}"><polygon points="120,${GY} 120,${WTOP + 2} 540,${G0.P[1] + 4} 960,${WTOP + 2} 960,${GY}"/></clipPath>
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
/* an arrow from (x0,y0) to (x1,y1), the head at (x1,y1); k makes it slimmer */
function arrow(x0, y0, x1, y1, a, col = C.orange, k = 1) {
  if (a <= 0.01) return '';
  const L = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI, hl = 30 * k, hx = L - hl, hh = 21 * k;
  if (L < hl + 4) return '';
  return `<g opacity="${a.toFixed(2)}" transform="translate(${f1(x0)},${f1(y0)}) rotate(${ang.toFixed(2)})"><line x1="0" y1="0" x2="${f1(hx)}" y2="0" stroke="#fff" stroke-width="${f1(10 * k + 8)}" stroke-linecap="round"/><polygon points="${f1(L + 5)},0 ${f1(hx - 4)},${f1(-hh - 4)} ${f1(hx - 4)},${f1(hh + 4)}" fill="#fff" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><line x1="0" y1="0" x2="${f1(hx)}" y2="0" stroke="${col}" stroke-width="${f1(10 * k)}" stroke-linecap="round"/><polygon points="${f1(L + 3)},0 ${f1(hx - 2)},${f1(-hh)} ${f1(hx - 2)},${f1(hh)}" fill="${col}"/></g>`;
}
/* a measuring bar with a tick at each end */
function hbar(y, x0, x1, a) {
  if (a <= 0.01) return '';
  const d = `M${f1(x0)},${y} L${f1(x1)},${y} M${f1(x0)},${y - 17} L${f1(x0)},${y + 17} M${f1(x1)},${y - 17} L${f1(x1)},${y + 17}`;
  return `<g opacity="${a.toFixed(2)}" fill="none" stroke-linecap="round"><path d="${d}" stroke="#fff" stroke-width="13"/><path d="${d}" stroke="${C.orange}" stroke-width="7"/></g>`;
}

/* ---------- the pieces of the picture ---------- */
/* a piece of lumber from p to q; tint lays a colour over it */
function beam(p, q, th, tint, ta = 0) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), ang = Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI;
  if (L < 3) return '';
  return `<g transform="translate(${f1(p[0])},${f1(p[1])}) rotate(${ang.toFixed(2)})"><rect x="0" y="${-th / 2}" width="${f1(L)}" height="${th}" fill="${C.pine}" stroke="${C.pineD}" stroke-width="3.5"/><line x1="7" y1="${f1(-th / 6)}" x2="${f1(Math.max(8, L - 7))}" y2="${f1(-th / 6)}" stroke="${C.pineL}" stroke-width="3" opacity="0.85"/>${ta > 0.01 ? `<rect x="0" y="${-th / 2}" width="${f1(L)}" height="${th}" fill="${tint}" opacity="${(0.62 * ta).toFixed(2)}"/>` : ''}</g>`;
}
/* a metal connector plate */
function plate(p, deg, a, w = 46, h = 30) {
  if (a <= 0.01) return '';
  let dots = '';
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) dots += `<circle cx="${f1(-w / 2 + 8 + i * (w - 16) / 3)}" cy="${f1(-h / 2 + 9 + j * (h - 18))}" r="2.4" fill="${C.plateD}"/>`;
  return `<g transform="translate(${f1(p[0])},${f1(p[1])}) rotate(${deg.toFixed(1)}) scale(${Math.max(0.001, easeBack(clamp(a))).toFixed(3)})" opacity="${clamp(a * 2).toFixed(2)}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="4" fill="${C.plate}" stroke="${C.plateD}" stroke-width="3"/>${dots}</g>`;
}
/* the left wall, cut open: siding, sheathing, studs and insulation, drywall, the plates top and bottom */
const WALL = (() => {
  const x0 = WL - 20, x1 = WL + 20;
  let s = `<rect x="${x0}" y="${WTOP}" width="40" height="${WH}" fill="${C.insul}"/>`;
  for (let y = WTOP + 46; y < GY - 26; y += 24) s += `<path d="M${x0 + 5},${y} q7.5,-10 15,0 t15,0" fill="none" stroke="${C.insulD}" stroke-width="3" stroke-linecap="round"/>`;
  s += `<rect x="${x0}" y="${WTOP}" width="40" height="${WH}" fill="none" stroke="${C.pineD}" stroke-width="3"/>`;
  s += `<rect x="${x0 - 8}" y="${WTOP}" width="8" height="${WH}" fill="${C.pineL}" stroke="${C.pineD}" stroke-width="2.5"/>`;
  s += `<rect x="${x0 - 21}" y="${WTOP + 8}" width="13" height="${WH - 8}" fill="${C.siding}" stroke="${C.sidingD}" stroke-width="2.5"/>`;
  for (let y = WTOP + 36; y < GY; y += 28) s += `<line x1="${x0 - 21}" y1="${y}" x2="${x0 - 8}" y2="${y}" stroke="${C.sidingD}" stroke-width="2.5"/>`;
  s += `<rect x="${x1}" y="${WTOP}" width="8" height="${WH}" fill="${C.board}" stroke="${C.boardD}" stroke-width="2.5"/>`;
  s += `<rect x="${x0}" y="${WTOP}" width="40" height="26" fill="${C.pine}" stroke="${C.pineD}" stroke-width="3"/><line x1="${x0}" y1="${WTOP + 13}" x2="${x1}" y2="${WTOP + 13}" stroke="${C.pineD}" stroke-width="3"/>`;
  s += `<rect x="${x0}" y="${GY - 16}" width="40" height="16" fill="${C.pine}" stroke="${C.pineD}" stroke-width="3"/>`;
  return s;
})();
const GROUND = (() => {
  let s = `<rect x="-20" y="${GY}" width="1120" height="640" fill="${C.soil}"/>`;
  for (const p of PEBBLES) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`;
  s += `<rect x="-20" y="${GY}" width="126" height="22" fill="${C.grass}"/><rect x="-20" y="${GY + 16}" width="126" height="6" fill="${C.grassD}"/><rect x="974" y="${GY}" width="126" height="22" fill="${C.grass}"/><rect x="974" y="${GY + 16}" width="126" height="6" fill="${C.grassD}"/>`;
  // the slab, thicker under the two walls
  const slab = `M100,${GY} L980,${GY} L980,${GY + 84} L866,${GY + 84} L866,${GY + 34} L214,${GY + 34} L214,${GY + 84} L100,${GY + 84} Z`;
  s += `<path d="${slab}" fill="${C.concrete}"/>` + SPECK(61, 160, 106, GY + 5, 974, GY + 30) + SPECK(62, 50, 106, GY + 34, 208, GY + 80) + SPECK(63, 50, 872, GY + 34, 974, GY + 80) + `<path d="${slab}" fill="none" stroke="${C.concreteD}" stroke-width="5"/>`;
  // bushes
  s += `<circle cx="34" cy="${GY - 6}" r="40" fill="${C.grassD}"/><circle cx="76" cy="${GY + 2}" r="30" fill="${C.grass}"/><circle cx="1046" cy="${GY - 8}" r="42" fill="${C.grassD}"/><circle cx="1004" cy="${GY + 2}" r="28" fill="${C.grass}"/>`;
  return s;
})();
/* the room: a sofa, a plant and the baseboard (kept low, so the labels have the back wall to themselves) */
const ROOMDECOR = (() => {
  let s = `<rect x="188" y="${GY - 18}" width="704" height="18" fill="${C.roomD}"/>`;
  s += `<rect x="270" y="1232" width="200" height="70" rx="16" fill="${C.sofa}" stroke="${C.sofaD}" stroke-width="4"/><rect x="262" y="1278" width="216" height="44" rx="12" fill="${C.sofa}" stroke="${C.sofaD}" stroke-width="4"/><line x1="370" y1="1282" x2="370" y2="1318" stroke="${C.sofaD}" stroke-width="4"/>`;
  s += `<rect x="244" y="1262" width="34" height="62" rx="13" fill="${C.sofa}" stroke="${C.sofaD}" stroke-width="4"/><rect x="462" y="1262" width="34" height="62" rx="13" fill="${C.sofa}" stroke="${C.sofaD}" stroke-width="4"/>`;
  s += `<path d="M784,1264 q-28,-30 -10,-58 q24,22 18,58 Z M802,1264 q4,-46 42,-58 q6,32 -28,60 Z M792,1264 q-6,-50 6,-76 q22,34 6,76 Z" fill="${C.grassD}"/><path d="M762,1262 L838,1262 L828,${GY - 2} L772,${GY - 2} Z" fill="#D9713C" stroke="#B4552A" stroke-width="4" stroke-linejoin="round"/><rect x="754" y="1250" width="92" height="18" rx="6" fill="#D9713C" stroke="#B4552A" stroke-width="4"/>`;
  return s;
})();
/* the front of the house (it is cut away in the first second) */
const FRONT = (() => {
  let s = `<polygon points="120,${GY} 120,${WTOP + 2} 540,${f1(G0.P[1] + 4)} 960,${WTOP + 2} 960,${GY}" fill="${C.siding}"/>`;
  for (let y = 786; y < GY; y += 28) s += `<line x1="100" y1="${y}" x2="980" y2="${y}" stroke="${C.sidingD}" stroke-width="3" opacity="0.6"/>`;
  s += `<rect x="120" y="${WTOP + 2}" width="16" height="${WH - 2}" fill="#fff"/><rect x="944" y="${WTOP + 2}" width="16" height="${WH - 2}" fill="#fff"/>`;
  // the door, two windows, the gable vent
  s += `<rect x="472" y="1108" width="136" height="${GY - 1108}" fill="#fff"/><rect x="484" y="1120" width="112" height="${GY - 1120}" fill="${C.orange}"/><rect x="498" y="1136" width="84" height="74" rx="5" fill="none" stroke="${C.orangeD}" stroke-width="5"/><rect x="498" y="1226" width="84" height="94" rx="5" fill="none" stroke="${C.orangeD}" stroke-width="5"/><circle cx="582" cy="1218" r="7" fill="#fff"/>`;
  [236, 704].forEach(x => { s += `<rect x="${x}" y="1096" width="140" height="140" rx="6" fill="#fff"/><rect x="${x + 12}" y="1108" width="116" height="116" fill="${C.glass}"/><line x1="${x + 70}" y1="1108" x2="${x + 70}" y2="1224" stroke="#fff" stroke-width="7"/><line x1="${x + 12}" y1="1166" x2="${x + 128}" y2="1166" stroke="#fff" stroke-width="7"/>`; });
  s += `<circle cx="540" cy="900" r="40" fill="#fff"/><circle cx="540" cy="900" r="30" fill="${C.sidingD}"/>`;
  for (let y = 882; y <= 918; y += 12) s += `<line x1="${f1(540 - Math.sqrt(900 - (y - 900) ** 2))}" y1="${y}" x2="${f1(540 + Math.sqrt(900 - (y - 900) ** 2))}" y2="${y}" stroke="#fff" stroke-width="4"/>`;
  return s;
})();
/* the top chord with the roof on it, drawn from the heel (0,0) along +x to the peak */
function topChord(tint, ta) {
  let s = `<rect x="${-TAIL}" y="${-TH / 2}" width="${f1(L0 + TAIL + 24)}" height="${TH}" fill="${C.pine}" stroke="${C.pineD}" stroke-width="3.5"/><line x1="${-TAIL + 7}" y1="${f1(-TH / 6)}" x2="${f1(L0 + 20)}" y2="${f1(-TH / 6)}" stroke="${C.pineL}" stroke-width="3" opacity="0.85"/>`;
  if (ta > 0.01) s += `<rect x="${-TAIL}" y="${-TH / 2}" width="${f1(L0 + TAIL + 24)}" height="${TH}" fill="${tint}" opacity="${(0.62 * ta).toFixed(2)}"/>`;
  s += `<rect x="${-TAIL - 4}" y="${-TH / 2 - 11}" width="${f1(L0 + TAIL + 40)}" height="11" fill="${C.pineL}" stroke="${C.pineD}" stroke-width="2.5"/>`;
  s += `<rect x="${-TAIL - 12}" y="${-TH / 2 - 26}" width="${f1(L0 + TAIL + 60)}" height="15" rx="3" fill="${C.shingle}" stroke="${C.shingleD}" stroke-width="2.5"/>`;
  for (let x = -TAIL + 26; x < L0 + 30; x += 44) s += `<line x1="${x}" y1="${-TH / 2 - 24}" x2="${x}" y2="${-TH / 2 - 13}" stroke="${C.shingleD}" stroke-width="2.5"/>`;
  return s;
}

/* o: {s: spread 0..1, bc: the bottom chord 0..1, webA: the webs 0..1, wl, wr: how far each web has grown [short, long],
       pl: the plates 0..1, tri: [5] the triangles lit, hiTop, hiBot, hiWeb: tints, cut: the x of the cut line, or null once the front is gone} */
function picture(id, t, o) {
  const G = geo(o.s), deg = G.ang * 180 / Math.PI, lean = -G.th * 180 / Math.PI;
  const rot = (x, y) => { const c = Math.cos(-G.th), s = Math.sin(-G.th); return [WL + (x - WL) * c - (y - GY) * s, GY + (x - WL) * s + (y - GY) * c]; };
  const flip = x => `<g transform="translate(1080,0) scale(-1,1)">${x}</g>`;
  let s = GROUND;
  // the room between the two walls, and the attic above it
  const a = rot(WL + 26, WTOP), b = rot(WL + 26, GY);
  s += `<polygon points="${ptsStr([a, mir(a), mir(b), b])}" fill="${C.room}"/>` + ROOMDECOR;
  s += `<polygon points="${ptsStr([G.H, G.P, mir(G.H)])}" fill="#3A4566" opacity="0.2"/>`;
  TRI.forEach((tr, i) => { if (o.tri[i] > 0.01) s += `<polygon points="${ptsStr(tr)}" fill="${C.orange}" opacity="${o.tri[i].toFixed(2)}"/>`; });
  // the walls
  const wall = `<g transform="rotate(${lean.toFixed(3)},${WL},${GY})">${WALL}</g>`;
  s += wall + flip(wall);
  // the webs: the short one (top chord to bottom chord) and the long one (bottom chord to peak) on each side
  if (o.webA > 0.01) {
    const L = beam(G.M, mix(G.M, G.B, o.wl[0]), WEB, C.orange, o.hiWeb) + beam(G.B, mix(G.B, G.P, o.wl[1]), WEB, C.orange, o.hiWeb);
    const R = beam(G.P, mix(G.P, G.B, o.wr[1]), WEB, C.orange, o.hiWeb) + beam(G.B, mix(G.B, G.M, o.wr[0]), WEB, C.orange, o.hiWeb);
    s += `<g opacity="${o.webA.toFixed(2)}">${L}${flip(R)}</g>`;
  }
  // the bottom chord and the ceiling under it
  if (o.bc > 0.01) {
    const x0 = G.H[0] - 10, x1 = 1080 - x0;
    s += `<g opacity="${o.bc.toFixed(2)}"><rect x="${f1(a[0])}" y="${WTOP}" width="${f1(1080 - 2 * a[0])}" height="10" fill="${C.board}" stroke="${C.boardD}" stroke-width="2.5"/>${beam([x0, G.H[1]], [x1, G.H[1]], TH, C.blue, o.hiBot)}</g>`;
  }
  // the top chords and the roof on them
  const half = `<g clip-path="url(#half${id})"><g transform="translate(${f1(G.H[0])},${f1(G.H[1])}) rotate(${deg.toFixed(3)})">${topChord(C.orange, o.hiTop)}</g></g>`;
  s += half + flip(half);
  s += `<path d="M508,${f1(G.P[1] - 22)} L540,${f1(G.P[1] - 46)} L572,${f1(G.P[1] - 22)}" fill="none" stroke="${C.shingleD}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`;
  // the metal plates at the joints
  if (o.pl > 0.01) {
    const n = [Math.sin(G.ang), -Math.cos(G.ang)];     // toward the inside of the truss, across the top chord
    const pls = plate([G.H[0] + 40, G.H[1] - 12], deg / 2, o.pl, 58, 34) + plate([G.M[0] - n[0] * 8, G.M[1] - n[1] * 8], deg, o.pl) + plate([G.B[0], G.B[1] - 6], 0, o.pl, 58, 32);
    const all = pls + flip(pls) + plate([540, G.P[1] + 22], 0, o.pl, 64, 40);
    // while the front is still being cut away, the plates behind it stay hidden
    s += o.cut !== null ? `<clipPath id="wipeP${id}"><rect x="-100" y="0" width="${f1(o.cut + 100)}" height="1920"/></clipPath><g clip-path="url(#wipeP${id})">${all}</g>` : all;
  }
  // the front of the house, cut away from left to right
  if (o.cut !== null) {
    s += `<clipPath id="wipe${id}"><rect x="${f1(o.cut)}" y="0" width="1300" height="1920"/></clipPath><g clip-path="url(#wipe${id})"><g clip-path="url(#face${id})">${FRONT}</g></g>`;
    s += `<line x1="${f1(o.cut)}" y1="690" x2="${f1(o.cut)}" y2="${GY + 14}" stroke="#fff" stroke-width="14" stroke-linecap="round"/><line x1="${f1(o.cut)}" y1="690" x2="${f1(o.cut)}" y2="${GY + 14}" stroke="${C.orange}" stroke-width="8" stroke-linecap="round" stroke-dasharray="26 14"/>`;
  }
  return s;
}
/* a square frame leans over, a triangle cannot */
function demo(id, t, a, sc) {
  if (a <= 0.01) return '';
  const dx = 36 * Math.sin(t * 5.2), stick = (p, q) => `<line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}" stroke="${C.pineD}" stroke-width="17" stroke-linecap="round"/><line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}" stroke="${C.pine}" stroke-width="10" stroke-linecap="round"/>`;
  const pin = p => `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="6" fill="${C.steel}"/>`;
  const q = [[-196, 62], [-76, 62], [-76 + dx, -58], [-196 + dx, -58]], tr = [[76, 62], [196, 62], [136, -58]];
  let s = `<rect x="-290" y="-118" width="580" height="236" rx="34" fill="#fff" stroke="${C.navy}" stroke-width="4" filter="url(#soft${id})"/>`;
  s += stick(q[0], q[1]) + stick(q[1], q[2]) + stick(q[2], q[3]) + stick(q[3], q[0]) + q.map(pin).join('');
  s += stick(tr[0], tr[1]) + stick(tr[1], tr[2]) + stick(tr[2], tr[0]) + tr.map(pin).join('');
  s += `<text x="-136" y="104" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="27" fill="${C.hot}">leans over</text><text x="136" y="104" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="27" fill="${C.green}">stays put</text>`;
  s += `<g transform="translate(-250,-78) scale(0.62)"><circle r="33" fill="${C.hot}"/><path d="M-11,-11 L11,11 M11,-11 L-11,11" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/></g><g transform="translate(250,-78) scale(0.62)"><circle r="33" fill="${C.green}"/><path d="M-13,1 L-4,10 L13,-9" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  return `<g transform="translate(540,1176) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}">${s}</g>`;
}
/* a handsaw with a "no" sign over it */
function noSaw(x, y, a, sc) {
  if (a <= 0.01) return '';
  let teeth = 'M-62,22';
  for (let i = 0; i < 12; i++) teeth += ` l5,9 l5,-9`;
  const saw = `<g transform="rotate(-24)"><path d="M-62,-12 L58,-2 L58,22 L-62,22 Z" fill="${C.plate}" stroke="${C.steel}" stroke-width="4" stroke-linejoin="round"/><path d="${teeth}" fill="none" stroke="${C.steel}" stroke-width="4" stroke-linejoin="round"/><rect x="-104" y="-22" width="50" height="52" rx="12" fill="${C.orange}" stroke="${C.steel}" stroke-width="4"/><rect x="-90" y="-6" width="22" height="20" rx="7" fill="#fff" stroke="${C.steel}" stroke-width="4"/></g>`;
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="86" fill="#fff" opacity="0.92"/>${saw}<circle r="80" fill="none" stroke="${C.hot}" stroke-width="13"/><line x1="-56" y1="-56" x2="56" y2="56" stroke="#fff" stroke-width="21"/><line x1="-56" y1="-56" x2="56" y2="56" stroke="${C.hot}" stroke-width="13"/></g>`;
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
  { n: '1', title: 'Top chords: squeezed', reel: ["The roof's weight pushes down", 'on the two sloped top chords.'] },
  { n: '2', title: 'Bottom chord: pulled', reel: ['The roof tries to spread the walls.', 'The bottom chord ties them together.'] },
  { n: '3', title: 'Webs make triangles', reel: ['The webs tie the chords together.', "A triangle can't change shape."] },
  { n: '4', title: 'Out to the walls', reel: ['The load travels to the outside walls.', 'A typical truss needs no middle wall.'] }
];
const HOOK = [{ t: 'How do 2x4s', size: 62 }, { t: 'hold up your roof?', size: 80, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it's all triangles.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 28.7;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 4.239, s1: 4.589, s2: 8.416, s3: 12.852, s4: 17.208, fin: 21.674, cta: 25.286, len: 28.7 };
  const pre = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  let a, sc, p;
  const GHOST = 0.26;

  /* ----- the state of the truss ----- */
  const o = { s: 0, bc: 1, webA: 1, wl: [1, 1], wr: [1, 1], pl: 1, tri: [0, 0, 0, 0, 0], hiTop: 0, hiBot: 0, hiWeb: 0, cut: null };
  if (pre) {
    const k = seg(t, -0.6, 0.75); if (k < 1) o.cut = lerp(100, 1000, easeInOut(k));
    const g = lerp(1, GHOST, seg(t, T.tear0, T.s1 - 0.02));
    o.bc = g; o.webA = g; o.pl = lerp(1, 0, seg(t, T.tear0, T.s1 - 0.05));
  } else if (t < T.s2) {
    // step 1: the weight comes down on the top chords
    o.bc = GHOST; o.webA = GHOST; o.pl = 0;
    o.hiTop = seg(d1, 1.3, 1.6) * (0.8 + 0.2 * Math.sin(t * 7));
  } else if (t < T.s3) {
    // step 2: with nothing to tie them, the walls spread; the bottom chord pulls them back
    o.webA = GHOST * (1 - seg(d2, 0, 0.25)); o.pl = 0;
    o.s = easeInOut(seg(d2, 0.3, 1.3)) - easeInOut(seg(d2, 2.15, 2.75));
    o.bc = d2 < 1 ? GHOST * (1 - seg(d2, 0, 0.25)) : seg(d2, 1.95, 2.25);
    o.hiBot = seg(d2, 2.75, 3.05) * (0.8 + 0.2 * Math.sin(t * 7));
    o.hiTop = 0.5 * (1 - seg(d2, 0, 0.4));
  } else if (t < T.s4) {
    // step 3: the webs go in, in the order of the letter W, and make five triangles
    o.wl = [seg(d3, 0.2, 0.55), seg(d3, 0.45, 0.85)]; o.wr = [seg(d3, 1.0, 1.35), seg(d3, 0.75, 1.15)];
    o.pl = seg(d3, 1.25, 1.6);
    o.tri = TRI.map((_, i) => seg(d3, 1.5 + i * 0.16, 1.7 + i * 0.16) * lerp(0.5, 0.24, seg(d3, 1.75 + i * 0.16, 2.3 + i * 0.16)));
  } else if (!post) {
    o.tri = TRI.map(() => 0.24 * (1 - seg(d4, 0, 0.5)));
  } else {
    // the payoff: every piece is working
    o.hiTop = seg(df, 0.3, 0.55) * (1 - seg(df, 1.1, 1.5)); o.hiBot = seg(df, 0.55, 0.8) * (1 - seg(df, 1.35, 1.75)); o.hiWeb = seg(df, 0.8, 1.05) * (1 - seg(df, 1.6, 2.0));
  }
  const G = geo(o.s);
  const pic = picture(id, t, o);

  /* ----- marks on the picture (screen coordinates) ----- */
  let ov = '';
  const bob = 5 + 5 * Math.sin(t * 8);
  const lift = 44;      // from the middle of a top chord straight up to the top of the shingles
  // the weight of the roof: three arrows on each slope
  const weight = (al, t0) => { let s = ''; [0.25, 0.5, 0.76].forEach((f, i) => { const q = t0 === null ? 1 : seg(t, t0 + i * 0.12, t0 + 0.3 + i * 0.12), pl = onL(f), y1 = pl[1] - lift - 6 - bob, y0 = y1 - 104; [pl[0], 1080 - pl[0]].forEach(x => { s += arrow(x, y0, x, lerp(y0 + 36, y1, easeOut(q)), al * clamp(q * 2)); }); }); return s; };
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.25);
    [[mix(NODE.B, NODE.P, 0.5), 0.8], [mix(NODE.B2, NODE.P, 0.5), 0.95]].forEach(([pt, t0], i) => { const q = easeBack(seg(t, t0, t0 + 0.35)), pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(f1(pt[0]), f1(pt[1]), '?', 28, qa * clamp(q * 2), Math.max(0.001, q) * pulse); });
    [a, sc] = pop(1.4); ov += leader(330, 1094, 300, NODE.H[1] + 4, a * qa) + label(id, 330, 1120, 'just 2x4s', a * qa, sc, { size: 30, w: 200 });
    [a, sc] = pop(2.8); ov += leader(760, 1094, NODE.B2[0] + 6, NODE.B2[1] - 4, a * qa) + label(id, 760, 1120, 'metal plates', a * qa, sc, { size: 30, w: 244 });
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.25, T.s2 - 0.05), o2 = 1 - seg(t, T.s3 - 0.2, T.s3), o3 = 1 - seg(t, T.s4 - 0.2, T.s4);
    if (t < T.s2) {
      // step 1: weight down, top chords squeezed
      ov += weight(o1, T.s1 + 0.2);
      [a, sc, p] = pop(T.s1 + 0.3); if (p > 0) ov += badge(540, 668, '1', 30, a * o1, sc);
      const sq = seg(d1, 1.4, 1.7) * o1, pin = 4 * Math.sin(t * 8);
      [[onL, 1], [onR, 1]].forEach(([fn]) => { const p0 = fn(0.12), p1 = fn(0.42 + pin / 400), p2 = fn(0.9), p3 = fn(0.6 - pin / 400); ov += arrow(p0[0], p0[1], p1[0], p1[1], sq, C.orangeD, 0.72) + arrow(p2[0], p2[1], p3[0], p3[1], sq, C.orangeD, 0.72); });
      [a, sc] = pop(T.s1 + 1.7); ov += label(id, 118, 846, 'squeezed', a * o1, sc, { size: 28, w: 190, fill: C.orangeD, c: '#fff' }) + label(id, 962, 846, 'squeezed', a * o1, sc, { size: 28, w: 190, fill: C.orangeD, c: '#fff' });
    } else if (t < T.s3) {
      // step 2: the walls spread, then the bottom chord ties them
      [a, sc, p] = pop(T.s2 + 0.2); if (p > 0) ov += badge(540, 1084, '2', 30, a * o2, sc);
      const sp = seg(d2, 0.35, 0.6) * (1 - seg(d2, 2.0, 2.3)) * o2;
      ov += arrow(G.H[0] - 28, 1062, G.H[0] - 94 - bob, 1062, sp, C.hot) + arrow(1080 - G.H[0] + 28, 1062, 1080 - G.H[0] + 94 + bob, 1062, sp, C.hot);
      const w1 = 1 - seg(d2, 2.0, 2.3);
      [a, sc] = pop(T.s2 + 1.15); ov += cross(352, 1196, a * w1 * o2, sc) + label(id, 578, 1196, 'walls pushed apart', a * w1 * o2, sc, { size: 30, w: 360, fill: C.hot, c: '#fff' });
      const pu = seg(d2, 2.8, 3.1) * o2;
      ov += arrow(500, NODE.H[1], 318 - bob, NODE.H[1], pu, C.blue, 0.8) + arrow(580, NODE.H[1], 762 + bob, NODE.H[1], pu, C.blue, 0.8);
      [a, sc] = pop(T.s2 + 3.0); ov += check(404, 1196, a * o2, sc) + label(id, 574, 1196, 'pulled tight', a * o2, sc, { size: 30, w: 240, fill: C.blue, c: '#fff' });
    } else if (t < T.s4) {
      // step 3: webs and triangles
      [a, sc, p] = pop(T.s3 + 1.45); if (p > 0) ov += badge(540, 912, '3', 30, a * o3, sc);
      [a, sc] = pop(T.s3 + 0.5); ov += leader(250, 1094, mix(NODE.M, NODE.B, 0.55)[0], mix(NODE.M, NODE.B, 0.55)[1], a * (1 - seg(d3, 2.0, 2.25)) * o3) + label(id, 250, 1120, 'webs', a * (1 - seg(d3, 2.0, 2.25)) * o3, sc, { size: 30, w: 130 });
      [a, sc] = pop(T.s3 + 2.25); ov += demo(id, t, a * o3, sc);
    } else {
      // step 4: the load goes out to the outside walls
      ov += weight(1, T.s4 + 0.1);
      const fl = seg(d4, 0.3, 0.6);
      for (let k = 0; k < 6; k++) {
        const u = (t * 0.42 + k / 6) % 1, dist = u * (L0 + WH - 8), pt = dist < L0 ? mix(NODE.P, NODE.H, dist / L0) : [WL, NODE.H[1] + (dist - L0)], al = fl * clamp(u * 8) * clamp((1 - u) * 8);
        [pt[0], 1080 - pt[0]].forEach(x => { ov += `<circle cx="${f1(x)}" cy="${f1(pt[1])}" r="11" fill="${C.orange}" stroke="#fff" stroke-width="4.5" opacity="${al.toFixed(2)}"/>`; });
      }
      { const q = seg(d4, 1.2, 1.5); [WL, 1080 - WL].forEach(x => { ov += arrow(x, GY + 14, x, lerp(GY + 50, GY + 112 + bob, easeOut(q)), clamp(q * 2)); }); }
      [a, sc, p] = pop(T.s4 + 0.3); if (p > 0) ov += badge(540, 1090, '4', 30, a, sc);
      [a, sc] = pop(T.s4 + 1.4); ov += leader(214, 1100, WL + 22, 1100, a) + label(id, 322, 1100, 'outside wall', a, sc, { size: 28, w: 216 }) + leader(866, 1100, 1080 - WL - 22, 1100, a) + label(id, 758, 1100, 'outside wall', a, sc, { size: 28, w: 216 });
      [a, sc] = pop(T.s4 + 2.5); ov += hbar(1176, 200, 880, a) + label(id, 540, 1176, 'no wall needed here', a, sc, { size: 30, w: 366, fill: C.green, c: '#fff' });
    }
    ov = `<g opacity="${(1 - seg(t, T.fin, T.fin + 0.2)).toFixed(2)}">${ov}</g>`;
  }
  if (post) {
    const c = mix(NODE.B2, NODE.P, 0.5);
    [a, sc] = pop(T.fin + 0.9); ov += noSaw(f1(c[0] + 6), f1(c[1]), a, sc);
    [a, sc] = pop(T.fin + 2.2); ov += label(id, 540, 1176, 'changes need an engineer', a, sc, { size: 30, w: 450 });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `So never cut a truss.`, size: 56 }, { raw: `<tspan fill="${C.hint}">Every piece is working.</tspan>`, size: 50, gap: 18 }], { center: true, pad: 50 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const s2 = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${s2})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a remodeler</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pic + ov + cards + cta;
  stage(W, H, inner, id);
};
