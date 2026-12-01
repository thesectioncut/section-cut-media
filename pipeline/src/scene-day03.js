/* The Section Cut — Day 3 scene: Why is this pipe bent? The P-trap (runs in the browser page).
   Shared helpers and UI pieces are the same as scene.js (Day 1); the illustration is new. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  wood: '#CB9257', woodD: '#A8733D', woodL: '#DDAA72',
  room: '#F6EFE4', roomD: '#E9DFD0', grass: '#6CBF4B', grassD: '#4E9E33',
  teal: '#3BA7A0', tealD: '#2C8580', tealL: '#63C2BB', cabIn: '#1F5753', cabKick: '#17403D',
  board: '#E3E7EC', boardD: '#BFC6D0',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993', bay: '#EBD8B8', bayD: '#DCC49D',
  stone: '#EEF1F5', stoneD: '#C3CCD8', bowlIn: '#DDE4EC',
  chrome: '#C2CAD6', chromeD: '#8996AA',
  pipe: '#FBFCFE', pipeE: '#8492A8', pipeIn: '#19213F',
  water: '#2F9BF0', waterL: '#A6D6FF',
  gas: '#CBE34F', gasD: '#6C8A1C'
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

/* ---------- geometry (local coords, 1080 wide, floor at y = 700) ----------
   A cut through a bathroom vanity and the wall behind it, seen from the side:
   room | vanity with sink | wall cavity with the drain and vent | next room.
   Pipe centerlines: tailpiece x=350, U-bend center (440,520) r=90, outlet leg x=530,
   elbow to the trap arm at y=430, drain and vent stack at x=820. */
const G = { FY: 700, H: 1500, W0: 720, W1: 920, DW: 16, CT: 300, CB: 664 };
const PO = 82, PW = 72, PI = 54;                 // pipe outline, wall and inside widths
const WEIR = 430 + PI / 2;                        // 457: the water spills over here
const CROWN = 520 + 90 - PI / 2;                  // 583: top of the dip. WEIR to CROWN is the seal depth
const LV = WEIR + 0.5, EMPTY = 520 + 90 + PI / 2 + 1, DRY = 621;
const TRAP_D = 'M350,388 L350,520 A90,90 0 0 0 530,520 L530,480 A50,50 0 0 1 580,430 L728,430';
const TRAP_LEN = 132 + Math.PI * 90 + 40 + Math.PI * 25 + 148;
const STUB_D = 'M724,430 L820,430', STUB_LEN = 96;
const STACK_D = 'M820,393 L820,840', STACK_IN = 'M820,402 L820,840', STACK_LEN = 447;
const VENT_D = 'M820,440 L820,-520', VENT_LEN = 960;
const BOWL_D = 'M217,302 C217,372 268,398 326,398 L374,398 C432,398 483,372 483,302';
const FAUCET_D = 'M540,294 L540,232 A40,40 0 0 0 500,192 L390,192 A40,40 0 0 0 350,232 L350,248';
let FADE = [10, 140];                             // where the top of the scene fades into the sky (set per format)

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="roomMask${id}" maskUnits="userSpaceOnUse" x="-200" y="-700" width="1500" height="2400"><rect x="-200" y="-700" width="1500" height="${FADE[0] + 700}" fill="#000"/><rect x="-200" y="${FADE[0]}" width="1500" height="${FADE[1] - FADE[0]}" fill="url(#fade${id})"/><rect x="-200" y="${FADE[1]}" width="1500" height="1700" fill="#fff"/></mask>
  <clipPath id="cH1${id}"><polygon points="286,440 474,440 474,374 612,374 612,668 286,668"/></clipPath>
  <clipPath id="cH3${id}"><polygon points="474,374 874,374 874,700 766,700 766,484 474,484"/></clipPath>
  <clipPath id="cH4${id}"><rect x="766" y="-700" width="108" height="${393 + 700}"/></clipPath>
  <clipPath id="cH5${id}"><rect x="286" y="100" width="326" height="568"/></clipPath>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}

function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

