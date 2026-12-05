/* The Section Cut — Day 7 PM scene: How attic ventilation works (soffit to ridge). Air in at the soffit vents, baffles keep the
   path open, warm air out at the ridge, winter and summer (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. A cut through the top of a house: a room, the insulated ceiling, the attic and the roof.
   Steps 1 and 2 and the payoff add a round close-up of the left eave: soffit vent, wall plate, baffle, insulation, roof deck.
   Everything that matters stays above y = 1620; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA', steel: '#2B3147', steelL: '#5B6688',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993',
  grass: '#6CBF4B', grassD: '#4E9E33', hill: '#93D276', hillD: '#7FC463',
  teal: '#3BA7A0', tealD: '#2C8580', board: '#E3E7EC', boardD: '#BFC6D0',
  metal: '#C9CFDA', metalD: '#8792A8', slate: '#3A4462', slateL: '#5B6688', asphalt: '#4A5470',
  hot: '#FF4B2B', hotL: '#FF6A4D', green: '#2FB673', greenL: '#5FE0A0',
  water: '#3FA9EC', waterD: '#1E88E5', waterL: '#C9EBFD', panel: '#F7FAFD',
  room: '#FFF6E2', roomD: '#F1E2C2', attic: '#F3E2BF', atticD: '#E9D8B2',
  batt: '#FBE08C', battD: '#E2B040', battL: '#FDF0BF', warm: '#FF7A2E', sun: '#FFC93C'
};
const FONT = "Poppins, 'Inter', sans-serif";

/* ---------- helpers ---------- */
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeIn = t => t * t * t;
const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const f1 = v => v.toFixed(1);
const ptsStr = a => a.map(p => `${f1(p[0])},${f1(p[1])}`).join(' ');
/* the first part (0..1 of its length) of a line through pts */
function cutPath(pts, p) {
  if (p >= 1) return pts;
  let L = 0; const d = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); d.push(l); L += l; }
  let rest = L * clamp(p); const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) { if (rest >= d[i - 1]) { out.push(pts[i]); rest -= d[i - 1]; } else { const k = rest / d[i - 1]; out.push([lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)]); break; } }
  return out;
}

/* ---------- geometry ---------- */
const XL = 170, XR = 910, WT = 30, CX = 540;      // outside faces of the walls; wall thickness; the ridge
const RY = 720, M = 0.66;                          // top of the roof at the ridge; the slope
const topY = x => RY + M * Math.abs(x - CX);       // top of the shingles
const PLATE = 1000, CEIL = 1030;                   // top of the walls; underside of the ceiling
const EDGE = 86;                                   // the roof edge (the overhang)
const SOF = 1070;                                  // the soffit
const INS = 950;                                   // top of the insulation
const baffleY = x => topY(x) + 36;                 // the baffle, a little under the roof deck
const FLOOR = 1340, GRADE = 1352;
const ZC = { x: 540, y: 1262, r: 188 };            // the close-up of the eave (drawn at r = 188, then enlarged by ZK)
const ZK = 1.2;
const zT = x => -74 - M * (x + 2);                 // top of the shingles in the close-up (its own coordinates)
const zB = x => zT(x) + 60;                        // the baffle in the close-up

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="air${id}" gradientUnits="userSpaceOnUse" x1="150" y1="0" x2="${CX}" y2="0"><stop offset="0" stop-color="${C.water}"/><stop offset="0.45" stop-color="${C.water}"/><stop offset="1" stop-color="${C.warm}"/></linearGradient>
  <clipPath id="zoom${id}"><circle cx="0" cy="0" r="${ZC.r}"/></clipPath>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}

function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

