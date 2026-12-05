/* The Section Cut — Day 7 AM scene: What makes a wall load-bearing? Weight comes down, joists cross it and rest on it,
   joists run alongside a partition, look below for a beam or another wall (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. A cut through a two-storey house with a basement: the floor joists run left to right
   and lap over a wall in the middle, which sits over a steel beam, a post and a footing.
   Steps 2 and 3 add a panel above the cut: the same floor frame seen from above, lined up with the house below it.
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
  water: '#3FA9EC', waterL: '#C9EBFD', panel: '#F7FAFD',
  room: '#FFF6E2', roomD: '#F1E2C2', attic: '#F3E2BF', cellar: '#E6ECF3'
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

/* ---------- geometry ---------- */
const XL = 150, XR = 930, WT = 28;               // outside faces of the outside walls, and how thick a wall is
const CX = 540;                                   // the wall in the middle
const RIDGE = 622, EAVE = 780;                    // the roof
const F2 = 960, F1 = 1180, JD = 32, SUB = 8;      // top of each floor; joist depth; subfloor
const U2 = F2 + SUB + JD, U1 = F1 + SUB + JD;     // underside of each floor frame (1000 and 1220)
const C2 = EAVE + 16;                             // underside of the ceiling joists upstairs
const GRADE = 1236, SLAB = 1392;
const BEAM = { w: 50, h: 40 };                    // the steel beam, seen end-on, under the first floor
const PAN = { x: 80, y: 574, w: 920, h: 376 };    // the panel for steps 2 and 3
const PL = { y0: 640, y1: 928, n: 6, gap: 44, row0: 662 }; // the floor frame seen from above
const PART_Y = PL.row0 + 2 * PL.gap + 27;         // the partition in the panel (between two joists)

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}

function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

/* ---------- the ground and the basement ---------- */
const PEBBLES = (() => { const r = rng(11), out = []; for (let i = 0; i < 230; i++) { const x = r() * 1080, y = GRADE + 26 + r() * 680; if (x > XL - 30 && x < XR + 30 && y < SLAB + 60) continue; out.push({ x, y, r: 2.5 + r() * 6.5, l: r() > 0.5 }); } return out; })();
const CSPECK = (() => { const r = rng(23), out = []; for (let i = 0; i < 70; i++) { const left = i % 2 === 0; out.push({ x: (left ? XL - 4 : XR - WT - 4) + 5 + r() * 26, y: U1 + 8 + r() * (SLAB - U1 + 4), r: 1.5 + r() * 2.4, l: r() > 0.5 }); } return out; })();
function drawGround() {
  let s = `<rect x="-20" y="${GRADE}" width="1120" height="760" fill="${C.soil}"/>`;
  for (const p of PEBBLES) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`;
  s += `<rect x="-20" y="${GRADE}" width="${XL + 16}" height="16" fill="${C.grass}"/><rect x="${XR + 4}" y="${GRADE}" width="200" height="16" fill="${C.grass}"/><rect x="-20" y="${GRADE}" width="${XL + 16}" height="5" fill="${C.hill}"/><rect x="${XR + 4}" y="${GRADE}" width="200" height="5" fill="${C.hill}"/>`;
  // the basement room
  s += `<rect x="${XL + WT}" y="${U1}" width="${XR - XL - 2 * WT}" height="${SLAB - U1}" fill="${C.cellar}"/>`;
  // footings, then the walls on them
  for (const x of [XL - 4, XR - WT - 4]) s += `<rect x="${x - 20}" y="${SLAB + 14}" width="76" height="30" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>`;
  s += `<rect x="${CX - 56}" y="${SLAB + 14}" width="112" height="30" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>`;
  s += `<rect x="${XL + WT + 30}" y="${SLAB}" width="${XR - XL - 2 * WT - 60}" height="14" fill="${C.concrete}"/><rect x="${XL + WT + 30}" y="${SLAB}" width="${XR - XL - 2 * WT - 60}" height="4" fill="${C.concreteL}"/>`;
  for (const x of [XL - 4, XR - WT - 4]) s += `<rect x="${x}" y="${U1}" width="36" height="${SLAB + 14 - U1}" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>`;
  for (const p of CSPECK) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.concreteL : C.concreteD}"/>`;
  // things in the basement
  s += `<rect x="236" y="1284" width="58" height="104" rx="12" fill="${C.metal}" stroke="${C.metalD}" stroke-width="4"/><rect x="258" y="${U1}" width="8" height="66" fill="${C.metalD}"/><rect x="244" y="1352" width="42" height="8" rx="4" fill="${C.metalD}"/>`;
  s += `<rect x="716" y="1336" width="66" height="54" fill="${C.pine}" stroke="${C.pineD}" stroke-width="4"/><rect x="786" y="1352" width="52" height="38" fill="${C.pineL}" stroke="${C.pineD}" stroke-width="4"/><rect x="730" y="1296" width="50" height="40" fill="${C.pineL}" stroke="${C.pineD}" stroke-width="4"/>`;
  return s;
}

