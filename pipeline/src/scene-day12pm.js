/* The Section Cut — Day 12 PM scene: How a tank water heater works. Cold water goes down the dip tube to the bottom of the tank;
   a burner heats it from below and a thermostat turns the heat on and off; hot water rises, so the outlet takes it from the top;
   open a tap and hot water leaves while cold comes in to replace it; use it faster than it heats and the shower goes cold
   (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. One picture: a gas tank water heater standing on a floor, cut open down the middle.
   The cold pipe comes in from the left and goes down the dip tube; the hot pipe leaves from the top and runs to a shower head on
   the right; the flue goes up the middle from the burner chamber under the tank.
   Not to scale. Everything that matters stays above y = 1620; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA', steel: '#2B3147',
  steelL: '#E6EAF0', steelM: '#C3CAD6', steelE: '#6F7A8E',
  hot: '#FF4B2B', green: '#2FB673', sun: '#FFC93C',
  water: '#2E9BE6', waterD: '#1A73C0', waterL: '#8FD0FA',
  cold: '#45ADF6', coldD: '#2C8BE0', warm: '#FF9C58', warmT: '#F2592F',
  jacket: '#DDE3EA', foam: '#F8E6A6', foamD: '#E5C96A', chamber: '#1B2240', flue: '#3B4360', brass: '#DDAA44'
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
const mix = (c1, c2, t) => { const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), a = p(c1), b = p(c2); return '#' + a.map((v, i) => Math.round(lerp(v, b[i], clamp(t))).toString(16).padStart(2, '0')).join(''); };

/* ---------- geometry ---------- */
const CX = 540, FY = 1512;                    // the middle of the heater; the floor
const JX0 = 300, JX1 = 780, JT = 800, JB = 1480;   // the outer jacket
const TX0 = 330, TX1 = 750, TT = 832, TB = 1330;   // the tank inside it (TB: where its domed bottom meets the side)
const CB = 1462;                              // the bottom of the burner chamber
const FX0 = 516, FX1 = 564;                   // the flue up the middle
const DX = 384, DB = 1240;                    // the dip tube and where it ends
const OX = 696;                               // the hot outlet
const PY = 690;                               // the height of the pipes above the heater
const SX = 930, SY = 772;                     // the shower head
const TANK = `M${TX0},${TT + 40} Q${TX0},${TT} ${TX0 + 40},${TT} L${TX1 - 40},${TT} Q${TX1},${TT} ${TX1},${TT + 40} L${TX1},${TB} Q${CX},${TB - 72} ${TX0},${TB} Z`;
const COLDP = `M-30,${PY} L${DX},${PY} L${DX},${TT + 6}`;
const HOTP = `M${OX},${TT + 30} L${OX},${PY} L${SX},${PY} L${SX},${SY}`;

