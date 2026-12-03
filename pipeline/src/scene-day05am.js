/* The Section Cut — Day 5 AM scene: Why does this outlet have buttons? What a GFCI outlet does (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920, floor at y = 1450. A bathroom wall seen from the room: a GFCI outlet with a
   night-light and a hair dryer plugged in, and a vanity with a bowl sink cut in half. The drywall around the outlet is cut away.
   Everything that matters stays above y = 1620; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  wood: '#CB9257', woodD: '#A8733D', woodL: '#DDAA72',
  room: '#F6EFE4', roomD: '#E9DFD0',
  teal: '#3BA7A0', tealD: '#2C8580', tealL: '#63C2BB',
  board: '#E3E7EC', boardD: '#BFC6D0',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993', bay: '#EBD8B8', bayD: '#DCC49D',
  metal: '#C9CFDA', metalD: '#8792A8', recess: '#39436A', brk: '#1A2140',
  cable: '#FBFCFE', cableE: '#8492A8', hot: '#FF4B2B', flow: '#FFD95A',
  box: '#3F8FE4', boxD: '#2A6BB8',
  copper: '#E2924A', copperD: '#B86A24', brass: '#EBC65C', brassD: '#B9922E',
  green: '#2FB673', slate: '#3A4462', slateL: '#5B6688',
  water: '#58B7EE', waterL: '#BFE6FB', counter: '#EEF1F5', counterD: '#C3CAD4'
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

/* ---------- geometry ---------- */
const FLOOR = 1450, COUNTER = 1196;
const FADE = [590, 680];                                  // where the top of the wall fades into the sky
const O = { x0: 40, x1: 392, y0: 705, y1: 1392 };         // the cut-away opening in the drywall, around the outlet
const STUDS = [66, 266];                                  // left edge of each stud (22 wide)
const DEV = { cx: 190, cy: 1040 };                        // the GFCI: body 108 x 216, TEST at cy - 13, RESET at cy + 15
const WIRE = { hot: 158, neu: 222, y0: 705, split: 748, y1: 926 };
const IN = { x: 372, y: 632, w: 668, h: 392 };            // the zoomed views
const WIN = { x: 742, y: 1242, w: 180, h: 166 };          // the cabinet front cut away over the drain
const DRAIN = 'M830,1226 L830,1312 Q830,1362 866,1362 Q902,1362 902,1326 Q902,1296 932,1296 L960,1296';
const BOWL = 'M700,1108 Q704,1196 800,1196 L862,1196 Q958,1196 962,1108';
const DRY0 = { x: 560, y: 1100, r: 0 }, DRY1 = { x: 826, y: 1112, r: 65 };   // the dryer on the counter, and in the sink

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="roomMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2100"><rect x="-100" y="-100" width="1300" height="${FADE[0] + 100}" fill="#000"/><rect x="-100" y="${FADE[0]}" width="1300" height="${FADE[1] - FADE[0]}" fill="url(#fade${id})"/><rect x="-100" y="${FADE[1]}" width="1300" height="1400" fill="#fff"/></mask>
  <clipPath id="inClip${id}"><rect x="3" y="3" width="${IN.w - 6}" height="${IN.h - 6}" rx="33"/></clipPath>
  <clipPath id="win${id}"><rect x="${WIN.x}" y="${WIN.y}" width="${WIN.w}" height="${WIN.h}" rx="14"/></clipPath>
  <clipPath id="ringFront${id}"><rect x="336" y="60" width="90" height="290"/></clipPath>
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
  let tl = '';
  for (let x = 412; x <= 1100; x += 52) tl += `<line x1="${x}" y1="1040" x2="${x}" y2="${COUNTER}"/>`;
  for (let y = 1040; y < COUNTER; y += 52) tl += `<line x1="412" y1="${y}" x2="1100" y2="${y}"/>`;
  return `<rect x="-50" y="-100" width="1180" height="${FLOOR + 100}" fill="${C.room}"/>
    <rect x="412" y="1040" width="700" height="${COUNTER - 1040}" fill="#fff"/><g stroke="${C.roomD}" stroke-width="4">${tl}</g>
    <circle cx="760" cy="850" r="138" fill="${C.woodD}"/><circle cx="760" cy="850" r="124" fill="#DDF0FC"/><path d="M700,800 L772,744 M694,862 L812,770" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity="0.85"/>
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
function coverPlate() {
  return `<rect x="${DEV.cx - 80}" y="${DEV.cy - 130}" width="160" height="260" rx="14" fill="#fff" stroke="${C.boardD}" stroke-width="4"/>`;
}

/* the wires in the wall: one cable down from above, split into hot and neutral (and a bare ground) at the box.
   q: out 0..1 and back 0..1 (the moving dashes), t */
function drawWires(q) {
  const t = q.t ?? 0, W = WIRE;
  const fan = (x0, x1) => `M${x0},${W.split - 8} C${x0},${W.split + 26} ${x1},${W.split + 8} ${x1},${W.split + 44} L${x1},${W.y1}`;
  const hotP = fan(178, W.hot), neuP = fan(202, W.neu), neuUp = `M${W.neu},${W.y1} L${W.neu},${W.split + 44} C${W.neu},${W.split + 8} 202,${W.split + 26} 202,${W.split - 8}`;
  let s = `<path d="M190,${W.split - 4} L190,${W.y1}" stroke="${C.copper}" stroke-width="5"/>`;
  s += `<path d="${hotP}" fill="none" stroke="${C.brk}" stroke-width="14"/>`;
  s += `<path d="${neuP}" fill="none" stroke="${C.cableE}" stroke-width="16"/><path d="${neuP}" fill="none" stroke="#fff" stroke-width="10"/>`;
  s += `<rect x="163" y="${W.y0 - 10}" width="54" height="${W.split - W.y0 + 10}" rx="8" fill="${C.cable}" stroke="${C.cableE}" stroke-width="4"/><rect x="150" y="722" width="80" height="10" rx="5" fill="${C.metalD}"/>`;
  if ((q.out ?? 0) > 0.01) s += `<path d="${hotP}" fill="none" stroke="${C.orange}" stroke-width="6" stroke-linecap="round" stroke-dasharray="13 19" stroke-dashoffset="${f1(-t * 190)}" opacity="${q.out.toFixed(2)}"/>`;
  if ((q.back ?? 0) > 0.01) s += `<path d="${neuUp}" fill="none" stroke="${C.orange}" stroke-width="6" stroke-linecap="round" stroke-dasharray="13 19" stroke-dashoffset="${f1(-t * 190)}" opacity="${q.back.toFixed(2)}"/>`;
  return s;
}

/* the cut-away: cavity, wires, studs, bottom plate, outlet box. reveal 0..1 wipes it open from the left */
function drawCavity(id, reveal, wiresSvg) {
  if (reveal <= 0) return '';
  const w = (O.x1 - O.x0) * reveal, h = O.y1 - O.y0;
  let grain = ''; const r = rng(17);
  for (let i = 0; i < 9; i++) { const x = O.x0 + 20 + i * 38 + r() * 14; grain += `<line x1="${f1(x)}" y1="${O.y0}" x2="${f1(x + r() * 6 - 3)}" y2="${O.y1}" stroke="${C.bayD}" stroke-width="3" opacity="0.5"/>`; }
  let studs = '';
  for (const x of STUDS) studs += `<rect x="${x}" y="${O.y0}" width="22" height="${h - 30}" fill="${C.pine}"/><rect x="${x}" y="${O.y0}" width="5" height="${h - 30}" fill="${C.pineL}"/><rect x="${x + 18}" y="${O.y0}" width="4" height="${h - 30}" fill="${C.pineD}" opacity="0.55"/>`;
  let nails = '';
  for (const x of STUDS) nails += `<circle cx="${x + 7}" cy="${O.y1 - 15}" r="3" fill="${C.pineD}"/><circle cx="${x + 16}" cy="${O.y1 - 15}" r="3" fill="${C.pineD}"/>`;
  const plate = `<rect x="${O.x0}" y="${O.y1 - 30}" width="${O.x1 - O.x0}" height="30" fill="${C.pine}"/><rect x="${O.x0}" y="${O.y1 - 30}" width="${O.x1 - O.x0}" height="5" fill="${C.pineL}"/>${nails}`;
  const box = `<rect x="${DEV.cx - 68}" y="${DEV.cy - 118}" width="136" height="236" rx="9" fill="${C.box}" stroke="${C.boxD}" stroke-width="4"/><rect x="${DEV.cx + 66}" y="${DEV.cy - 60}" width="12" height="16" fill="${C.boxD}"/><rect x="${DEV.cx + 66}" y="${DEV.cy + 44}" width="12" height="16" fill="${C.boxD}"/>`;
  const edge = `<rect x="${O.x0}" y="${O.y0}" width="${O.x1 - O.x0}" height="${h}" fill="none" stroke="${C.board}" stroke-width="12"/><rect x="${O.x0 + 6}" y="${O.y0 + 6}" width="${O.x1 - O.x0 - 12}" height="${h - 12}" fill="none" stroke="${C.boardD}" stroke-width="3"/>`;
  const front = reveal < 1 ? `<rect x="${f1(O.x0 + w - 5)}" y="${O.y0}" width="10" height="${h}" fill="${C.orange}"/>` : '';
  return `<clipPath id="rv${id}"><rect x="${O.x0 - 6}" y="${O.y0 - 6}" width="${f1(w + 6)}" height="${h + 12}"/></clipPath>
    <g clip-path="url(#rv${id})"><rect x="${O.x0}" y="${O.y0}" width="${O.x1 - O.x0}" height="${h}" fill="${C.bay}"/>${grain}${studs}${wiresSvg}${plate}${box}${edge}</g>${front}`;
}

/* the GFCI, drawn around its own centre. st: on 0..1 (power), pt and pr 0..1 (TEST and RESET pushed in) */
function face(st) {
  const sock = y => `<rect x="-17" y="${y - 13}" width="7" height="20" rx="2" fill="${C.navy}"/><rect x="10" y="${y - 11}" width="7" height="16" rx="2" fill="${C.navy}"/><path d="M-7,${y + 19} a7,7 0 0 1 14,0 v5 h-14 z" fill="${C.navy}"/>`;
  const btn = (y, col, label, p) => `<g transform="translate(0,${y}) scale(${(1 - 0.1 * p).toFixed(3)})"><rect x="-37" y="-12" width="74" height="24" rx="5" fill="${mix(col, '#000000', 0.3 * p)}"/><text x="0" y="5" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="14" fill="#fff" letter-spacing="1">${label}</text></g>`;
  return `<rect x="-54" y="-108" width="108" height="216" rx="14" fill="#FBFCFE" stroke="${C.boardD}" stroke-width="4"/>${sock(-70)}${sock(62)}
    ${btn(-13, C.brk, 'TEST', clamp(st.pt ?? 0))}${btn(15, C.hot, 'RESET', clamp(st.pr ?? 0))}
    <circle cx="45" cy="1" r="5" fill="${mix('#AEB6C4', '#3FE08A', clamp(st.on))}"/>`;
}
/* a night-light in the top socket */
function nightLight(on, t) {
  const g = clamp(on);
  let s = '';
  if (g > 0.01) s += `<circle cx="0" cy="-112" r="${f1(66 + 3 * Math.sin(t * 5))}" fill="${C.flow}" opacity="${(0.34 * g).toFixed(2)}"/>`;
  s += `<rect x="-16" y="-88" width="32" height="32" rx="6" fill="${C.navy2}"/>`;
  s += `<path d="M-25,-84 Q-25,-142 0,-142 Q25,-142 25,-84 Z" fill="${mix('#CCD3DD', '#FFEFB0', g)}" stroke="${mix(C.metalD, C.brassD, g)}" stroke-width="4" stroke-linejoin="round"/>`;
  return s;
}
function plug() { return `<rect x="-17" y="46" width="34" height="34" rx="7" fill="${C.navy2}"/><rect x="-10" y="52" width="20" height="5" rx="2.5" fill="${C.slateL}"/>`; }

/* the vanity, with the cabinet front cut away over the drain. leak 0..1 */
function drawVanity(id, leak, t) {
  const door = (x, w) => `<rect x="${x}" y="1242" width="${w}" height="166" rx="8" fill="none" stroke="${C.tealD}" stroke-width="5"/><rect x="${x + 12}" y="1254" width="${w - 24}" height="6" rx="3" fill="${C.tealL}"/>`;
  const knob = x => `<circle cx="${x}" cy="1326" r="9" fill="${C.brass}" stroke="${C.brassD}" stroke-width="3"/>`;
  let s = `<rect x="446" y="1424" width="700" height="26" fill="${C.navy2}"/><rect x="430" y="1222" width="700" height="204" fill="${C.teal}"/>`;
  s += door(448, 276) + knob(700) + door(940, 170) + knob(964);
  s += `<rect x="${WIN.x}" y="${WIN.y}" width="${WIN.w}" height="${WIN.h}" rx="14" fill="${C.recess}"/><g clip-path="url(#win${id})">`;
  if (leak > 0.02) s += `<path d="${DRAIN}" fill="none" stroke="${C.hot}" stroke-width="${f1(44 + 6 * Math.sin(t * 9))}" stroke-linecap="round" opacity="${(0.36 * leak).toFixed(2)}"/>`;
  s += `<path d="${DRAIN}" fill="none" stroke="${C.metalD}" stroke-width="26"/><path d="${DRAIN}" fill="none" stroke="${C.metal}" stroke-width="18"/>`;
  s += `<rect x="814" y="1288" width="32" height="16" rx="4" fill="${C.metalD}"/>`;
  if (leak > 0.02) s += `<path d="${DRAIN}" fill="none" stroke="${C.hot}" stroke-width="8" stroke-linecap="round" stroke-dasharray="13 15" stroke-dashoffset="${f1(-t * 260)}" opacity="${leak.toFixed(2)}"/>`;
  s += `</g><rect x="${WIN.x}" y="${WIN.y}" width="${WIN.w}" height="${WIN.h}" rx="14" fill="none" stroke="${C.tealD}" stroke-width="6"/>`;
  s += `<rect x="412" y="${COUNTER}" width="720" height="28" rx="6" fill="${C.counter}"/><rect x="412" y="${COUNTER + 18}" width="720" height="10" rx="5" fill="${C.counterD}"/>`;
  return s;
}
function faucet() {
  const p = 'M1012,1196 L1012,1094 Q1012,1052 972,1052 L946,1052 Q912,1052 912,1084';
  return `<path d="${p}" fill="none" stroke="${C.metalD}" stroke-width="28"/><path d="${p}" fill="none" stroke="${C.metal}" stroke-width="20"/><path d="M1007,1188 L1007,1096 Q1007,1058 974,1058" fill="none" stroke="#fff" stroke-width="4" opacity="0.65"/>
    <rect x="992" y="1176" width="40" height="20" rx="5" fill="${C.metalD}"/><rect x="1024" y="1126" width="44" height="14" rx="7" fill="${C.metalD}"/>`;
}
/* the bowl, cut in half: the inside, then (after the dryer) the water and the rim */
function bowlBack() { return `<path d="${BOWL} Z" fill="#F4F7FA"/>`; }
function bowlFront(id, level, amp, danger, t) {
  let top = '';
  for (let x = 690; x <= 980; x += 10) top += `L${x},${f1(level + amp * Math.sin(x * 0.07 + t * 11))} `;
  let s = `<clipPath id="wc${id}"><path d="M690,1300 ${top}L980,1300 Z"/></clipPath>`;
  if (danger > 0.02) s += `<ellipse cx="831" cy="1150" rx="${f1(170 + 8 * Math.sin(t * 10))}" ry="${f1(84 + 5 * Math.sin(t * 10))}" fill="${C.hot}" opacity="${(0.26 * danger).toFixed(2)}"/>`;
  s += `<g clip-path="url(#wc${id})"><path d="${BOWL} Z" fill="${mix(C.water, '#FF8A5C', 0.3 * danger)}" opacity="0.8"/><path d="M690,${f1(level + 3)} ${top.replace(/^L/, 'L')}" fill="none" stroke="${C.waterL}" stroke-width="5" opacity="0.9"/></g>`;
  s += `<path d="${BOWL}" fill="none" stroke="${C.boardD}" stroke-width="17" stroke-linecap="round"/><path d="${BOWL}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><rect x="814" y="1190" width="34" height="12" rx="3" fill="${C.metalD}"/>`;
  return s;
}
/* the hair dryer, drawn around its own centre with the nozzle to the right */
function dryerShape(on, t) {
  let s = '';
  if (on > 0.01) for (let i = 0; i < 3; i++) { const u = (t * 1.4 + i / 3) % 1; s += `<path d="M${f1(92 + u * 46)},-18 q9,9 0,18 q-9,9 0,18" fill="none" stroke="${C.orange}" stroke-width="6" stroke-linecap="round" opacity="${(on * Math.sin(Math.PI * u)).toFixed(2)}"/>`; }
  s += `<rect x="-24" y="12" width="34" height="86" rx="13" fill="${C.slate}"/><rect x="-18" y="34" width="6" height="52" rx="3" fill="${C.slateL}"/><rect x="-3" y="40" width="9" height="24" rx="4.5" fill="${mix(C.slateL, '#7CFFB2', on)}"/>`;
  s += `<polygon points="44,-23 80,-17 80,17 44,23" fill="${C.navy}"/><rect x="-52" y="-27" width="104" height="54" rx="25" fill="${C.slate}"/><rect x="-34" y="-20" width="66" height="6" rx="3" fill="${C.slateL}"/>`;
  s += `<g stroke="${C.navy}" stroke-width="4" stroke-linecap="round"><line x1="-41" y1="-9" x2="-41" y2="9"/><line x1="-32" y1="-12" x2="-32" y2="12"/></g>`;
  return s;
}
const handleEnd = p => { const a = p.r * Math.PI / 180, x = -7, y = 96; return [p.x + x * Math.cos(a) - y * Math.sin(a), p.y + x * Math.sin(a) + y * Math.cos(a)]; };
function drawCord(p, fall, flow, t) {
  const [ex, ey] = handleEnd(p);
  const d = `M${DEV.cx},${DEV.cy + 78} C${DEV.cx},${f1(DEV.cy + lerp(175, 260, fall))} ${f1(ex - lerp(130, 110, fall))},${f1(ey - lerp(30, 120, fall))} ${f1(ex)},${f1(ey)}`;
  let s = `<path d="${d}" fill="none" stroke="${C.navy}" stroke-width="8" stroke-linecap="round"/>`;
  if (flow > 0.01) s += `<path d="${d}" fill="none" stroke="${C.flow}" stroke-width="4" stroke-linecap="round" stroke-dasharray="11 19" stroke-dashoffset="${f1(-t * 210)}" opacity="${(0.95 * flow).toFixed(2)}"/>`;
  return s;
}

