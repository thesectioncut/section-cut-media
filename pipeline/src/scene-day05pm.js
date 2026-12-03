/* The Section Cut — Day 5 PM scene: How does water reach your faucet? Tower, water main, service line and meter, main shutoff, hot and cold
   (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. A cut through a street, a front yard and the edge of a house on a slab:
   water tower on a hill | street with the water main under it | yard with the meter pit | house with the shutoff, water heater and a sink.
   Grade and floor are at y = 1120. Everything that matters stays above y = 1620; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993',
  room: '#F6EFE4', roomD: '#E9DFD0', grass: '#6CBF4B', grassD: '#4E9E33', hill: '#93D276', hillD: '#7FC463',
  teal: '#3BA7A0', tealD: '#2C8580', tealL: '#63C2BB', board: '#E3E7EC', boardD: '#BFC6D0',
  metal: '#C9CFDA', metalD: '#8792A8', recess: '#39436A', slate: '#3A4462', slateL: '#5B6688', asphalt: '#4A5470',
  brass: '#EBC65C', brassD: '#B9922E', hot: '#FF4B2B', hotW: '#FF7A45', hotL: '#FFD3BD', green: '#2FB673',
  water: '#3FA9EC', waterL: '#C9EBFD', pipeE: '#66718A', pipeIn: '#E4E9F0'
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

/* ---------- geometry ---------- */
const G = 1120;                                            // grade outside, floor inside
const FADE = [600, 690];                                   // where the top of the house fades into the sky
const HOUSE = { x0: 548, in: 584 };                        // outside and inside face of the wall
const MAIN = { cx: 244, cy: 1330, r: 50 };                 // the water main, seen end-on under the street
const METER = { cx: 440, cy: 1330 };
const VALVE = { cx: 650, cy: 1046 };
const HEAT = { x: 760, y: 838, w: 120, h: 258 };           // the water heater
const BURST = { x: 650, y: 900 };
const P = {
  riser: 'M120,800 L120,1300 Q120,1330 150,1330 L196,1330',        // from the tower down to the main
  svcA: 'M292,1330 L620,1330 Q650,1330 650,1300 L650,1046',         // service line: main, meter, up to the shutoff
  svcB: 'M650,1046 L650,770 Q650,740 680,740 L790,740',             // from the shutoff up to the tee
  cold: 'M790,740 L976,740 Q1006,740 1006,770 L1006,886',           // cold, on to the faucet
  heat: 'M790,740 L790,862',                                        // cold, down into the water heater
  hot: 'M850,862 L850,818 Q850,788 880,788 L930,788 Q960,788 960,818 L960,886'   // hot, from the heater to the faucet
};
const LEN = {};
function plen(d) { if (!(d in LEN)) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); LEN[d] = p.getTotalLength(); } return LEN[d]; }

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <linearGradient id="tankHot${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${HEAT.y + 20}" x2="0" y2="${HEAT.y + HEAT.h - 34}"><stop offset="0" stop-color="${C.hotW}"/><stop offset="0.55" stop-color="#F9A45C"/><stop offset="1" stop-color="${C.water}"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="${FADE[0] + 100}" fill="#000"/><rect x="-100" y="${FADE[0]}" width="1300" height="${FADE[1] - FADE[0]}" fill="url(#fade${id})"/><rect x="-100" y="${FADE[1]}" width="1300" height="1500" fill="#fff"/></mask>
  <clipPath id="towerClip${id}"><rect x="46" y="704" width="148" height="86" rx="36"/></clipPath>
  <clipPath id="heatClip${id}"><rect x="${HEAT.x + 16}" y="${HEAT.y + 20}" width="${HEAT.w - 32}" height="${HEAT.h - 54}" rx="16"/></clipPath>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}

function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

