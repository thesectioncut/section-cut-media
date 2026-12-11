/* The Section Cut — Day 13 PM scene: How a crawl space works. The house sits on short walls and piers, and the space below
   holds pipes and ducts; damp soil gives off moisture, so a plastic sheet covers the ground; vents were meant to air it out,
   but humid summer air can make it wetter; so many are now sealed, with plastic up the walls, insulation and dry air
   (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   One picture, drawn in screen coordinates (1080x1920): a house cut open from the side. On the left, the outside, the
   foundation wall on its footing with a vent through it, and the house wall above. Across the middle, the floor: a joist
   seen from the side, resting on the wall and on a beam that sits on a pier. Under it, the crawl space with its dirt floor;
   above it, a room. Not to scale. Everything that matters stays above y = 1620; below that the Instagram caption covers it. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA', steel: '#2B3147',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993',
  grass: '#6CBF4B', grassD: '#4E9E33',
  hot: '#FF4B2B', green: '#2FB673', water: '#2F9BF0', waterL: '#A6D6FF',
  pink: '#F0A3B6', pinkL: '#F9D2DB', pinkD: '#D9788F',
  crawl: '#3A4464', crawlD: '#2B3350', dark: '#0F1530',
  room: '#FBF3E4', roomD: '#EADFC9', floor: '#B9824A', floorD: '#8F5E2E', ply: '#D3A862',
  siding: '#52B3AC', sidingD: '#2C8580',
  duct: '#DDE2EA', ductD: '#8A95A8', ductL: '#F4F6FA', pvc: '#FAFBFD', pvcD: '#9AA5B8', pexR: '#E5484D', pexB: '#3B82F6',
  sheet: '#F4F8FF', sofa: '#6C86C9', sofaD: '#4E66A8', sun: '#FFC83D', humid: '#FF8A3D', dry: '#BFE6FF'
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

/* ---------- geometry (screen coordinates) ---------- */
const WX0 = 170, WX1 = 250;          // the foundation wall
const FLT = 930, JT = 956, JB = 1050; // the top of the floor; the joist is JT..JB
const SILL = 1074;                   // the top of the foundation wall (the sill plate on it is JB..SILL)
const GI = 1404, GO = 1352;          // the ground under the house, and outside
const FT = 1560;                     // the top of the footing
const PX0 = 690, PX1 = 770, BMB = 1140;   // the pier; the beam on it is JB..BMB
const VY0 = 1150, VY1 = 1232;        // the vent through the wall
const DY0 = 1086, DY1 = 1146;        // the duct

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="690" fill="#000"/><rect x="-100" y="590" width="1300" height="50" fill="url(#fade${id})"/><rect x="-100" y="640" width="1300" height="1500" fill="#fff"/></mask>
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
/* air moving along a path: d is the path, end and ang place the arrowhead */
function flow(d, end, ang, t, a, col) {
  if (a <= 0.01) return '';
  return `<g opacity="${a.toFixed(2)}" fill="none" stroke-linecap="round"><path d="${d}" stroke="#fff" stroke-width="18" opacity=".92"/><path d="${d}" stroke="${col}" stroke-width="10" stroke-dasharray="34 22" stroke-dashoffset="${f1(-t * 190)}"/><g transform="translate(${end[0]},${end[1]}) rotate(${ang})"><polygon points="26,0 -8,-21 -8,21" fill="${col}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></g></g>`;
}
/* moisture rising: a wavy arrow from (x, y0) up by len */
function wavyUp(x, y0, len, t, a) {
  if (a <= 0.01 || len < 30) return '';
  const n = Math.ceil(len / 8); let d = `M${x},${y0}`;
  for (let i = 1; i <= n; i++) d += ` L${f1(x + Math.sin(i * 0.75 - t * 7) * 10 * Math.min(1, i / 3, (n - i) / 3))},${f1(y0 - len * i / n)}`;
  const ty = y0 - len;
  return `<g opacity="${a.toFixed(2)}"><path d="${d}" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><polygon points="${x},${f1(ty - 24)} ${x - 17},${f1(ty + 4)} ${x + 17},${f1(ty + 4)}" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${C.water}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><polygon points="${x},${f1(ty - 22)} ${x - 15},${f1(ty + 3)} ${x + 15},${f1(ty + 3)}" fill="${C.water}"/></g>`;
}