/* ---------- the fixed setting: room, wall, vanity, sink, faucet, floor ---------- */
function drawRoom() {
  const base = (x, w) => `<rect x="${x}" y="${G.FY - 38}" width="${w}" height="38" fill="#fff"/><rect x="${x}" y="${G.FY - 40}" width="${w}" height="5" fill="${C.roomD}"/>`;
  return `<rect x="-200" y="-700" width="1500" height="${G.FY + 700}" fill="${C.room}"/>${base(-200, 350)}${base(G.W1, 400)}`;
}
function drawWall() {
  const x0 = G.W0, x1 = G.W1, d = G.DW; let grain = '';
  const r = rng(17);
  for (let i = 0; i < 7; i++) { const x = x0 + d + 14 + i * 22 + r() * 6; grain += `<line x1="${f1(x)}" y1="-700" x2="${f1(x + r() * 4 - 2)}" y2="${G.FY - 30}" stroke="${C.bayD}" stroke-width="3" opacity="0.55"/>`; }
  let nails = '';
  for (const x of [x0 + d + 30, x1 - d - 30]) nails += `<circle cx="${x}" cy="${G.FY - 15}" r="3" fill="${C.pineD}"/>`;
  return `<g><rect x="${x0}" y="-700" width="${x1 - x0}" height="${G.FY + 700}" fill="${C.bay}"/>${grain}
    <rect x="${x0 + d}" y="${G.FY - 30}" width="${x1 - x0 - 2 * d}" height="30" fill="${C.pine}"/><rect x="${x0 + d}" y="${G.FY - 30}" width="${x1 - x0 - 2 * d}" height="5" fill="${C.pineL}"/>${nails}
    <rect x="${x0}" y="-700" width="${d}" height="${G.FY + 700}" fill="${C.board}"/><rect x="${x0 + d - 4}" y="-700" width="4" height="${G.FY + 700}" fill="${C.boardD}"/>
    <rect x="${x1 - d}" y="-700" width="${d}" height="${G.FY + 700}" fill="${C.board}"/><rect x="${x1 - d}" y="-700" width="4" height="${G.FY + 700}" fill="${C.boardD}"/></g>`;
}
function drawCabinet() {
  const L = 150, R = G.W0, T = G.CT + 26, B = G.CB;
  return `<g><rect x="${L + 26}" y="${T}" width="${R - L - 26}" height="${B - T}" fill="${C.cabIn}"/>
    <rect x="${L + 26}" y="${T}" width="${R - L - 26}" height="18" fill="#0B1026" opacity="0.2"/>
    <rect x="${L + 34}" y="${B + 16}" width="${R - L - 34}" height="${G.FY - B - 16}" fill="${C.cabKick}"/>
    <rect x="${L}" y="${B}" width="${R - L}" height="16" fill="${C.teal}"/><rect x="${L + 26}" y="${B}" width="${R - L - 26}" height="4" fill="${C.tealL}"/>
    <rect x="${L}" y="${T}" width="26" height="${B - T + 16}" fill="${C.teal}"/><rect x="${L}" y="${T}" width="6" height="${B - T + 16}" fill="${C.tealL}"/><rect x="${L + 21}" y="${T}" width="5" height="${B - T}" fill="${C.tealD}"/>
    <rect x="${L - 13}" y="412" width="13" height="58" rx="6" fill="${C.chromeD}"/><rect x="${L - 13}" y="412" width="6" height="58" rx="3" fill="${C.chrome}"/></g>`;
}
function plant() {
  return `<g transform="translate(176,${G.CT}) scale(0.6) translate(-970,-402)"><path d="M962,344 q-36,-70 -6,-120 q14,56 10,120 z" fill="${C.grassD}"/><path d="M972,344 q30,-80 64,-96 q-10,62 -56,98 z" fill="${C.grass}"/><path d="M966,344 q-52,-34 -66,-80 q46,14 70,78 z" fill="${C.grass}"/><path d="M940,344 h60 l-8,58 h-44 z" fill="${C.orange}"/><rect x="934" y="336" width="72" height="14" rx="5" fill="${C.orangeD}"/></g>`;
}
function drawBowl() {
  return `<path d="${BOWL_D} Z" fill="${C.bowlIn}"/><path d="${BOWL_D}" fill="none" stroke="${C.stoneD}" stroke-width="21"/><path d="${BOWL_D}" fill="none" stroke="#fff" stroke-width="13"/>`;
}
function drawCounter(withPlant = true) {
  const y = G.CT, h = 26;
  const pc = (a, b) => `<rect x="${a}" y="${y}" width="${b - a}" height="${h}" fill="${C.stone}"/><rect x="${a}" y="${y}" width="${b - a}" height="5" fill="#fff"/><rect x="${a}" y="${y + h - 6}" width="${b - a}" height="6" fill="${C.stoneD}"/>`;
  return pc(124, 224) + pc(476, G.W0) + `<rect x="${G.W0 - 14}" y="${y - 50}" width="14" height="50" fill="${C.stone}"/><rect x="${G.W0 - 14}" y="${y - 50}" width="14" height="5" fill="#fff"/>` + (withPlant ? plant() : '');
}
function drawFaucet(on = 0, halo = false) {
  return (halo ? `<path d="${FAUCET_D}" fill="none" stroke="${C.orange}" stroke-width="46" stroke-linecap="round" stroke-linejoin="round"/>` : '')
    + `<g transform="rotate(${f1(-32 * on)} 548 270)"><rect x="544" y="264" width="52" height="12" rx="6" fill="${C.chromeD}"/><circle cx="592" cy="270" r="9" fill="${C.chromeD}"/><circle cx="592" cy="270" r="4" fill="${C.chrome}"/></g>`
    + `<path d="${FAUCET_D}" fill="none" stroke="${C.chromeD}" stroke-width="26"/><path d="${FAUCET_D}" fill="none" stroke="${C.chrome}" stroke-width="16"/>`
    + `<rect x="518" y="288" width="44" height="12" rx="4" fill="${C.chromeD}"/><rect x="335" y="244" width="30" height="10" rx="3" fill="${C.chromeD}"/>`;
}
function drawFloor() {
  const y = G.FY; let pl = '';
  const rows = [0, 54, 124, 218, 348, 600];
  for (let i = 1; i < rows.length; i++) pl += `<line x1="-200" y1="${y + rows[i]}" x2="1300" y2="${y + rows[i]}" stroke="${C.woodD}" stroke-width="2.5" opacity="0.5"/>`;
  const r = rng(31);
  for (let i = 0; i < rows.length - 1; i++) for (let x = 90 + r() * 240; x < 1080; x += 300 + r() * 160) pl += `<line x1="${f1(x)}" y1="${y + rows[i]}" x2="${f1(x)}" y2="${y + rows[i + 1]}" stroke="${C.woodD}" stroke-width="2.5" opacity="0.5"/>`;
  return `<g><rect x="-200" y="${y}" width="1500" height="${G.H - y}" fill="${C.wood}"/>${pl}<rect x="-200" y="${y}" width="1500" height="7" fill="${C.woodL}"/></g>`;
}