function star(x, y, r, a, rot = 0) {
  if (a <= 0.01) return '';
  let p = '';
  for (let i = 0; i < 16; i++) { const ang = rot + i * Math.PI / 8, rr = i % 2 ? r * 0.46 : r; p += `${f1(x + rr * Math.cos(ang))},${f1(y + rr * Math.sin(ang))} `; }
  return `<polygon points="${p}" fill="#FFE25A" stroke="${C.orange}" stroke-width="5" stroke-linejoin="round" opacity="${a.toFixed(2)}"/>`;
}
function bolt(x, y, s, a) {
  if (a <= 0.01) return '';
  return `<polygon transform="translate(${x},${y}) scale(${s})" points="6,-26 -14,4 -2,4 -8,26 14,-6 2,-6" fill="#FFE25A" stroke="${C.orange}" stroke-width="4" stroke-linejoin="round" opacity="${a.toFixed(2)}"/>`;
}
/* a finger press on a button: p runs 0..1 */
function tap(x, y, p, s = 1) {
  if (p <= 0 || p >= 1) return '';
  const press = seg(p, 0, 0.3), rip = seg(p, 0.3, 1);
  return `<g transform="translate(${x},${y}) scale(${s})"><circle r="${f1(22 + 50 * easeOut(rip))}" fill="none" stroke="${C.orange}" stroke-width="${f1(8 * (1 - rip) + 1)}" opacity="${(1 - rip).toFixed(2)}"/><circle r="${f1(lerp(27, 18, press))}" fill="${C.orange}" stroke="#fff" stroke-width="5" opacity="${(0.92 * (1 - seg(p, 0.55, 1))).toFixed(2)}"/></g>`;
}
/* a white tag with an arrow: dir 1 points down, -1 up */
function flowTag(id, x, y, text, dir, a, sc) {
  if (a <= 0.01) return '';
  const w = text.length * 19 + 62, h = 46;
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="#fff" stroke="${C.navy}" stroke-width="3" filter="url(#soft${id})"/>
    <text x="${-w / 2 + 18}" y="9" font-family="${FONT}" font-weight="700" font-size="25" fill="${C.navy}">${text}</text>
    <g transform="translate(${w / 2 - 25},0) scale(1,${dir})"><line x1="0" y1="-11" x2="0" y2="3" stroke="${C.orange}" stroke-width="6" stroke-linecap="round"/><polygon points="-9,1 9,1 0,14" fill="${C.orange}"/></g></g>`;
}
function check(x, y, a, sc, ok = true) {
  if (a <= 0.01) return '';
  const mark = ok ? `<path d="M-12,1 L-3,10 L13,-9" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="M-10,-10 L10,10 M10,-10 L-10,10" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round"/>`;
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="31" fill="#fff"/><circle r="26" fill="${ok ? C.green : C.hot}"/>${mark}</g>`;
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
function insetFrame(id, s, g) {
  return `<g transform="translate(${IN.x + IN.w / 2},${IN.y + IN.h / 2}) scale(${s.sc.toFixed(3)}) translate(${-IN.w / 2},${-IN.h / 2})" opacity="${s.a.toFixed(2)}">
    <rect width="${IN.w}" height="${IN.h}" rx="36" fill="#F3F8FC" stroke="${C.navy}" stroke-width="6" filter="url(#shadow${id})"/><g clip-path="url(#inClip${id})">${g}</g></g>`;
}

/* ---------- inside the GFCI (zoomed view) ----------
   Hot and neutral come in on the left, cross the contacts, pass through the sensor ring and go on to the hair dryer.
   s: a, sc, open 0..1 (contacts), flow 0..1, leak 0..1, eq 0..1 (the reading on the sensor), halo 0..1, sig 0..1 (sensor to trip coil),
      spark 0..1, tag 0 | 1 (slow motion) | 2 (how fast), ta 0..1, vals 0..1 (the two readings), t, b2, b3, b4 (badge progress), b3a (badge 3 alpha) */
function insetA(id, s) {
  if (s.a <= 0.01) return '';
  const o = clamp(s.open), t = s.t ?? 0, lk = clamp(s.leak), yH = 146, yN = 256, cy = 201;
  const ringSvg = `<ellipse cx="336" cy="${cy}" rx="30" ry="92" fill="none" stroke="${C.metalD}" stroke-width="22"/><ellipse cx="336" cy="${cy}" rx="30" ry="92" fill="none" stroke="${C.copper}" stroke-width="13" stroke-dasharray="5 6"/>`;
  let g = '';
  if (s.halo > 0.01) g += `<ellipse cx="336" cy="${cy}" rx="30" ry="92" fill="none" stroke="${lk > 0.5 ? C.hot : C.orange}" stroke-width="${f1(44 + 6 * Math.sin(t * 9))}" opacity="${(0.34 * s.halo).toFixed(2)}"/>`;
  g += ringSvg;
  // sensor to trip coil
  g += `<path d="M300,${cy} L198,${cy}" stroke="${mix(C.metalD, C.orange, s.sig)}" stroke-width="6"/>`;
  // the two wires, each broken at its contact
  g += `<path d="M-10,${yH} L128,${yH} M200,${yH} L560,${yH}" stroke="${C.brk}" stroke-width="14" fill="none"/>`;
  g += `<path d="M-10,${yN} L128,${yN} M200,${yN} L560,${yN}" stroke="${C.cableE}" stroke-width="16" fill="none"/><path d="M-10,${yN} L128,${yN} M200,${yN} L560,${yN}" stroke="#fff" stroke-width="10" fill="none"/>`;
  g += `<rect x="194" y="${yH - 11}" width="11" height="22" rx="3" fill="#EDF0F5" stroke="${C.metalD}" stroke-width="2"/><rect x="194" y="${yN - 11}" width="11" height="22" rx="3" fill="#EDF0F5" stroke="${C.metalD}" stroke-width="2"/>`;
  // trip coil with its two pins
  g += `<rect x="158" y="${f1(lerp(yH + 9, yH - 12, o))}" width="10" height="${f1(cy - 24 - lerp(yH + 9, yH - 12, o))}" fill="${C.metal}"/><rect x="158" y="${cy + 24}" width="10" height="${f1(lerp(yN - 9, yN + 12, o) - cy - 24)}" fill="${C.metal}"/>`;
  g += `<rect x="126" y="${cy - 26}" width="74" height="52" rx="10" fill="${C.navy2}"/>`;
  for (let i = 0; i < 5; i++) g += `<line x1="${137 + i * 13}" y1="${cy - 17}" x2="${137 + i * 13}" y2="${cy + 17}" stroke="${mix(C.copper, '#FFE25A', s.sig)}" stroke-width="7" stroke-linecap="round"/>`;
  // moving contacts
  g += `<g transform="translate(128,${yH}) rotate(${f1(-27 * o)})"><path d="M0,0 L70,0" stroke="${C.copper}" stroke-width="15" stroke-linecap="round" fill="none"/></g><g transform="translate(128,${yN}) rotate(${f1(27 * o)})"><path d="M0,0 L70,0" stroke="${C.copper}" stroke-width="15" stroke-linecap="round" fill="none"/></g>`;
  g += `<circle cx="128" cy="${yH}" r="10" fill="${C.metal}" stroke="${C.metalD}" stroke-width="3"/><circle cx="128" cy="${yN}" r="10" fill="${C.metal}" stroke="${C.metalD}" stroke-width="3"/>`;
  // current: out on the hot, back on the neutral
  if ((s.flow ?? 0) > 0.01) {
    g += `<path d="M-10,${yH} L560,${yH}" stroke="${C.orange}" stroke-width="6" stroke-linecap="round" stroke-dasharray="13 21" stroke-dashoffset="${f1(-t * 210)}" opacity="${(0.97 * s.flow).toFixed(2)}"/>`;
    g += `<path d="M560,${yN} L-10,${yN}" stroke="${C.orange}" stroke-width="6" stroke-linecap="round" stroke-dasharray="13 21" stroke-dashoffset="${f1(-t * 210)}" opacity="${(0.97 * s.flow).toFixed(2)}"/>`;
  }
  // the near side of the ring goes over the wires
  g += `<g clip-path="url(#ringFront${id})">${ringSvg}</g>`;
  // the reading on the sensor: equal, or not
  if (s.eq > 0.01) {
    const bad = lk > 0.5, col = o > 0.5 ? C.metalD : (bad ? C.hot : C.green), pulse = bad && o < 0.5 ? 1 + 0.1 * Math.sin(t * 14) : 1;
    g += `<g transform="translate(336,${cy}) scale(${(Math.max(0.001, easeBack(s.eq)) * pulse).toFixed(3)})"><circle r="25" fill="#fff" stroke="${col}" stroke-width="5"/><path d="M-11,-6 L11,-6 M-11,7 L11,7" stroke="${col}" stroke-width="5.5" stroke-linecap="round"/>${bad && o < 0.5 ? `<path d="M-7,15 L7,-14" stroke="${col}" stroke-width="5.5" stroke-linecap="round"/>` : ''}</g>`;
  }
  // the hair dryer
  g += `<rect x="532" y="112" width="110" height="178" rx="16" fill="#fff" stroke="${C.navy}" stroke-width="4"/><g transform="translate(580,172) scale(0.6)">${dryerShape(0, t)}</g><text x="587" y="270" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="18" fill="${C.navy}">hair dryer</text>`;
  // the leak
  if (lk > 0.01) {
    g += `<g opacity="${lk.toFixed(2)}"><path d="M618,290 L618,338" stroke="${C.hot}" stroke-width="8" stroke-linecap="round" stroke-dasharray="9 10" stroke-dashoffset="${f1(-t * 150)}"/><g stroke="${C.navy}" stroke-width="5" stroke-linecap="round"><line x1="600" y1="344" x2="636" y2="344"/><line x1="607" y1="355" x2="629" y2="355"/><line x1="613" y1="366" x2="623" y2="366"/></g>
      <rect x="414" y="335" width="176" height="38" rx="19" fill="${C.hot}"/><text x="502" y="361" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="21" fill="#fff">leak: 0.005 A</text></g>`;
  }
  // the two readings
  if (s.vals > 0.01) {
    const mp = (y, label, val, bad) => `<g transform="translate(442,${y})" opacity="${clamp(s.vals).toFixed(2)}"><rect x="-88" y="-22" width="176" height="44" rx="22" fill="#fff" stroke="${bad ? C.hot : C.navy}" stroke-width="3.5"/><text x="-70" y="7" font-family="${FONT}" font-weight="500" font-size="18" fill="${C.navy2}">${label}</text><text x="74" y="8" text-anchor="end" font-family="${FONT}" font-weight="700" font-size="23" fill="${bad ? C.hot : C.navy}">${val}</text></g>`;
    const off = o > 0.5;
    g += mp(104, 'OUT', off ? '0 A' : '5.000 A', false) + mp(296, 'BACK', off ? '0 A' : (lk > 0.5 ? '4.995 A' : '5.000 A'), !off && lk > 0.5);
  }
  g += star(199, yH - 4, 26, clamp(s.spark), t * 3) + star(199, yN + 4, 26, clamp(s.spark), t * 3);
  // labels
  g += `<text x="34" y="52" font-family="${FONT}" font-weight="700" font-size="27" fill="${C.navy}">Inside the GFCI</text>`;
  g += `<text x="20" y="${yH - 20}" font-family="${FONT}" font-weight="700" font-size="18" fill="${C.navy2}">HOT</text><text x="20" y="${yN + 34}" font-family="${FONT}" font-weight="700" font-size="18" fill="${C.navy2}">NEUTRAL</text>`;
  const trp = o > 0.5;
  g += `<g transform="translate(${trp ? 580 : 604},40)"><rect x="${trp ? -75 : -50}" y="-21" width="${trp ? 150 : 100}" height="42" rx="21" fill="${trp ? C.orange : C.green}"/><text x="0" y="8.5" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="23" fill="#fff">${trp ? 'TRIPPED' : 'ON'}</text></g>`;
  if (s.tag === 1 && s.ta > 0.01) g += `<g transform="translate(386,40)" opacity="${s.ta.toFixed(2)}"><rect x="-92" y="-19" width="184" height="38" rx="19" fill="#fff" stroke="${C.orange}" stroke-width="3.5"/><text x="0" y="7" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="19" fill="${C.orangeD}" letter-spacing="1">SLOW MOTION</text></g>`;
  if (s.tag === 2 && s.ta > 0.01) g += `<g transform="translate(386,40) scale(${Math.max(0.001, easeBack(s.ta)).toFixed(3)})"><rect x="-108" y="-20" width="216" height="40" rx="20" fill="${C.navy}"/><text x="0" y="7.5" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="20" fill="#fff">as fast as 1/40 s</text></g>`;
  if (s.b2 > 0) g += badge(394, cy, '2', 22, clamp(s.b2 * 2), Math.max(0.001, easeBack(s.b2)));
  if (s.b3 > 0) g += badge(384, 354, '3', 22, clamp(s.b3 * 2) * (s.b3a ?? 1), Math.max(0.001, easeBack(s.b3)));
  if (s.b4 > 0) g += badge(82, cy, '4', 22, clamp(s.b4 * 2), Math.max(0.001, easeBack(s.b4)));
  return insetFrame(id, s, g);
}

/* ---------- the test (zoomed view) ----------
   s: a, sc, on 0..1, pt, pr (buttons pushed in), tapT, tapR (press progress), r1, r2 (the two result rows), t */
function insetB(id, s) {
  if (s.a <= 0.01) return '';
  let g = `<text x="286" y="62" font-family="${FONT}" font-weight="700" font-size="30" fill="${C.navy}">Press TEST. Then:</text>`;
  g += `<g transform="translate(140,238) scale(1.2)">${face({ on: s.on, pt: s.pt, pr: s.pr })}${nightLight(s.on, s.t)}</g>`;
  g += tap(140, 238 - 13 * 1.2, s.tapT, 1.15) + tap(140, 238 + 15 * 1.2, s.tapR, 1.15);
  const row = (y, ok, title, sub, p) => p <= 0 ? '' : `<g opacity="${clamp(p * 2).toFixed(2)}" transform="translate(${f1((1 - easeOut(p)) * 30)},0)">${check(318, y, 1, 1, ok)}<text x="364" y="${y - 3}" font-family="${FONT}" font-weight="700" font-size="29" fill="${C.navy}">${title}</text><text x="364" y="${y + 30}" font-family="${FONT}" font-weight="500" font-size="23" fill="${C.navy2}">${sub}</text></g>`;
  g += row(152, true, 'Light goes off?', 'Good. Press RESET.', s.r1) + row(280, false, 'Light stays on?', 'Replace the outlet.', s.r2);
  return insetFrame(id, s, g);
}

const STEPS = [
  { n: '1', title: 'Out and back', reel: ['Power flows out on one wire,', 'and back on the other.'] },
  { n: '2', title: 'The sensor', reel: ['Inside, a sensor checks', 'that both currents match.'] },
  { n: '3', title: 'A leak', reel: ['If current leaks out, through', 'water or you, they don’t match.'] },
  { n: '4', title: 'Power off', reel: ['The GFCI cuts the power', 'in a fraction of a second.'] }
];
const HOOK = [{ t: 'Why does this outlet', size: 66 }, { t: 'have buttons?', size: 104, gap: 4 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it can save your life.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 27.39;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 4.077, s1: 4.527, s2: 8.189, s3: 11.44, s4: 15.197, fin: 19.024, cta: 23.952, len: 27.39 };
  const fallT = T.s3 + 0.3, leakT = T.s3 + 0.9;            // the dryer slips into the sink
  const tripT = T.s4 + Math.min(1.0, (T.fin - T.s4) * 0.34);   // "cuts the power"
  const backT = T.fin + 0.15;                              // the dryer is lifted back out for the test
  const resetF = T.fin + 0.55, testF = T.fin + 1.15, resetG = T.cta + 0.4;

  // the GFCI: 0 on, 1 tripped
  const EV = [[1.35, 1], [2.45, 0], [tripT, 1], [resetF, 0], [testF, 1], [resetG, 0]];
  let brk = 0, lastTrip = -9;
  for (const [a, v] of EV) if (t >= a) { brk = lerp(brk, v, easeOut(seg(t, a, a + 0.12))); if (v === 1) lastTrip = a; }
  const pre = t < T.s1;
  const rv = easeInOut(seg(t, T.tear0, T.tear0 + 0.45));
  // button presses
  const TESTS = [1.35, testF], RESETS = [2.45, resetF, resetG];
  const push = a => seg(t, a - 0.16, a - 0.02) * (1 - seg(t, a + 0.1, a + 0.26));
  const tapAt = arr => { let p = 0; for (const a of arr) { const q = seg(t, a - 0.18, a + 0.42); if (q > 0 && q < 1) p = q; } return p; };
  const pt = Math.max(...TESTS.map(push)), pr = Math.max(...RESETS.map(push));
  const tapT = tapAt(TESTS), tapR = tapAt(RESETS);

  // the dryer
  const uF = seg(t, fallT, fallT + 0.55), uB = seg(t, backT, backT + 0.5);
  const fall = easeInOut(uF) * (1 - easeInOut(uB));
  const hop = t < backT ? Math.sin(Math.PI * uF) : Math.sin(Math.PI * uB);
  const dp = { x: lerp(DRY0.x, DRY1.x, fall), y: lerp(DRY0.y, DRY1.y, fall) - 66 * hop, r: lerp(DRY0.r, DRY1.r, fall) };
  const hw = 1 - seg(t, T.fin, T.fin + 0.1);                // switched on until the payoff
  const on = 1 - brk, hOn = hw * on;
  const leak = t < T.fin ? seg(t, leakT, leakT + 0.15) * on : 0;
  const splashT = fallT + 0.45;

  // the wires in the wall
  const wires = drawWires({ out: pre ? 0 : seg(t, T.s1 + 0.1, T.s1 + 0.4) * hOn, back: pre ? 0 : seg(t, T.s1 + 1.5, T.s1 + 1.8) * hOn, t });

  let scene = `<g mask="url(#roomMask${id})">` + drawWall() + coverPlate() + drawCavity(id, rv, wires) + '</g>';
  scene += drawFloor() + drawVanity(id, leak, t) + faucet() + bowlBack();
  scene += `<g transform="translate(${f1(dp.x)},${f1(dp.y)}) rotate(${f1(dp.r)})">${dryerShape(fall < 0.5 ? hOn : 0, t)}</g>`;
  const wob = 5 * seg(t, splashT, splashT + 0.1) * (1 - seg(t, splashT + 0.3, splashT + 1.6)) + 1.2;
  scene += bowlFront(id, 1134 - 9 * fall, wob, leak, t);
  scene += drawCord(dp, fall, pre ? 0 : hOn, t);
  scene += `<g transform="translate(${DEV.cx},${DEV.cy})">${face({ on, pt, pr })}${nightLight(on, t)}${plug()}</g>`;
  // splash
  const sp = seg(t, splashT, splashT + 0.6);
  if (sp > 0 && sp < 1) for (let i = 0; i < 8; i++) { const vx = (i - 3.5) * 46, vy = 250 + (i % 3) * 70; scene += `<circle cx="${f1(828 + vx * sp)}" cy="${f1(1128 - vy * sp + 520 * sp * sp)}" r="${f1(8 - 4 * sp)}" fill="${C.water}" opacity="${(1 - sp * sp).toFixed(2)}"/>`; }
  // danger in the water
  if (leak > 0.02) { const fl = Math.sin(t * 22) > 0 ? 1 : 0.35; scene += bolt(752, 1076, 1, leak * fl) + bolt(906, 1128, 0.8, leak * (1.35 - fl)) + bolt(772, 1160, 0.7, leak * (1.35 - fl)); }
  // the "click" ring when it trips
  const bp = seg(t, lastTrip, lastTrip + 0.5);
  if (bp > 0 && bp < 1) scene += `<circle cx="${DEV.cx}" cy="${DEV.cy}" r="${f1(60 + 90 * easeOut(bp))}" fill="none" stroke="${C.orange}" stroke-width="${f1(10 * (1 - bp) + 1)}" opacity="${(1 - bp).toFixed(2)}"/>`;
  scene += tap(DEV.cx, DEV.cy - 13, tapT) + tap(DEV.cx, DEV.cy + 15, tapR);

  // the two zoomed views
  const zinA = seg(t, T.s2 + 0.1, T.s2 + 0.45), zoutA = seg(t, T.fin + 0.1, T.fin + 0.4);
  const zinB = seg(t, T.fin + 0.5, T.fin + 0.85);
  const zoom = Math.max(zinA * (1 - zoutA), zinB);
  if (zoom > 0.01) scene += `<polygon points="${DEV.cx + 58},${DEV.cy - 96} ${IN.x + 14},${IN.y + 34} ${IN.x + 14},${IN.y + IN.h - 34} ${DEV.cx + 58},${DEV.cy + 96}" fill="${C.orange}" opacity="${(0.28 * zoom).toFixed(2)}"/>`;

  // markers
  let ov = '';
  if (pre) {
    const a = 1 - seg(t, T.tear0, T.tear0 + 0.3);
    [[72, DEV.cy], [308, DEV.cy]].forEach(([x, y], i) => { const p = easeBack(seg(t, 0.4 + i * 0.14, 0.75 + i * 0.14)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(x, y, '?', 30, a * clamp(p * 2), Math.max(0.001, p) * pulse); });
  } else {
    const p1 = seg(t, T.s1 + 0.9, T.s1 + 1.25);
    if (p1 > 0) ov += badge(332, 774, '1', 30, clamp(p1 * 2), Math.max(0.001, easeBack(p1)));
    const po = seg(t, T.s1 + 0.3, T.s1 + 0.65), pb = seg(t, T.s1 + 1.6, T.s1 + 1.95);
    const tagOut = 1 - seg(t, T.fin, T.fin + 0.3);
    ov += flowTag(id, 92, 846, 'OUT', 1, clamp(po * 2) * tagOut, Math.max(0.001, easeBack(po))) + flowTag(id, 300, 846, 'BACK', -1, clamp(pb * 2) * tagOut, Math.max(0.001, easeBack(pb)));
    // the leak, named beside the drain
    const lp = seg(t, leakT + 0.2, leakT + 0.5) * (t < tripT + 0.3 ? 1 : 1 - seg(t, tripT + 0.3, tripT + 0.6));
    if (lp > 0.01 && t < T.fin) ov += `<g transform="translate(1003,1330) scale(${Math.max(0.001, easeBack(seg(t, leakT + 0.2, leakT + 0.5))).toFixed(3)})" opacity="${lp.toFixed(2)}"><rect x="-58" y="-25" width="116" height="50" rx="25" fill="${C.hot}" filter="url(#soft${id})"/><text x="0" y="10" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="28" fill="#fff">LEAK</text></g>`;
  }

  const afterTrip = t >= tripT;
  const zoomA = insetA(id, {
    a: clamp(zinA * 2) * (1 - zoutA), sc: Math.max(0.001, easeBack(zinA)) * (1 - 0.12 * zoutA), t,
    open: brk, flow: hOn, leak,
    eq: seg(t, T.s2 + 1.2, T.s2 + 1.55), vals: seg(t, T.s2 + 1.5, T.s2 + 1.8),
    halo: Math.max(seg(t, T.s2 + 0.7, T.s2 + 1.0) * (1 - seg(t, T.s3 - 0.3, T.s3)) * (0.7 + 0.3 * Math.sin((t - T.s2) * 6)), leak),
    sig: seg(t, tripT - 0.12, tripT) * (1 - seg(t, tripT + 0.5, tripT + 0.9)),
    spark: seg(t, tripT, tripT + 0.05) * (1 - seg(t, tripT + 0.14, tripT + 0.36)),
    tag: afterTrip ? 2 : 1, ta: afterTrip ? seg(t, tripT + 0.35, tripT + 0.7) : seg(t, leakT, leakT + 0.3),
    b2: seg(t, T.s2 + 0.8, T.s2 + 1.15), b3: seg(t, leakT + 0.3, leakT + 0.65), b3a: 1 - seg(t, tripT + 0.3, tripT + 0.6), b4: seg(t, T.s4 + 0.3, T.s4 + 0.65)
  });
  const zoomB = insetB(id, { a: clamp(zinB * 2), sc: Math.max(0.001, easeBack(zinB)), t, on, pt, pr, tapT: t > T.fin + 0.7 ? tapT : 0, tapR: t > T.fin + 0.7 ? tapR : 0, r1: seg(t, T.fin + 2.2, T.fin + 2.6), r2: seg(t, T.fin + 3.5, T.fin + 3.9) });

  // cards
  const cardIn = (a, b) => { const i = seg(t, a, a + 0.35), o = seg(t, b - 0.25, b); return { a: clamp(i * 1.6) * (1 - o), dy: (1 - easeOut(i)) * -40 + o * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a, b, lines, opt = {}) => { if (t >= a && t < b) { const k = cardIn(a, b); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.45, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: 72 }, { t: s.reel[0], size: 44, w: 500, gap: 30, c: '#E8ECF7', indent: false }, { t: s.reel[1], size: 44, w: 500, gap: 10, c: '#E8ECF7', indent: false }], { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: 'Press TEST once a month.', size: 60 }, { t: 'The power should shut off.', size: 44, w: 500, gap: 24, c: '#E8ECF7' }, { t: 'If it doesn’t, replace it.', size: 62, gap: 16, c: C.hint }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const sc = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1556) scale(${sc})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a friend</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + scene + ov + zoomA + zoomB + cards + cta;
  stage(W, H, inner, id);
};