/* ---------- the fixed parts of the picture ---------- */
const speck = (x0, y0, w, h, n, seed) => { const r = rng(seed); let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${f1(x0 + 5 + r() * (w - 10))}" cy="${f1(y0 + 5 + r() * (h - 10))}" r="${f1(1.5 + r() * 2.6)}" fill="${r() > 0.5 ? C.concreteL : C.concreteD}"/>`; return s; };
/* behind everything: the dim inside of the crawl space, the ground, the foundation wall on its footing */
const BG1 = (() => {
  let s = `<rect x="${WX1 - 4}" y="${JB - 4}" width="900" height="${GI - JB + 8}" fill="${C.crawl}"/>`;
  for (let x = 330; x < 1100; x += 150) s += `<rect x="${x}" y="${JB}" width="5" height="${GI - JB}" fill="${C.crawlD}" opacity=".6"/>`;   // the far wall, in shadow
  s += `<rect x="-20" y="${GO}" width="${WX0 + 22}" height="700" fill="${C.soil}"/><rect x="${WX0 - 10}" y="${GI}" width="1000" height="700" fill="${C.soil}"/>`;
  const q = rng(7);
  for (let i = 0; i < 300; i++) { const x = -10 + q() * 1100, y = GI + 16 + q() * 520, l = q() > 0.5, rr = 2.5 + q() * 6.5; if (x < WX1 + 10 && x > WX0 - 60 && y < FT + 80) continue; s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="${l ? C.soilL : C.soilD}" opacity="0.75"/>`; }
  for (let i = 0; i < 12; i++) s += `<circle cx="${f1(12 + q() * 130)}" cy="${f1(GO + 22 + q() * 34)}" r="${f1(3 + q() * 4)}" fill="${C.soilD}" opacity=".7"/>`;
  s += `<rect x="-20" y="${GO - 8}" width="${WX0 + 20}" height="24" fill="${C.grass}"/><rect x="-20" y="${GO + 12}" width="${WX0 + 20}" height="6" fill="${C.grassD}"/>`;
  for (let x = -10; x < WX0 - 14; x += 30) s += `<path d="M${x},${GO - 6} q4,-18 10,-2 q5,-22 12,0 Z" fill="${C.grass}"/>`;
  s += `<rect x="120" y="${FT}" width="180" height="72" rx="4" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>` + speck(120, FT, 180, 72, 40, 21);
  s += `<rect x="${WX0}" y="${SILL}" width="${WX1 - WX0}" height="${FT - SILL + 6}" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>` + speck(WX0, SILL, WX1 - WX0, FT - SILL, 110, 22);
  return s;
})();
/* in front of the dark: the pier and beam, the floor, the room above, the house wall */
const BG2 = (() => {
  let s = `<rect x="648" y="${GI}" width="164" height="46" rx="4" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>` + speck(648, GI, 164, 46, 24, 23);
  s += `<rect x="${PX0}" y="${BMB}" width="${PX1 - PX0}" height="${GI - BMB + 4}" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>` + speck(PX0, BMB, PX1 - PX0, GI - BMB, 60, 24);
  for (const y of [BMB + 88, BMB + 176]) s += `<line x1="${PX0}" y1="${y}" x2="${PX1}" y2="${y}" stroke="${C.concreteD}" stroke-width="4"/>`;
  // the beam, cut across
  s += `<rect x="${PX0 + 4}" y="${JB}" width="${PX1 - PX0 - 8}" height="${BMB - JB}" fill="${C.pine}" stroke="${C.pineD}" stroke-width="4"/>`;
  for (const x of [PX0 + 28, PX0 + 52]) s += `<line x1="${x}" y1="${JB}" x2="${x}" y2="${BMB}" stroke="${C.pineD}" stroke-width="3"/>`;
  for (const x of [PX0 + 16, PX0 + 40, PX0 + 64]) s += `<path d="M${x - 8},${BMB - 14} q8,-26 16,0 M${x - 8},${BMB - 50} q8,-26 16,0" fill="none" stroke="${C.pineD}" stroke-width="2.5" opacity=".55"/>`;
  // sill plate, rim joist, joist
  s += `<rect x="${WX0}" y="${JB}" width="${WX1 - WX0}" height="${SILL - JB}" fill="${C.pine}" stroke="${C.pineD}" stroke-width="4"/>`;
  s += `<rect x="${WX0 + 22}" y="${JT}" width="930" height="${JB - JT}" fill="${C.pine}" stroke="${C.pineD}" stroke-width="4"/>`;
  for (const y of [JT + 22, JT + 48, JT + 72]) s += `<line x1="${WX0 + 30}" y1="${y}" x2="1100" y2="${y + 3}" stroke="${C.pineD}" stroke-width="2" opacity=".35"/>`;
  s += `<line x1="${WX0 + 30}" y1="${JT + 10}" x2="1100" y2="${JT + 10}" stroke="${C.pineL}" stroke-width="4" opacity=".8"/>`;
  s += `<rect x="${WX0}" y="${JT}" width="24" height="${JB - JT}" fill="${C.pineL}" stroke="${C.pineD}" stroke-width="4"/>`;
  // the room: wall, floor, a sofa and a lamp
  s += `<rect x="${WX0 + 70}" y="520" width="900" height="${FLT - 520}" fill="${C.room}"/><rect x="${WX0 + 76}" y="${FLT - 36}" width="900" height="36" fill="#fff"/><rect x="${WX0 + 76}" y="${FLT - 38}" width="900" height="5" fill="${C.roomD}"/>`;
  s += `<rect x="512" y="${FLT - 26}" width="16" height="26" rx="3" fill="${C.floorD}"/><rect x="812" y="${FLT - 26}" width="16" height="26" rx="3" fill="${C.floorD}"/>`;
  s += `<rect x="470" y="${FLT - 196}" width="400" height="140" rx="26" fill="${C.sofaD}"/><rect x="446" y="${FLT - 112}" width="448" height="90" rx="22" fill="${C.sofa}"/><rect x="430" y="${FLT - 150}" width="54" height="128" rx="22" fill="${C.sofa}"/><rect x="856" y="${FLT - 150}" width="54" height="128" rx="22" fill="${C.sofa}"/><line x1="670" y1="${FLT - 106}" x2="670" y2="${FLT - 30}" stroke="${C.sofaD}" stroke-width="4"/>`;
  s += `<rect x="994" y="${FLT - 250}" width="8" height="250" fill="${C.steel}"/><rect x="966" y="${FLT - 8}" width="64" height="8" rx="3" fill="${C.steel}"/><polygon points="962,${FLT - 244} 1034,${FLT - 244} 1018,${FLT - 318} 978,${FLT - 318}" fill="${C.hint}" stroke="${C.orangeD}" stroke-width="3"/>`;
  // the floor: plywood on the joists, wood flooring on top, a heat register over the duct
  s += `<rect x="${WX0}" y="${FLT + 9}" width="960" height="${JT - FLT - 9}" fill="${C.ply}" stroke="${C.pineD}" stroke-width="3"/><rect x="${WX0 + 76}" y="${FLT}" width="900" height="10" fill="${C.floor}"/><rect x="${WX0 + 76}" y="${FLT + 8}" width="900" height="3" fill="${C.floorD}"/>`;
  s += `<rect x="322" y="${FLT - 3}" width="76" height="9" rx="3" fill="${C.steel}"/>`;
  // the house wall: siding, studs and insulation, drywall
  s += `<rect x="${WX0}" y="520" width="66" height="${FLT - 520 - 14}" fill="${C.pinkL}"/>`;
  const r = rng(5); for (let i = 0; i < 26; i++) { const x = WX0 + 6 + r() * 34, y = 600 + r() * (FLT - 640); s += `<path d="M${f1(x)},${f1(y)} q7,-11 14,0 t14,0" fill="none" stroke="${C.pink}" stroke-width="4" stroke-linecap="round" opacity=".8"/>`; }
  s += `<rect x="${WX0}" y="${FLT - 16}" width="66" height="25" fill="${C.pine}" stroke="${C.pineD}" stroke-width="3"/><rect x="${WX0 + 66}" y="520" width="10" height="${FLT - 520}" fill="#fff" stroke="${C.roomD}" stroke-width="2"/>`;
  s += `<rect x="${WX0 - 18}" y="520" width="18" height="${SILL - 520 + 16}" fill="${C.siding}"/>`;
  for (let y = 560; y < SILL + 10; y += 42) s += `<rect x="${WX0 - 22}" y="${y}" width="22" height="7" fill="${C.sidingD}"/>`;
  return s;
})();

/* ---------- the moving parts ---------- */
/* the vent through the foundation wall: open (a grille on the outside), or plugged and sealed. plug: 0..1; hi: glow */
function vent(plug, hi) {
  let s = `<rect x="${WX0 - 2}" y="${VY0}" width="${WX1 - WX0 + 4}" height="${VY1 - VY0}" fill="${C.crawl}"/>`;
  s += `<rect x="${WX0 - 2}" y="${VY0}" width="${WX1 - WX0 + 4}" height="${VY1 - VY0}" fill="none" stroke="${C.concreteD}" stroke-width="4"/>`;
  for (let y = VY0 + 12; y < VY1 - 4; y += 16) s += `<line x1="${WX0 - 8}" y1="${y + 8}" x2="${WX0 + 10}" y2="${y}" stroke="${C.steel}" stroke-width="5" stroke-linecap="round"/>`;
  if (plug > 0.01) { const dx = (1 - easeOut(plug)) * -150; s += `<g transform="translate(${f1(dx)},0)" opacity="${clamp(plug * 2.5).toFixed(2)}"><rect x="${WX0 + 6}" y="${VY0 + 3}" width="${WX1 - WX0 - 4}" height="${VY1 - VY0 - 6}" fill="${C.pink}" stroke="${C.pinkD}" stroke-width="3"/><rect x="${WX0 - 12}" y="${VY0 - 8}" width="20" height="${VY1 - VY0 + 16}" rx="5" fill="${C.concreteL}" stroke="${C.steel}" stroke-width="4"/></g>`; }
  if (hi > 0.01) s += `<rect x="${WX0 - 14}" y="${VY0 - 12}" width="${WX1 - WX0 + 28}" height="${VY1 - VY0 + 24}" rx="10" fill="none" stroke="${C.orange}" stroke-width="9" opacity="${hi.toFixed(2)}"/>`;
  return s;
}
/* what the space holds: a heating duct on straps, a drain pipe, and two water lines */
function services(q) {
  if (q <= 0.01) return '';
  let s = `<g opacity="${clamp(q * 2).toFixed(2)}" transform="translate(0,${f1((1 - easeOut(q)) * -34)})">`;
  for (const x of [420, 580]) s += `<path d="M${x - 34},${JB} L${x - 34},${DY1 - 20} Q${x - 34},${DY1 + 8} ${x},${DY1 + 8} Q${x + 34},${DY1 + 8} ${x + 34},${DY1 - 20} L${x + 34},${JB}" fill="none" stroke="${C.steel}" stroke-width="4"/>`;
  s += `<rect x="330" y="${JB - 2}" width="60" height="${DY0 - JB + 12}" fill="${C.duct}" stroke="${C.ductD}" stroke-width="4"/>`;
  s += `<rect x="296" y="${DY0}" width="350" height="${DY1 - DY0}" rx="14" fill="${C.duct}" stroke="${C.ductD}" stroke-width="4"/><rect x="306" y="${DY0 + 9}" width="330" height="9" rx="4" fill="${C.ductL}"/>`;
  for (let x = 356; x < 640; x += 58) s += `<line x1="${x}" y1="${DY0 + 3}" x2="${x}" y2="${DY1 - 3}" stroke="${C.ductD}" stroke-width="3" opacity=".7"/>`;
  // the drain: down through the floor, then off to the right on a slope
  const dr = `M880,${JB} L880,1150 Q880,1172 902,1174 L1100,1194`;
  s += `<path d="${dr}" fill="none" stroke="${C.pvcD}" stroke-width="32" stroke-linejoin="round"/><path d="${dr}" fill="none" stroke="${C.pvc}" stroke-width="24" stroke-linejoin="round"/>`;
  s += `<rect x="862" y="1094" width="36" height="12" rx="3" fill="${C.pvcD}"/>`;
  // hot and cold water
  s += `<path d="M950,${JB} L950,1072 L1100,1072" fill="none" stroke="${C.pexR}" stroke-width="8" stroke-linejoin="round"/><path d="M978,${JB} L978,1090 L1100,1090" fill="none" stroke="${C.pexB}" stroke-width="8" stroke-linejoin="round"/>`;
  return s + `</g>`;
}
/* the plastic sheet on the ground. p: how far it is unrolled (the left bay, then the right one); up: how far it runs up the wall */
function sheet(p, up) {
  if (p <= 0.005) return '';
  const y = GI - 7, xL0 = WX1 + 8, xL1 = PX0 - 9, xR0 = PX1 + 9, xR1 = 1110;
  const run = p * ((xL1 - xL0) + (xR1 - xR0)), a = Math.min(run, xL1 - xL0), b = Math.max(0, run - (xL1 - xL0));
  const upW = lerp(40, GI - SILL - 26, up);
  const draw = d => `<path d="${d}" fill="none" stroke="${C.navy}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${C.sheet}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`;
  let s = draw(`M${xL0},${f1(y - upW * clamp(a / 60))} L${xL0},${y} L${f1(xL0 + a)},${y}` + (b > 0.5 ? ` L${xL1},${y - 40}` : ''));
  if (b > 0.5) s += draw(`M${xR0},${f1(y - 40 * clamp(b / 60))} L${xR0},${y} L${f1(xR0 + b)},${y}`);
  if (p < 0.995) { const fx = b > 0.5 ? xR0 + b : xL0 + a; s += `<circle cx="${f1(fx)}" cy="${y - 15}" r="20" fill="${C.sheet}" stroke="${C.navy}" stroke-width="4"/><circle cx="${f1(fx)}" cy="${y - 15}" r="7" fill="${C.navy}"/>`; }
  return s;
}
/* rigid foam insulation on the inside of the foundation wall */
function foam(q) {
  if (q <= 0.01) return '';
  const x = WX1 + 18, y0 = SILL + 8, h = GI - 20 - y0;
  let s = `<g opacity="${clamp(q * 2.5).toFixed(2)}" transform="translate(${f1((1 - easeOut(q)) * 110)},0)"><rect x="${x}" y="${y0}" width="40" height="${h}" rx="4" fill="${C.pink}" stroke="${C.pinkD}" stroke-width="4"/><rect x="${x + 8}" y="${y0 + 8}" width="7" height="${h - 16}" rx="3" fill="${C.pinkL}"/>`;
  for (let y = y0 + 44; y < y0 + h - 10; y += 44) s += `<line x1="${x + 3}" y1="${y}" x2="${x + 37}" y2="${y}" stroke="${C.pinkD}" stroke-width="2.5" opacity=".6"/>`;
  return s + `</g>`;
}
/* water drops under the joist; in humid air also on the cool duct and pipe, and they drip */
function drops(t, a, drip) {
  if (a <= 0.01) return '';
  const pts = [[330, JB], [470, JB], [610, JB], [830, JB], [1020, JB], [660, JB], [380, DY1], [480, DY1], [570, DY1], [1000, 1196], [920, JB], [540, JB]];
  let s = '';
  pts.forEach(([x, y], i) => {
    const on = i < 5 ? 1 : drip; if (on <= 0.01) return;
    const u = (t * 0.6 + i * 0.37) % 1, fall = drip > 0.5 ? clamp((u - 0.62) / 0.38) : 0, r = 8.5 * (drip > 0.5 ? clamp(0.35 + u / 0.6) : 1);
    const yy = y + 10 + fall * fall * 170, al = a * on * (1 - fall * 0.85);
    s += `<path d="M${x},${f1(yy - r * 1.7)} C${f1(x + r * 1.1)},${f1(yy - r * 0.2)} ${f1(x + r)},${f1(yy + r)} ${x},${f1(yy + r)} C${f1(x - r)},${f1(yy + r)} ${f1(x - r * 1.1)},${f1(yy - r * 0.2)} ${x},${f1(yy - r * 1.7)} Z" fill="${C.water}" stroke="#fff" stroke-width="3" opacity="${al.toFixed(2)}"/>`;
  });
  return s;
}
function sun(x, y, a, sc, t) {
  if (a <= 0.01) return '';
  let s = `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)}) rotate(${f1(t * 14)})" opacity="${a.toFixed(2)}">`;
  for (let i = 0; i < 8; i++) s += `<line x1="0" y1="-50" x2="0" y2="-68" stroke="${C.sun}" stroke-width="9" stroke-linecap="round" transform="rotate(${i * 45})"/>`;
  return s + `<circle r="38" fill="${C.sun}" stroke="#fff" stroke-width="5"/></g>`;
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
  { n: '1', title: 'Short walls and piers', reel: ['It sits on short walls and piers.', 'The space below holds pipes and ducts.'] },
  { n: '2', title: 'Moisture from the soil', reel: ['Damp soil gives off moisture. So a', 'plastic sheet covers the ground.'] },
  { n: '3', title: 'Vents can backfire', reel: ['Vents were meant to air it out. But', 'humid summer air can make it wetter.'] },
  { n: '4', title: 'Sealed and dry', reel: ['So many are now sealed: plastic up', 'the walls, insulation, and dry air.'] }
];
const HOOK = [{ t: 'Why is there a gap', size: 66 }, { t: 'under your house?', size: 78, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it's called a crawl space.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29.33;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 4.046, s1: 4.346, s2: 9.276, s3: 13.631, s4: 17.625, fin: 22.259, cta: 26.112, len: 29.33 };
  const pre = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  const pulse = 0.75 + 0.25 * Math.sin(t * 9);
  let a, sc, p;

  /* ----- the state of the crawl space ----- */
  const o = { dark: 0, serv: 1, sheet: 0, up: 0, plug: 0, vhi: 0, foam: 0, moist: 0, mlen: 1, drops: 0, drip: 0, air: 0, humid: 0, sun: 0, dry: 0, glow: 0, glowC: C.orange, whi: 0 };
  if (pre) {
    o.dark = 1 - seg(t, T.tear0, T.s1); o.serv = 0;
    o.glow = seg(t, 2.3, 2.6) * (1 - seg(t, T.tear0, T.s1)) * pulse;
  } else if (t < T.s2) {
    // step 1: short walls and piers hold the house up; the space holds the pipes and ducts
    o.serv = seg(d1, 2.1, 2.55);
    o.whi = seg(d1, 0.4, 0.6) * (1 - seg(d1, 1.9, 2.2)) * pulse;
  } else if (t < T.s3) {
    // step 2: moisture rises from the soil; a plastic sheet on the ground stops it
    o.moist = seg(d2, 0.15, 0.5); o.mlen = easeOut(seg(d2, 0.15, 1.0));
    o.sheet = easeInOut(seg(d2, 2.0, 3.3));
    o.drops = seg(d2, 0.9, 1.3) * (1 - seg(d2, 3.2, 3.8));
  } else if (t < T.s4) {
    // step 3: the vents. Outside air comes through; in humid weather it leaves water on the cool pipes, ducts and wood
    o.sheet = 1; o.vhi = seg(d3, 0.2, 0.4) * (1 - seg(d3, 1.2, 1.5)) * pulse;
    o.air = seg(d3, 0.4, 0.8); o.humid = seg(d3, 1.75, 2.15); o.sun = seg(d3, 1.75, 2.1);
    o.drops = seg(d3, 2.2, 2.6); o.drip = o.drops;
  } else if (!post) {
    // step 4: the vent is closed, the plastic runs up the wall, insulation goes on the wall, and dry air comes in
    o.sheet = 1; o.plug = seg(d4, 0.2, 0.65);
    o.air = 1 - seg(d4, 0.2, 0.5); o.humid = 1; o.sun = 1 - seg(d4, 0.6, 1.0);
    o.drops = 1 - seg(d4, 0.6, 1.3); o.drip = 1;
    o.up = easeInOut(seg(d4, 1.5, 2.1)); o.foam = seg(d4, 2.6, 3.0); o.dry = seg(d4, 3.4, 3.8);
  } else {
    o.sheet = 1; o.plug = 1; o.up = 1; o.foam = 1; o.dry = 1;
    o.glow = seg(df, 1.1, 1.4) * (0.8 + 0.2 * Math.sin(t * 6)); o.glowC = C.green;
  }

  /* ----- the picture ----- */
  let pic = BG1;
  if (o.dark > 0.01) pic += `<rect x="${WX1 + 2}" y="${JB}" width="900" height="${GI - JB}" fill="${C.dark}" opacity="${(o.dark * 0.92).toFixed(2)}"/>`;
  pic += BG2 + vent(o.plug, o.vhi);
  if (o.whi > 0.01) pic += `<rect x="${WX0 - 5}" y="${SILL - 5}" width="${WX1 - WX0 + 10}" height="${FT - SILL + 10}" rx="6" fill="none" stroke="${C.orange}" stroke-width="9" opacity="${o.whi.toFixed(2)}"/><rect x="${PX0 - 5}" y="${BMB - 5}" width="${PX1 - PX0 + 10}" height="${GI - BMB + 10}" rx="6" fill="none" stroke="${C.orange}" stroke-width="9" opacity="${o.whi.toFixed(2)}"/>`;
  pic += services(o.serv);
  // moisture from the soil: each arrow goes once the sheet has rolled over it
  if (o.moist > 0.01) {
    const y = GI - 7, xL0 = WX1 + 8, xL1 = PX0 - 9, xR0 = PX1 + 9, run = o.sheet * ((xL1 - xL0) + (1110 - xR0));
    const front = run <= xL1 - xL0 ? xL0 + run : xR0 + run - (xL1 - xL0);
    [330, 450, 600, 850, 1000].forEach((x, i) => { const gone = o.sheet > 0.001 ? seg(front, x - 40, x + 30) : 0; pic += wavyUp(x, GI - 14, (GI - JB - 76 - (i % 2) * 34) * o.mlen * (1 - 0.75 * gone), t + i, o.moist * (1 - gone)); });
  }
  pic += sheet(o.sheet, o.up) + foam(o.foam);
  // outside air through the vent
  if (o.air > 0.01) {
    const dA = `M-20,1182 L${WX1 + 16},1182 C340,1182 400,1236 500,1236 S620,1214 652,1226`, dB = `M-20,1206 L${WX1 + 16},1206 C330,1210 380,1326 510,1326 S620,1306 652,1314`;
    pic += flow(dA, [656, 1227], 16, t, o.air * (1 - o.humid), C.dry) + flow(dB, [656, 1315], 12, t + 0.3, o.air * (1 - o.humid), C.dry);
    pic += flow(dA, [656, 1227], 16, t, o.air * o.humid, C.humid) + flow(dB, [656, 1315], 12, t + 0.3, o.air * o.humid, C.humid);
  }
  // dry air from the duct
  if (o.dry > 0.01) {
    pic += `<rect x="546" y="${DY1 - 5}" width="88" height="12" rx="4" fill="${C.steel}" opacity="${o.dry.toFixed(2)}"/>`;
    pic += flow(`M566,${DY1 + 12} C562,1214 540,1250 510,1272`, [506, 1275], 144, t, o.dry, C.dry) + flow(`M590,${DY1 + 12} L590,1280`, [590, 1284], 90, t + 0.2, o.dry, C.dry) + flow(`M614,${DY1 + 12} C618,1206 636,1232 656,1248`, [659, 1251], 40, t + 0.4, o.dry, C.dry);
  }
  pic += drops(t, o.drops, o.drip);
  if (o.glow > 0.01) pic += `<rect x="${WX1 + 12}" y="${JB + 12}" width="900" height="${GI - JB - 30}" rx="18" fill="none" stroke="${o.glowC}" stroke-width="10" stroke-dasharray="30 18" opacity="${o.glow.toFixed(2)}"/>`;
  pic += sun(84, 770, o.sun, Math.max(0.001, easeBack(o.sun)), t);
  pic = `<g mask="url(#topMask${id})">${pic}</g>`;

  /* ----- marks on the picture ----- */
  let ov = '';
  const bob = 5 + 5 * Math.sin(t * 7);
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.25);
    { const q = easeBack(seg(t, 0.3, 0.65)); ov += badge(520, 1226, '?', 40, qa * clamp(q * 2), Math.max(0.001, q) * (1 + 0.07 * Math.sin(t * 6))); }
    { const q = seg(t, 0.12, 0.5), g = easeOut(q); ov += arrow(900, 1226, 900, 1226 - (150 + bob) * g, qa * clamp(q * 2)) + arrow(900, 1232, 900, 1232 + (150 + bob) * g, qa * clamp(q * 2)); }
    [a, sc] = pop(1.0); ov += label(id, 520, 878, 'your floor', a * qa, sc, { size: 30, w: 210 });
    [a, sc] = pop(1.3); ov += label(id, 520, 1480, 'the ground', a * qa, sc, { size: 30, w: 220 });
    [a, sc] = pop(2.4); ov += label(id, 520, 1326, 'crawl space', a * qa, sc, { size: 34, w: 270, fill: C.orangeD, c: '#fff' });
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.2, T.s2), o2 = 1 - seg(t, T.s3 - 0.2, T.s3), o3 = 1 - seg(t, T.s4 - 0.2, T.s4);
    if (t < T.s2) {
      // step 1
      const f = 1 - seg(d1, 1.9, 2.15);
      [a, sc, p] = pop(T.s1 + 0.25); if (p > 0) ov += badge(336, 724, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 0.5); ov += leader(380, 1300, WX1 + 4, 1290, a * o1 * f) + label(id, 462, 1304, 'short wall', a * o1 * f, sc, { size: 32, w: 220 });
      [a, sc] = pop(T.s1 + 0.9); ov += leader(880, 1300, PX1 + 4, 1290, a * o1 * f) + label(id, 930, 1304, 'pier', a * o1 * f, sc, { size: 32, w: 130 });
      [a, sc] = pop(T.s1 + 1.3); ov += label(id, 560, 1003, 'floor joist', a * o1 * f, sc, { size: 28, w: 210 });
      [a, sc] = pop(T.s1 + 2.5); ov += leader(470, 1238, 470, DY1 + 6, a * o1) + label(id, 470, 1262, 'duct', a * o1, sc, { size: 32, w: 136 });
      [a, sc] = pop(T.s1 + 2.9); ov += leader(940, 1262, 960, 1196, a * o1) + label(id, 930, 1286, 'pipes', a * o1, sc, { size: 32, w: 150 });
    } else if (t < T.s3) {
      // step 2
      [a, sc, p] = pop(T.s2 + 0.25); if (p > 0) ov += badge(336, 724, '2', 30, a * o2, sc);
      [a, sc] = pop(T.s2 + 0.8); ov += label(id, 520, 1250, 'moisture', a * o2 * (1 - seg(d2, 2.4, 2.8)), sc, { size: 34, w: 220, fill: C.water, c: '#fff' });
      [a, sc] = pop(T.s2 + 0.5); ov += label(id, 870, 1486, 'damp soil', a * o2, sc, { size: 30, w: 200 });
      [a, sc] = pop(T.s2 + 2.5); ov += leader(410, 1314, 390, GI - 12, a * o2) + label(id, 440, 1296, 'plastic sheet', a * o2, sc, { size: 32, w: 260 });
      [a, sc] = pop(T.s2 + 3.4); ov += check(790, 1240, a * o2, sc) + label(id, 944, 1240, 'blocked', a * o2, sc, { size: 32, w: 180, fill: C.green, c: '#fff' });
    } else if (t < T.s4) {
      // step 3
      [a, sc, p] = pop(T.s3 + 0.25); if (p > 0) ov += badge(336, 724, '3', 30, a * o3, sc);
      [a, sc] = pop(T.s3 + 0.35); ov += label(id, 92, 1104, 'vent', a * o3, sc, { size: 30, w: 118, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s3 + 0.8); ov += label(id, 470, 1362, 'outside air', a * o3 * (1 - seg(d3, 1.75, 2.0)), sc, { size: 32, w: 230 });
      [a, sc] = pop(T.s3 + 2.05); ov += label(id, 470, 1362, 'humid summer air', a * o3, sc, { size: 32, w: 330, fill: C.humid, c: '#fff' });
      [a, sc] = pop(T.s3 + 2.8); ov += cross(830, 1300, a * o3, sc) + label(id, 962, 1300, 'wetter', a * o3, sc, { size: 32, w: 160, fill: C.hot, c: '#fff' });
    } else {
      // step 4
      [a, sc, p] = pop(T.s4 + 0.25); if (p > 0) ov += badge(336, 724, '4', 30, a, sc);
      [a, sc] = pop(T.s4 + 0.6); ov += label(id, 88, 1104, 'sealed', a, sc, { size: 30, w: 140, fill: C.green, c: '#fff' });
      [a, sc] = pop(T.s4 + 1.9); ov += leader(430, 1350, WX1 + 12, 1340, a) + label(id, 526, 1350, 'plastic up the walls', a, sc, { size: 30, w: 340 });
      [a, sc] = pop(T.s4 + 2.9); ov += leader(330, 1206, WX1 + 54, 1206, a) + label(id, 414, 1206, 'insulation', a, sc, { size: 30, w: 196 });
      [a, sc] = pop(T.s4 + 3.6); ov += leader(830, 1262, 684, 1262, a) + label(id, 910, 1262, 'dry air', a, sc, { size: 32, w: 160, fill: C.water, c: '#fff' });
    }
    ov = `<g opacity="${(1 - seg(t, T.fin, T.fin + 0.2)).toFixed(2)}">${ov}</g>`;
  }
  if (post) {
    [a, sc] = pop(T.fin + 0.5); ov += label(id, 560, 1003, 'your floor', a, sc, { size: 28, w: 200 });
    [a, sc] = pop(T.fin + 1.4); ov += check(790, 1290, a, sc) + label(id, 930, 1290, 'dry', a, sc, { size: 34, w: 130, fill: C.green, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 21 ? 60 : s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `A dry crawl space keeps mold`, size: 52 }, { raw: `<tspan fill="${C.hint}">and rot away from your floor.</tspan>`, size: 52, gap: 18 }], { center: true, pad: 50 });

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