/* ---------- pipes ---------- */
/* q: {trap, drain, vent} 0..1. Each pipe grows along its path. Drawn in three passes so the joints merge. */
function pipeSet(q) {
  const parts = [];
  const add = (d, din, len, p) => { if (p > 0) parts.push({ d, din, dash: p >= 1 ? '' : ` stroke-dasharray="${f1(len * p)} ${len + 40}"` }); };
  add(TRAP_D, TRAP_D, TRAP_LEN, easeInOut(clamp(q.trap ?? 1)));
  const dr = clamp(q.drain ?? 1);
  add(STUB_D, STUB_D, STUB_LEN, easeOut(seg(dr, 0, 0.3)));
  add(STACK_D, STACK_IN, STACK_LEN, easeInOut(seg(dr, 0.25, 1)));
  add(VENT_D, VENT_D, VENT_LEN, easeInOut(clamp(q.vent ?? 1)));
  const pass = (key, w, col) => parts.map(p => `<path d="${p[key]}" fill="none" stroke="${col}" stroke-width="${w}"${p.dash}/>`).join('');
  let nuts = '';
  const tr = clamp(q.trap ?? 1);
  const nut = (a, x, y, vertical) => {
    if (a <= 0) return '';
    const o = PO / 2 + 7, i = PI / 2, t = 26;
    const blk = (bx, by, bw, bh) => `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="5" fill="${C.pipe}" stroke="${C.pipeE}" stroke-width="4"/>`;
    return `<g opacity="${a.toFixed(2)}">` + (vertical ? blk(x - o, y - t / 2, o - i, t) + blk(x + i, y - t / 2, o - i, t) : blk(x - t / 2, y - o, t, o - i) + blk(x - t / 2, y + i, t, o - i)) + '</g>';
  };
  nuts += nut(seg(tr, 0.2, 0.26), 350, 486, true) + nut(seg(tr, 0.82, 0.88), 604, 430, false);
  // the ring where the trap arm goes into the wall
  const ring = tr >= 1 ? `<rect x="${G.W0 - 20}" y="${430 - PO / 2 - 9}" width="12" height="${PO / 2 + 9 - PI / 2}" rx="4" fill="${C.chromeD}"/><rect x="${G.W0 - 20}" y="${430 + PI / 2}" width="12" height="${PO / 2 + 9 - PI / 2}" rx="4" fill="${C.chromeD}"/>` : '';
  return pass('d', PO, C.pipeE) + pass('d', PW, C.pipe) + pass('din', PI, C.pipeIn) + nuts + ring;
}
/* q: level (y of the surface), over 0..1 (spilling over the weir), flow 0..1, drainOn, t */
function drawWater(id, u, q) {
  const level = q.level ?? LV; if (level >= EMPTY - 0.5) return '';
  const over = q.over ?? 0, flow = q.flow ?? 0, t = q.t ?? 0;
  const y = level - 13 * over;
  let s = `<clipPath id="cW${id}${u}"><rect x="280" y="${f1(y)}" width="${(q.drainOn ? 860 : G.W0 + 4) - 280}" height="260"/></clipPath><g clip-path="url(#cW${id}${u})">
    <path d="${TRAP_D}" fill="none" stroke="${C.water}" stroke-width="${PI}"/>`;
  if (q.drainOn && over > 0) s += `<path d="${STUB_D}" fill="none" stroke="${C.water}" stroke-width="${PI}"/>`;
  if (flow > 0) s += `<path d="${TRAP_D}" fill="none" stroke="${C.waterL}" stroke-width="7" stroke-linecap="round" stroke-dasharray="20 38" stroke-dashoffset="${f1(-t * 230)}" opacity="${(0.85 * flow).toFixed(2)}"/>`;
  s += '</g>';
  // surface lines
  if (level < EMPTY - 6 && over < 0.5) {
    const a = 1 - over * 2;
    if (level <= CROWN) s += `<g opacity="${a.toFixed(2)}"><rect x="${350 - PI / 2}" y="${f1(level)}" width="${PI}" height="4" fill="${C.waterL}"/><rect x="${530 - PI / 2}" y="${f1(level)}" width="${level < 470 ? 76 : PI}" height="4" fill="${C.waterL}"/></g>`;
  }
  // the water that has spilled over runs down the drain
  if (q.drainOn && over > 0) s += `<path d="M786,451 C812,451 818,468 818,500 L818,840" fill="none" stroke="${C.water}" stroke-width="15" stroke-linecap="round" opacity="${over.toFixed(2)}"/><path d="M818,500 L818,840" fill="none" stroke="${C.waterL}" stroke-width="5" stroke-linecap="round" stroke-dasharray="20 38" stroke-dashoffset="${f1(-t * 320)}" opacity="${(0.85 * over).toFixed(2)}"/>`;
  return s;
}
function drawDrips(list) {
  if (!list) return '';
  return list.map(p => {
    if (p <= 0 || p >= 1) return '';
    const y = lerp(262, LV - 6, p * p);
    const ring = p > 0.8 ? `<ellipse cx="350" cy="${LV + 2}" rx="${f1(8 + (p - 0.8) * 90)}" ry="3" fill="none" stroke="${C.waterL}" stroke-width="3" opacity="${((1 - p) * 5).toFixed(2)}"/>` : '';
    return `<path d="M350,${f1(y - 13)} C356,${f1(y - 4)} 358,${f1(y)} 358,${f1(y + 3)} A8,8 0 1 1 342,${f1(y + 3)} C342,${f1(y)} 344,${f1(y - 4)} 350,${f1(y - 13)} z" fill="${C.water}"/>` + ring;
  }).join('');
}
function drawStream(y0, y1, t = 0) {
  if (y1 - y0 < 2) return '';
  return `<path d="M350,${f1(y0)} L350,${f1(y1)}" fill="none" stroke="${C.water}" stroke-width="15" stroke-linecap="round"/><path d="M346,${f1(y0)} L346,${f1(y1)}" fill="none" stroke="${C.waterL}" stroke-width="4" stroke-linecap="round" stroke-dasharray="22 30" stroke-dashoffset="${f1(-t * 420)}" opacity="0.9"/>`;
}