/* ---------- the house, cut open. hi: 0..1 orange glow on {w1, w2, beam, post, foot, lap} ---------- */
function joistPair(yTop, hi = 0) {
  // two joists seen from the side, lapping over the middle wall
  const y = yTop + SUB, x0 = XL + WT, x1 = XR - WT;
  let s = `<rect x="${x0}" y="${yTop}" width="${x1 - x0}" height="${SUB}" fill="${C.pineL}"/>`;
  s += `<rect x="${x0}" y="${y}" width="${CX + 44 - x0}" height="${JD}" fill="${C.pine}" stroke="${C.pineD}" stroke-width="3.5"/>`;
  s += `<rect x="${CX - 44}" y="${y}" width="${x1 - CX + 44}" height="${JD}" fill="${C.pineL}" stroke="${C.pineD}" stroke-width="3.5"/>`;
  s += `<line x1="${CX + 44}" y1="${y + 2}" x2="${CX + 44}" y2="${y + JD - 2}" stroke="${C.pineD}" stroke-width="3.5" stroke-dasharray="5 5"/>`;
  // rim joists at the outside walls
  s += `<rect x="${XL}" y="${yTop}" width="${WT}" height="${JD + SUB}" fill="${C.pine}" stroke="${C.pineD}" stroke-width="3.5"/><rect x="${XR - WT}" y="${yTop}" width="${WT}" height="${JD + SUB}" fill="${C.pine}" stroke="${C.pineD}" stroke-width="3.5"/>`;
  if (hi > 0.01) s += `<rect x="${CX - 46}" y="${y - 2}" width="92" height="${JD + 4}" rx="6" fill="${C.orange}" opacity="${(0.55 * hi).toFixed(2)}"/>`;
  return s;
}
function studWall(x, y0, y1, hi = 0) {
  // a framed wall cut across: plates top and bottom
  let s = '';
  if (hi > 0.01) s += `<rect x="${x - 9}" y="${y0 - 5}" width="${WT + 18}" height="${y1 - y0 + 10}" rx="10" fill="${C.orange}" opacity="${(0.6 * hi).toFixed(2)}"/>`;
  s += `<rect x="${x}" y="${y0}" width="${WT}" height="${y1 - y0}" fill="${C.pine}" stroke="${C.pineD}" stroke-width="3.5"/>`;
  s += `<line x1="${x}" y1="${y0 + 9}" x2="${x + WT}" y2="${y0 + 9}" stroke="${C.pineD}" stroke-width="3"/><line x1="${x}" y1="${y0 + 18}" x2="${x + WT}" y2="${y0 + 18}" stroke="${C.pineD}" stroke-width="3"/><line x1="${x}" y1="${y1 - 9}" x2="${x + WT}" y2="${y1 - 9}" stroke="${C.pineD}" stroke-width="3"/>`;
  return s;
}
function drawHouse(hi = {}) {
  const roofY = x => EAVE + 16 - (EAVE + 16 - RIDGE) * (1 - Math.abs(x - CX) / (CX - 92));
  let s = '';
  // rooms
  s += `<polygon points="${XL},${EAVE} ${CX},${RIDGE + 24} ${XR},${EAVE}" fill="${C.attic}"/>`;
  s += `<rect x="${XL + WT}" y="${C2}" width="${XR - XL - 2 * WT}" height="${F2 - C2}" fill="${C.room}"/><rect x="${XL + WT}" y="${U2}" width="${XR - XL - 2 * WT}" height="${F1 - U2}" fill="${C.room}"/>`;
  s += `<rect x="${XL + WT}" y="${F2 - 12}" width="${XR - XL - 2 * WT}" height="12" fill="${C.roomD}"/><rect x="${XL + WT}" y="${F1 - 12}" width="${XR - XL - 2 * WT}" height="12" fill="${C.roomD}"/>`;
  // upstairs: a bed and a bathtub
  s += `<rect x="226" y="884" width="12" height="76" rx="4" fill="${C.pineD}"/><rect x="232" y="934" width="178" height="14" rx="4" fill="${C.pineD}"/><rect x="238" y="912" width="168" height="24" rx="8" fill="#fff" stroke="${C.boardD}" stroke-width="3"/><rect x="244" y="900" width="48" height="18" rx="8" fill="#fff" stroke="${C.boardD}" stroke-width="3"/><rect x="298" y="908" width="108" height="28" rx="8" fill="${C.teal}"/><rect x="238" y="946" width="8" height="14" fill="${C.pineD}"/><rect x="398" y="946" width="8" height="14" fill="${C.pineD}"/>`;
  s += `<path d="M676,902 L860,902 L850,946 Q848,952 840,952 L696,952 Q688,952 686,946 Z" fill="#fff" stroke="${C.metalD}" stroke-width="4" stroke-linejoin="round"/><rect x="684" y="906" width="168" height="9" fill="${C.waterL}"/><rect x="700" y="952" width="10" height="8" fill="${C.metalD}"/><rect x="826" y="952" width="10" height="8" fill="${C.metalD}"/><path d="M866,902 L866,880 Q866,870 854,870 L846,870" fill="none" stroke="${C.metalD}" stroke-width="6" stroke-linecap="round"/>`;
  // downstairs: a sofa and a table
  s += `<rect x="212" y="1098" width="172" height="44" rx="12" fill="${C.tealD}"/><rect x="204" y="1124" width="188" height="40" rx="12" fill="${C.teal}"/><rect x="200" y="1112" width="26" height="54" rx="10" fill="${C.tealD}"/><rect x="370" y="1112" width="26" height="54" rx="10" fill="${C.tealD}"/><rect x="218" y="1164" width="8" height="16" fill="${C.pineD}"/><rect x="370" y="1164" width="8" height="16" fill="${C.pineD}"/>`;
  s += `<rect x="664" y="1110" width="188" height="12" rx="4" fill="${C.pineD}"/><rect x="678" y="1122" width="10" height="58" fill="${C.pineD}"/><rect x="828" y="1122" width="10" height="58" fill="${C.pineD}"/><path d="M742,1110 L748,1082 L774,1082 L780,1110 Z" fill="${C.orange}"/><path d="M761,1082 Q748,1056 734,1052 M761,1082 Q762,1050 772,1040 M761,1082 Q778,1062 792,1060" fill="none" stroke="${C.grassD}" stroke-width="6" stroke-linecap="round"/>`;
  // the roof: rafters under shingles
  s += `<polyline points="92,${EAVE + 16} ${CX},${RIDGE} 988,${EAVE + 16}" fill="none" stroke="${C.pine}" stroke-width="22" stroke-linejoin="miter"/>`;
  s += `<polyline points="84,${EAVE + 8} ${CX},${RIDGE - 13} 996,${EAVE + 8}" fill="none" stroke="${C.slate}" stroke-width="12" stroke-linejoin="miter" stroke-linecap="round"/>`;
  for (let x = 130; x < 960; x += 46) if (Math.abs(x - CX) > 20) s += `<line x1="${x}" y1="${f1(roofY(x) - 19)}" x2="${x}" y2="${f1(roofY(x) - 8)}" stroke="${C.slateL}" stroke-width="3"/>`;
  // ceiling joists upstairs
  s += `<rect x="${XL}" y="${EAVE}" width="${CX + 40 - XL}" height="16" fill="${C.pine}" stroke="${C.pineD}" stroke-width="3.5"/><rect x="${CX - 40}" y="${EAVE}" width="${XR - CX + 40}" height="16" fill="${C.pineL}" stroke="${C.pineD}" stroke-width="3.5"/>`;
  // outside walls
  for (const x of [XL, XR - WT]) s += studWall(x, C2, F2) + studWall(x, U2, F1);
  // the two floors
  s += joistPair(F2, hi.lap || 0) + joistPair(F1, hi.lap1 || 0);
  // sill on the foundation
  for (const x of [XL, XR - WT]) s += `<rect x="${x - 2}" y="${U1 - 1}" width="${WT + 4}" height="8" fill="${C.pineD}"/>`;
  // the wall in the middle, both floors
  s += studWall(CX - WT / 2, C2, F2, hi.w2 || 0) + studWall(CX - WT / 2, U2, F1, hi.w1 || 0);
  // the beam under it, the post and its footing
  const by = U1, B = BEAM;
  if ((hi.foot || 0) > 0.01) s += `<rect x="${CX - 64}" y="${SLAB + 6}" width="128" height="46" rx="10" fill="${C.orange}" opacity="${(0.6 * hi.foot).toFixed(2)}"/><rect x="${CX - 56}" y="${SLAB + 14}" width="112" height="30" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>`;
  if ((hi.post || 0) > 0.01) s += `<rect x="${CX - 17}" y="${by + B.h - 4}" width="34" height="${SLAB - by - B.h + 8}" rx="8" fill="${C.orange}" opacity="${(0.6 * hi.post).toFixed(2)}"/>`;
  s += `<rect x="${CX - 8}" y="${by + B.h}" width="16" height="${SLAB - by - B.h}" fill="${C.slateL}"/><rect x="${CX - 8}" y="${by + B.h}" width="5" height="${SLAB - by - B.h}" fill="${C.metalD}"/><rect x="${CX - 20}" y="${SLAB - 7}" width="40" height="7" fill="${C.slate}"/><rect x="${CX - 20}" y="${by + B.h}" width="40" height="7" fill="${C.slate}"/>`;
  if ((hi.beam || 0) > 0.01) s += `<rect x="${CX - B.w / 2 - 9}" y="${by - 7}" width="${B.w + 18}" height="${B.h + 14}" rx="10" fill="${C.orange}" opacity="${(0.65 * hi.beam).toFixed(2)}"/>`;
  s += `<rect x="${CX - B.w / 2}" y="${by}" width="${B.w}" height="10" fill="${C.steel}"/><rect x="${CX - B.w / 2}" y="${by + B.h - 10}" width="${B.w}" height="10" fill="${C.steel}"/><rect x="${CX - 6}" y="${by}" width="12" height="${B.h}" fill="${C.steel}"/><rect x="${CX - B.w / 2}" y="${by}" width="${B.w}" height="3" fill="${C.steelL}"/>`;
  return s;
}

