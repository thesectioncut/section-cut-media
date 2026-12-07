/* The Section Cut — Day 9 PM scene: How a heat pump heats in winter. Outside, the refrigerant is colder than the air, so heat
   flows in; the compressor squeezes the gas and makes it hot; the indoor coil gives the heat to the room air; a valve drops the
   pressure and it turns cold again (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. A cut through an outside wall: outdoors on the left with the outdoor unit opened up,
   the room on the right with the indoor unit opened up, and one loop of refrigerant pipe running through both.
   Not to scale. Everything that matters stays above y = 1620; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA', steel: '#2B3147', steelL: '#5B6688',
  wood: '#CB9257', woodD: '#A8733D', woodL: '#DDAA72',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993', osb: '#D3A862', batt: '#F6D77A', battD: '#E2B94F',
  room: '#F6EFE4', roomD: '#E9DFD0', grass: '#6CBF4B', grassD: '#4E9E33',
  siding: '#52B3AC', sidingD: '#2C8580', board: '#E3E7EC', boardD: '#BFC6D0', shell: '#EEF1F5',
  hot: '#FF4B2B', hotD: '#D93A1E', warm: '#F7941D', green: '#2FB673',
  water: '#3FA9EC', waterD: '#1E88E5', cold: '#1565C0', waterL: '#C9EBFD',
  sun: '#FFC93C', dull: '#8A93AD', cloud: '#EDF2F8', cloudD: '#C3CEDD'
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
const GY = 1420;                                  // the ground outside and the floor inside
const WX0 = 508, INX = WX0 + 84;                  // the wall: its outside face, and the room side of the drywall
const OU = { x: 36, y: 968, w: 420, h: 432 };     // the outdoor unit
const IU = { x: 700, y: 880, w: 320, h: 540 };    // the indoor unit
const LY = 1366, HY = 1240, RX = 650;             // the liquid line, the hot gas line, and where the hot line climbs the wall
const FAN = { x: 203, y: 1186, r: 112 }, BLOW = { x: 860, y: 1276, r: 56 };
const COMP = { x: 360, y: 1088, w: 76, h: 200 }, VALVE = { x: 396, y: LY };
/* the loop, in the direction the refrigerant moves */
const A_PTS = [[372, LY], [86, LY], [86, 1306], [320, 1306], [320, 1246], [86, 1246], [86, 1186], [320, 1186], [320, 1126], [86, 1126], [86, 1066], [320, 1066], [320, 1012], [398, 1012], [398, 1092]];   // valve, outdoor coil, compressor
const B_PTS = [[436, HY], [RX, HY], [RX, 940], [744, 940]];                                                    // compressor to the indoor coil
const C_PTS = [[744, 940], [976, 940], [976, 1000], [744, 1000], [744, 1060], [976, 1060], [976, 1120], [744, 1120], [744, 1180], [976, 1180]];   // the indoor coil
const D_PTS = [[976, 1180], [976, LY], [420, LY]];                                                             // back to the valve

const PEBBLES = (() => { const r = rng(7), out = []; for (let i = 0; i < 150; i++) { const x = r() * 1080, y = GY + 40 + r() * 480; if (x > WX0 - 40 && y < GY + 170) continue; out.push({ x, y, r: 2.5 + r() * 6.5, l: r() > 0.5 }); } return out; })();

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="720" fill="#000"/><rect x="-100" y="620" width="1300" height="80" fill="url(#fade${id})"/><rect x="-100" y="700" width="1300" height="1500" fill="#fff"/></mask>
  <linearGradient id="coldg${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${LY}" x2="0" y2="1012"><stop offset="0" stop-color="${C.cold}"/><stop offset="1" stop-color="${C.water}"/></linearGradient>
  <linearGradient id="hotg${id}" gradientUnits="userSpaceOnUse" x1="0" y1="940" x2="0" y2="1180"><stop offset="0" stop-color="${C.hot}"/><stop offset="1" stop-color="${C.warm}"/></linearGradient>
  <linearGradient id="compg${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.water}"/><stop offset="1" stop-color="${C.hot}"/></linearGradient>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}