/* ---------- the ground and the room ---------- */
const PEBBLES = (() => { const r = rng(19), out = []; for (let i = 0; i < 220; i++) { const x = r() * 1080, y = GRADE + 28 + r() * 560; if (x > XL - 14 && x < XR + 14 && y < GRADE + 84) continue; out.push({ x, y, r: 2.5 + r() * 6.5, l: r() > 0.5 }); } return out; })();
function drawGround() {
  let s = `<rect x="-20" y="${GRADE}" width="1120" height="640" fill="${C.soil}"/>`;
  for (const p of PEBBLES) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`;
  s += `<rect x="-20" y="${GRADE}" width="${XL + 14}" height="16" fill="${C.grass}"/><rect x="${XR + 6}" y="${GRADE}" width="200" height="16" fill="${C.grass}"/><rect x="-20" y="${GRADE}" width="${XL + 14}" height="5" fill="${C.hill}"/><rect x="${XR + 6}" y="${GRADE}" width="200" height="5" fill="${C.hill}"/>`;
  // the slab and its thick edges
  s += `<rect x="${XL - 6}" y="${FLOOR}" width="${XR - XL + 12}" height="16" fill="${C.concrete}"/><rect x="${XL - 6}" y="${FLOOR}" width="42" height="72" fill="${C.concrete}"/><rect x="${XR - 36}" y="${FLOOR}" width="42" height="72" fill="${C.concrete}"/><rect x="${XL - 6}" y="${FLOOR}" width="${XR - XL + 12}" height="4" fill="${C.concreteL}"/>`;
  return s;
}
function drawRoom() {
  let s = `<rect x="${XL + WT}" y="${CEIL}" width="${XR - XL - 2 * WT}" height="${FLOOR - CEIL}" fill="${C.room}"/><rect x="${XL + WT}" y="${FLOOR - 14}" width="${XR - XL - 2 * WT}" height="14" fill="${C.roomD}"/>`;
  // a plant
  s += `<path d="M262,1290 Q236,1240 226,1206 M262,1290 Q262,1232 268,1190 M262,1290 Q286,1248 304,1222 M262,1290 Q244,1262 222,1256 M262,1290 Q280,1266 300,1264" fill="none" stroke="${C.grassD}" stroke-width="8" stroke-linecap="round"/><path d="M238,1288 L286,1288 L278,1340 L246,1340 Z" fill="${C.orange}"/><rect x="234" y="1280" width="56" height="12" rx="5" fill="${C.orangeD}"/>`;
  // a window and an armchair
  s += `<rect x="742" y="1094" width="100" height="112" rx="6" fill="#fff"/><rect x="750" y="1102" width="84" height="96" fill="${C.waterL}"/><rect x="789" y="1102" width="6" height="96" fill="#fff"/><rect x="750" y="1147" width="84" height="6" fill="#fff"/>`;
  s += `<rect x="748" y="1254" width="96" height="46" rx="12" fill="${C.tealD}"/><rect x="740" y="1284" width="112" height="40" rx="12" fill="${C.teal}"/><rect x="736" y="1272" width="24" height="54" rx="10" fill="${C.tealD}"/><rect x="832" y="1272" width="24" height="54" rx="10" fill="${C.tealD}"/><rect x="752" y="1324" width="8" height="16" fill="${C.pineD}"/><rect x="832" y="1324" width="8" height="16" fill="${C.pineD}"/>`;
  // the walls
  for (const x of [XL, XR - WT]) s += `<rect x="${x}" y="${PLATE}" width="${WT}" height="${FLOOR - PLATE}" fill="${C.pine}" stroke="${C.pineD}" stroke-width="3.5"/><line x1="${x}" y1="${PLATE + 10}" x2="${x + WT}" y2="${PLATE + 10}" stroke="${C.pineD}" stroke-width="3"/><line x1="${x}" y1="${PLATE + 20}" x2="${x + WT}" y2="${PLATE + 20}" stroke="${C.pineD}" stroke-width="3"/><line x1="${x}" y1="${FLOOR - 10}" x2="${x + WT}" y2="${FLOOR - 10}" stroke="${C.pineD}" stroke-width="3"/>`;
  return s;
}

/* ---------- the attic and the roof. o: {warmth 0..1 (the attic air glows warm), snow 0..1, baffleHi 0..1, ventHi 0..1} ---------- */
const INS_SQ = (() => { const r = rng(5), out = []; for (let i = 0; i < 26; i++) out.push({ x: 262 + r() * 556, y: INS + 16 + r() * 46, w: 10 + r() * 10, f: r() > 0.5 }); return out; })();
function half(o) {
  // the left half of the roof; the right half is its mirror image
  const band = (x0, x1, a, b, fill, extra = '') => `<polygon points="${f1(x0)},${f1(topY(x0) + a)} ${f1(x1)},${f1(topY(x1) + a)} ${f1(x1)},${f1(topY(x1) + b)} ${f1(x0)},${f1(topY(x0) + b)}" fill="${fill}" ${extra}/>`;
  let s = '';
  // the space over the soffit
  s += `<polygon points="${EDGE},${SOF} ${XL},${SOF} ${XL},${f1(topY(XL) + 20)} ${EDGE},${f1(topY(EDGE) + 20)}" fill="${C.atticD}"/>`;
  // rafter, with its tail over the soffit
  s += band(EDGE + 2, CX - 6, 20, 50, C.pine, `stroke="${C.pineD}" stroke-width="3"`);
  // the baffle
  const bp = [[176, baffleY(176)], [300, baffleY(300)]], bk = o.blk || 0;
  if (bk < 0.99) {
    s += `<g opacity="${(1 - bk).toFixed(2)}">`;
    if (o.baffleHi > 0.01) s += `<polyline points="${ptsStr(bp)}" fill="none" stroke="${C.orange}" stroke-width="20" stroke-linecap="round" opacity="${(0.6 * o.baffleHi).toFixed(2)}"/>`;
    s += `<polyline points="${ptsStr(bp)}" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round"/><polyline points="${ptsStr(bp)}" fill="none" stroke="${C.teal}" stroke-width="6" stroke-linecap="round"/></g>`;
  }
  if (bk > 0.01) s += `<polygon points="${EDGE + 8},${SOF} ${EDGE + 8},${f1(topY(EDGE + 8) + 22)} ${f1(290)},${f1(topY(290) + 21)} 290,${INS + 6} 200,${PLATE} ${XL},${PLATE} ${XL},${SOF}" fill="${C.batt}" stroke="${C.battD}" stroke-width="3" stroke-linejoin="round" opacity="${bk.toFixed(2)}"/>`;
  // the deck and the shingles, stopping short of the ridge: that slot is the ridge vent
  s += band(EDGE, CX - 18, 10, 20, C.pineL, `stroke="${C.pineD}" stroke-width="2.5"`) + band(EDGE - 10, CX - 18, 0, 10, C.slate);
  for (let x = 130; x < CX - 40; x += 46) s += `<line x1="${x}" y1="${f1(topY(x) + 1)}" x2="${x}" y2="${f1(topY(x) + 9)}" stroke="${C.slateL}" stroke-width="3"/>`;
  if (o.snow > 0.01) s += `<polyline points="${ptsStr([[EDGE - 12, topY(EDGE - 12) - 8], [CX - 66, topY(CX - 66) - 8]])}" fill="none" stroke="#fff" stroke-width="${f1(20 * o.snow)}" stroke-linecap="round" opacity="${clamp(o.snow * 2).toFixed(2)}"/>`;
  // fascia and soffit, with the vent
  s += `<rect x="${EDGE - 10}" y="${f1(topY(EDGE) + 6)}" width="12" height="${f1(SOF + 12 - topY(EDGE) - 6)}" fill="#fff" stroke="${C.boardD}" stroke-width="3"/>`;
  s += `<rect x="${EDGE}" y="${SOF}" width="${XL - EDGE}" height="11" fill="#fff" stroke="${C.boardD}" stroke-width="3"/>`;
  if (o.ventHi > 0.01) s += `<rect x="98" y="${SOF - 10}" width="60" height="31" rx="12" fill="none" stroke="${C.orange}" stroke-width="7" opacity="${o.ventHi.toFixed(2)}"/>`;
  s += `<rect x="108" y="${SOF}" width="40" height="11" fill="${C.slate}"/>`;
  for (let x = 114; x < 146; x += 8) s += `<rect x="${x}" y="${SOF + 2}" width="3" height="7" fill="${C.metal}"/>`;
  return s;
}
function drawAttic(o) {
  let s = '';
  // the attic air
  s += `<polygon points="${XL + 6},${PLATE} ${CX},${RY + 20} ${XR - 6},${PLATE}" fill="${C.attic}"/>`;
  if (o.warmth > 0.01) s += `<polygon points="${XL + 6},${PLATE} ${CX},${RY + 20} ${XR - 6},${PLATE}" fill="${C.warm}" opacity="${(0.4 * o.warmth).toFixed(2)}"/>`;
  s += half(o) + `<g transform="translate(1080,0) scale(-1,1)">${half(o)}</g>`;
  // ridge board, and the vent cap over the slot
  s += `<rect x="${CX - 7}" y="${RY + 22}" width="14" height="46" fill="${C.pineD}"/>`;
  if (o.ventHi > 0.01) s += `<ellipse cx="${CX}" cy="${RY + 4}" rx="82" ry="44" fill="none" stroke="${C.orange}" stroke-width="7" opacity="${o.ventHi.toFixed(2)}"/>`;
  s += `<polygon points="${CX - 50},${f1(topY(CX - 50) - 3)} ${CX - 20},${f1(topY(CX - 20) - 3)} ${CX - 20},${f1(topY(CX - 20) - 14)} ${CX - 50},${f1(topY(CX - 50) - 11)}" fill="${C.metalD}"/><polygon points="${CX + 50},${f1(topY(CX + 50) - 3)} ${CX + 20},${f1(topY(CX + 20) - 3)} ${CX + 20},${f1(topY(CX + 20) - 14)} ${CX + 50},${f1(topY(CX + 50) - 11)}" fill="${C.metalD}"/>`;
  s += `<polyline points="${CX - 60},${f1(topY(CX - 60) - 15)} ${CX},${RY - 23} ${CX + 60},${f1(topY(CX + 60) - 15)}" fill="none" stroke="${C.slate}" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/>`;
  // insulation on the ceiling, held back by the baffles at each eave
  const top = []; for (let x = 246; x <= 834; x += 21) top.push([x, INS + 3.5 * Math.sin(x / 13)]);
  const ins = [[XL + WT, CEIL - 8], [XL + WT, PLATE], [178, PLATE], [200, baffleY(200) + 4]].concat(top, [[880, baffleY(880) + 4], [902, PLATE], [XR - WT, PLATE], [XR - WT, CEIL - 8]]);
  s += `<polygon points="${ptsStr(ins)}" fill="${C.batt}" stroke="${C.battD}" stroke-width="3.5" stroke-linejoin="round"/>`;
  for (const q of INS_SQ) s += `<path d="M${f1(q.x)},${f1(q.y)} q${f1(q.w / 2)},${q.f ? -8 : 8} ${f1(q.w)},0" fill="none" stroke="${C.battD}" stroke-width="3" stroke-linecap="round" opacity="0.7"/>`;
  // the ceiling
  s += `<rect x="${XL + WT}" y="${CEIL - 8}" width="${XR - XL - 2 * WT}" height="8" fill="${C.board}" stroke="${C.boardD}" stroke-width="2.5"/>`;
  return s;
}