/* ---------- arrows ---------- */
function harrow(x0, x1, y, col, a = 1) {
  if (a <= 0.01) return '';
  const dir = x1 > x0 ? 1 : -1, xh = x1 - dir * 24;
  const shaft = sw => `<line x1="${f1(x0)}" y1="${f1(y)}" x2="${f1(xh)}" y2="${f1(y)}" stroke-width="${sw}" stroke-linecap="round"/>`;
  return `<g opacity="${a.toFixed(2)}"><g stroke="#fff" fill="#fff">${shaft(18)}<polygon points="${f1(xh - dir * 4)},${f1(y - 19)} ${f1(xh - dir * 4)},${f1(y + 19)} ${f1(x1 + dir * 5)},${f1(y)}" stroke-width="6" stroke-linejoin="round"/></g><g stroke="${col}" fill="${col}">${shaft(10)}<polygon points="${f1(xh)},${f1(y - 15)} ${f1(xh)},${f1(y + 15)} ${f1(x1)},${f1(y)}" stroke="none"/></g></g>`;
}
function varrow(x, y0, y1, col, a = 1) {
  if (a <= 0.01) return '';
  const dir = y1 > y0 ? 1 : -1, yh = y1 - dir * 26;
  const shaft = sw => `<line x1="${x}" y1="${f1(y0)}" x2="${x}" y2="${f1(yh)}" stroke-width="${sw}" stroke-linecap="round"/>`;
  return `<g opacity="${a.toFixed(2)}"><g stroke="#fff" fill="#fff">${shaft(30)}<polygon points="${x - 30},${f1(yh - dir * 4)} ${x + 30},${f1(yh - dir * 4)} ${x},${f1(y1 + dir * 5)}" stroke-width="6" stroke-linejoin="round"/></g><g stroke="${col}" fill="${col}">${shaft(20)}<polygon points="${x - 25},${f1(yh)} ${x + 25},${f1(yh)} ${x},${f1(y1)}" stroke="none"/></g></g>`;
}
/* weight on its way down: dots that move along a vertical line, drawn as far as p (0..1) */
function flow(x, y0, y1, t, p, a = 1) {
  if (p <= 0.01 || a <= 0.01) return '';
  const ye = lerp(y0, y1, clamp(p)), off = -((t * 110) % 34);
  const ln = (sw, col) => `<line x1="${x}" y1="${y0}" x2="${x}" y2="${f1(ye)}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="0.1 34" stroke-dashoffset="${f1(off)}"/>`;
  let s = `<g opacity="${a.toFixed(2)}">${ln(21, '#fff')}${ln(14, C.orange)}`;
  if (p >= 1) s += `<polygon points="${x - 20},${y1 + 2} ${x + 20},${y1 + 2} ${x},${y1 + 26}" fill="${C.orange}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>`;
  return s + '</g>';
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

/* ---------- the sledgehammer: held at (x,y), ang in degrees (0 = straight up, positive leans right) ---------- */
function hammer(x, y, ang, a = 1) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(ang)})" opacity="${a.toFixed(2)}"><rect x="-6" y="-104" width="12" height="118" rx="6" fill="${C.pineD}"/><rect x="-6" y="-104" width="5" height="118" rx="2.5" fill="${C.pine}"/><rect x="-30" y="-132" width="60" height="34" rx="8" fill="${C.slate}"/><rect x="-30" y="-132" width="60" height="9" rx="4" fill="${C.slateL}"/><rect x="-8" y="-6" width="16" height="22" rx="6" fill="${C.navy}"/></g>`;
}