/* ---------- the fixed setting ---------- */
const PEBBLES = (() => { const r = rng(7), out = []; for (let i = 0; i < 200; i++) out.push({ x: r() * 1080, y: G + 46 + r() * 800, r: 2.5 + r() * 6.5, l: r() > 0.5 }); return out; })();
function drawGround() {
  let s = `<ellipse cx="110" cy="${G + 10}" rx="262" ry="168" fill="${C.hill}"/><ellipse cx="40" cy="${G + 30}" rx="210" ry="130" fill="${C.hillD}" opacity="0.55"/>`;
  s += `<rect x="-20" y="${G}" width="1120" height="900" fill="${C.soil}"/>`;
  for (const p of PEBBLES) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`;
  // street, curb, yard
  s += `<rect x="-20" y="${G}" width="352" height="30" fill="${C.asphalt}"/><rect x="-20" y="${G}" width="352" height="6" fill="${C.slateL}"/><rect x="-20" y="${G + 30}" width="352" height="12" fill="#A39584"/>`;
  s += `<rect x="330" y="${G - 14}" width="24" height="56" rx="4" fill="${C.concrete}"/><rect x="330" y="${G - 14}" width="24" height="7" rx="3" fill="${C.concreteL}"/>`;
  let blades = ''; const r = rng(5);
  for (let i = 0; i < 17; i++) { const x = 362 + i * 11.2 + r() * 5, h = 12 + r() * 14; blades += `<path d="M${f1(x)},${G + 4} q${f1(-3 + r() * 6)},${f1(-h * 0.6)} ${f1(-4 + r() * 8)},${f1(-h)}" stroke="${r() > 0.5 ? C.grass : C.grassD}" stroke-width="4" fill="none" stroke-linecap="round"/>`; }
  s += `<rect x="354" y="${G}" width="${HOUSE.x0 - 354}" height="24" fill="${C.grass}"/><rect x="354" y="${G + 18}" width="${HOUSE.x0 - 354}" height="8" fill="${C.grassD}"/>${blades}`;
  return s;
}
function drawCar() {
  return `<g><circle cx="204" cy="${G - 12}" r="15" fill="${C.navy}"/><circle cx="288" cy="${G - 12}" r="15" fill="${C.navy}"/>
    <path d="M196,${G - 42} Q204,${G - 74} 232,${G - 74} L270,${G - 74} Q290,${G - 74} 300,${G - 42} Z" fill="${C.orangeD}"/><path d="M210,${G - 44} Q216,${G - 64} 234,${G - 64} L246,${G - 64} L246,${G - 44} Z M254,${G - 64} L268,${G - 64} Q282,${G - 64} 288,${G - 44} L254,${G - 44} Z" fill="#DDF0FC"/>
    <rect x="170" y="${G - 46}" width="152" height="30" rx="12" fill="${C.orange}"/><circle cx="204" cy="${G - 12}" r="6" fill="${C.metal}"/><circle cx="288" cy="${G - 12}" r="6" fill="${C.metal}"/></g>`;
}
/* the tower as you see it from the street */
function drawTower() {
  const leg = (x0, x1) => `<line x1="${x0}" y1="800" x2="${x1}" y2="976" stroke="${C.metalD}" stroke-width="9" stroke-linecap="round"/>`;
  let s = leg(58, 34) + leg(182, 206) + leg(90, 82) + leg(150, 158);
  s += `<g stroke="${C.metalD}" stroke-width="5" opacity="0.85"><line x1="50" y1="856" x2="190" y2="856"/><line x1="42" y1="918" x2="198" y2="918"/><line x1="52" y1="856" x2="196" y2="918"/><line x1="188" y1="856" x2="44" y2="918"/></g>`;
  s += `<rect x="106" y="796" width="28" height="184" fill="${C.pipeE}"/>`;
  s += `<rect x="104" y="670" width="32" height="26" rx="6" fill="${C.metalD}"/><rect x="30" y="690" width="180" height="114" rx="48" fill="#F1F5F9" stroke="${C.metalD}" stroke-width="6"/><rect x="33" y="738" width="174" height="16" fill="${C.teal}"/>`;
  return s;
}
/* the house: wall, slab with a thickened edge, the room */
function drawHouse() {
  const x0 = HOUSE.x0, xi = HOUSE.in;
  let s = `<rect x="${xi}" y="480" width="560" height="${G - 480}" fill="${C.room}"/><rect x="${xi}" y="${G - 32}" width="560" height="32" fill="#fff"/><rect x="${xi}" y="${G - 36}" width="560" height="5" fill="${C.roomD}"/>`;
  s += `<rect x="${x0}" y="480" width="${xi - x0 - 8}" height="${G - 480}" fill="${C.pine}"/><rect x="${x0}" y="480" width="6" height="${G - 480}" fill="${C.pineL}"/><rect x="${xi - 8}" y="480" width="8" height="${G - 480}" fill="${C.board}"/><rect x="${xi - 3}" y="480" width="3" height="${G - 480}" fill="${C.boardD}"/>`;
  for (let y = G + 2 - 46 * 11; y < G; y += 46) s += `<polygon points="${x0},${y} ${x0},${y + 50} ${x0 - 18},${y + 50} ${x0 - 11},${y}" fill="${C.teal}"/><rect x="${x0 - 18}" y="${y + 44}" width="18" height="6" fill="${C.tealD}"/>`;
  return s;
}
const SPECK = (() => { const r = rng(61), out = []; for (let i = 0; i < 60; i++) out.push({ x: HOUSE.x0 + 8 + r() * 520, y: G + 6 + r() * 22, r: 1.6 + r() * 2.4, l: r() > 0.5 }); return out; })();
function drawSlab() {
  const x0 = HOUSE.x0;
  let s = `<path d="M${x0},${G} L1100,${G} L1100,${G + 34} L${x0 + 70},${G + 34} L${x0 + 60},${G + 116} L${x0},${G + 116} Z" fill="${C.concrete}"/><rect x="${x0}" y="${G}" width="560" height="6" fill="${C.concreteL}"/>`;
  for (const p of SPECK) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.concreteL : C.concreteD}"/>`;
  return s;
}
/* the water heater from outside */
function drawHeater() {
  const H = HEAT;
  return `<rect x="${H.x + 14}" y="${H.y + H.h - 4}" width="16" height="28" fill="${C.metalD}"/><rect x="${H.x + H.w - 30}" y="${H.y + H.h - 4}" width="16" height="28" fill="${C.metalD}"/>
    <rect x="${H.x + 18}" y="${H.y - 12}" width="24" height="18" rx="4" fill="${C.metalD}"/><rect x="${H.x + 78}" y="${H.y - 12}" width="24" height="18" rx="4" fill="${C.metalD}"/>
    <rect x="${H.x}" y="${H.y}" width="${H.w}" height="${H.h}" rx="24" fill="#F4F7FA" stroke="${C.boardD}" stroke-width="5"/><rect x="${H.x + 8}" y="${H.y + 14}" width="7" height="${H.h - 28}" rx="3.5" fill="#fff"/>
    <rect x="${H.x + 3}" y="${H.y + H.h - 30}" width="${H.w - 6}" height="8" fill="${C.boardD}"/><rect x="${H.x + 36}" y="${H.y + 96}" width="48" height="60" rx="8" fill="${C.board}" stroke="${C.boardD}" stroke-width="3"/><circle cx="${H.x + 60}" cy="${H.y + 116}" r="9" fill="${C.orange}"/><rect x="${H.x + 46}" y="${H.y + 134}" width="28" height="8" rx="4" fill="${C.metalD}"/>`;
}
/* the water heater cut open: level 0..1 */
function heaterOpen(id, level, t) {
  const H = HEAT, x = H.x + 16, y = H.y + 20, w = H.w - 32, h = H.h - 54, yl = y + h * (1 - clamp(level));
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="#DCE5EF"/><g clip-path="url(#heatClip${id})">`;
  if (level > 0.005) s += `<rect x="${x}" y="${f1(yl)}" width="${w}" height="${f1(y + h - yl + 2)}" fill="url(#tankHot${id})"/><rect x="${x}" y="${f1(yl)}" width="${w}" height="5" fill="#fff" opacity="0.55"/>`;
  s += `<rect x="${H.x + 26}" y="${y}" width="8" height="${h - 26}" fill="${C.waterL}" stroke="${C.pipeE}" stroke-width="2"/>`;
  s += `<path d="M${x + 16},${y + h - 22} q11,-16 22,0 t22,0 t22,0" fill="none" stroke="${level > 0.3 ? C.hot : C.metalD}" stroke-width="7" stroke-linecap="round" opacity="${level > 0.3 ? (0.75 + 0.25 * Math.sin(t * 8)).toFixed(2) : 1}"/>`;
  return s + `</g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="none" stroke="${C.slateL}" stroke-width="4"/>`;
}
/* the sink: a wall faucet over a basin cut in half. run 0..1 */
function drawSink(run, t) {
  const B = 'M904,1010 Q908,1080 964,1080 L1010,1080 Q1066,1080 1070,1010';
  let s = `<rect x="924" y="1080" width="12" height="${G - 1080}" fill="${C.metalD}"/><rect x="1038" y="1080" width="12" height="${G - 1080}" fill="${C.metalD}"/><rect x="978" y="1082" width="18" height="${G - 1082}" fill="${C.metal}" stroke="${C.metalD}" stroke-width="3"/>`;
  s += `<path d="${B} Z" fill="#F4F7FA"/>`;
  if (run > 0.01) {
    s += `<rect x="977" y="944" width="13" height="${f1(118 * clamp(run * 3))}" rx="6" fill="${C.water}"/>`;
    for (let i = 0; i < 3; i++) { const u = (t * 2.2 + i / 3) % 1; if (u < clamp(run * 3)) s += `<rect x="981" y="${f1(946 + u * 104)}" width="4" height="16" rx="2" fill="${C.waterL}"/>`; }
    const lv = 1062 - 14 * clamp(run * 1.5 - 0.5);
    s += `<path d="M916,${f1(lv)} Q987,${f1(lv - 4 + 3 * Math.sin(t * 9))} 1058,${f1(lv)} L1050,1076 L924,1076 Z" fill="${C.water}" opacity="0.85"/>`;
  }
  s += `<path d="${B}" fill="none" stroke="${C.boardD}" stroke-width="16" stroke-linecap="round"/><path d="${B}" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/>`;
  // faucet: body on the wall, hot and cold handles, spout
  s += `<rect x="972" y="900" width="22" height="48" rx="9" fill="${C.metalD}"/><rect x="976" y="904" width="6" height="38" rx="3" fill="${C.metal}"/><rect x="940" y="882" width="86" height="32" rx="12" fill="${C.metal}" stroke="${C.metalD}" stroke-width="4"/><circle cx="960" cy="898" r="8" fill="${C.hot}"/><circle cx="1006" cy="898" r="8" fill="${C.water}"/>`;
  return s;
}

/* ---------- pipes and water ---------- */
function dashes(L, f, off) { let s = `0 ${f1(off)}`, x = off; const end = L * f; while (x + 12 < end) { s += ' 12 22'; x += 34; } return s + ` 0 ${f1(L + 60)}`; }
/* a pipe along path d, w wide. q: fill 0..1 (how far the water has come), flow 0..1 (moving), col, dash, t */
function pipe(d, w, q) {
  const L = plen(d), f = clamp(q.fill ?? 0), t = q.t ?? 0, iw = w - 8;
  let s = `<path d="${d}" fill="none" stroke="${C.pipeE}" stroke-width="${w}"/><path d="${d}" fill="none" stroke="${C.pipeIn}" stroke-width="${iw}"/>`;
  if (f > 0.002) s += `<path d="${d}" fill="none" stroke="${q.col ?? C.water}" stroke-width="${iw}" stroke-dasharray="${f1(L * f)} ${f1(L + 60)}"/>`;
  if ((q.flow ?? 0) > 0.01 && f > 0.03) s += `<path d="${d}" fill="none" stroke="${q.dash ?? C.waterL}" stroke-width="${f1(Math.max(4, iw * 0.36))}" stroke-linecap="round" stroke-dasharray="${dashes(L, f, (t * (q.speed ?? 150)) % 34)}" opacity="${(0.95 * q.flow).toFixed(2)}"/>`;
  return s;
}
/* the tank of the tower cut open */
function towerOpen(id, t) {
  let top = '';
  for (let x = 40; x <= 200; x += 10) top += `L${x},${f1(724 + 2.5 * Math.sin(x * 0.08 + t * 3))} `;
  return `<rect x="46" y="704" width="148" height="86" rx="36" fill="#DCEAF6"/><g clip-path="url(#towerClip${id})"><path d="M40,800 ${top}L200,800 Z" fill="${C.water}"/><path d="M40,726 ${top}" fill="none" stroke="${C.waterL}" stroke-width="5"/></g><rect x="46" y="704" width="148" height="86" rx="36" fill="none" stroke="${C.slateL}" stroke-width="4"/>`;
}
/* the main, end-on. fill 0..1, flow 0..1 */
function mainPipe(fill, flow, t) {
  const M = MAIN;
  let s = `<circle cx="${M.cx}" cy="${M.cy}" r="${M.r}" fill="${C.pipeIn}" stroke="${C.pipeE}" stroke-width="13"/>`;
  if (fill > 0.01) {
    s += `<circle cx="${M.cx}" cy="${M.cy}" r="${f1((M.r - 6) * easeOut(clamp(fill)))}" fill="${C.water}"/>`;
    const a = t * 150 * (0.35 + 0.65 * flow);
    s += `<g transform="rotate(${f1(a)} ${M.cx} ${M.cy})" opacity="${clamp(fill).toFixed(2)}" fill="none" stroke="${C.waterL}" stroke-width="6" stroke-linecap="round"><path d="M${M.cx - 26},${M.cy} a26,26 0 0 1 26,-26"/><path d="M${M.cx + 26},${M.cy} a26,26 0 0 1 -26,26"/></g>`;
  }
  return s;
}
function meterPit() { return `<rect x="396" y="${G + 2}" width="88" height="264" rx="6" fill="${C.concrete}"/><rect x="407" y="${G + 12}" width="66" height="244" rx="4" fill="${C.recess}"/>`; }
function meterLid() { return `<rect x="386" y="${G - 9}" width="108" height="15" rx="5" fill="${C.slate}"/><rect x="424" y="${G - 13}" width="32" height="8" rx="4" fill="${C.slateL}"/>`; }
function meter(angle) {
  const M = METER; let ticks = '';
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ticks += `<line x1="${f1(M.cx + 17 * Math.cos(a))}" y1="${f1(M.cy + 17 * Math.sin(a))}" x2="${f1(M.cx + 21 * Math.cos(a))}" y2="${f1(M.cy + 21 * Math.sin(a))}"/>`; }
  return `<rect x="${M.cx - 42}" y="${M.cy - 13}" width="84" height="26" rx="5" fill="${C.brassD}"/><circle cx="${M.cx}" cy="${M.cy}" r="33" fill="${C.brass}" stroke="${C.brassD}" stroke-width="4"/><circle cx="${M.cx}" cy="${M.cy}" r="24" fill="#fff"/><g stroke="${C.navy}" stroke-width="2.5">${ticks}</g>
    <g transform="rotate(${f1(angle)} ${M.cx} ${M.cy})"><line x1="${M.cx}" y1="${M.cy + 5}" x2="${M.cx}" y2="${M.cy - 19}" stroke="${C.hot}" stroke-width="4.5" stroke-linecap="round"/></g><circle cx="${M.cx}" cy="${M.cy}" r="4.5" fill="${C.navy}"/>`;
}
/* the main shutoff: a red wheel on the riser. open 0..1 */
function valve(open) {
  const V = VALVE, a = 225 * (1 - clamp(open));
  return `<rect x="${V.cx - 19}" y="${V.cy - 24}" width="38" height="48" rx="8" fill="${C.brass}" stroke="${C.brassD}" stroke-width="3"/>
    <g transform="translate(${V.cx},${V.cy}) rotate(${f1(a)})"><circle r="25" fill="none" stroke="${C.hot}" stroke-width="9"/><path d="M-25,0 L25,0 M0,-25 L0,25" stroke="${C.hot}" stroke-width="7"/><circle r="8" fill="${C.navy}"/><circle cx="0" cy="-25" r="5.5" fill="#fff"/></g>`;
}

/* ---------- labels ---------- */
function label(id, x, y, text, a, sc, opt = {}) {
  if (a <= 0.01) return '';
  const size = opt.size ?? 26, w = opt.w ?? (text.length * size * 0.56 + 44), h = size * 1.7;
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${opt.fill ?? '#fff'}" ${opt.fill ? '' : `stroke="${C.navy}" stroke-width="3"`} filter="url(#soft${id})"/><text x="0" y="${size * 0.35}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${opt.c ?? C.navy}">${esc(text)}</text></g>`;
}
/* a white tag with an arrow pointing down */
function downTag(id, x, y, text, a, sc) {
  if (a <= 0.01) return '';
  const w = text.length * 15 + 78, h = 46;
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="#fff" stroke="${C.navy}" stroke-width="3" filter="url(#soft${id})"/>
    <text x="${-w / 2 + 20}" y="9" font-family="${FONT}" font-weight="700" font-size="25" fill="${C.navy}">${text}</text>
    <g transform="translate(${w / 2 - 26},0)"><line x1="0" y1="-11" x2="0" y2="3" stroke="${C.orange}" stroke-width="6" stroke-linecap="round"/><polygon points="-9,1 9,1 0,14" fill="${C.orange}"/></g></g>`;
}
/* the name of the shutoff, pointing at it from outside the wall */
function callout(id, a, sc) {
  if (a <= 0.01) return '';
  return `<g transform="translate(446,${VALVE.cy}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><polygon points="104,-13 104,13 168,0" fill="#fff" stroke="${C.navy}" stroke-width="3" stroke-linejoin="round"/><rect x="-116" y="-25" width="232" height="50" rx="25" fill="#fff" stroke="${C.navy}" stroke-width="3" filter="url(#soft${id})"/><rect x="100" y="-10" width="18" height="20" fill="#fff"/>
    <text x="0" y="10" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="27" fill="${C.navy}">main shutoff</text></g>`;
}
function check(x, y, a, sc) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="31" fill="#fff"/><circle r="26" fill="${C.green}"/><path d="M-12,1 L-3,10 L13,-9" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}
function tap(x, y, p) {
  if (p <= 0 || p >= 1) return '';
  const press = seg(p, 0, 0.3), rip = seg(p, 0.3, 1);
  return `<g transform="translate(${x},${y})"><circle r="${f1(30 + 52 * easeOut(rip))}" fill="none" stroke="${C.orange}" stroke-width="${f1(8 * (1 - rip) + 1)}" opacity="${(1 - rip).toFixed(2)}"/><circle r="${f1(lerp(22, 14, press))}" fill="${C.orange}" stroke="#fff" stroke-width="5" opacity="${(0.92 * (1 - seg(p, 0.55, 1))).toFixed(2)}"/></g>`;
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
  { n: '1', title: 'The tower', reel: ['A water tower sits up high.', 'Gravity makes the pressure.'] },
  { n: '2', title: 'Water main', reel: ['A big pipe buried', 'along your street.'] },
  { n: '3', title: 'Service line', reel: ['A smaller pipe to your house,', 'through a meter.'] },
  { n: '4', title: 'Main shutoff', reel: ['One valve inside', 'can stop it all.'] },
  { n: '5', title: 'Hot and cold', reel: ['One pipe stays cold. One', 'feeds the water heater.'] }
];
const HOOK = [{ t: 'How does water', size: 66 }, { t: 'reach your faucet?', size: 88, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it starts in a tower.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29.34;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.936, s1: 4.336, s2: 8.495, s3: 12.171, s4: 15.523, s5: 18.632, fin: 22.999, cta: 26.468, len: 29.34 };
  const pre = t < T.s1;
  const rv = easeInOut(seg(t, T.tear0, T.tear0 + 0.45));
  const openT = T.s5 + 0.15, burstT = T.fin + 0.35, closeT = T.fin + 1.75;

  // how far the water has come
  const fRiser = seg(t, T.s1 + 0.5, T.s1 + 2.2);
  const fMain = seg(t, T.s2 + 0.15, T.s2 + 0.8);
  const fA = seg(t, T.s3 + 0.2, T.s3 + 2.3);
  const vOpen = easeInOut(seg(t, openT, openT + 0.3)) * (1 - easeInOut(seg(t, closeT, closeT + 0.3)));
  const fB = seg(t, T.s5 + 0.35, T.s5 + 1.0);
  const fCold = seg(t, T.s5 + 1.0, T.s5 + 1.9);
  const fHeat = seg(t, T.s5 + 2.3, T.s5 + 2.6);
  const level = easeInOut(seg(t, T.s5 + 2.6, T.s5 + 3.3));
  const fHot = seg(t, T.s5 + 3.3, T.s5 + 3.85);
  const tapOn = t < T.tear0 ? 1 : seg(t, T.s5 + 3.9, T.s5 + 4.2) * (1 - seg(t, closeT + 0.1, closeT + 0.35));
  const burst = seg(t, burstT, burstT + 0.12) * (1 - seg(t, closeT + 0.1, closeT + 0.35));
  // what is moving
  const within = (a, b) => (t >= a && t < b ? 1 : 0);
  const I1 = within(T.s3 + 0.2, T.s3 + 2.3), I2 = t >= T.s5 + 0.35 ? clamp(Math.max(within(T.s5 + 0.35, T.s5 + 3.9), tapOn, burst)) : 0;
  const mvRiser = Math.max(within(T.s1 + 0.5, T.s1 + 2.2), within(T.s2 + 0.15, T.s2 + 0.8), I1, I2), mvMain = Math.max(within(T.s2 + 0.15, T.s2 + 0.8), I1, I2), mvSvc = Math.max(I1, I2);
  // the meter turns while water runs through it
  const run = (a, b) => clamp(t - a, 0, b - a);
  const meterAngle = 330 * (run(T.s3 + 0.7, T.s3 + 2.3) + run(T.s5 + 0.35, closeT + 0.25));

  // always there
  let scene = drawGround() + drawTower() + drawCar();
  scene += `<g mask="url(#topMask${id})">${drawHouse()}</g>` + drawSlab() + drawHeater() + drawSink(tapOn, t);

  // what the cut shows: revealed from the left at the start
  let open = towerOpen(id, t) + meterPit();
  open += pipe(P.riser, 30, { fill: fRiser, flow: mvRiser, t, speed: 170 });
  open += pipe(P.svcA, 20, { fill: fA, flow: mvSvc, t });
  open += pipe(P.svcB, 20, { fill: fB, flow: I2, t });
  open += pipe(P.heat, 20, { fill: fHeat, flow: within(T.s5 + 2.3, T.s5 + 3.3) || tapOn, t });
  open += pipe(P.cold, 20, { fill: fCold, flow: Math.max(within(T.s5 + 1.0, T.s5 + 1.9), tapOn), t });
  open += pipe(P.hot, 20, { fill: fHot, flow: Math.max(within(T.s5 + 3.3, T.s5 + 3.9), tapOn), t, col: C.hotW, dash: C.hotL });
  open += `<circle cx="790" cy="740" r="13" fill="${C.pipeE}"/><circle cx="790" cy="740" r="6" fill="${fB >= 1 ? C.water : C.pipeIn}"/>`;
  open += heaterOpen(id, level, t) + mainPipe(fMain, mvMain, t) + meter(meterAngle) + valve(vOpen);
  // the burst
  if (burst > 0.01) {
    open += `<circle cx="${BURST.x}" cy="${BURST.y}" r="${f1(40 + 6 * Math.sin(t * 12))}" fill="${C.hot}" opacity="${(0.3 * burst).toFixed(2)}"/>`;
    for (let i = 0; i < 24; i++) {
      const u = (t * 1.9 + i / 24) % 1, vx = 70 + (i * 53 % 230), vy = -170 + (i * 37 % 190);
      const y = BURST.y + vy * u + 430 * u * u;
      if (y < G - 4) open += `<circle cx="${f1(BURST.x + 12 + vx * u)}" cy="${f1(y)}" r="${f1(11 - 5 * u)}" fill="${i % 3 ? C.water : C.waterL}" stroke="${C.water}" stroke-width="2" opacity="${(burst * (1 - 0.4 * u)).toFixed(2)}"/>`;
    }
    open += `<polygon transform="translate(${BURST.x},${BURST.y}) scale(1.5)" points="4,-20 30,-10 15,0 32,12 4,20" fill="${C.waterL}" stroke="${C.water}" stroke-width="3" stroke-linejoin="round" opacity="${burst.toFixed(2)}"/>`;
  }
  const pud = seg(t, burstT + 0.3, closeT + 0.3);
  if (pud > 0.01) open += `<ellipse cx="748" cy="${G - 2}" rx="${f1(20 + 96 * easeOut(pud))}" ry="${f1(3 + 6 * easeOut(pud))}" fill="${C.water}" opacity="0.9"/>`;

  if (rv <= 0) open = '';
  else if (rv < 1) { const wx = 1090 * rv; open = `<clipPath id="rv${id}"><rect x="-10" y="600" width="${f1(wx + 10)}" height="1320"/></clipPath><g clip-path="url(#rv${id})">${open}</g><rect x="${f1(wx - 5)}" y="640" width="10" height="${H - 640}" fill="${C.orange}"/>`; }
  scene += open + meterLid();

  // markers
  let ov = '';
  if (pre) {
    const a = 1 - seg(t, T.tear0, T.tear0 + 0.3);
    [[120, 746], [300, 1300], [983, 816]].forEach(([x, y], i) => { const p = easeBack(seg(t, 0.4 + i * 0.14, 0.75 + i * 0.14)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(x, y, '?', 30, a * clamp(p * 2), Math.max(0.001, p) * pulse); });
  } else {
    const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
    const B = [[232, 716, T.s1 + 0.3], [318, 1262, T.s2 + 0.9], [440, 1250, T.s3 + 0.9], [708, 986, T.s4 + 0.35], [790, 686, T.s5 + 0.9]];
    B.forEach(([x, y, a0], i) => { const [a, sc, p] = pop(a0); if (p > 0) ov += badge(x, y, String(i + 1), 30, a, sc); });
    // step 1: gravity makes the pressure
    let [a, sc] = pop(T.s1 + 1.0); const out1 = 1 - seg(t, T.s3 - 0.2, T.s3 + 0.1);
    ov += downTag(id, 252, 880, 'gravity', a * out1, sc);
    [a, sc] = pop(T.s1 + 2.5); ov += label(id, 264, 936, '= pressure', a * out1, sc);
    // names
    [a, sc] = pop(T.s2 + 1.2); ov += label(id, 244, 1424, 'water main', a, sc);
    [a, sc] = pop(T.s3 + 1.2); ov += label(id, 440, 1424, 'meter', a, sc);
    [a, sc] = pop(T.s4 + 0.6); ov += callout(id, a, sc);
    // the shutoff: a ring around it, and whether it is open
    const ring = Math.max(seg(t, T.s4 + 0.2, T.s4 + 0.5) * (1 - seg(t, T.s5 + 0.6, T.s5 + 0.9)), seg(t, T.fin + 0.5, T.fin + 0.8));
    if (ring > 0.01) ov += `<circle cx="${VALVE.cx}" cy="${VALVE.cy}" r="${f1(44 + 4 * Math.sin(t * 7))}" fill="none" stroke="${C.orange}" stroke-width="7" opacity="${(0.9 * ring).toFixed(2)}"/>`;
    [a, sc] = pop(T.s4 + 0.9);
    const isOpen = vOpen > 0.5;
    ov += label(id, 722, 1066, isOpen ? 'ON' : 'OFF', a, sc, { fill: isOpen ? C.green : C.hot, c: '#fff', size: 24, w: 78 });
    ov += tap(VALVE.cx, VALVE.cy, seg(t, openT - 0.18, openT + 0.42)) + tap(VALVE.cx, VALVE.cy, seg(t, closeT - 0.18, closeT + 0.42));
    // step 5: cold and hot
    [a, sc] = pop(T.s5 + 1.5); ov += label(id, 902, 702, 'cold', a, sc, { fill: C.water, c: '#fff', size: 24, w: 90 });
    [a, sc] = pop(T.s5 + 3.4); ov += label(id, 908, 830, 'hot', a, sc, { fill: C.hot, c: '#fff', size: 24, w: 80 });
    // payoff: the burst, then the leak stops
    { const bp = seg(t, burstT + 0.1, burstT + 0.4), bo = 1 - seg(t, closeT + 0.1, closeT + 0.35); ov += label(id, 748, 836, 'burst!', clamp(bp * 2) * bo, Math.max(0.001, easeBack(bp)) * (1 + 0.05 * Math.sin(t * 12)), { fill: C.hot, c: '#fff', size: 28, w: 136 }); }
    [a, sc] = pop(closeT + 0.5); ov += check(712, 906, a, sc);
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.45, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.s5, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: 'Find your main shutoff', size: 68 }, { t: 'now, before a pipe bursts.', size: 56, gap: 14, c: C.hint }], { center: true, pad: 50 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const sc = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1568) scale(${sc})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="39" fill="${C.orange}">Save + send to a homeowner</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + scene + ov + cards + cta;
  stage(W, H, inner, id);
};