function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}
function snowCloud(x, y, s, a) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${f1(x)},${y}) scale(${s})" opacity="${a.toFixed(2)}"><g fill="${C.cloudD}"><ellipse cx="0" cy="10" rx="78" ry="34"/><ellipse cx="-60" cy="20" rx="52" ry="26"/><ellipse cx="64" cy="22" rx="58" ry="26"/></g><g fill="${C.cloud}"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g></g>`;
}
function snow(t, x0, x1, y0, y1, a, n) {
  if (a <= 0.01) return '';
  let s = '';
  for (let i = 0; i < n; i++) {
    const u = (t * 0.22 + i * 0.619) % 1, x = x0 + ((i * 97) % 100) / 100 * (x1 - x0) + 10 * Math.sin(t * 2 + i), y = lerp(y0, y1, u);
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${i % 3 ? 6 : 8}" fill="#fff" opacity="${(a * clamp(u * 6) * clamp((1 - u) * 6)).toFixed(2)}"/>`;
  }
  return s;
}

/* ---------- labels ---------- */
function label(id, x, y, text, a, sc, opt = {}) {
  if (a <= 0.01) return '';
  const size = opt.size ?? 26, w = opt.w ?? (text.length * size * 0.56 + 44), h = size * 1.7;
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${opt.fill ?? '#fff'}" ${opt.fill ? 'stroke="#fff" stroke-width="3"' : `stroke="${C.navy}" stroke-width="3"`} filter="url(#soft${id})"/><text x="0" y="${size * 0.35}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${opt.c ?? C.navy}">${esc(text)}</text></g>`;
}

/* ---------- the pipe ---------- */
function tube(pts, col, a = 1) {
  if (a <= 0.01 || pts.length < 2) return '';
  const d = ptsStr(pts);
  return `<g opacity="${a.toFixed(2)}" fill="none" stroke-linejoin="round" stroke-linecap="round"><polyline points="${d}" stroke="${C.navy}" stroke-width="27"/><polyline points="${d}" stroke="${col}" stroke-width="17"/></g>`;
}
/* light dashes that move along the pipe, to show which way the refrigerant goes */
function flow(pts, t, a, speed = 150) {
  if (a <= 0.01 || pts.length < 2) return '';
  return `<polyline points="${ptsStr(pts)}" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="12 30" stroke-dashoffset="${f1(-((t * speed) % 42))}" opacity="${(0.9 * a).toFixed(2)}"/>`;
}
/* one stretch of the loop: grey until it is lit, then coloured up to p of its length, with the flow marks on it */
function stretch(pts, col, p, t) {
  let s = tube(pts, C.dull);
  if (p > 0.005) { const q = cutPath(pts, p); s += tube(q, col) + flow(q, t, 1); }
  return s;
}

