/* The Section Cut — bonus scene: Why does your breaker keep tripping? (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920, floor at y = 1450. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  wood: '#CB9257', woodD: '#A8733D', woodL: '#DDAA72',
  room: '#F6EFE4', roomD: '#E9DFD0',
  teal: '#3BA7A0', tealD: '#2C8580', tealL: '#63C2BB',
  board: '#E3E7EC', boardD: '#BFC6D0',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993', bay: '#EBD8B8', bayD: '#DCC49D',
  metal: '#C9CFDA', metalD: '#8792A8', panel: '#B9C1CE', panelD: '#7C879C', recess: '#39436A', brk: '#1A2140', handle: '#EEF1F6',
  cable: '#FBFCFE', cableE: '#8492A8', hot: '#FF4B2B', flow: '#FFD95A',
  box: '#3F8FE4', boxD: '#2A6BB8',
  copper: '#E2924A', copperD: '#B86A24', brass: '#EBC65C', brassD: '#B9922E',
  body: '#222C52', bodyIn: '#2D3966', green: '#2FB673', slate: '#3A4462', slateL: '#5B6688'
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
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hex(a), B = hex(b); t = clamp(t); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join(''); };

/* ---------- geometry ----------
   A wall seen from the room, with the drywall cut away: breaker panel on the left, one cable running
   down out of the panel, across through the studs, and down to an outlet. A heater and a vacuum are plugged in. */
const FLOOR = 1450;
const FADE = [590, 680];                                  // where the top of the wall fades into the sky
const O = { x0: 40, x1: 1040, y0: 705, y1: 1392 };        // the cut-away opening in the drywall
const STUDS = [76, 300, 524, 748, 972];                   // left edge of each stud (22 wide)
const CAB = 'M239,1090 L239,1140 Q239,1170 269,1170 L777,1170 Q807,1170 807,1200 L807,1268', CAB_LEN = 726;
const HOTB = { x: 204, y: 932, cx: 240, cy: 950 };        // the breaker that feeds this circuit
const OUT = { cx: 808, cy: 1311 };                        // the outlet (sockets at cy-18 and cy+14)
const IN = { x: 356, y: 722, w: 674, h: 372 };            // the zoomed view inside the breaker

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="roomMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2100"><rect x="-100" y="-100" width="1300" height="${FADE[0] + 100}" fill="#000"/><rect x="-100" y="${FADE[0]}" width="1300" height="${FADE[1] - FADE[0]}" fill="url(#fade${id})"/><rect x="-100" y="${FADE[1]}" width="1300" height="1400" fill="#fff"/></mask>
  <clipPath id="inClip${id}"><rect x="3" y="3" width="${IN.w - 6}" height="${IN.h - 6}" rx="33"/></clipPath>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}

function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

/* ---------- the fixed setting ---------- */
function drawWall() {
  return `<rect x="-50" y="-100" width="1180" height="${FLOOR + 100}" fill="${C.room}"/>
    <rect x="-50" y="${FLOOR - 38}" width="1180" height="38" fill="#fff"/><rect x="-50" y="${FLOOR - 40}" width="1180" height="5" fill="${C.roomD}"/>`;
}
function drawFloor() {
  const y = FLOOR; let pl = '';
  const rows = [0, 68, 155, 272, 435, 760];
  for (let i = 1; i < rows.length; i++) pl += `<line x1="-50" y1="${y + rows[i]}" x2="1130" y2="${y + rows[i]}" stroke="${C.woodD}" stroke-width="3" opacity="0.5"/>`;
  const r = rng(31);
  for (let i = 0; i < rows.length - 1; i++) for (let x = 60 + r() * 260; x < 1080; x += 320 + r() * 180) pl += `<line x1="${f1(x)}" y1="${y + rows[i]}" x2="${f1(x)}" y2="${y + rows[i + 1]}" stroke="${C.woodD}" stroke-width="3" opacity="0.5"/>`;
  return `<g><rect x="-50" y="${y}" width="1180" height="${1920 - y}" fill="${C.wood}"/>${pl}<rect x="-50" y="${y}" width="1180" height="8" fill="${C.woodL}"/></g>`;
}
function receptacle() {
  const cx = OUT.cx, cy = OUT.cy;
  const sock = y => `<rect x="${cx - 9}" y="${y - 7}" width="4" height="12" rx="1.5" fill="${C.navy}"/><rect x="${cx + 5}" y="${y - 6}" width="4" height="10" rx="1.5" fill="${C.navy}"/><circle cx="${cx}" cy="${y + 10}" r="3" fill="${C.navy}"/>`;
  return `<rect x="${cx - 22}" y="${cy - 38}" width="44" height="76" rx="9" fill="#fff" stroke="${C.boardD}" stroke-width="3"/>${sock(cy - 18)}${sock(cy + 14)}`;
}
function coverPlate() {
  return `<rect x="${OUT.cx - 31}" y="${OUT.cy - 50}" width="62" height="100" rx="9" fill="#fff" stroke="${C.boardD}" stroke-width="3"/>`;
}