function defs(id, h) {
  // h: how much of the tank is hot, from the top (below 0: all cold; above 1: all hot)
  const o1 = clamp(h - 0.13), o2 = clamp(h + 0.13);
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <linearGradient id="heat${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${TT}" x2="0" y2="${TB}"><stop offset="0" stop-color="${h > -0.12 ? C.warmT : C.cold}"/><stop offset="${o1.toFixed(3)}" stop-color="${h > -0.12 ? C.warm : C.cold}"/><stop offset="${o2.toFixed(3)}" stop-color="${h < 1.12 ? C.cold : C.warm}"/><stop offset="1" stop-color="${h < 1.12 ? C.coldD : C.warm}"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="690" fill="#000"/><rect x="-100" y="590" width="1300" height="50" fill="url(#fade${id})"/><rect x="-100" y="640" width="1300" height="1500" fill="#fff"/></mask>
  <clipPath id="tank${id}"><path d="${TANK}"/></clipPath>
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

/* ---------- the picture ---------- */
const FLOOR = (() => {
  let s = `<rect x="-20" y="${FY}" width="1120" height="440" fill="${C.concrete}"/>`;
  const r = rng(61);
  for (let i = 0; i < 330; i++) s += `<circle cx="${f1(-10 + r() * 1100)}" cy="${f1(FY + 12 + r() * 400)}" r="${f1(1.6 + r() * 3)}" fill="${r() > 0.5 ? C.concreteL : C.concreteD}"/>`;
  return s + `<rect x="-20" y="${FY}" width="1120" height="8" fill="${C.concreteD}"/>`;
})();
const SHELL = (() => {
  // the vent pipe and its hood, above the heater
  let s = `<rect x="${CX - 22}" y="560" width="44" height="196" fill="${C.steelM}" stroke="${C.steel}" stroke-width="5"/><path d="M${CX - 22},748 L${CX + 22},748 L${CX + 48},784 L${CX - 48},784 Z" fill="${C.steelM}" stroke="${C.steel}" stroke-width="5" stroke-linejoin="round"/>`;
  // legs, the jacket, the insulation
  s += `<rect x="${JX0 + 34}" y="${JB - 4}" width="44" height="${FY - JB + 4}" rx="4" fill="${C.steelE}" stroke="${C.steel}" stroke-width="4"/><rect x="${JX1 - 78}" y="${JB - 4}" width="44" height="${FY - JB + 4}" rx="4" fill="${C.steelE}" stroke="${C.steel}" stroke-width="4"/>`;
  s += `<rect x="${JX0}" y="${JT}" width="${JX1 - JX0}" height="${JB - JT}" rx="30" fill="${C.jacket}" stroke="${C.steel}" stroke-width="5"/>`;
  s += `<rect x="${JX0 + 9}" y="${JT + 9}" width="${JX1 - JX0 - 18}" height="${JB - JT - 18}" rx="22" fill="${C.foam}"/>`;
  const r = rng(9);
  for (let i = 0; i < 260; i++) { const side = Math.floor(r() * 3); let x, y; if (side === 0) { x = JX0 + 13 + r() * 13; y = JT + 20 + r() * (JB - JT - 40); } else if (side === 1) { x = JX1 - 26 + r() * 13; y = JT + 20 + r() * (JB - JT - 40); } else { x = JX0 + 20 + r() * (JX1 - JX0 - 40); y = JT + 13 + r() * 12; } s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(1.6 + r() * 2)}" fill="${C.foamD}" opacity="0.8"/>`; }
  // the burner chamber under the tank
  s += `<path d="M${TX0},${TB} Q${CX},${TB - 72} ${TX1},${TB} L${TX1},${CB} L${TX0},${CB} Z" fill="${C.chamber}" stroke="${C.steel}" stroke-width="6" stroke-linejoin="round"/>`;
  return s;
})();
/* pipes: a dark outline with the water showing inside */
const pipe = (d, col, w = 36) => `<path d="${d}" fill="none" stroke="${C.steel}" stroke-width="${w}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${w - 12}" stroke-linejoin="round"/>`;
const dashes = (d, t, a, sp = 150) => a <= 0.01 ? '' : `<path d="${d}" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-dasharray="16 34" stroke-dashoffset="${f1(-t * sp)}" opacity="${(0.85 * a).toFixed(2)}"/>`;
const OUTSIDE = (() => {
  // the relief valve and its pipe down the side; the drain valve; the gas line
  let s = `<path d="M${JX1 + 30},886 L${JX1 + 48},886 L${JX1 + 48},1440" fill="none" stroke="${C.steel}" stroke-width="15" stroke-linejoin="round"/><path d="M${JX1 + 30},886 L${JX1 + 48},886 L${JX1 + 48},1436" fill="none" stroke="${C.steelM}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<rect x="${JX1 - 6}" y="870" width="40" height="32" rx="6" fill="${C.brass}" stroke="${C.steel}" stroke-width="4"/><path d="M${JX1 + 6},870 L${JX1 + 40},852" fill="none" stroke="${C.steel}" stroke-width="7" stroke-linecap="round"/>`;
  s += `<rect x="${JX1 - 4}" y="1284" width="30" height="24" rx="5" fill="${C.brass}" stroke="${C.steel}" stroke-width="4"/><path d="M${JX1 + 26},1296 L${JX1 + 40},1296 L${JX1 + 40},1312" fill="none" stroke="${C.steel}" stroke-width="9" stroke-linejoin="round"/>`;
  s += `<path d="M-30,1318 L236,1318" fill="none" stroke="${C.steel}" stroke-width="22"/><path d="M-30,1318 L236,1318" fill="none" stroke="${C.sun}" stroke-width="11"/>`;
  s += `<path d="M266,1336 L266,1444 L456,1444" fill="none" stroke="${C.steel}" stroke-width="12" stroke-linejoin="round"/>`;
  return s;
})();

/* o: {h: how much of the tank is hot; burn: the burner 0..1; flow: water moving through 0..1; shower: 0..1; hiTube, hiBurn, hiOut, hiTank, hiStat: glows;
       blobs: heat rising 0..1; zones: the "hot"/"cold" tags inside the tank 0..1} */
function picture(id, t, o) {
  const top = clamp((o.h + 0.05) / 0.14);                 // how hot the water at the top of the tank is: this is what the outlet takes
  const outCol = mix(C.cold, C.warm, top);
  let s = FLOOR + SHELL;
  if (o.hiTank > 0.01) s += `<rect x="${JX0 - 10}" y="${JT - 10}" width="${JX1 - JX0 + 20}" height="${JB - JT + 20}" rx="38" fill="none" stroke="${C.orange}" stroke-width="12" opacity="${o.hiTank.toFixed(2)}"/>`;
  // the water
  s += `<path d="${TANK}" fill="url(#heat${id})"/>`;
  let inside = '';
  if (o.blobs > 0.01) {
    // heat rising from the bottom of the tank
    const yb = TT + clamp(o.h) * (TB - TT);
    for (let i = 0; i < 10; i++) {
      const u = (t * 0.55 + i * 0.283) % 1, x = [420, 462, 610, 652, 700, 440, 480, 630, 676, 718][i], y0 = TB - 30 - Math.abs(x - CX) * 0.0 - (1 - Math.abs(x - CX) / 210) * 30, y = lerp(y0, Math.max(TT + 30, yb - 10), u);
      inside += `<circle cx="${f1(x + 8 * Math.sin(u * 9 + i))}" cy="${f1(y)}" r="${f1(9 + 7 * u)}" fill="${C.warm}" stroke="#fff" stroke-width="2.5" opacity="${(o.blobs * 0.9 * clamp(u * 6) * clamp((1 - u) * 4)).toFixed(2)}"/>`;
    }
  }
  if (o.flow > 0.01) {
    // cold water leaving the end of the dip tube
    for (let i = 0; i < 6; i++) { const u = (t * 1.1 + i / 6) % 1, d = i % 2 ? 1 : -0.45; inside += `<circle cx="${f1(DX + d * u * 76)}" cy="${f1(DB + 14 + u * 44)}" r="${f1(6 + 5 * u)}" fill="${C.waterL}" opacity="${(o.flow * 0.9 * (1 - u)).toFixed(2)}"/>`; }
  }
  s += `<g clip-path="url(#tank${id})">${inside}</g>`;
  s += `<path d="${TANK}" fill="none" stroke="${C.steel}" stroke-width="9" stroke-linejoin="round"/>`;
  // the flue, with the hot gases going up it
  s += `<rect x="${FX0}" y="${JT - 18}" width="${FX1 - FX0}" height="${TB - 34 - JT + 18}" fill="${C.flue}" stroke="${C.steel}" stroke-width="6"/>`;
  if (o.burn > 0.05) for (let i = 0; i < 5; i++) { const u = (t * 0.7 + i / 5) % 1, y = lerp(TB - 50, JT - 6, u); s += `<path d="M${CX - 9},${f1(y)} q9,-16 0,-30 q-9,-14 0,-28" fill="none" stroke="${C.warm}" stroke-width="6" stroke-linecap="round" opacity="${(o.burn * 0.75 * clamp(u * 5) * clamp((1 - u) * 5)).toFixed(2)}" transform="translate(${i % 2 ? 9 : 0},0)"/>`; }
  // the dip tube and the cold pipe
  if (o.hiTube > 0.01) s += `<path d="M${DX},${TT + 4} L${DX},${DB}" fill="none" stroke="${C.orange}" stroke-width="46" stroke-linecap="round" opacity="${(0.9 * o.hiTube).toFixed(2)}"/>`;
  s += `<path d="M${DX},${TT} L${DX},${DB}" fill="none" stroke="${C.steel}" stroke-width="28"/><path d="M${DX},${TT - 4} L${DX},${DB}" fill="none" stroke="${C.waterL}" stroke-width="17"/>`;
  s += pipe(COLDP, C.cold) + dashes(`M-30,${PY} L${DX},${PY} L${DX},${DB - 6}`, t, o.flow);
  // the hot outlet and the pipe to the shower
  if (o.hiOut > 0.01) s += `<rect x="${OX - 34}" y="${TT - 20}" width="68" height="76" rx="16" fill="none" stroke="${C.orange}" stroke-width="11" opacity="${o.hiOut.toFixed(2)}"/>`;
  s += pipe(HOTP, outCol) + dashes(HOTP, t, o.flow);
  s += `<path d="M${SX - 18},${SY - 4} L${SX + 18},${SY - 4} L${SX + 50},${SY + 30} L${SX - 50},${SY + 30} Z" fill="${C.steelL}" stroke="${C.steel}" stroke-width="5" stroke-linejoin="round"/><rect x="${SX - 54}" y="${SY + 28}" width="108" height="12" rx="6" fill="${C.steelM}" stroke="${C.steel}" stroke-width="4"/>`;
  if (o.shower > 0.01) {
    for (let i = 0; i < 16; i++) {
      const u = (t * 1.5 + i * 0.211) % 1, k = (i % 8) - 3.5, x = SX + k * 12 + k * 9 * u, y = SY + 46 + u * 236;
      s += `<line x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x + k * 0.9)}" y2="${f1(y + 24)}" stroke="#fff" stroke-width="11" stroke-linecap="round" opacity="${(o.shower * 0.9 * clamp(u * 8) * clamp((1 - u) * 3)).toFixed(2)}"/><line x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x + k * 0.9)}" y2="${f1(y + 24)}" stroke="${outCol}" stroke-width="6.5" stroke-linecap="round" opacity="${(o.shower * clamp(u * 8) * clamp((1 - u) * 3)).toFixed(2)}"/>`;
    }
  }
  s += OUTSIDE;
  // the gas valve with its thermostat: the dial outside, the sensor in the water
  s += `<path d="M296,1272 L378,1272" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"/><path d="M296,1272 L378,1272" fill="none" stroke="${C.steel}" stroke-width="8" stroke-linecap="round"/>`;
  if (o.hiStat > 0.01) s += `<rect x="222" y="1240" width="88" height="106" rx="14" fill="none" stroke="${C.orange}" stroke-width="11" opacity="${o.hiStat.toFixed(2)}"/>`;
  s += `<rect x="232" y="1250" width="68" height="86" rx="8" fill="${C.steelM}" stroke="${C.steel}" stroke-width="5"/><circle cx="266" cy="1292" r="21" fill="${mix('#8590A6', C.orange, o.burn)}" stroke="${C.steel}" stroke-width="4"/><line x1="266" y1="1292" x2="${f1(266 + 15 * Math.cos(lerp(2.4, 0.6, o.burn)))}" y2="${f1(1292 - 15 * Math.sin(lerp(2.4, 0.6, o.burn)))}" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`;
  // the burner and its flames
  if (o.hiBurn > 0.01) s += `<rect x="438" y="1352" width="204" height="110" rx="20" fill="none" stroke="${C.orange}" stroke-width="10" opacity="${o.hiBurn.toFixed(2)}"/>`;
  for (let i = 0; i < 7; i++) {
    const x = 468 + i * 24, hgt = (52 + 16 * Math.sin(t * 13 + i * 1.9) + 8 * Math.sin(t * 23 + i)) * o.burn + (i === 3 ? 13 : 0);
    if (hgt > 3) s += `<path d="M${x - 11},1436 Q${x - 13},${f1(1436 - hgt * 0.5)} ${x},${f1(1436 - hgt)} Q${x + 13},${f1(1436 - hgt * 0.5)} ${x + 11},1436 Z" fill="${o.burn > 0.15 ? C.hot : C.water}"/><path d="M${x - 6},1436 Q${x - 7},${f1(1436 - hgt * 0.32)} ${x},${f1(1436 - hgt * 0.62)} Q${x + 7},${f1(1436 - hgt * 0.32)} ${x + 6},1436 Z" fill="${o.burn > 0.15 ? C.sun : C.waterL}"/>`;
  }
  s += `<rect x="452" y="1436" width="176" height="17" rx="6" fill="${C.steelM}" stroke="${C.steel}" stroke-width="4"/>`;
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
function stage(W, H, inner, id, h) {
  const el = document.getElementById('stage');
  el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('width', W); el.setAttribute('height', H);
  el.innerHTML = defs(id, h) + `<rect width="${W}" height="${H}" fill="url(#sky${id})"/>` + inner;
}

const STEPS = [
  { n: '1', title: 'Cold in at the bottom', reel: ['Cold water goes down a long tube,', 'to the bottom of the tank.'] },
  { n: '2', title: 'A burner heats it', reel: ['It heats the water from below.', 'A thermostat turns it on and off.'] },
  { n: '3', title: 'Hot water rises', reel: ['So the outlet takes it', 'from the top.'] },
  { n: '4', title: 'Open a tap', reel: ['Hot water leaves.', 'Cold comes in to replace it.'] }
];
const HOOK = [{ t: 'Why does your shower', size: 62 }, { t: 'go cold?', size: 80, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> look inside this tank.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 27.04;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.715, s1: 4.065, s2: 7.864, s3: 12.173, s4: 15.719, fin: 20.115, cta: 23.508, len: 27.04 };
  const pre = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  const D4 = T.fin - T.s4;
  let a, sc, p;

  /* ----- the state of the heater ----- */
  const o = { h: -0.15, burn: 0, flow: 0, shower: 0, hiTube: 0, hiBurn: 0, hiOut: 0, hiTank: 0, hiStat: 0, blobs: 0, zones: 0 };
  const pulse = 0.75 + 0.25 * Math.sin(t * 9);
  if (pre) {
    // the hook: a shower running, the tank going cold
    o.h = lerp(0.62, -0.15, seg(t, 0.2, 2.1));
    o.shower = 1; o.flow = 1; o.burn = 1;
    o.hiTank = seg(t, 2.3, 2.55) * (1 - seg(t, 3.35, 3.7)) * pulse;
  } else if (t < T.s2) {
    // step 1: cold water in, down the dip tube
    o.shower = 1 - seg(t, T.s2 - 0.4, T.s2 - 0.05); o.flow = o.shower; o.burn = 1 - seg(d1, 0, 0.3);
    o.hiTube = seg(d1, 0.3, 0.6) * (1 - seg(d1, 2.6, 3.0)) * pulse;
  } else if (t < T.s3) {
    // step 2: the burner lights and the tank heats; then the thermostat shuts it off
    o.burn = seg(d2, 0.2, 0.5) * (1 - seg(d2, 3.55, 3.8));
    o.h = lerp(-0.15, 1.0, easeInOut(seg(d2, 0.5, 3.5)));
    o.blobs = seg(d2, 0.5, 0.9) * (1 - seg(d2, 3.4, 3.8));
    o.hiBurn = seg(d2, 0.3, 0.55) * (1 - seg(d2, 1.5, 1.9)) * pulse;
    o.hiStat = seg(d2, 1.9, 2.15) * (1 - seg(d2, 3.9, 4.2)) * pulse;
    o.zones = seg(d2, 1.2, 1.6);
  } else if (t < T.s4) {
    // step 3: hot water sits at the top, where the outlet is
    o.h = 1.0;
    o.hiOut = seg(d3, 1.35, 1.6) * pulse;
  } else if (!post) {
    // step 4: a tap opens; hot out at the top, cold in at the bottom
    o.shower = seg(d4, 0.25, 0.6); o.flow = o.shower;
    o.h = lerp(1.0, 0.5, seg(d4, 0.5, D4));
    o.burn = seg(d4, 2.6, 2.9); o.zones = seg(d4, 0.9, 1.3);
  } else {
    // the payoff: it is used faster than it heats, and the shower goes cold
    o.shower = 1; o.flow = 1; o.burn = 1; o.zones = 1;
    o.h = lerp(0.5, -0.15, seg(df, 0, 2.3));
  }
  const pic = `<g mask="url(#topMask${id})">${picture(id, t, o)}</g>`;
  const cold = 1 - clamp((o.h + 0.05) / 0.14);      // the shower has gone cold

  /* ----- marks on the picture (screen coordinates) ----- */
  let ov = '';
  const bob = 5 + 5 * Math.sin(t * 8);
  // "hot" and "cold" inside the tank
  if (o.zones > 0.01) {
    const yb = TT + clamp(o.h) * (TB - TT);
    if (yb - TT > 96) ov += label(id, 657, (TT + yb) / 2, 'hot', o.zones * seg(yb - TT, 96, 130), 1, { size: 28, w: 104, fill: C.orangeD, c: '#fff' });
    if (TB - yb > 120) ov += label(id, 657, (yb + TB) / 2 - 12, 'cold', o.zones * seg(TB - yb, 120, 154), 1, { size: 28, w: 114, fill: C.waterD, c: '#fff' });
  }
  const heatTag = (al, on) => label(id, 124, 1410, on ? 'heat on' : 'heat off', al, 1, { size: 30, w: 190, fill: on ? C.orangeD : '#5B6478', c: '#fff' });
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.25);
    { const q = easeBack(seg(t, 0.35, 0.7)), pl = 1 + 0.06 * Math.sin(t * 6); ov += badge(1012, 742, '?', 32, qa * clamp(q * 2), Math.max(0.001, q) * pl); }
    [a, sc] = pop(0.25); ov += label(id, 940, 1092, 'hot', a * qa * (1 - seg(cold, 0.3, 0.6)), sc, { size: 32, w: 120, fill: C.orangeD, c: '#fff' });
    ov += label(id, 940, 1092, 'cold!', qa * seg(cold, 0.5, 0.8), lerp(0.8, 1, easeOut(seg(cold, 0.5, 1))), { size: 32, w: 140, fill: C.waterD, c: '#fff' });
    [a, sc] = pop(2.4); ov += leader(214, 1040, JX0 - 8, 1040, a * qa) + label(id, 124, 1040, 'this tank', a * qa, sc, { size: 30, w: 200 });
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.2, T.s2), o2 = 1 - seg(t, T.s3 - 0.2, T.s3), o3 = 1 - seg(t, T.s4 - 0.2, T.s4);
    if (t < T.s2) {
      // step 1
      [a, sc, p] = pop(T.s1 + 0.25); if (p > 0) ov += badge(944, 1150, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 0.2); ov += label(id, 170, 750, 'cold in', a * o1, sc, { size: 30, w: 170, fill: C.waterD, c: '#fff' });
      [a, sc] = pop(T.s1 + 0.9); ov += leader(214, 1040, DX - 16, 1040, a * o1) + label(id, 124, 1040, 'dip tube', a * o1, sc, { size: 30, w: 190 });
      { const q = seg(d1, 1.9, 2.3); ov += arrow(DX, DB - 150, DX, lerp(DB - 110, DB + 40, easeOut(q)) + (q >= 1 ? bob : 0), clamp(q * 2) * o1, C.water); }
      [a, sc] = pop(T.s1 + 2.3); ov += label(id, 566, 1210, 'to the bottom', a * o1, sc, { size: 28, w: 248 });
    } else if (t < T.s3) {
      // step 2
      [a, sc, p] = pop(T.s2 + 0.25); if (p > 0) ov += badge(944, 1150, '2', 30, a * o2, sc);
      [a, sc] = pop(T.s2 + 0.4); ov += leader(850, 1416, 634, 1420, a * o2) + label(id, 938, 1410, 'burner', a * o2, sc, { size: 30, w: 160 });
      [a, sc] = pop(T.s2 + 2.0); ov += leader(170, 1216, 246, 1256, a * o2) + label(id, 136, 1190, 'thermostat', a * o2, sc, { size: 30, w: 226 });
      { const on = d2 < 3.6; [a, sc] = pop(T.s2 + 2.3); ov += heatTag(a * o2 * (on ? 1 : seg(d2, 3.6, 3.75)), on); }
    } else if (t < T.s4) {
      // step 3
      [a, sc, p] = pop(T.s3 + 0.25); if (p > 0) ov += badge(944, 1150, '3', 30, a * o3, sc);
      [448, 640].forEach((x, i) => { const q = seg(d3, 0.15 + i * 0.12, 0.6 + i * 0.12); ov += arrow(x, 1240, x, lerp(1200, 924, easeOut(q)) - (q >= 1 ? bob : 0), clamp(q * 2) * o3); });
      [a, sc] = pop(T.s3 + 0.45); ov += label(id, 940, 1010, 'hot rises', a * o3, sc, { size: 30, w: 200, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s3 + 1.5); ov += label(id, 800, 748, 'hot out', a, sc, { size: 28, w: 144, fill: C.orangeD, c: '#fff' });
    } else {
      // step 4
      [a, sc, p] = pop(T.s4 + 0.3); if (p > 0) ov += badge(944, 1150, '4', 30, a, sc);
      ov += label(id, 800, 748, 'hot out', 1, 1, { size: 28, w: 144, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s4 + 0.45); ov += label(id, 944, 1076, 'tap open', a * (1 - seg(d4, 2.3, 2.6)), sc, { size: 30, w: 190 });
      [a, sc] = pop(T.s4 + 2.0); ov += label(id, 170, 750, 'cold in', a, sc, { size: 30, w: 170, fill: C.waterD, c: '#fff' });
      [a, sc] = pop(T.s4 + 2.9); ov += heatTag(a, true);
    }
    ov = `<g opacity="${(1 - seg(t, T.fin, T.fin + 0.2)).toFixed(2)}">${ov}</g>`;
  }
  if (post) {
    ov += label(id, 170, 750, 'cold in', 1, 1, { size: 30, w: 170, fill: C.waterD, c: '#fff' }) + heatTag(1, true);
    const k = seg(cold, 0.5, 0.9);
    ov += cross(866, 1100, k, lerp(0.7, 1, easeOut(k))) + label(id, 938, 1176, 'cold shower', k, lerp(0.8, 1, easeOut(k)), { size: 28, w: 210, fill: C.waterD, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `Use it faster than it heats,`, size: 50 }, { raw: `<tspan fill="${C.hint}">and the shower goes cold.</tspan>`, size: 50, gap: 18 }], { center: true, pad: 50 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const s2 = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${s2})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="40" fill="${C.orange}">Save + send to a roommate</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pic + ov + cards + cta;
  stage(W, H, inner, id, o.h);
};