/* ---------- air: beads that move along a line ---------- */
function beads(pts, t, p, a, stroke, w = 13, gap = 30, speed = 90) {
  if (p <= 0.005 || a <= 0.01) return '';
  const line = ptsStr(cutPath(pts, p)), off = -((t * speed) % gap);
  const ln = (sw, col) => `<polyline points="${line}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.1 ${gap}" stroke-dashoffset="${f1(off)}"/>`;
  return `<g opacity="${a.toFixed(2)}">${ln(w + 7, '#fff')}${ln(w, stroke)}</g>`;
}
/* the way the air goes on the left side: under the soffit, over the wall, up under the deck, out at the ridge */
const PATH_L = (() => { const p = [[128, 1128], [128, 1056], [150, 1020], [186, 989]]; for (let x = 222; x <= 502; x += 28) p.push([x, topY(x) + 28]); p.push([520, topY(520) + 26], [526, 742], [506, 730], [484, 722]); return p; })();
const PATH_IN = 0.3;                                 // how much of it is drawn before step 3
function varrow(x, y0, y1, col, a = 1, k = 1) {
  if (a <= 0.01) return '';
  const dir = y1 > y0 ? 1 : -1, yh = y1 - dir * 26 * k;
  const shaft = sw => `<line x1="${x}" y1="${f1(y0)}" x2="${x}" y2="${f1(yh)}" stroke-width="${sw}" stroke-linecap="round"/>`;
  return `<g opacity="${a.toFixed(2)}"><g stroke="#fff" fill="#fff">${shaft(30 * k)}<polygon points="${x - 30 * k},${f1(yh - dir * 4)} ${x + 30 * k},${f1(yh - dir * 4)} ${x},${f1(y1 + dir * 5)}" stroke-width="6" stroke-linejoin="round"/></g><g stroke="${col}" fill="${col}">${shaft(20 * k)}<polygon points="${x - 25 * k},${f1(yh)} ${x + 25 * k},${f1(yh)} ${x},${f1(y1)}" stroke="none"/></g></g>`;
}
/* a fat arrow along a curve: from p0, bending by p1, to p2 */
function carrow(p0, p1, p2, col, a = 1) {
  if (a <= 0.01) return '';
  const ang = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]), ux = Math.cos(ang), uy = Math.sin(ang);
  const bx = p2[0] - ux * 26, by = p2[1] - uy * 26;
  const d = `M${f1(p0[0])},${f1(p0[1])} Q${f1(p1[0])},${f1(p1[1])} ${f1(bx)},${f1(by)}`;
  const head = (w, tip) => `${f1(bx - uy * w)},${f1(by + ux * w)} ${f1(bx + uy * w)},${f1(by - ux * w)} ${f1(p2[0] + ux * tip)},${f1(p2[1] + uy * tip)}`;
  return `<g opacity="${a.toFixed(2)}"><path d="${d}" fill="none" stroke="#fff" stroke-width="26" stroke-linecap="round"/><polygon points="${head(28, 6)}" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="16" stroke-linecap="round"/><polygon points="${head(23, 0)}" fill="${col}"/></g>`;
}