/* the cable. q: grow 0..1, heat 0..1, flow 0..1, speed, t */
function drawCable(q) {
  const p = clamp(q.grow ?? 1); if (p <= 0) return '';
  const dash = p >= 1 ? '' : ` stroke-dasharray="${f1(CAB_LEN * p)} ${CAB_LEN + 60}"`;
  const h = clamp(q.heat ?? 0), t = q.t ?? 0;
  let s = '';
  if (h > 0.02) s += `<path d="${CAB}" fill="none" stroke="${C.hot}" stroke-width="${f1(46 + 8 * Math.sin(t * 9))}" stroke-linecap="round" opacity="${(0.3 * h).toFixed(2)}"/>`;
  s += `<path d="${CAB}" fill="none" stroke="${mix(C.cableE, '#A8321B', h)}" stroke-width="26"${dash}/><path d="${CAB}" fill="none" stroke="${mix(C.cable, '#FF7A45', h)}" stroke-width="18"${dash}/>`;
  if ((q.flow ?? 0) > 0.01 && p >= 1) s += `<path d="${CAB}" fill="none" stroke="${mix(C.orange, '#FFF6C2', h)}" stroke-width="6" stroke-linecap="round" stroke-dasharray="16 30" stroke-dashoffset="${f1(-t * (q.speed ?? 230))}" opacity="${(0.95 * q.flow).toFixed(2)}"/>`;
  return s;
}
function wave(x, y, a, col = C.orange, s = 1) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${s})" opacity="${a.toFixed(2)}"><path d="M0,18 c-9,-5 -9,-13 0,-18 c9,-5 9,-13 0,-18" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round"/></g>`;
}
function heatWaves(xs, y0, rise, a, t) {
  if (a <= 0.01) return '';
  let s = '';
  xs.forEach((x, i) => { const u = (t * 0.75 + i * 0.37) % 1; s += wave(x, y0 - u * rise, a * Math.sin(Math.PI * u), C.hot); });
  return s;
}

/* the cut-away: cavity, cable, studs, bottom plate, outlet box. reveal 0..1 wipes it open from the left */
function drawCavity(id, reveal, cableSvg) {
  if (reveal <= 0) return '';
  const w = (O.x1 - O.x0) * reveal, h = O.y1 - O.y0;
  let grain = ''; const r = rng(17);
  for (let i = 0; i < 26; i++) { const x = O.x0 + 20 + i * 38 + r() * 14; grain += `<line x1="${f1(x)}" y1="${O.y0}" x2="${f1(x + r() * 6 - 3)}" y2="${O.y1}" stroke="${C.bayD}" stroke-width="3" opacity="0.5"/>`; }
  let studs = '';
  for (const x of STUDS) studs += `<rect x="${x}" y="${O.y0}" width="22" height="${h - 30}" fill="${C.pine}"/><rect x="${x}" y="${O.y0}" width="5" height="${h - 30}" fill="${C.pineL}"/><rect x="${x + 18}" y="${O.y0}" width="4" height="${h - 30}" fill="${C.pineD}" opacity="0.55"/>`;
  let nails = '';
  for (const x of STUDS) nails += `<circle cx="${x + 7}" cy="${O.y1 - 15}" r="3" fill="${C.pineD}"/><circle cx="${x + 16}" cy="${O.y1 - 15}" r="3" fill="${C.pineD}"/>`;
  const plate = `<rect x="${O.x0}" y="${O.y1 - 30}" width="${O.x1 - O.x0}" height="30" fill="${C.pine}"/><rect x="${O.x0}" y="${O.y1 - 30}" width="${O.x1 - O.x0}" height="5" fill="${C.pineL}"/>${nails}`;
  const box = `<rect x="${OUT.cx - 38}" y="${OUT.cy - 45}" width="76" height="90" rx="7" fill="${C.box}" stroke="${C.boxD}" stroke-width="4"/>`;
  const edge = `<rect x="${O.x0}" y="${O.y0}" width="${O.x1 - O.x0}" height="${h}" fill="none" stroke="${C.board}" stroke-width="12"/><rect x="${O.x0 + 6}" y="${O.y0 + 6}" width="${O.x1 - O.x0 - 12}" height="${h - 12}" fill="none" stroke="${C.boardD}" stroke-width="3"/>`;
  const front = reveal < 1 ? `<rect x="${f1(O.x0 + w - 5)}" y="${O.y0}" width="10" height="${h}" fill="${C.orange}"/>` : '';
  return `<clipPath id="rv${id}"><rect x="${O.x0 - 6}" y="${O.y0 - 6}" width="${f1(w + 6)}" height="${h + 12}"/></clipPath>
    <g clip-path="url(#rv${id})"><rect x="${O.x0}" y="${O.y0}" width="${O.x1 - O.x0}" height="${h}" fill="${C.bay}"/>${grain}${cableSvg}${studs}${plate}${box}${edge}</g>${front}`;
}

/* the panel. trip 0..1 moves the handle of the breaker for this circuit; halo 0..1 */
function drawPanel(st) {
  const X0 = 100, X1 = 297, Y0 = 730, Y1 = 1090;
  let s = `<rect x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}" rx="12" fill="${C.panel}" stroke="${C.panelD}" stroke-width="5"/>
    <rect x="${X0 + 12}" y="${Y0 + 12}" width="${X1 - X0 - 24}" height="${Y1 - Y0 - 24}" rx="8" fill="${C.recess}"/>
    <rect x="158" y="752" width="82" height="34" rx="5" fill="${C.brk}"/><rect x="186" y="757" width="26" height="24" rx="4" fill="${C.handle}"/>`;
  [800, 844, 888, 932, 976, 1020].forEach(y => {
    const hotB = y === HOTB.y, tr = hotB ? clamp(st.trip) : 0;
    s += `<rect x="122" y="${y}" width="72" height="36" rx="5" fill="${C.brk}"/><rect x="166" y="${y + 6}" width="20" height="24" rx="4" fill="${C.handle}"/>`;
    s += `<rect x="204" y="${y}" width="72" height="36" rx="5" fill="${C.brk}"/><rect x="${f1(lerp(212, 232, tr))}" y="${y + 6}" width="20" height="24" rx="4" fill="${mix(C.handle, C.orange, tr)}"/>`;
  });
  if (st.halo > 0.01) s += `<rect x="197" y="925" width="86" height="50" rx="10" fill="none" stroke="${C.orange}" stroke-width="7" opacity="${clamp(st.halo).toFixed(2)}"/>`;
  return s;
}

/* appliances */
function drawHeater(on, t) {
  const X = 884, Y = 1262, W = 148, H = 176;
  let s = `<path d="M${X + 4},1404 C852,1404 856,1325 822,1325" fill="none" stroke="${C.navy}" stroke-width="7" stroke-linecap="round"/><rect x="798" y="1315" width="26" height="20" rx="5" fill="${C.navy2}"/>`;
  if (on > 0.01) s += `<rect x="${X - 16}" y="${Y - 16}" width="${W + 32}" height="${H + 32}" rx="32" fill="${C.orange}" opacity="${(0.28 * on * (0.85 + 0.15 * Math.sin(t * 8))).toFixed(2)}"/>`;
  s += `<rect x="${X + 16}" y="${Y + H - 6}" width="28" height="18" rx="5" fill="${C.navy}"/><rect x="${X + W - 44}" y="${Y + H - 6}" width="28" height="18" rx="5" fill="${C.navy}"/>`;
  s += `<rect x="${X}" y="${Y}" width="${W}" height="${H}" rx="20" fill="${C.slate}"/><rect x="${X + 14}" y="${Y + 8}" width="${W - 28}" height="6" rx="3" fill="${C.slateL}"/>`;
  for (let i = 0; i < 5; i++) s += `<rect x="${X + 18}" y="${Y + 30 + i * 24}" width="${W - 36}" height="13" rx="6.5" fill="${mix('#1E2540', '#FF8A2B', on)}"/>`;
  s += `<circle cx="${X + W - 26}" cy="${Y + H - 20}" r="8" fill="${mix(C.slateL, '#7CFFB2', on)}"/>`;
  if (on > 0.01) [X + 38, X + 74, X + 110].forEach((x, i) => { const u = (t * 0.7 + i * 0.33) % 1; s += wave(x, Y - 28 - u * 50, on * Math.sin(Math.PI * u), C.orange); });
  return s;
}
function drawVacuum(on, t, unplug) {
  const j = on > 0.01 ? Math.sin(t * 46) * 1.6 * on : 0, u = easeInOut(clamp(unplug));
  const px = lerp(808, 748, u), py = lerp(1293, 1428, u);
  let s = `<path d="M684,1392 C716,1424 ${f1(px - 52)},${f1(py + 16)} ${f1(px - 11)},${f1(py)}" fill="none" stroke="${C.navy}" stroke-width="7" stroke-linecap="round"/>`;
  if (u > 0.3) s += `<rect x="${f1(px + 11)}" y="${f1(py - 7)}" width="10" height="4" fill="${C.metalD}"/><rect x="${f1(px + 11)}" y="${f1(py + 3)}" width="10" height="4" fill="${C.metalD}"/>`;
  s += `<rect x="${f1(px - 13)}" y="${f1(py - 10)}" width="26" height="20" rx="5" fill="${C.navy2}"/>`;
  let dust = '';
  for (let i = 0; i < 5; i++) {
    const a = t * 11 + i * 1.257, rr = 9 + (i % 2) * 5;
    const x = on > 0.01 ? 657 + rr * Math.cos(a) : 645 + i * 6, y = on > 0.01 ? 1338 + rr * 1.6 * Math.sin(a) : 1374 - (i % 2) * 4;
    dust += `<circle cx="${f1(x)}" cy="${f1(y)}" r="4" fill="#8FA7A4"/>`;
  }
  s += `<g transform="translate(${f1(j)},0)"><rect x="651" y="1206" width="12" height="52" fill="${C.tealD}"/><rect x="641" y="1196" width="32" height="16" rx="8" fill="${C.navy}"/>
    <circle cx="700" cy="1438" r="13" fill="${C.navy}"/><rect x="588" y="1412" width="128" height="36" rx="14" fill="${C.tealD}"/><rect x="596" y="1416" width="70" height="6" rx="3" fill="${C.tealL}"/>
    <rect x="628" y="1250" width="58" height="170" rx="18" fill="${C.teal}"/><rect x="633" y="1256" width="6" height="150" rx="3" fill="${C.tealL}"/>
    <rect x="639" y="1296" width="38" height="90" rx="10" fill="#D8F3F0" stroke="${C.tealD}" stroke-width="3"/>${dust}
    <circle cx="657" cy="1274" r="7" fill="${mix(C.tealD, '#7CFFB2', on)}"/></g>`;
  return s;
}

function star(x, y, r, a, rot = 0) {
  if (a <= 0.01) return '';
  let p = '';
  for (let i = 0; i < 16; i++) { const ang = rot + i * Math.PI / 8, rr = i % 2 ? r * 0.46 : r; p += `${f1(x + rr * Math.cos(ang))},${f1(y + rr * Math.sin(ang))} `; }
  return `<polygon points="${p}" fill="#FFE25A" stroke="${C.orange}" stroke-width="5" stroke-linejoin="round" opacity="${a.toFixed(2)}"/>`;
}

/* the amp reading. st: 0 off, 1 fine, 2 over the limit, 3 short circuit */
function meter(id, a, sc, txt, st) {
  if (a <= 0.01) return '';
  const fill = st >= 2 ? C.hot : '#fff', col = st >= 2 ? '#fff' : (st === 0 ? C.panelD : C.navy);
  return `<g transform="translate(430,1250) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><rect x="-112" y="-42" width="224" height="84" rx="42" fill="${fill}" stroke="${C.navy}" stroke-width="5" filter="url(#soft${id})"/>
    <text x="0" y="17" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="46" fill="${col}">${txt}</text>
    <text x="0" y="78" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="27" fill="${C.navy}">limit: 15 A</text></g>`;
}
function check(x, y, a, sc) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="31" fill="#fff"/><circle r="26" fill="${C.green}"/><path d="M-12,1 L-3,10 L13,-9" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

/* ---------- inside the breaker (zoomed view) ----------
   s: a, sc, open 0..1 (contacts), bend 0..1 (metal strip), sheat 0..1, arm 0..1 (armature pulled in), mag 0..1,
      shift 0..1 (trip bar), flow 0..1, spark 0..1, t, b3, b4 (badge progress) */
function inset(id, s) {
  if (s.a <= 0.01) return '';
  const o = clamp(s.open), tipx = 560 - 30 * clamp(s.bend), sh = -14 * clamp(s.shift), t = s.t ?? 0;
  let g = '';
  // handle, then the case over its foot
  g += `<g transform="translate(120,78) rotate(${f1(lerp(-22, 22, o))})"><rect x="-21" y="-64" width="42" height="76" rx="9" fill="${mix(C.handle, C.orange, o)}" stroke="${C.navy}" stroke-width="4"/></g>`;
  g += `<rect x="30" y="70" width="620" height="275" rx="24" fill="${C.body}"/><rect x="42" y="82" width="596" height="251" rx="16" fill="${C.bodyIn}"/>`;
  // line side: terminal, fixed contact
  g += `<rect x="54" y="290" width="52" height="36" rx="5" fill="${C.brass}"/><circle cx="80" cy="308" r="9" fill="${C.brassD}"/><rect x="73" y="306" width="14" height="4" fill="${C.brass}"/>`;
  g += `<path d="M106,308 L206,308" fill="none" stroke="${C.copper}" stroke-width="14"/><rect x="176" y="293" width="32" height="9" rx="3" fill="#EDF0F5"/>`;
  // trip bar with its latch finger and two tabs
  g += `<g transform="translate(${f1(sh)},0)"><rect x="296" y="104" width="296" height="18" rx="6" fill="${C.metal}"/><rect x="296" y="116" width="14" height="132" rx="5" fill="${C.metal}"/><rect x="448" y="116" width="12" height="40" rx="4" fill="${C.metal}"/><rect x="524" y="116" width="12" height="42" rx="4" fill="${C.metal}"/></g>`;
  // flexible leads
  g += `<path d="M330,258 C352,304 362,296 378,288" fill="none" stroke="${C.copperD}" stroke-width="8" stroke-linecap="round"/>`;
  g += `<path d="M452,164 Q500,208 ${f1(tipx - 2)},158" fill="none" stroke="${C.copperD}" stroke-width="7" stroke-linecap="round"/>`;
  // electromagnet: core and coil
  const m = clamp(s.mag);
  if (m > 0.01) {
    const pa = (0.55 + 0.45 * Math.sin(t * 30)) * m;
    g += `<g fill="none" stroke="${C.orange}" stroke-linecap="round" opacity="${pa.toFixed(2)}"><path d="M366,176 Q338,225 366,274" stroke-width="7"/><path d="M350,160 Q308,225 350,290" stroke-width="5"/><path d="M392,138 Q414,116 436,138" stroke-width="7"/></g>`;
    g += `<rect x="388" y="142" width="52" height="166" rx="12" fill="${C.orange}" opacity="${(0.3 * m).toFixed(2)}"/>`;
  }
  g += `<rect x="400" y="150" width="28" height="150" rx="4" fill="${mix(C.metalD, '#FFB04A', m)}"/>`;
  for (let i = 0; i < 7; i++) { const y = 168 + i * 19; g += `<path d="M376,${y} Q414,${y + 18} 452,${y - 4}" fill="none" stroke="${C.copperD}" stroke-width="11" stroke-linecap="round"/><path d="M376,${y} Q414,${y + 18} 452,${y - 4}" fill="none" stroke="${C.copper}" stroke-width="7" stroke-linecap="round"/>`; }
  // armature
  g += `<g transform="rotate(${f1(-7 * clamp(s.arm))} 478 300)"><rect x="470" y="142" width="16" height="160" rx="5" fill="${C.metal}" stroke="${C.metalD}" stroke-width="3"/></g><circle cx="478" cy="300" r="7" fill="${C.metalD}"/>`;
  // metal strip (two layers), its foot, load terminal and the wire out to the house
  const hh = clamp(s.sheat);
  if (hh > 0.02) g += `<path d="M560,312 Q560,229 ${f1(tipx)},146" fill="none" stroke="${C.hot}" stroke-width="${f1(38 + 6 * Math.sin(t * 9))}" stroke-linecap="round" opacity="${(0.34 * hh).toFixed(2)}"/>`;
  g += `<path d="M560,312 Q560,229 ${f1(tipx)},146" fill="none" stroke="${mix('#B4BCCB', C.hot, hh)}" stroke-width="17" stroke-linecap="round"/><path d="M566,312 Q566,229 ${f1(tipx + 6)},146" fill="none" stroke="${mix('#6F7A91', '#B5371E', hh)}" stroke-width="6" stroke-linecap="round"/>`;
  g += `<path d="M574,313 L596,313" fill="none" stroke="${C.copper}" stroke-width="14"/><rect x="544" y="302" width="32" height="22" rx="4" fill="${C.brass}"/>`;
  g += `<path d="M640,308 L720,308" fill="none" stroke="${C.cableE}" stroke-width="24"/><path d="M640,308 L720,308" fill="none" stroke="${C.cable}" stroke-width="16"/>`;
  g += `<rect x="592" y="290" width="52" height="36" rx="5" fill="${C.brass}"/><circle cx="618" cy="308" r="9" fill="${C.brassD}"/><rect x="611" y="306" width="14" height="4" fill="${C.brass}"/>`;
  // moving contact arm
  g += `<g transform="translate(330,258) rotate(${f1(24 * o)})"><path d="M0,0 L-140,22" fill="none" stroke="${C.copper}" stroke-width="16" stroke-linecap="round"/><rect x="-156" y="27" width="32" height="8" rx="3" fill="#EDF0F5"/></g><circle cx="330" cy="258" r="11" fill="${C.metal}" stroke="${C.metalD}" stroke-width="3"/>`;
  // current
  if ((s.flow ?? 0) > 0.01) g += `<path d="M62,308 L190,308 L190,282 L330,258 C352,304 362,296 378,290 L414,290 L414,162 L452,164 Q500,208 ${f1(tipx - 2)},158 Q560,229 560,312 L720,312" fill="none" stroke="${C.flow}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="12 22" stroke-dashoffset="${f1(-t * (s.speed ?? 200))}" opacity="${(0.95 * s.flow).toFixed(2)}"/>`;
  g += star(192, 266, 30, clamp(s.spark), t * 3);
  // labels
  g += `<text x="184" y="50" font-family="${FONT}" font-weight="700" font-size="27" fill="${C.navy}">Inside the breaker</text>`;
  const trp = o > 0.5;
  g += `<g transform="translate(${trp ? 562 : 598},40)"><rect x="${trp ? -92 : -56}" y="-22" width="${trp ? 184 : 112}" height="44" rx="22" fill="${trp ? C.orange : C.green}"/><text x="0" y="9.5" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="26" fill="#fff">${trp ? 'TRIPPED' : 'ON'}</text></g>`;
  if (s.b3 > 0) g += badge(612, 222, '3', 25, clamp(s.b3 * 2), Math.max(0.001, easeBack(s.b3)));
  if (s.b4 > 0) g += badge(344, 192, '4', 25, clamp(s.b4 * 2), Math.max(0.001, easeBack(s.b4)));
  return `<g transform="translate(${IN.x + IN.w / 2},${IN.y + IN.h / 2}) scale(${s.sc.toFixed(3)}) translate(${-IN.w / 2},${-IN.h / 2})" opacity="${s.a.toFixed(2)}">
    <rect width="${IN.w}" height="${IN.h}" rx="36" fill="#F3F8FC" stroke="${C.navy}" stroke-width="6" filter="url(#shadow${id})"/><g clip-path="url(#inClip${id})">${g}</g></g>`;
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
function pill(id, cx0, cy, text, opt = {}) {
  const size = opt.size ?? 34; const w = opt.w ?? (text.length * size * 0.6 + 70); const h = size * 2.1;
  return `<g opacity="${opt.a ?? 1}" transform="translate(${cx0},${cy}) scale(${opt.sc ?? 1})"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${opt.fill ?? C.orange}" filter="url(#soft${id})"/><text x="0" y="${size * 0.35}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${opt.c ?? '#fff'}">${opt.raw ?? esc(text)}</text></g>`;
}
function stage(W, H, inner, id) {
  const el = document.getElementById('stage');
  el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('width', W); el.setAttribute('height', H);
  el.innerHTML = defs(id) + `<rect width="${W}" height="${H}" fill="url(#sky${id})"/>` + inner;
}

const BP = { 1: [322, 950], 2: [598, 1168] };
const STEPS = [
  { n: '1', title: 'The limit', reel: ['Every circuit has a limit.', 'This one: 15 amps.'] },
  { n: '2', title: 'Too much', reel: ['Plug in too much, and the', 'wire in your wall heats up.'] },
  { n: '3', title: 'Metal strip', reel: ['It bends with the heat,', 'and snaps the power off.'] },
  { n: '4', title: 'The magnet', reel: ['A short circuit? The magnet', 'trips it in an instant.'] }
];
const HOOK = [{ t: 'Why does your breaker', size: 66 }, { t: 'keep tripping?', size: 104, gap: 4 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it’s doing its job.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 26.5;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.786, s1: 4.236, s2: 7.643, s3: 10.792, s4: 15.75, fin: 19.019, cta: 23.579, len: 26.51 };
  const D3 = T.s4 - T.s3, D4 = T.fin - T.s4;
  const tripA = T.s3 + D3 * 0.76;          // the overload trip, on "snaps the power off"
  const resetB = T.s4 + 0.25;              // reset for the short-circuit part
  const tShort = T.s4 + D4 * 0.48;         // the short circuit
  const unplugT = T.fin + 1.5;             // "Unplug something."
  const resetC = T.fin + 2.4;              // reset with only the heater on

  // the breaker for this circuit: 0 on, 1 tripped
  const EV = [[1.3, 1], [2.4, 0], [3.25, 1], [T.s1 + 0.15, 0], [tripA, 1], [resetB, 0], [tShort + 0.08, 1], [resetC, 0]];
  let brk = 0, lastTrip = -9;
  for (const [a, v] of EV) if (t >= a) { brk = lerp(brk, v, easeOut(seg(t, a, a + 0.12))); if (v === 1) lastTrip = a; }
  const pre = t < T.s1;
  const rv = easeInOut(seg(t, T.tear0, T.tear0 + 0.45));

  // what is switched on, and what actually has power
  const hw = t < T.tear0 ? 1 : Math.max(seg(t, T.s2 + 0.3, T.s2 + 0.5) * (1 - seg(t, tripA + 0.7, tripA + 0.8)), seg(t, resetC + 0.1, resetC + 0.3));
  const vw = t < T.tear0 ? 1 : seg(t, T.s2 + 1.4, T.s2 + 1.6) * (1 - seg(t, tripA + 0.7, tripA + 0.8));
  const hOn = hw * (1 - brk), vOn = vw * (1 - brk);
  const amps = (hOn > 0.5 ? 12.5 : 0) + (vOn > 0.5 ? 10 : 0);
  const shortA = seg(t, tShort, tShort + 0.05) * (1 - seg(t, tShort + 0.9, tShort + 1.3));
  const over = amps > 15;

  // the cable
  const heat = Math.max(seg(t, T.s2 + 1.6, T.s2 + 2.8) * (1 - seg(t, tripA + 0.1, tripA + 1.2)), seg(t, tShort, tShort + 0.05) * (1 - seg(t, tShort + 0.12, tShort + 0.55)));
  const flow = clamp(Math.max(hOn, vOn));
  let cab = '';
  if (t < T.s1 + 1.0) cab += `<g opacity="0.22">${drawCable({ grow: 1 })}</g>`;
  if (!pre) cab += drawCable({ grow: seg(t, T.s1 + 0.1, T.s1 + 1.0), heat, flow, speed: over ? 430 : 230, t });
  cab += heatWaves([372, 448, 596, 700], 1140, 44, heat > 0.3 ? (heat - 0.3) / 0.7 : 0, t);

  // panel
  const zoom = seg(t, T.s3 + 0.1, T.s3 + 0.45) * (1 - seg(t, T.fin + 0.15, T.fin + 0.45));
  const halo = Math.max(seg(t, T.s1 + 0.2, T.s1 + 0.5) * (1 - seg(t, T.s2 - 0.3, T.s2)) * (0.75 + 0.25 * Math.sin((t - T.s1) * 6)), zoom);
  let scene = `<g mask="url(#roomMask${id})">` + drawWall() + coverPlate() + drawCavity(id, rv, cab) + receptacle() + '</g>';
  scene += drawPanel({ trip: brk, halo }) + drawFloor();
  // the "click" ring when it trips
  const bp = seg(t, lastTrip, lastTrip + 0.5);
  if (bp > 0 && bp < 1) scene += `<circle cx="${HOTB.cx}" cy="${HOTB.cy}" r="${f1(26 + 70 * easeOut(bp))}" fill="none" stroke="${C.orange}" stroke-width="${f1(9 * (1 - bp) + 1)}" opacity="${(1 - bp).toFixed(2)}"/>`;
  if (zoom > 0.01) scene += `<polygon points="${HOTB.x + 78},${HOTB.y - 4} ${IN.x + 14},${IN.y + 34} ${IN.x + 14},${IN.y + IN.h - 34} ${HOTB.x + 78},${HOTB.y + 40}" fill="${C.orange}" opacity="${(0.28 * zoom).toFixed(2)}"/>`;
  scene += drawVacuum(vOn, t, seg(t, unplugT, unplugT + 0.5)) + drawHeater(hOn, t);
  scene += star(OUT.cx + 2, OUT.cy + 14, 46 + 6 * Math.sin(t * 40), shortA, t * 4);

  // markers
  let ov = '';
  if (pre) {
    const a = 1 - seg(t, T.tear0, T.tear0 + 0.3);
    [[322, 950], [560, 990], [808, 1218]].forEach(([x, y], i) => { const p = easeBack(seg(t, 0.5 + i * 0.14, 0.85 + i * 0.14)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(x, y, '?', 30, a * clamp(p * 2), Math.max(0.001, p) * pulse); });
  } else {
    const at = [T.s1 + 0.9, T.s2 + 0.5];
    at.forEach((a0, i) => { const p = seg(t, a0, a0 + 0.35); if (p > 0) ov += badge(BP[i + 1][0], BP[i + 1][1], String(i + 1), 30, clamp(p * 2), Math.max(0.001, easeBack(p))); });
    // "15 A max" beside the breaker
    const lp = seg(t, T.s1 + 1.75, T.s1 + 2.1), lo = 1 - seg(t, T.s3 - 0.25, T.s3);
    if (lp > 0 && lo > 0) ov += pill(id, 470, 950, '15 A max', { size: 36, w: 220, fill: '#fff', c: C.navy, a: clamp(lp * 2) * lo, sc: Math.max(0.001, easeBack(lp)) });
    // amp reading
    const mp = seg(t, T.s2 + 0.3, T.s2 + 0.6);
    const mst = shortA > 0.3 ? 3 : (over ? 2 : (amps > 0 ? 1 : 0));
    const mtxt = mst === 3 ? 'SHORT!' : `${amps} A`;
    const msc = Math.max(0.001, easeBack(mp)) * (mst >= 2 ? 1 + 0.05 * Math.sin(t * 12) : 1);
    ov += meter(id, clamp(mp * 2), msc, mtxt, mst);
    const cp = seg(t, resetC + 0.45, resetC + 0.8);
    ov += check(574, 1250, clamp(cp * 2), Math.max(0.001, easeBack(cp)));
  }

  // inside the breaker
  const zin = seg(t, T.s3 + 0.1, T.s3 + 0.45), zout = seg(t, T.fin + 0.15, T.fin + 0.45);
  const bend = easeInOut(seg(t, T.s3 + 0.9, tripA)) * (1 - easeInOut(seg(t, tripA + 0.45, T.s4 + 0.15)));
  const arm = easeOut(seg(t, tShort, tShort + 0.07)) * (1 - seg(t, tShort + 1.1, tShort + 1.5));
  const zoomSvg = inset(id, {
    a: clamp(zin * 2) * (1 - zout), sc: Math.max(0.001, easeBack(zin)) * (1 - 0.12 * zout), t,
    open: brk, bend, sheat: seg(t, T.s3 + 0.6, tripA - 0.5) * (1 - seg(t, tripA + 0.45, T.s4 + 0.2)),
    arm, mag: seg(t, tShort, tShort + 0.06) * (1 - seg(t, tShort + 1.0, tShort + 1.5)),
    shift: Math.max(seg(bend, 0.72, 1), arm),
    flow: brk < 0.1 ? flow : 0, speed: over ? 380 : 200,
    spark: seg(t, lastTrip, lastTrip + 0.05) * (1 - seg(t, lastTrip + 0.12, lastTrip + 0.32)),
    b3: seg(t, T.s3 + 1.0, T.s3 + 1.35), b4: seg(t, T.s4 + 0.5, T.s4 + 0.85)
  });

  // cards
  const cardIn = (a, b) => { const i = seg(t, a, a + 0.35), o = seg(t, b - 0.25, b); return { a: clamp(i * 1.6) * (1 - o), dy: (1 - easeOut(i)) * -40 + o * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a, b, lines, opt = {}) => { if (t >= a && t < b) { const k = cardIn(a, b); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.45, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: 72 }, { t: s.reel[0], size: 44, w: 500, gap: 30, c: '#E8ECF7', indent: false }, { t: s.reel[1], size: 44, w: 500, gap: 10, c: '#E8ECF7', indent: false }], { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: 'Keeps tripping?', size: 60 }, { t: 'Unplug something.', size: 46, w: 500, gap: 10, c: '#E8ECF7' }, { t: 'Still tripping?', size: 60, gap: 26 }, { t: 'Call an electrician.', size: 78, gap: 8, c: C.hint }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const sc = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1556) scale(${sc})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="39" fill="${C.orange}">Save + send to a homeowner</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + scene + ov + zoomSvg + cards + cta;
  stage(W, H, inner, id);
};