/* ---------- gas, air, markers ---------- */
function squig(x, y, a = 1, ph = 0, s = 1) {
  if (a <= 0.01) return '';
  const w = 3 * Math.sin(ph);
  const d = `M0,17 c${f1(-10 - w)},-5 ${f1(-10 - w)},-12 0,-17 c${f1(10 + w)},-5 ${f1(10 + w)},-12 0,-17`;
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${s})" opacity="${a.toFixed(2)}"><path d="${d}" fill="none" stroke="${C.gasD}" stroke-width="11" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${C.gas}" stroke-width="6" stroke-linecap="round"/></g>`;
}
function polyline(pts) { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, L, len: L[L.length - 1] }; }
function along(pl, u) {
  const s = clamp(u) * pl.len; let i = 1; while (i < pl.L.length - 1 && pl.L[i] < s) i++;
  const k = (s - pl.L[i - 1]) / Math.max(1e-6, pl.L[i] - pl.L[i - 1]);
  return [lerp(pl.pts[i - 1][0], pl.pts[i][0], k), lerp(pl.pts[i - 1][1], pl.pts[i][1], k)];
}
const GAS_BLOCK = polyline([[820, 716], [820, 470], [800, 432], [600, 430], [562, 434]]);
const GAS_PASS = polyline((() => {
  const p = [[820, 716], [820, 470], [800, 432], [600, 430], [556, 440], [532, 480], [532, 520]];
  for (let i = 1; i <= 10; i++) { const a = Math.PI * i / 10; p.push([440 + 82 * Math.cos(a), 520 + 82 * Math.sin(a)]); }
  p.push([350, 520], [350, 392], [334, 318], [300, 250], [282, 180], [296, 112]);
  return p;
})());
/* blocked gas: rises up the drain, drifts along the trap arm and stops at the water */
function gasBlocked(a, t, still) {
  if (a <= 0) return '';
  let s = '';
  if (still) { for (const [x, y] of [[820, 668], [820, 520], [714, 430], [636, 430]]) s += squig(x, y, a); return s; }
  const n = 6;
  for (let i = 0; i < n; i++) { const u = (t * 0.21 + i / n) % 1; const [x, y] = along(GAS_BLOCK, u); s += squig(x, y, a * clamp(u * 9) * clamp((1 - u) * 7), t * 6 + i); }
  return s;
}
/* gas getting through a dry trap and out of the sink */
function gasPass(a, t, still) {
  if (a <= 0) return '';
  let s = ''; const n = 11;
  for (let i = 0; i < n; i++) { const u = still ? (i + 0.5) / n : (t * 0.16 + i / n) % 1; const [x, y] = along(GAS_PASS, u); s += squig(x, y, a * clamp(u * 12) * clamp((1 - u) * 6), t * 6 + i); }
  return s;
}
function airArrows(a, t, still) {
  if (a <= 0) return '';
  let s = '';
  const one = (y, o) => `<g transform="translate(820,${f1(y)})" opacity="${o.toFixed(2)}"><path d="M0,-20 L0,14 M-12,2 L0,16 L12,2" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  if (still) return (FADE[1] < 170 ? one(184, a) : '') + one(340, a);
  const top = FADE[1] - 20, span = 384 - top;
  for (let i = 0; i < 3; i++) { const u = (t * 0.55 + i / 3) % 1; s += one(top + u * span, a * clamp(u * 6) * clamp((1 - u) * 6)); }
  return s;
}
function blockMark(a = 1, sc = 1) {
  if (a <= 0) return '';
  return `<g transform="translate(548,444) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="23" fill="#fff"/><circle r="18" fill="${C.orange}"/><path d="M-7,-7 L7,7 M7,-7 L-7,7" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/></g>`;
}
/* seal depth marker: from the weir down to the top of the dip */
function dimSeal(id, a = 1, sc = 1) {
  if (a <= 0) return '';
  const x = 262, y0 = WEIR, y1 = CROWN;
  const guide = (y, x1) => `<line x1="${x - 16}" y1="${y}" x2="${x1}" y2="${y}" stroke="#fff" stroke-width="3.5" stroke-dasharray="9 7" opacity="0.9"/>`;
  const ln = (col, w) => `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/><line x1="${x - 18}" y1="${y0}" x2="${x + 18}" y2="${y0}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/><line x1="${x - 18}" y1="${y1}" x2="${x + 18}" y2="${y1}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  return `<g opacity="${a.toFixed(2)}">${guide(y0, 566)}${guide(y1, 440)}${ln('#fff', 14)}${ln(C.orange, 7)}<g transform="translate(${x - 10},${y1 + 50}) scale(${sc.toFixed(3)})"><rect x="-76" y="-29" width="152" height="58" rx="29" fill="#fff" filter="url(#soft${id})"/><text x="0" y="12" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="34" fill="${C.navy}">2–4 in.</text></g></g>`;
}
const haloPath = (d, w, a = 1, join = 'round') => (a <= 0 ? '' : `<path d="${d}" fill="none" stroke="${C.orange}" stroke-width="${w}" stroke-linejoin="${join}" opacity="${a.toFixed(2)}"/>`);
const HALO_TRAP = 'M350,440 L350,520 A90,90 0 0 0 530,520 L530,480 A50,50 0 0 1 580,430 L640,430';
function waterHalo(id, u, a) {
  if (a <= 0) return '';
  return `<clipPath id="cWh${id}${u}"><rect x="280" y="${WEIR - 9}" width="330" height="260"/></clipPath><g clip-path="url(#cWh${id}${u})" opacity="${a.toFixed(2)}"><path d="${TRAP_D}" fill="none" stroke="${C.orange}" stroke-width="${PI + 18}"/></g>`;
}

/* ---------- the full scene ----------
   st: trap, drain, vent 0..1 (pipes grow) · pipeA (opacity of the live pipes) · ghost (opacity of a faint full copy)
       level, over, flow, tap: [y0, y1] or null · gas, pass, block, air 0..1 · still · dim, haloT, haloW · highlight 1..5 */
function section(id, st) {
  const s = Object.assign({ trap: 1, drain: 1, vent: 1, pipeA: 1, ghost: 0, level: LV, over: 0, flow: 0, tap: null, tapOn: 0, gas: 0, pass: 0, block: 0, blockSc: 1, air: 0, drip: null, still: true, dim: 0, dimSc: 1, haloT: 0, haloW: 0, t: 0, highlight: null }, st);
  const fullPipes = u => pipeSet({ trap: 1, drain: 1, vent: 1 }) + drawWater(id, u, { level: LV });
  let live = haloPath(HALO_TRAP, PO + 26, s.haloT) + pipeSet(s) + waterHalo(id, '', s.haloW) + drawWater(id, '', { level: s.level, over: s.over, flow: s.flow, t: s.t, drainOn: s.drain >= 1 });
  if (s.tap) live += drawStream(s.tap[0], s.tap[1], s.t);
  live += gasBlocked(s.gas * (1 - s.pass), s.t, s.still) + gasPass(s.pass, s.t, s.still) + airArrows(s.air, s.t, s.still) + blockMark(s.block, s.blockSc);
  let out = `<g mask="url(#roomMask${id})">` + drawRoom() + drawWall() + drawCabinet() + drawBowl() + drawCounter()
    + (s.ghost > 0 ? `<g opacity="${s.ghost}">${fullPipes('g')}</g>` : '')
    + `<g opacity="${s.pipeA}">${live}</g>` + drawFaucet(s.tapOn) + drawDrips(s.drip) + dimSeal(id, s.dim, s.dimSc) + '</g>' + drawFloor();
  if (s.highlight) {
    const k = s.highlight;
    out += `<rect x="-200" y="-1200" width="1500" height="${G.H + 1200}" fill="#EAF4FB" opacity="0.72"/><g mask="url(#roomMask${id})">`;
    if (k === 1) out += `<g clip-path="url(#cH1${id})">${haloPath(TRAP_D, PO + 26)}${pipeSet({ trap: 1, drain: 0, vent: 0 })}${drawWater(id, 'h', { level: LV })}</g>`;
    if (k === 2) out += `<g clip-path="url(#cH1${id})">${pipeSet({ trap: 1, drain: 0, vent: 0 })}${waterHalo(id, 'h', 1)}${drawWater(id, 'h', { level: LV })}</g>` + dimSeal(id);
    if (k === 3) out += `<g clip-path="url(#cH3${id})">${haloPath('M530,520 L530,480 A50,50 0 0 1 580,430 L820,430 L820,760', PO + 26, 1, 'miter')}${pipeSet({ trap: 1, drain: 1, vent: 0 })}${drawWater(id, 'h', { level: LV })}</g>` + gasBlocked(1, 0, true) + blockMark();
    if (k === 4) out += `<g clip-path="url(#cH4${id})">${haloPath(VENT_D, PO + 26)}${pipeSet({ trap: 0, drain: 0, vent: 1 })}</g>` + airArrows(1, 0, true);
    if (k === 5) out += drawBowl() + drawCounter(false) + `<g clip-path="url(#cH5${id})">${pipeSet({ trap: 1, drain: 0, vent: 0 })}${drawWater(id, 'h', { level: LV, over: 1, flow: 1, t: 0.05 })}</g>` + drawStream(254, LV - 13, 0.1) + drawFaucet(1, true);
    out += '</g>';
  }
  return out;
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
function footer(id, y, right, W = 1080) {
  const logo = window.LOGO ? `<clipPath id="lg${id}"><rect x="72" y="${y + 9}" width="60" height="60" rx="14"/></clipPath><image href="${window.LOGO}" x="72" y="${y + 9}" width="60" height="60" clip-path="url(#lg${id})" preserveAspectRatio="xMidYMid slice"/>` : '';
  return `<g><rect x="56" y="${y}" width="${W - 112}" height="78" rx="39" fill="${C.navy}" stroke="#fff" stroke-opacity="0.18" stroke-width="2" filter="url(#soft${id})"/>${logo}
    <text x="150" y="${y + 50}" font-family="${FONT}" font-weight="500" font-size="31" fill="#fff">@the_section_cut</text>
    <text x="${W - 92}" y="${y + 50}" text-anchor="end" font-family="${FONT}" font-weight="700" font-size="30" fill="${C.orange}">${right}</text></g>`;
}
function pill(id, cx0, cy, text, opt = {}) {
  const size = opt.size ?? 34; const w = opt.w ?? (text.length * size * 0.6 + 70); const h = size * 2.1;
  return `<g opacity="${opt.a ?? 1}" transform="translate(${cx0},${cy}) scale(${opt.sc ?? 1})"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${opt.fill ?? C.orange}" filter="url(#soft${id})"/><text x="0" y="${size * 0.35}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${opt.c ?? '#fff'}">${opt.raw ?? esc(text)}</text></g>`;
}
function stage(W, H, inner, id) {
  const el = document.getElementById('stage');
  el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('width', W); el.setAttribute('height', H);
  el.innerHTML = defs(id) + `<rect width="${W}" height="${H}" fill="url(#sky${id})"/>` + inner;
}

/* badge positions (local coords): 1 the bend, 2 the water, 3 the drain, 4 the vent, 5 the faucet */
const BP = { 1: [440, 612], 2: [440, 506], 3: [820, 598], 4: [820, 262], 5: [445, 192] };
const STEPS = [
  { key: 1, n: '1', title: 'The P-trap', short: 'P-trap', body: ['The U-shaped bend under the sink.', 'Plumbing code calls for a trap', 'on every fixture drain.'], reel: ['A U-shaped bend', 'that holds water.'] },
  { key: 2, n: '2', title: 'Water seal', short: 'Water seal', body: ['Water stays in the bend after', 'every use. Code calls for a seal', '2 to 4 inches deep.'], reel: ['It stays in the bend,', '2 to 4 inches deep.'] },
  { key: 3, n: '3', title: 'Sewer gas', short: 'Gas blocked', reelTitle: 'Sewer gas', body: ['Gas from the sewer rises up the', 'drain, but it cannot get past', 'the water. The smell stays out.'], reel: ['Rises up the drain, but', 'can’t get past the water.'] },
  { key: 4, n: '4', title: 'The vent', short: 'Vent', body: ['A vent pipe lets air into the', 'drain, so rushing water cannot', 'suck the trap dry.'], reel: ['Lets air in, so the drain', 'can’t suck the trap dry.'] },
  { key: 5, n: '5', title: 'Keep it full', short: 'Keep it full', body: ['A drain nobody uses can dry out', 'and let the smell in. Run the', 'water now and then to refill it.'], reel: null }
];
const HOOK = [{ t: 'Why is this', size: 92 }, { t: 'pipe bent?', size: 92, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it’s not a mistake.`, size: 40, w: 500, gap: 26 }];

/* ---------- carousel slides 1080x1350 ---------- */
window.SLIDES = 7;
window.drawSlide = function (n) {
  const W = 1080, H = 1350, id = 's' + n, OY = 420, LAST = window.SLIDES;
  FADE = [10, 140];
  let inner = n === LAST ? '' : clouds(W, 470);
  let top = '';
  let st = {};
  let overlay = '';
  if (n === 1) {
    top = card(id, 60, 64, 960, HOOK, { center: true, pad: 50 }).svg;
    overlay = [1, 3, 4, 5].map(k => badge(BP[k][0], BP[k][1], '?', 30)).join('');
  } else if (n < LAST) {
    const s = STEPS[n - 2];
    const c = card(id, 60, 64, 960, [{ t: s.title, size: 70 }, ...s.body.map((b, i) => ({ t: b, size: 39, w: 500, gap: i ? 10 : 30, c: '#E8ECF7', indent: false }))], { badge: s.n, pad: 48 });
    top = c.svg; st = { highlight: s.key };
    const [bx, by] = BP[s.key]; overlay = badge(bx, by, s.n, 38);
  } else {
    FADE = [150, 230];
    const row = (i, x, y) => badge(x, y, STEPS[i].n, 26) + `<text x="${x + 44}" y="${y + 13}" font-family="${FONT}" font-weight="500" font-size="36" fill="#fff">${STEPS[i].short}</text>`;
    const c = card(id, 60, 64, 960, [{ t: 'One bend of water.', size: 78 }, { t: 'No sewer smell.', size: 78, gap: 4, c: C.hint }, { t: ' ', size: 270, gap: 0 }], { pad: 48 });
    top = c.svg + `<g>${row(0, 142, 330)}${row(1, 560, 330)}${row(2, 142, 404)}${row(3, 560, 404)}${row(4, 142, 478)}</g>`
      + `<text x="108" y="548" font-family="${FONT}" font-weight="500" font-size="25" fill="#AEB7D4">Typical sink drain. Varies with soil, climate and local code.</text>`;
    st = { gas: 1, block: 1, air: 1 };
    overlay = STEPS.map(s => { const [x, y] = s.key === 5 ? [424, 346] : BP[s.key]; return badge(x, y, s.n, 32); }).join('');
  }
  inner += `<g transform="translate(0,${OY})">${section(id, st)}${overlay}</g>` + top;
  inner += footer(id, 1236, n === LAST ? 'Save + follow' : (n === 1 ? 'Swipe  →' : `${n} / ${LAST}  →`));
  stage(W, H, inner, id);
};

/* ---------- story 1080x1920 ---------- */
window.drawStory = function () {
  const W = 1080, H = 1920, id = 'st', OY = 760;
  FADE = [110, 170];
  let inner = clouds(W, 190);
  const c = card(id, 60, 250, 960, [
    { t: 'QUICK QUIZ', size: 34, c: C.orange, ls: 4 },
    { t: 'Why is the pipe', size: 78, gap: 22 }, { t: 'under your sink bent?', size: 78, gap: 6 }
  ], { center: true, pad: 50 });
  const oy = 250 + c.h + 62;
  const op = (i, l, txt) => pill(id, 540, oy + i * 92, '', { size: 36, w: 640, fill: '#fff', c: C.navy, raw: `<tspan fill="${C.orangeD}">${l}</tspan>   ${txt}` });
  const opts = op(0, 'A', 'To catch lost rings') + op(1, 'B', 'To slow the water') + op(2, 'C', 'To block sewer gas');
  const q = (x, y, size, col) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${col}">?</text>`;
  const T = G.CT + 26, B = G.FY;
  const veil = `<rect x="150" y="${T}" width="${G.W0 - 150}" height="${B - T}" fill="${C.navy}"/>
    ${q(250, 470, 96, C.navy2)}${q(640, 440, 110, C.navy2)}${q(270, 660, 90, C.navy2)}${q(620, 650, 120, C.navy2)}
    <rect x="150" y="${T}" width="${G.W0 - 150}" height="${B - T}" fill="none" stroke="${C.orange}" stroke-width="7" stroke-dasharray="26 16"/>
    ${q(440, 612, 250, C.orange)}`;
  inner += `<g transform="translate(0,${OY})">${section(id, { trap: 0, drain: 0, vent: 0, level: EMPTY })}${veil}</g>` + c.svg + opts;
  inner += pill(id, 540, 1532, 'Answer in today’s post', { size: 40, w: 640 });
  inner += footer(id, 1592, 'New post');
  stage(W, H, inner, id);
};

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 28;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r', SC = 1.25, FLOOR = 1450;
  FADE = [28, 100];
  const T = window.REEL_T || { tear0: 4.2, s1: 4.65, s2: 8.3, s3: 12.9, s4: 16.9, fin: 21.0, cta: 25.2, len: 28.5 };
  const tear = seg(t, T.tear0, T.tear0 + 0.45);
  const pre = t < T.s1;
  const GHOST = 0.16;
  let st, ov = '';
  if (pre) {
    st = { pipeA: lerp(1, GHOST, easeInOut(tear)), haloT: seg(t, 1.5, 1.8) * (1 - seg(t, 3.1, 3.5)) * (0.8 + 0.2 * Math.sin(t * 7)), drip: [1.25, 2.75].map(d => seg(t, d, d + 0.5)) };
    const a = 1 - seg(t, T.tear0, T.tear0 + 0.3);
    [1, 3, 4].forEach((k, i) => { const p = easeBack(seg(t, 0.5 + i * 0.14, 0.85 + i * 0.14)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(BP[k][0], BP[k][1], '?', 30, a * clamp(p * 2), Math.max(0.001, p) * pulse); });
  } else {
    // three runs of the tap: fill the new trap, drain with the vent in place, refill the dried-out trap
    const a1 = T.s1 + 1.05, b1 = T.s2 - 0.5;
    const a2 = T.s4 + 1.5, b2 = T.fin - 0.3;
    const d0 = T.fin + 0.3, d1 = T.fin + 1.1;
    const a3 = T.cta - 1.45, b3 = T.cta + 1.1;
    let level = EMPTY, over = 0, flow = 0, tap = null, tapOn = 0;
    const run = (a, b, from, fillT) => {
      if (t < a) return;
      const full = a + 0.2 + fillT;
      level = lerp(from, LV, easeInOut(seg(t, a + 0.2, full)));
      over = Math.max(over, seg(t, full, full + 0.2) * (1 - seg(t, b + 0.2, b + 0.6)));
      flow = Math.max(flow, seg(t, a + 0.2, a + 0.4) * (1 - seg(t, b + 0.2, b + 0.6)));
      tapOn = Math.max(tapOn, seg(t, a - 0.1, a + 0.1) * (1 - seg(t, b - 0.1, b + 0.1)));
      const y0 = lerp(254, level, seg(t, b, b + 0.24)), y1 = lerp(254, level, seg(t, a, a + 0.24));
      if (y1 - y0 > 2) tap = [y0, y1];
    };
    run(a1, b1, EMPTY, 1.0);
    run(a2, b2, LV, 0.05);
    if (t >= d0) level = lerp(LV, DRY, easeInOut(seg(t, d0, d1)));
    run(a3, b3, DRY, 0.7);
    const dry = seg(t, d1 - 0.25, d1 + 0.15) * (1 - seg(t, a3 + 0.55, a3 + 0.95));
    const bk = t < d0 + 0.3 ? seg(t, T.s3 + 2.0, T.s3 + 2.3) * (1 - seg(t, d0, d0 + 0.3)) : seg(t, a3 + 0.95, a3 + 1.25);
    const bkT = t < d0 + 0.3 ? T.s3 + 2.0 : a3 + 0.95;
    st = {
      ghost: GHOST, t, still: false,
      trap: seg(t, T.s1 + 0.05, T.s1 + 0.9),
      drain: seg(t, T.s3 + 0.1, T.s3 + 1.0),
      vent: seg(t, T.s4 + 0.1, T.s4 + 1.0),
      level, over, flow, tap, tapOn,
      haloT: seg(t, T.s1 + 0.85, T.s1 + 1.05) * (1 - seg(t, T.s1 + 1.5, T.s1 + 1.9)),
      haloW: seg(t, T.s2 + 0.1, T.s2 + 0.4) * (1 - seg(t, T.s3 - 0.35, T.s3 - 0.05)) * (0.75 + 0.25 * Math.sin((t - T.s2) * 6)),
      dim: seg(t, T.s2 + 2.3, T.s2 + 2.6) * (1 - seg(t, T.s3 - 0.3, T.s3 - 0.05)), dimSc: Math.max(0.001, easeBack(seg(t, T.s2 + 2.3, T.s2 + 2.65))),
      gas: seg(t, T.s3 + 0.9, T.s3 + 1.3), pass: dry,
      block: bk, blockSc: Math.max(0.001, easeBack(seg(t, bkT, bkT + 0.35))),
      air: seg(t, T.s4 + 0.9, T.s4 + 1.2) * (1 - seg(t, T.fin, T.fin + 0.4))
    };
    const at = [T.s1 + 0.9, T.s2 + 0.5, T.s3 + 1.0, T.s4 + 1.0];
    STEPS.slice(0, 4).forEach((s, i) => { const p = seg(t, at[i], at[i] + 0.35); if (p > 0) ov += badge(BP[s.key][0], BP[s.key][1], s.n, 30, clamp(p * 2), Math.max(0.001, easeBack(p))); });
  }
  // cards
  const cardIn = (a, b) => { const i = seg(t, a, a + 0.35), o = seg(t, b - 0.25, b); return { a: clamp(i * 1.6) * (1 - o), dy: (1 - easeOut(i)) * -40 + o * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a, b, lines, opt = {}) => { if (t >= a && t < b) { const k = cardIn(a, b); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.45, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.slice(0, 4).forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.reelTitle ?? s.short, size: 72 }, { t: s.reel[0], size: 44, w: 500, gap: 30, c: '#E8ECF7', indent: false }, { t: s.reel[1], size: 44, w: 500, gap: 10, c: '#E8ECF7', indent: false }], { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: 'Drain smells?', size: 64 }, { t: 'The trap may be dry.', size: 44, w: 500, gap: 14, c: '#E8ECF7' }, { t: 'Run the water.', size: 96, gap: 12, c: C.hint }], { center: true, pad: 50 });
  // CTA
  let cta = '';
  const cp = seg(t, T.cta, T.cta + 0.4);
  if (cp > 0) {
    const sc = Math.max(0.001, easeBack(cp));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1556) scale(${sc})" opacity="${clamp(cp * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="39" fill="${C.orange}">Save + send to a homeowner</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + `<g transform="translate(540,${FLOOR}) scale(${SC}) translate(-540,${-G.FY})">${section(id, st)}${ov}</g>` + cards + cta;
  stage(W, H, inner, id);
};