/* ---------- labels ---------- */
function label(id, x, y, text, a, sc, opt = {}) {
  if (a <= 0.01) return '';
  const size = opt.size ?? 26, w = opt.w ?? (text.length * size * 0.56 + 44), h = size * 1.7;
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${opt.fill ?? '#fff'}" ${opt.fill ? 'stroke="#fff" stroke-width="3"' : `stroke="${C.navy}" stroke-width="3"`} filter="url(#soft${id})"/><text x="0" y="${size * 0.35}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${opt.c ?? C.navy}">${esc(text)}</text></g>`;
}
function leader(x0, y0, x1, y1, a) {
  if (a <= 0.01) return '';
  return `<g opacity="${a.toFixed(2)}"><line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="#fff" stroke-width="9" stroke-linecap="round"/><line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${C.navy}" stroke-width="4.5" stroke-linecap="round"/><circle cx="${x1}" cy="${y1}" r="7" fill="${C.navy}" stroke="#fff" stroke-width="3"/></g>`;
}
function cross(x, y, a, sc) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="33" fill="#fff"/><circle r="28" fill="${C.hot}"/><path d="M-11,-11 L11,11 M11,-11 L-11,11" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/></g>`;
}
function sun(x, y, p, t) {
  if (p <= 0.01) return '';
  const sc = Math.max(0.001, easeBack(p)); let rays = '';
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + t * 0.5; rays += `<line x1="${f1(Math.cos(a) * 60)}" y1="${f1(Math.sin(a) * 60)}" x2="${f1(Math.cos(a) * 80)}" y2="${f1(Math.sin(a) * 80)}" stroke="${C.sun}" stroke-width="9" stroke-linecap="round"/>`; }
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${clamp(p * 2).toFixed(2)}">${rays}<circle r="48" fill="${C.sun}"/><circle r="48" fill="none" stroke="${C.orange}" stroke-width="5"/></g>`;
}