/* ---------- the ground, the room and the wall ---------- */
const GROUND = (() => {
  let s = `<rect x="-20" y="${GY}" width="1120" height="560" fill="${C.soil}"/>`;
  for (const p of PEBBLES) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`;
  // the slab, with its thick edge under the wall
  const slab = [[WX0 - 32, GY], [1100, GY], [1100, GY + 46], [660, GY + 46], [606, GY + 150], [WX0 - 32, GY + 150]];
  s += `<polygon points="${ptsStr(slab)}" fill="${C.concrete}"/><rect x="${WX0 - 32}" y="${GY}" width="700" height="6" fill="${C.concreteL}"/><polygon points="${ptsStr(slab)}" fill="none" stroke="${C.concreteD}" stroke-width="5" stroke-linejoin="round"/>`;
  // snow on the ground, and the pad under the outdoor unit
  s += `<rect x="-20" y="${GY - 10}" width="${WX0 - 12}" height="26" rx="12" fill="#fff"/><rect x="-20" y="${GY + 10}" width="${WX0 - 12}" height="8" fill="${C.waterL}"/>`;
  s += `<rect x="${OU.x - 14}" y="${OU.y + OU.h}" width="${OU.w + 28}" height="24" rx="5" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>`;
  return s;
})();
const HOUSE = (() => {
  let s = '';
  // the room and the baseboard
  s += `<rect x="${INX}" y="480" width="520" height="${GY - 480}" fill="${C.room}"/><rect x="${INX}" y="${GY - 38}" width="520" height="32" fill="#fff"/><rect x="${INX}" y="${GY - 42}" width="520" height="5" fill="${C.roomD}"/><rect x="${INX}" y="${GY - 7}" width="520" height="8" fill="${C.woodD}"/>`;
  return s;
})();
const WALL = (() => {
  let s = `<rect x="${WX0}" y="480" width="72" height="${GY - 20 - 480}" fill="${C.batt}"/>`;
  for (let y = 520; y < GY - 34; y += 34) s += `<path d="M${WX0 + 4},${y} q16,-13 32,0 t32,0" fill="none" stroke="${C.battD}" stroke-width="4" stroke-linecap="round"/>`;
  s += `<rect x="${WX0}" y="${GY - 20}" width="72" height="20" fill="${C.pine}"/><rect x="${WX0}" y="${GY - 20}" width="72" height="5" fill="${C.pineL}"/><rect x="${WX0 + 72}" y="480" width="12" height="${GY - 480}" fill="${C.board}"/><rect x="${WX0 + 81}" y="480" width="3" height="${GY - 480}" fill="${C.boardD}"/>`;
  s += `<rect x="${WX0 - 10}" y="480" width="10" height="${GY + 6 - 480}" fill="${C.osb}"/>`;
  for (let y = GY + 12 - 52 - 46 * 20; y <= GY + 12 - 52; y += 46) s += `<polygon points="${WX0 - 10},${y} ${WX0 - 10},${y + 52} ${WX0 - 32},${y + 52} ${WX0 - 23},${y}" fill="${C.siding}"/><rect x="${WX0 - 32}" y="${y + 45}" width="22" height="7" fill="${C.sidingD}"/>`;
  return s;
})();

/* ---------- the two units, opened up ---------- */
function outdoorUnit(t, spin) {
  const { x, y, w, h } = OU;
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="22" fill="${C.shell}" stroke="${C.boardD}" stroke-width="5"/><rect x="${x + 16}" y="${y + 16}" width="${w - 32}" height="${h - 28}" rx="12" fill="${C.navy2}"/>`;
  // the fan, behind the coil
  let blades = '';
  for (let i = 0; i < 3; i++) blades += `<path d="M0,0 C30,-22 78,-40 100,-12 C84,14 34,18 0,0 Z" fill="${C.steelL}" transform="rotate(${i * 120})"/>`;
  s += `<circle cx="${FAN.x}" cy="${FAN.y}" r="${FAN.r}" fill="#1A2244" stroke="${C.steelL}" stroke-width="4"/><g transform="translate(${FAN.x},${FAN.y}) rotate(${f1((spin * 300) % 360)})">${blades}<circle r="16" fill="${C.board}"/></g>`;
  return s;
}
function outdoorCover(a, t) {
  if (a <= 0.01) return '';
  const { x, y, w, h } = OU;
  let s = `<rect x="${x + 8}" y="${y + 8}" width="${w - 16}" height="${h - 14}" rx="16" fill="${C.shell}"/>`;
  s += `<circle cx="${FAN.x}" cy="${FAN.y}" r="${FAN.r + 14}" fill="#D9DEE7" stroke="${C.boardD}" stroke-width="5"/>`;
  for (let r = 22; r <= FAN.r; r += 22) s += `<circle cx="${FAN.x}" cy="${FAN.y}" r="${r}" fill="none" stroke="${C.boardD}" stroke-width="4"/>`;
  for (let i = 0; i < 4; i++) s += `<line x1="${FAN.x - FAN.r - 10}" y1="${FAN.y}" x2="${FAN.x + FAN.r + 10}" y2="${FAN.y}" stroke="${C.boardD}" stroke-width="4" transform="rotate(${i * 45} ${FAN.x} ${FAN.y})"/>`;
  s += `<circle cx="${FAN.x}" cy="${FAN.y}" r="20" fill="${C.shell}" stroke="${C.boardD}" stroke-width="4"/>`;
  for (let i = 0; i < 7; i++) s += `<rect x="${x + w - 84}" y="${y + 60 + i * 30}" width="52" height="10" rx="5" fill="${C.boardD}"/>`;
  s += `<line x1="${x + w - 108}" y1="${y + 26}" x2="${x + w - 108}" y2="${y + h - 24}" stroke="${C.boardD}" stroke-width="4"/>`;
  return `<g opacity="${a.toFixed(2)}">${s}</g>`;
}
function indoorUnit(t, spin) {
  const { x, y, w, h } = IU;
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="#fff" stroke="${C.boardD}" stroke-width="5"/><rect x="${x + 16}" y="${y + 16}" width="${w - 32}" height="${h - 32}" rx="10" fill="${C.navy2}"/>`;
  // the blower
  let vanes = '';
  for (let i = 0; i < 10; i++) vanes += `<line x1="0" y1="-26" x2="10" y2="-${BLOW.r - 8}" stroke="${C.board}" stroke-width="6" stroke-linecap="round" transform="rotate(${i * 36})"/>`;
  s += `<circle cx="${BLOW.x}" cy="${BLOW.y}" r="${BLOW.r}" fill="#1A2244" stroke="${C.steelL}" stroke-width="5"/><g transform="translate(${BLOW.x},${BLOW.y}) rotate(${f1((spin * 260) % 360)})">${vanes}<circle r="14" fill="${C.board}"/></g>`;
  return s;
}
function indoorCover(a) {
  if (a <= 0.01) return '';
  const { x, y, w, h } = IU;
  let s = `<rect x="${x + 8}" y="${y + 8}" width="${w - 16}" height="${h - 16}" rx="12" fill="#FBFCFD"/>`;
  for (let i = 0; i < 4; i++) s += `<rect x="${x + 44}" y="${y + 40 + i * 26}" width="${w - 88}" height="10" rx="5" fill="${C.boardD}"/>`;
  s += `<line x1="${x + 14}" y1="${y + 170}" x2="${x + w - 14}" y2="${y + 170}" stroke="${C.boardD}" stroke-width="4"/><line x1="${x + 14}" y1="${y + 330}" x2="${x + w - 14}" y2="${y + 330}" stroke="${C.boardD}" stroke-width="4"/>`;
  s += `<rect x="${x + w - 96}" y="${y + 200}" width="52" height="30" rx="8" fill="${C.navy2}"/><circle cx="${x + w - 82}" cy="${y + 215}" r="5" fill="${C.green}"/><rect x="${x + 44}" y="${y + 370}" width="14" height="70" rx="7" fill="${C.boardD}"/>`;
  return `<g opacity="${a.toFixed(2)}">${s}</g>`;
}
/* the compressor: sq 0..1 squeezes it in and out, lit shows cold going in and hot coming out */
function compressor(id, t, sq, lit) {
  const { x, y, w, h } = COMP, cx = x + w / 2, k = 1 - 0.1 * sq * (0.5 + 0.5 * Math.sin(t * 14));
  let s = `<g transform="translate(${cx},0) scale(${k.toFixed(3)},1) translate(${-cx},0)"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="30" fill="${C.steel}" stroke="#fff" stroke-width="4"/><rect x="${x + 12}" y="${y + 26}" width="10" height="${h - 52}" rx="5" fill="${C.steelL}"/>`;
  if (lit > 0.01) s += `<rect x="${cx - 12}" y="${y + 24}" width="24" height="${h - 48}" rx="12" fill="url(#compg${id})" opacity="${lit.toFixed(2)}"/>`;
  s += `</g>`;
  if (sq > 0.01) { const d = 4 * Math.sin(t * 14), ar = (ax, dir) => `<polygon points="${f1(ax)},${y + 70} ${f1(ax - dir * 20)},${y + 54} ${f1(ax - dir * 20)},${y + 86}" fill="${C.orange}" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>`; s += `<g opacity="${sq.toFixed(2)}">${ar(x - 6 + d, 1)}${ar(x + w + 6 - d, -1)}</g>`; }   // beside the badge, clear of the pipes
  return s;
}
function valve(a, hi, t) {
  const { x, y } = VALVE;
  let s = '';
  if (hi > 0.01) s += `<circle cx="${x}" cy="${y}" r="${f1(34 + 4 * Math.sin(t * 8))}" fill="none" stroke="${C.orange}" stroke-width="8" opacity="${(0.9 * hi).toFixed(2)}"/>`;
  s += `<polygon points="${x - 26},${y - 20} ${x},${y} ${x - 26},${y + 20}" fill="${C.sun}" stroke="${C.navy}" stroke-width="4" stroke-linejoin="round"/><polygon points="${x + 26},${y - 20} ${x},${y} ${x + 26},${y + 20}" fill="${C.sun}" stroke="${C.navy}" stroke-width="4" stroke-linejoin="round"/><circle cx="${x}" cy="${y}" r="6" fill="${C.navy}"/>`;
  return s;
}
/* heat leaving the outside air and going into the cold coil */
function heatDots(t, a) {
  if (a <= 0.01) return '';
  let s = '';
  for (let i = 0; i < 10; i++) {
    const u = (t * 0.5 + i * 0.1) % 1, row = [1306, 1246, 1186, 1126, 1066][i % 5], x0 = -24 + ((i * 37) % 30), y0 = row - 46 + ((i * 53) % 90), x1 = 120 + ((i * 71) % 170);
    const e = easeOut(u), x = lerp(x0, x1, e), y = lerp(y0, row, e) + 8 * Math.sin(u * 9 + i);
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(11 - 5 * u)}" fill="${C.orange}" stroke="#fff" stroke-width="3.5" opacity="${(a * clamp(u * 7) * clamp((1 - u) * 3)).toFixed(2)}"/>`;
  }
  return s;
}
/* warm air leaving the top of the indoor unit */
function warmAir(t, a) {
  if (a <= 0.01) return '';
  let s = '';
  [770, 860, 950].forEach((x, i) => {
    const w = 22 * Math.sin(t * 3.2 + i * 1.7), rise = 10 * Math.sin(t * 4 + i), top = 712 + rise;
    const d = `M${x},866 q${f1(w)},-26 0,-52 t0,-52 T${x},${f1(top + 24)}`;
    s += `<path d="${d}" fill="none" stroke="#fff" stroke-width="22" stroke-linecap="round"/><polygon points="${x - 26},${f1(top + 28)} ${x + 26},${f1(top + 28)} ${x},${f1(top - 10)}" fill="#fff" stroke="#fff" stroke-width="8" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${C.hot}" stroke-width="12" stroke-linecap="round"/><polygon points="${x - 22},${f1(top + 28)} ${x + 22},${f1(top + 28)} ${x},${f1(top - 4)}" fill="${C.hot}"/>`;
  });
  return `<g opacity="${a.toFixed(2)}">${s}</g>`;
}
/* the payoff: one part of power in, up to three parts of heat out. b = how many heat blocks are showing */
function tally(id, x, y, a, sc, pIn, b) {
  if (a <= 0.01) return '';
  const w = 430, h = 232, blk = (bx, by, col, k, glyph) => k <= 0.01 ? '' : `<g transform="translate(${bx + 29},${by + 29}) scale(${Math.max(0.001, easeBack(clamp(k))).toFixed(3)})"><rect x="-29" y="-29" width="58" height="58" rx="14" fill="${col}"/>${glyph}</g>`;
  const bolt = `<polygon points="4,-20 -12,4 -1,4 -5,20 12,-5 1,-5" fill="${C.navy}"/>`, flame = `<path d="M0,-19 C12,-6 15,2 15,8 A15,15 0 0 1 -15,8 C-15,0 -8,-4 -6,-12 C-2,-8 0,-12 0,-19 Z" fill="#fff"/>`;
  let s = `<rect width="${w}" height="${h}" rx="32" fill="#fff" filter="url(#shadow${id})"/>`;
  s += `<text x="28" y="66" font-family="${FONT}" font-weight="700" font-size="30" fill="${C.navy}">power in</text>` + blk(196, 28, C.sun, pIn, bolt);
  s += `<text x="28" y="140" font-family="${FONT}" font-weight="700" font-size="30" fill="${C.navy}">heat out</text>`;
  for (let i = 0; i < 3; i++) s += blk(196 + i * 70, 102, C.hot, b - i, flame);
  s += `<text x="28" y="204" font-family="${FONT}" font-weight="500" font-size="26" fill="${C.navy}">up to 3 of heat for 1 of power</text>`;
  return `<g transform="translate(${x + w / 2},${y + h / 2}) scale(${sc.toFixed(3)}) translate(${-w / 2},${-h / 2})" opacity="${a.toFixed(2)}">${s}</g>`;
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
  { n: '1', title: 'Colder than the air', reel: ['Outside, the refrigerant is colder', 'than the air. So heat flows into it.'] },
  { n: '2', title: 'Squeeze it', reel: ['The compressor squeezes that gas.', 'Squeezing makes it hot.'] },
  { n: '3', title: 'Heat the room', reel: ['Inside, the hot coil gives', 'its heat to the room air.'] },
  { n: '4', title: 'Cold again', reel: ['A valve drops the pressure. It turns', 'cold again, and goes back out.'] }
];
const HOOK = [{ t: 'How do you get heat', size: 62 }, { t: 'from freezing air?', size: 84, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> get even colder.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 28.63;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.876, s1: 4.226, s2: 8.672, s3: 12.277, s4: 15.394, fin: 19.752, cta: 25.017, len: 28.63 };
  const pre = t < T.s1;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  let a, sc, p;

  const open = easeInOut(seg(t, T.tear0, T.s1 + 0.1));                 // the covers come off
  const pA = easeOut(seg(t, T.s1 + 0.2, T.s1 + 1.1));                  // the cold coil
  const pB = seg(t, T.s2 + 1.5, T.s2 + 2.8);                           // hot gas on its way indoors
  const pC = easeInOut(seg(t, T.s3 + 0.1, T.s3 + 1.0));                // the hot coil
  const pD = easeInOut(seg(t, T.s4 + 0.05, T.s4 + 0.9));               // back to the valve
  const warm = Math.max(seg(t, 2.3, 2.7) * (1 - seg(t, T.tear0 - 0.1, T.tear0 + 0.2)), seg(t, T.s3 + 0.8, T.s3 + 1.3));   // warm air out of the indoor unit
  const roomWarm = Math.max(pre ? 0.6 : 0, seg(t, T.s3 + 0.9, T.s3 + 2.4));
  const sq = seg(t, T.s2 + 0.25, T.s2 + 0.5) * (1 - seg(t, T.s3 - 0.3, T.s3));

  // outdoors: snow
  let scene = snowCloud(250, 724, 1.25, 1) + snow(t, 10, 460, 770, GY - 14, 1, 16);
  scene += GROUND;
  scene += `<g mask="url(#topMask${id})">${HOUSE}<rect x="${INX}" y="480" width="520" height="${GY - 480}" fill="#FF8A3D" opacity="${(0.17 * roomWarm).toFixed(3)}"/>${WALL}</g>`;
  // the units, opened up, and the loop
  scene += outdoorUnit(t, t) + indoorUnit(t, t);
  scene += stretch(B_PTS, C.hot, pB, t) + stretch(D_PTS, C.warm, pD, t);
  scene += stretch(A_PTS, `url(#coldg${id})`, pA, t) + stretch(C_PTS, `url(#hotg${id})`, pC, t);
  scene += compressor(id, t, sq, seg(t, T.s2 + 0.25, T.s2 + 0.6)) + valve(1, seg(t, T.s4 + 0.3, T.s4 + 0.6) * (1 - seg(t, T.fin, T.fin + 0.3)), t);
  scene += outdoorCover(1 - open, t) + indoorCover(1 - open);
  // snow on top of the outdoor unit
  scene += `<path d="M${OU.x + 6},${OU.y + 4} q30,-34 110,-28 q70,-22 150,-4 q90,-14 148,32 z" fill="#fff"/>`;
  scene += heatDots(t, seg(t, T.s1 + 2.2, T.s1 + 2.6)) + warmAir(t, warm);

  /* ----- marks ----- */
  let ov = '';
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.25);
    [[246, 1186], [552, 1300], [860, 1150]].forEach(([x, y], i) => { const q = easeBack(seg(t, 0.45 + i * 0.16, 0.8 + i * 0.16)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(x, y, '?', 30, qa * clamp(q * 2), Math.max(0.001, q) * pulse); });
    [a, sc] = pop(1.3); ov += label(id, 246, 900, 'freezing outside', a * qa, sc, { size: 30, w: 300, fill: C.waterD, c: '#fff' });
    [a, sc] = pop(1.7); ov += label(id, 846, 790, 'warm inside', a * qa * (1 - seg(t, 2.25, 2.5)), sc, { size: 30, w: 236, fill: C.hot, c: '#fff' });
  } else {
    const o1 = 1 - seg(t, T.s2 - 0.12, T.s2 + 0.15), o2 = 1 - seg(t, T.s4 - 0.15, T.s4 + 0.1), oF = 1 - seg(t, T.fin + 1.6, T.fin + 2.0), o4 = 1 - seg(t, T.fin + 0.1, T.fin + 0.4);
    // step 1: the cold coil
    [a, sc, p] = pop(T.s1 + 0.3); if (p > 0) ov += badge(FAN.x, 1216, '1', 30, a, sc);
    [a, sc] = pop(T.s1 + 0.5); ov += label(id, 150, 900, 'freezing air', a * oF, sc, { size: 30, w: 230 });
    [a, sc] = pop(T.s1 + 1.3); ov += label(id, 246, 1478, 'refrigerant: even colder', a * o1, sc, { size: 28, w: 416, fill: C.cold, c: '#fff' });
    [a, sc] = pop(T.s1 + 2.8); ov += label(id, 246, 1548, 'heat flows in', a * o1, sc, { size: 28, w: 244, fill: C.orangeD, c: '#fff' });
    // step 2: the compressor
    [a, sc, p] = pop(T.s2 + 0.25); if (p > 0) ov += badge(COMP.x + COMP.w / 2, COMP.y + 70, '2', 30, a, sc);
    [a, sc] = pop(T.s2 + 1.7); ov += label(id, 230, 1478, 'squeezed: now hot', a * o2, sc, { size: 28, w: 316, fill: C.hot, c: '#fff' });
    // step 3: the hot coil
    [a, sc, p] = pop(T.s3 + 0.25); if (p > 0) ov += badge(860, 1060, '3', 30, a, sc);
    [a, sc] = pop(T.s3 + 1.3); ov += label(id, 860, 668, 'warm air', a, sc, { size: 30, w: 196, fill: C.hot, c: '#fff' });
    // step 4: the valve
    [a, sc, p] = pop(T.s4 + 0.3); if (p > 0) ov += badge(VALVE.x + 6, 1452, '4', 30, a, sc);
    [a, sc] = pop(T.s4 + 0.7); ov += label(id, 196, 1500, 'pressure drops', a * o4, sc, { size: 28, w: 268 });
    [a, sc] = pop(T.s4 + 2.0); ov += label(id, 196, 1568, 'cold again', a * o4, sc, { size: 28, w: 210, fill: C.cold, c: '#fff' });
    // payoff: one of power in, up to three of heat out
    [a, sc] = pop(T.fin + 2.3); ov += tally(id, 36, 646, a, sc, seg(t, T.fin + 2.5, T.fin + 2.8), (t - (T.fin + 2.9)) / 0.28);
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: 'It moves heat instead of making it.', size: 44, w: 500, c: '#E8ECF7' }, { t: 'Up to 3x more heat', size: 72, gap: 18 }, { t: 'than the power it uses.', size: 60, gap: 4, c: C.hint }], { center: true, pad: 46 });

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
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + scene + ov + cards + cta;
  stage(W, H, inner, id);
};