/* ---------- steps 2 and 3: the floor frame seen from above, lined up with the house below ---------- */
function panel(id, t, T) {
  const pin = seg(t, T.s2 - 0.05, T.s2 + 0.3), pout = 1 - seg(t, T.s4 - 0.05, T.s4 + 0.25);
  if (pin <= 0 || pout <= 0) return '';
  const P = PAN, L = PL, three = t >= T.s3;
  const d2 = T.s3 - T.s2, d3 = T.s4 - T.s3;
  let s = `<rect x="${P.x}" y="${P.y}" width="${P.w}" height="${P.h}" rx="40" fill="${C.panel}" stroke="${C.navy}" stroke-width="4" filter="url(#shadow${id})"/>`;
  // the outside walls
  s += `<rect x="${XL}" y="${L.y0}" width="${XR - XL}" height="${L.y1 - L.y0}" fill="#fff"/><rect x="${XL + 7}" y="${L.y0 + 7}" width="${XR - XL - 14}" height="${L.y1 - L.y0 - 14}" fill="none" stroke="${C.metalD}" stroke-width="14"/>`;
  // the wall in the middle (under the joists)
  const bear = seg(t, T.s2 + d2 * 0.42, T.s2 + d2 * 0.42 + 0.35), dim = three ? 1 - 0.45 * seg(t, T.s3, T.s3 + 0.3) : 1;
  const wy0 = L.y0 + 14, wh = L.y1 - L.y0 - 28;
  s += `<rect x="${CX - 15}" y="${wy0}" width="30" height="${wh}" fill="${C.boardD}"/>`;
  if (bear > 0.01) s += `<rect x="${CX - 15}" y="${wy0}" width="30" height="${wh}" fill="${C.orange}" opacity="${(bear * dim).toFixed(2)}"/>`;
  // the partition (runs the same way as the joists)
  const part = seg(t, T.s3 + 0.15, T.s3 + 0.5);
  s += `<rect x="${CX + 15}" y="${PART_Y}" width="${XR - 14 - CX - 15}" height="14" fill="${C.boardD}"/>`;
  if (part > 0.01) s += `<rect x="${CX + 15}" y="${PART_Y}" width="${XR - 14 - CX - 15}" height="14" fill="${C.teal}" opacity="${part.toFixed(2)}"/>`;
  // the joists slide in from both sides and lap over the middle wall
  for (let i = 0; i < L.n; i++) {
    const y = L.row0 + i * L.gap, q = easeOut(seg(t, T.s2 + 0.3 + i * 0.07, T.s2 + 0.95 + i * 0.07));
    const xl0 = XL + 14, xl1 = lerp(xl0, CX + 40, q), xr1 = XR - 14, xr0 = lerp(xr1, CX - 40, q);
    if (q > 0.01) s += `<rect x="${xl0}" y="${y}" width="${f1(xl1 - xl0)}" height="12" fill="${C.pine}" stroke="${C.pineD}" stroke-width="2.5"/><rect x="${f1(xr0)}" y="${y + 12}" width="${f1(xr1 - xr0)}" height="12" fill="${C.pineL}" stroke="${C.pineD}" stroke-width="2.5"/>`;
  }
  // the outline of the middle wall on top, and a dot where each joist sits on it
  if (bear > 0.01) {
    s += `<rect x="${CX - 15}" y="${wy0}" width="30" height="${wh}" fill="${C.orange}" opacity="${(0.28 * bear * dim).toFixed(2)}"/><rect x="${CX - 17}" y="${wy0 - 2}" width="34" height="${wh + 4}" rx="6" fill="none" stroke="${C.orangeD}" stroke-width="5" opacity="${(bear * dim).toFixed(2)}"/>`;
    for (let i = 0; i < L.n; i++) { const dq = easeBack(seg(t, T.s2 + d2 * 0.42 + 0.1 + i * 0.06, T.s2 + d2 * 0.42 + 0.4 + i * 0.06)); if (dq > 0.01) s += `<circle cx="${CX}" cy="${L.row0 + i * L.gap + 12}" r="${f1(8 * dq * (three ? 1 : 1 + 0.12 * Math.sin(t * 9 - i)))}" fill="#fff" stroke="${C.orangeD}" stroke-width="4" opacity="${dim.toFixed(2)}"/>`; }
  }
  if (part > 0.01) {
    s += `<rect x="${CX + 15}" y="${PART_Y - 2}" width="${XR - 14 - CX - 15}" height="18" rx="5" fill="none" stroke="${C.tealD}" stroke-width="5" opacity="${part.toFixed(2)}"/>`;
    // "alongside": two arrows that run with the joists
    const pa = seg(t, T.s3 + 0.7, T.s3 + 1.0), pu = 6 * Math.sin(t * 8);
    s += harrow(640 + pu, 760 + pu, PART_Y - 36, C.tealD, pa) + harrow(640 + pu, 760 + pu, PART_Y + 50, C.tealD, pa);
  }
  // labels
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p))]; };
  s += label(id, 232, P.y + 36, 'seen from above', 1, 1, { size: 25, w: 246 });
  let [a, sc] = pop(T.s2 + 1.05); s += label(id, 330, 766, 'joists', a * (three ? dim : 1), sc, { size: 27, w: 130 });
  [a, sc] = pop(T.s2 + d2 * 0.66); s += label(id, CX + 6, P.y + 36, 'load-bearing', a, sc * (three ? 1 : 1 + 0.03 * Math.sin(t * 10)), { fill: C.orange, c: '#fff', size: 29, w: 240 });
  [a, sc] = pop(T.s3 + d3 * 0.5); s += label(id, 780, PART_Y + 96, 'just a partition', a, sc, { fill: C.tealD, c: '#fff', size: 29, w: 276 });
  // which step
  const bp = three ? seg(t, T.s3, T.s3 + 0.3) : seg(t, T.s2 + 0.2, T.s2 + 0.5);
  s += badge(P.x + 8, P.y + 8, three ? '3' : '2', 30, clamp(bp * 2), Math.max(0.001, easeBack(bp)));
  const k = lerp(0.9, 1, easeOut(pin));
  return `<g opacity="${(clamp(pin * 1.6) * pout).toFixed(2)}" transform="translate(${P.x + P.w / 2},${P.y + P.h / 2}) scale(${k.toFixed(3)}) translate(${-(P.x + P.w / 2)},${-(P.y + P.h / 2)})">${s}</g>`;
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
  { n: '1', title: 'Weight comes down', reel: ['The roof and floors push down,', 'all the way to the ground.'] },
  { n: '2', title: 'Joists cross it', reel: ['Joists cross the wall and rest', 'on it? Probably load-bearing.'] },
  { n: '3', title: 'Joists run alongside', reel: ['They run alongside it?', 'Usually just a partition.'] },
  { n: '4', title: 'Look below', reel: ['A bearing wall usually sits', 'over a beam, or another wall.'] }
];
const HOOK = [{ t: 'What makes a wall', size: 66 }, { t: 'load-bearing?', size: 92, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> look at what sits on top.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 27.75;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.928, s1: 4.278, s2: 7.679, s3: 12.163, s4: 15.823, fin: 20.624, cta: 24.342, len: 27.75 };
  const pre = t < T.s1;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d2 = T.s3 - T.s2, d4 = T.fin - T.s4;

  // what glows in the cut
  const hi = {};
  const o2 = 1 - seg(t, T.s3 - 0.1, T.s3 + 0.25);
  const g2 = seg(t, T.s2 + d2 * 0.42, T.s2 + d2 * 0.42 + 0.35) * o2;                 // step 2: the joists rest on the wall
  // step 4: down the stack, one piece at a time
  const o4 = 1 - seg(t, T.fin + 0.05, T.fin + 0.4);
  const k1 = seg(t, T.s4 + 0.25, T.s4 + 0.55), kb = seg(t, T.s4 + d4 * 0.42, T.s4 + d4 * 0.42 + 0.3), kp = seg(t, T.s4 + d4 * 0.42 + 0.35, T.s4 + d4 * 0.42 + 0.65), kf = seg(t, T.s4 + d4 * 0.42 + 0.7, T.s4 + d4 * 0.42 + 1.0), k2 = seg(t, T.s4 + d4 * 0.78, T.s4 + d4 * 0.78 + 0.3);
  // payoff: the wall and what it holds up
  const gp = seg(t, T.fin + 0.9, T.fin + 1.25) * (0.75 + 0.25 * Math.sin(t * 8));
  const hookGlow = pre ? 0.55 * Math.sin(Math.PI * seg(t, 1.6, 3.6)) * (1 - seg(t, T.tear0, T.tear0 + 0.3)) : 0;
  hi.w1 = Math.max(hookGlow, g2, k1 * o4, gp);
  hi.lap = Math.max(g2, gp);
  hi.w2 = Math.max(hookGlow, k2 * o4);
  hi.beam = kb * o4; hi.post = kp * o4; hi.foot = kf * o4;

  let scene = drawGround() + drawHouse(hi);

  let ov = '';
  if (pre) {
    // the hook: which wall? and a sledgehammer that wants to find out
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.3);
    [[CX, 1092], [CX, 878]].forEach(([x, y], i) => { const q = easeBack(seg(t, 0.5 + i * 0.18, 0.85 + i * 0.18)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(x, y, '?', 30, qa * clamp(q * 2), Math.max(0.001, q) * pulse); });
    const hin = easeOut(seg(t, -0.3, 0.45)), sw = Math.sin(t * 4.2), ang = lerp(-36, 20, (sw + 1) / 2);
    ov += hammer(lerp(410, 462, hin), 1168, ang, qa * clamp(hin * 2));
  } else {
    // step 1: the weight comes down
    const o1 = 1 - seg(t, T.s2 - 0.15, T.s2 + 0.15), pu = 5 * Math.sin(t * 9);
    const ra = seg(t, T.s1 + 0.15, T.s1 + 0.4) * o1, fa = seg(t, T.s1 + 0.95, T.s1 + 1.2) * o1;
    ov += varrow(300, 640 + pu, 706 + pu, C.orange, ra) + varrow(780, 640 + pu, 706 + pu, C.orange, ra);
    ov += varrow(450, 858 + pu, 944 + pu, C.orange, fa) + varrow(634, 858 + pu, 944 + pu, C.orange, fa) + varrow(450, 1078 + pu, 1164 + pu, C.orange, fa) + varrow(634, 1078 + pu, 1164 + pu, C.orange, fa);
    const fp = seg(t, T.s1 + 1.45, T.s1 + 2.35);
    ov += flow(XL + WT / 2, C2 + 6, SLAB + 2, t, fp, o1) + flow(XR - WT / 2, C2 + 6, SLAB + 2, t, fp, o1) + flow(CX, C2 + 6, SLAB - 12, t, fp, o1);
    let [a, sc, p] = pop(T.s1 + 0.2); if (p > 0) ov += badge(196, 742, '1', 30, a * o1, sc);
    [a, sc] = pop(T.s1 + 0.3); ov += label(id, 540, 716, 'roof', a * o1, sc, { size: 28, w: 110 });
    [a, sc] = pop(T.s1 + 1.05); ov += label(id, 318, 848, 'floor', a * o1, sc, { size: 28, w: 116 }) + label(id, 318, 1058, 'floor', a * o1, sc, { size: 28, w: 116 });
    [a, sc] = pop(T.s1 + 2.35); ov += label(id, 540, SLAB + 84, 'down to the ground', a * o1, sc, { size: 29, w: 330, fill: C.orange, c: '#fff' });

    // steps 2 and 3: the panel, and the same wall in the cut
    ov += panel(id, t, T);
    [a, sc] = pop(T.s2 + d2 * 0.42 + 0.2); ov += leader(430, 1052, CX - 18, U2 - 14, a * o2) + label(id, 318, 1052, 'joists rest here', a * o2, sc, { size: 27, w: 262 });

    // step 4: look below
    [a, sc, p] = pop(T.s4 + 0.2); if (p > 0) ov += badge(CX + 72, 1092, '4', 30, a * o4, sc);
    [a, sc] = pop(T.s4 + 0.35); ov += leader(426, 1052, CX - 20, 1052, a * o4) + label(id, 318, 1052, 'bearing wall', a * o4, sc, { size: 28, w: 222, fill: C.orange, c: '#fff' });
    const f4 = seg(t, T.s4 + 0.9, T.s4 + 1.9);
    ov += flow(CX, U2 + 24, SLAB - 12, t, f4, o4 * seg(t, T.s4 + 0.9, T.s4 + 1.1));
    [a, sc] = pop(T.s4 + d4 * 0.42 + 0.05); ov += leader(440, U1 + 20, CX - BEAM.w / 2 - 6, U1 + 20, a * o4) + label(id, 384, U1 + 20, 'beam', a * o4, sc, { size: 28, w: 122 });
    [a, sc] = pop(T.s4 + d4 * 0.42 + 0.4); ov += leader(440, 1322, CX - 14, 1322, a * o4) + label(id, 388, 1322, 'post', a * o4, sc, { size: 28, w: 112 });
    [a, sc] = pop(T.s4 + d4 * 0.42 + 0.75); ov += label(id, 392, SLAB + 30, 'footing', a * o4, sc, { size: 28, w: 148 });
    [a, sc] = pop(T.s4 + d4 * 0.78 + 0.05); ov += leader(426, 842, CX - 20, 842, a * o4) + label(id, 318, 842, 'another wall', a * o4, sc, { size: 28, w: 222 });

    // payoff: the hammer is back, and stops
    const hin = easeOut(seg(t, T.fin + 0.25, T.fin + 0.9));
    const stop = seg(t, T.fin + 1.0, T.fin + 1.2);
    const ang = lerp(lerp(-40, 18, hin), -22, easeOut(stop)) + (stop >= 1 ? 1.5 * Math.sin(t * 5) : 0);
    ov += hammer(lerp(360, 462, hin), 1168, ang, clamp(hin * 2));
    const pa = seg(t, T.fin + 1.2, T.fin + 1.5), pu2 = 5 * Math.sin(t * 9);
    ov += varrow(CX - 62, 880 + pu2, 946 + pu2, C.orange, pa) + varrow(CX + 62, 880 + pu2, 946 + pu2, C.orange, pa);
    [a, sc] = pop(T.fin + 1.0); ov += badge(CX, 1092, '!', 32, a, sc * (1 + 0.06 * Math.sin(t * 7)));
    [a, sc] = pop(T.fin + 1.5); ov += label(id, 730, 838, 'holding up the floor', a, sc, { size: 28, w: 330, fill: C.orange, c: '#fff' });
    [a, sc] = pop(T.fin + 2.3); ov += label(id, 540, SLAB + 84, 'not sure? ask an engineer first', a * (1 - seg(t, T.cta - 0.2, T.cta + 0.1)), sc, { size: 28, w: 500 });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: 'Before you knock', size: 64 }, { t: 'out a wall,', size: 64, gap: 4 }, { t: 'find out what it’s holding up.', size: 44, gap: 24, c: C.hint }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const sc = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${sc})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a remodeler</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + scene + ov + cards + cta;
  stage(W, H, inner, id);
};