/* ---------- the close-up of the eave. flow: how strong the air is, hi: glow on the baffle, blk: 0..1 insulation over the vent ---------- */
const Z_SQ = (() => { const r = rng(9), out = []; for (let i = 0; i < 12; i++) out.push({ x: 70 + r() * 110, y: -36 + r() * 56, w: 16 + r() * 12, f: r() > 0.5 }); return out; })();
const Z_PATH = [[-100, 190], [-100, 92], [-72, 36], [-20, -16], [40, zT(40) + 43], [180, zT(180) + 43]];
function eave(id, t, p, st) {
  if (p <= 0.01) return '';
  const Rr = ZC.r, sc = Math.max(0.001, easeBack(p)), blk = st.blk || 0;
  const band = (x0, x1, a, b, fill, extra = '') => `<polygon points="${f1(x0)},${f1(zT(x0) + a)} ${f1(x1)},${f1(zT(x1) + a)} ${f1(x1)},${f1(zT(x1) + b)} ${f1(x0)},${f1(zT(x0) + b)}" fill="${fill}" ${extra}/>`;
  let s = `<circle r="${Rr}" fill="#DDF1FD"/><g clip-path="url(#zoom${id})">`;
  // the room, the attic, the space over the soffit
  s += `<rect x="34" y="40" width="${Rr}" height="${Rr}" fill="${C.room}"/>`;
  s += `<polygon points="-36,${f1(zT(-36) + 26)} ${Rr + 6},${f1(zT(Rr + 6) + 26)} ${Rr + 6},34 -36,34" fill="${C.attic}"/>`;
  s += `<polygon points="-152,${f1(zT(-152) + 26)} -36,${f1(zT(-36) + 26)} -36,110 -152,110" fill="${C.atticD}"/>`;
  // the rafter behind
  s += band(-152, Rr + 6, 26, 84, C.pineL, `stroke="${C.pine}" stroke-width="3"`);
  // the wall, its two top plates, siding outside and drywall inside
  s += `<rect x="-36" y="38" width="70" height="${Rr}" fill="${C.pine}" stroke="${C.pineD}" stroke-width="4"/><rect x="-36" y="10" width="70" height="14" fill="${C.pine}" stroke="${C.pineD}" stroke-width="4"/><rect x="-36" y="24" width="70" height="14" fill="${C.pine}" stroke="${C.pineD}" stroke-width="4"/>`;
  s += `<rect x="-47" y="121" width="11" height="${Rr}" fill="${C.teal}"/><rect x="34" y="40" width="9" height="${Rr}" fill="${C.board}" stroke="${C.boardD}" stroke-width="2.5"/>`;
  // insulation on the ceiling, held back by the baffle
  const top = []; for (let x = Rr + 6; x >= 66; x -= 16) top.push([x, -52 + 3 * Math.sin(x / 9)]);
  const under = []; for (let x = 60; x >= -30; x -= 10) under.push([x, zB(x) + 6]);
  s += `<polygon points="${ptsStr([[34, 32], [Rr + 6, 32]].concat(top, under, [[-30, 10], [34, 10]]))}" fill="${C.batt}" stroke="${C.battD}" stroke-width="4" stroke-linejoin="round"/>`;
  for (const q of Z_SQ) s += `<path d="M${f1(q.x)},${f1(q.y)} q${f1(q.w / 2)},${q.f ? -10 : 10} ${f1(q.w)},0" fill="none" stroke="${C.battD}" stroke-width="3.5" stroke-linecap="round" opacity="0.7"/>`;
  s += `<rect x="43" y="32" width="${Rr}" height="9" fill="${C.board}" stroke="${C.boardD}" stroke-width="2.5"/>`;
  // blocked: the insulation fills the gap under the deck, then spills over the wall onto the vent
  if (blk > 0.01) {
    const q1 = seg(blk, 0, 0.45), q2 = easeOut(seg(blk, 0.3, 1));
    const deck = []; for (let x = -36; x <= 112; x += 12) deck.push([x, zT(x) + 26]);
    s += `<polygon points="${ptsStr(deck.concat([[112, -50], [64, -50]], under, [[-30, 10], [-36, 10]]))}" fill="${C.batt}" stroke="${C.battD}" stroke-width="4" stroke-linejoin="round" opacity="${q1.toFixed(2)}"/>`;
    if (q2 > 0.01) { const xl = lerp(-36, -138, q2); s += `<path d="M-36,${f1(zT(-36) + 26)} L${f1(xl)},${f1(zT(xl) + 26)} Q${f1(xl - 16)},${f1((zT(xl) + 26 + 108) / 2)} ${f1(xl - 4)},108 L-36,108 Z" fill="${C.batt}" stroke="${C.battD}" stroke-width="4" stroke-linejoin="round"/>`; }
  }
  // the baffle
  const bp = [[-36, 9]]; for (let x = -28; x <= 122; x += 10) bp.push([x, zB(x)]);
  const ba = 1 - seg(blk, 0, 0.3);
  if (ba > 0.01) {
    if (st.hi > 0.01) s += `<polyline points="${ptsStr(bp)}" fill="none" stroke="${C.orange}" stroke-width="30" stroke-linecap="round" stroke-linejoin="round" opacity="${(0.6 * st.hi * ba).toFixed(2)}"/>`;
    s += `<g opacity="${ba.toFixed(2)}"><polyline points="${ptsStr(bp)}" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${ptsStr(bp)}" fill="none" stroke="${C.teal}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  }
  // roof deck and shingles
  s += band(-176, Rr + 6, 12, 26, C.pine, `stroke="${C.pineD}" stroke-width="3.5"`) + band(-190, Rr + 6, 0, 12, C.slate);
  // fascia, soffit and its vent
  s += `<rect x="-166" y="${f1(zT(-152) + 6)}" width="14" height="${f1(122 - zT(-152) - 6)}" fill="#fff" stroke="${C.boardD}" stroke-width="3.5"/><rect x="-152" y="108" width="116" height="14" fill="#fff" stroke="${C.boardD}" stroke-width="3.5"/><rect x="-126" y="108" width="54" height="14" fill="${C.slate}"/>`;
  for (let x = -120; x < -76; x += 9) s += `<rect x="${x}" y="110.5" width="4" height="9" fill="${C.metal}"/>`;
  // the air
  const fa = (st.flow || 0) * (1 - seg(blk, 0.35, 0.9));
  s += beads(Z_PATH, t, st.fp ?? 1, fa, C.water, 17, 36, 100);
  s += `</g><circle r="${Rr}" fill="none" stroke="#fff" stroke-width="12"/><circle r="${Rr + 6}" fill="none" stroke="${C.navy}" stroke-width="4"/>`;
  return `<g transform="translate(${ZC.x},${ZC.y}) scale(${(sc * ZK).toFixed(3)})" opacity="${clamp(p * 2).toFixed(2)}" filter="url(#shadow${id})">${s}</g>`;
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
  { n: '1', title: 'Air comes in low', reel: ['Through soffit vents', 'under the eaves.'] },
  { n: '2', title: 'Baffles keep it open', reel: ['They hold the insulation back,', 'to keep the path open.'] },
  { n: '3', title: 'Warm air goes out', reel: ['Warm air rises, and wind helps', 'pull it out at the ridge.'] },
  { n: '4', title: 'Winter and summer', reel: ['Winter: moisture out, cold roof.', 'Summer: it dumps the heat.'] }
];
const HOOK = [{ t: 'Why does your roof', size: 66 }, { t: 'have holes in it?', size: 86, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> your attic has to breathe.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 27.76;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.933, s1: 4.283, s2: 7.7, s3: 11.232, s4: 14.703, fin: 20.088, cta: 24.035, len: 27.76 };
  const pre = t < T.s1;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const SUMMER = T.s4 + 3.45;                         // when the narration turns to summer (the pause inside segment s4)

  // the payoff: insulation over the vent
  const blk = easeInOut(seg(t, T.fin + 1.15, T.fin + 2.25));
  // seasons
  const winter = seg(t, T.s4 + 0.15, T.s4 + 0.8) * (1 - seg(t, SUMMER - 0.1, SUMMER + 0.45));
  const summer = seg(t, SUMMER, SUMMER + 0.5) * (1 - seg(t, T.fin, T.fin + 0.4));
  const o = {
    warmth: Math.max(0.5 * seg(t, T.s3 + 0.1, T.s3 + 0.8) * (1 - seg(t, T.s4, T.s4 + 0.5)), summer, 0.7 * seg(blk, 0.6, 1)),
    snow: winter,
    baffleHi: seg(t, T.s2 + 0.3, T.s2 + 0.6) * (1 - seg(t, T.s3 - 0.1, T.s3 + 0.25)) * (0.75 + 0.25 * Math.sin(t * 8)),
    blk,
    ventHi: pre ? seg(t, 0.9, 1.3) * (0.75 + 0.25 * Math.sin(t * 7)) * (1 - seg(t, T.tear0, T.tear0 + 0.3)) : 0
  };
  const sunP = seg(t, SUMMER, SUMMER + 0.4) * (1 - seg(t, T.fin + 0.05, T.fin + 0.35));
  let scene = sun(962, 650, sunP, t) + drawGround() + drawRoom() + drawAttic(o);

  // the air, both sides
  let air = '';
  if (!pre) {
    const fp = t < T.s3 ? PATH_IN * easeOut(seg(t, T.s1 + 0.45, T.s1 + 1.5)) : lerp(PATH_IN, 1, easeInOut(seg(t, T.s3 + 0.1, T.s3 + 1.3)));
    const fa = 1 - seg(blk, 0.3, 0.9);
    const fl = beads(PATH_L, t, fp, fa, `url(#air${id})`);
    air += fl + `<g transform="translate(1080,0) scale(-1,1)">${fl}</g>`;
    // in at the soffits
    const ia = seg(t, T.s1 + 0.2, T.s1 + 0.45) * (1 - seg(t, T.s3 - 0.1, T.s3 + 0.2)), pu = 5 * Math.sin(t * 9);
    air += varrow(128, 1178 - pu, 1098 - pu, C.water, ia) + varrow(952, 1178 - pu, 1098 - pu, C.water, ia);
    // out at the ridge, leaning with the wind
    const ea = seg(t, T.s3 + 1.25, T.s3 + 1.55) * fa, ew = 4 * Math.sin(t * 8);
    air += carrow([470, 706], [476, 650], [528 + ew, 622], C.warm, ea) + carrow([610, 706], [620, 656], [676 + ew, 630], C.warm, ea);
    // wind over the ridge
    const wa = seg(t, T.s3 + 1.5, T.s3 + 1.8) * (1 - seg(t, T.s4 - 0.1, T.s4 + 0.3));
    if (wa > 0.01) for (let i = 0; i < 3; i++) { const y = 606 + i * 30, x0 = 90 + i * 34 + ((t * 260 + i * 120) % 300); air += `<line x1="${f1(x0)}" y1="${y}" x2="${f1(x0 + 86)}" y2="${y}" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity="${(wa * 0.95 * Math.sin(Math.PI * clamp((x0 - 90) / 340))).toFixed(2)}"/>`; }
    // winter: moisture from the house rises into the attic and is carried off
    if (winter > 0.01) for (let i = 0; i < 12; i++) { const x = 290 + (i % 6) * 100 + (i > 5 ? 50 : 0), u = ((t * 0.5 + i * 0.29) % 1), y = lerp(CEIL - 2, INS - 84, u); air += `<circle cx="${f1(x + 8 * Math.sin(u * 9 + i))}" cy="${f1(y)}" r="${f1(10 - 3 * u)}" fill="${C.waterD}" stroke="#fff" stroke-width="3" opacity="${(winter * Math.sin(Math.PI * u)).toFixed(2)}"/>`; }
    // winter: a little snow falling
    if (winter > 0.01) for (let i = 0; i < 14; i++) { const u = ((t * 0.22 + i * 0.173) % 1), x = (i % 2 ? 40 + (i * 61) % 300 : 760 + (i * 47) % 290) + 12 * Math.sin(u * 7 + i), y = lerp(590, 1000, u); if (y < topY(x) - 26) air += `<circle cx="${f1(x)}" cy="${f1(y)}" r="6.5" fill="#fff" opacity="${(winter * 0.95).toFixed(2)}"/>`; }
    // summer: heat shimmering off the ridge
    if (summer > 0.01) for (let i = 0; i < 3; i++) { const u = ((t * 0.8 + i * 0.33) % 1), x = 500 + i * 40, y = lerp(690, 600, u); air += `<path d="M${x},${f1(y)} q10,-12 0,-24 q-10,-12 0,-24" fill="none" stroke="${C.warm}" stroke-width="7" stroke-linecap="round" opacity="${(summer * 0.9 * Math.sin(Math.PI * u)).toFixed(2)}"/>`; }
  }

  // markers
  let ov = '';
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.3);
    [[128, 1122], [CX, 672], [952, 1122]].forEach(([x, y], i) => { const q = easeBack(seg(t, 0.45 + i * 0.16, 0.8 + i * 0.16)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(x, y, '?', 30, qa * clamp(q * 2), Math.max(0.001, q) * pulse); });
    let [a, sc] = pop(1.35); ov += label(id, 300, 1122, 'a gap here', a * qa, sc, { size: 28, w: 196 });
    [a, sc] = pop(1.75); ov += label(id, 742, 672, 'and a slot up here', a * qa, sc, { size: 28, w: 316 });
  } else {
    let a, sc, p;
    // steps 1 and 2: the close-up of the eave
    const zin = seg(t, T.s1 + 0.05, T.s1 + 0.45), zout = 1 - seg(t, T.s3 - 0.15, T.s3 + 0.15);
    const zback = seg(t, T.fin + 0.35, T.fin + 0.75);
    const zp = t < T.fin ? zin * zout : zback;
    if (zp > 0.01) {
      const za = clamp(zp * 2);
      // what it magnifies
      ov += `<g opacity="${za.toFixed(2)}"><circle cx="128" cy="1040" r="62" fill="none" stroke="#fff" stroke-width="10"/><circle cx="128" cy="1040" r="62" fill="none" stroke="${C.navy}" stroke-width="4.5"/><line x1="182" y1="1072" x2="${f1(ZC.x - 204 * ZK * 0.93)}" y2="${f1(ZC.y - 204 * ZK * 0.37)}" stroke="#fff" stroke-width="10" stroke-linecap="round"/><line x1="182" y1="1072" x2="${f1(ZC.x - 204 * ZK * 0.93)}" y2="${f1(ZC.y - 204 * ZK * 0.37)}" stroke="${C.navy}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="3 12"/></g>`;
      const two = t >= T.s2 && t < T.fin;
      const hi = seg(t, T.s2 + 0.3, T.s2 + 0.6) * (t < T.fin ? 1 : 0) * (0.75 + 0.25 * Math.sin(t * 8));
      ov += eave(id, t, zp, { flow: t < T.fin ? seg(t, T.s1 + 0.5, T.s1 + 0.8) : 1, fp: t < T.fin ? easeOut(seg(t, T.s1 + 0.5, T.s1 + 1.5)) : 1, hi, blk });
      const zx = ZC.x, zy = ZC.y, Z = (lx, ly) => [zx + lx * ZK, zy + ly * ZK];
      if (t < T.fin) {
        [a, sc, p] = pop(T.s1 + 0.5); const b2 = seg(t, T.s2, T.s2 + 0.3);
        if (p > 0) ov += badge(...Z(-134, -134), two ? '2' : '1', 30, a * zout, sc * (two ? Math.max(0.6, easeBack(b2)) : 1));
        [a, sc] = pop(T.s1 + 1.15); ov += leader(...Z(-172, 115), ...Z(-130, 115), a * zout) + label(id, Z(-262, 115)[0], Z(-262, 115)[1], 'soffit vent', a * zout, sc, { size: 30, w: 210, fill: C.waterD, c: '#fff' });
        [a, sc] = pop(T.s1 + 1.8); ov += label(id, Z(-100, 150)[0], Z(-100, 150)[1] + 96, 'outside air in', a * zout, sc, { size: 28, w: 246 });
        [a, sc] = pop(T.s2 + 0.55); ov += leader(...Z(150, -124), ...Z(96, zB(96) - 2), a * zout) + label(id, Z(208, -124)[0], Z(208, -124)[1], 'baffle', a * zout, sc, { size: 30, w: 142, fill: C.tealD, c: '#fff' });
        [a, sc] = pop(T.s2 + 1.35); ov += label(id, Z(118, -10)[0], Z(118, -10)[1], 'insulation', a * zout, sc, { size: 27, w: 182 });
      } else {
        [a, sc] = pop(T.fin + 2.05); ov += cross(...Z(-100, 152), a, sc * (1 + 0.05 * Math.sin(t * 8)));
        [a, sc] = pop(T.fin + 2.3); ov += label(id, Z(-262, 115)[0], Z(-262, 115)[1], 'vent buried', a, sc, { size: 30, w: 214, fill: C.hot, c: '#fff' });
      }
    }
    // step 3: out at the ridge
    const o3 = 1 - seg(t, T.s4 - 0.1, T.s4 + 0.2);
    [a, sc, p] = pop(T.s3 + 0.25); if (p > 0) ov += badge(CX, RY + 108, '3', 30, a * o3, sc);
    [a, sc] = pop(T.s3 + 0.45); ov += label(id, 208, 846, 'warm air rises', a * o3, sc, { size: 28, w: 250, fill: C.warm, c: '#fff' });
    [a, sc] = pop(T.s3 + 1.65); ov += label(id, 842, 716, 'out at the ridge vent', a * o3, sc, { size: 28, w: 344 });
    // step 4: winter, then summer
    const ow = 1 - seg(t, SUMMER - 0.15, SUMMER + 0.1), os = 1 - seg(t, T.fin, T.fin + 0.3);
    [a, sc, p] = pop(T.s4 + 0.2); if (p > 0) ov += badge(CX, RY + 108, '4', 30, a * os, sc);
    [a, sc] = pop(T.s4 + 0.15); ov += label(id, 176, 640, 'WINTER', a * ow, sc, { size: 30, w: 176, fill: C.waterD, c: '#fff' });
    [a, sc] = pop(T.s4 + 1.25); ov += label(id, 860, 716, 'moisture out', a * ow, sc, { size: 28, w: 226 });
    [a, sc] = pop(T.s4 + 2.35); ov += label(id, 214, 716, 'roof stays cold', a * ow, sc, { size: 28, w: 262 }) + label(id, 196, 776, 'fewer ice dams', a * ow * seg(t, T.s4 + 2.75, T.s4 + 3.0), sc, { size: 26, w: 246 });
    [a, sc] = pop(SUMMER + 0.05); ov += label(id, 176, 640, 'SUMMER', a * os, sc, { size: 30, w: 186, fill: C.orange, c: '#fff' });
    [a, sc] = pop(SUMMER + 0.55); ov += label(id, 842, 760, 'heat out', a * os, sc, { size: 28, w: 168, fill: C.warm, c: '#fff' });
    // payoff: nothing moves any more
    [a, sc] = pop(T.fin + 2.7); ov += label(id, 842, 716, 'no airflow', a, sc, { size: 28, w: 196, fill: C.hot, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: 'When you add insulation,', size: 54 }, { t: 'never cover', size: 82, gap: 6 }, { t: 'the soffit vents.', size: 48, gap: 20, c: C.hint }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const sc = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${sc})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a homeowner</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + scene + air + ov + cards + cta;
  stage(W, H, inner, id);
};
