/* The Section Cut — Day 2 scene: What's inside your wall? (runs in the browser page).
   Shared helpers and UI pieces are the same as scene.js (Day 1); the illustration is new. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  wood: '#CB9257', woodD: '#A8733D', woodL: '#DDAA72',
  room: '#F6EFE4', roomD: '#E9DFD0', grass: '#6CBF4B', grassD: '#4E9E33',
  teal: '#3BA7A0', tealD: '#2C8580',
  board: '#E3E7EC', boardD: '#BFC6D0',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993',
  batt: '#FBE08C', battD: '#E2B040', battL: '#FDF0BF',
  osb: '#D3A862', osbD: '#A1742F', osbFl: ['#C29049', '#E5C487', '#B48338', '#DDB673', '#CDA058'],
  wrap: '#F4F8FB', wrapD: '#C5D3E0',
  siding: '#52B3AC', sidingD: '#2C8580', sidingL: '#8AD2CC',
  drop: '#1E88E5'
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

/* ---------- wall geometry (local coords, 1080 wide) ----------
   The wall is seen from inside the room. Each layer is cut back along a slanted line so the next
   one shows: 1 drywall | 2 studs + insulation | 3 sheathing | 4 house wrap | 5 siding | outdoors. */
const G = { FY: 700, TOP: -200, H: 1500, slope: 0.06, cut: [0, 225, 560, 705, 845, 985], studs: [50, 170, 290, 410, 530], SW: 26, PL: 30, SEAM: 372 };
const cx = (k, y) => G.cut[k] + G.slope * (G.FY - y);             // x of cut k at height y
const setFloor = y => { G.FY = y; };                               // floor line: 700 for slides and story, 860 for the reel (taller wall)
const mid = (k, y) => (k === 1 ? 112 : k === 2 ? 350 : Math.round((cx(k - 1, y) + cx(k, y)) / 2));   // 2 sits in a stud bay, not on a stud
const badgePos = ys => Object.fromEntries(ys.map((y, i) => [i + 1, [mid(i + 1, y), y]]));
const band = (k, w0, w1) => `${f1(cx(k, G.TOP) + w0)},${G.TOP} ${f1(cx(k, G.TOP) + w1)},${G.TOP} ${f1(cx(k, G.FY) + w1)},${G.FY} ${f1(cx(k, G.FY) + w0)},${G.FY}`;
const P_LAYER = k => `-20,${G.TOP} ${f1(cx(k, G.TOP))},${G.TOP} ${f1(cx(k, G.FY))},${G.FY} -20,${G.FY}`;   // everything left of cut k
const P_REGION = k => (k === 1 ? P_LAYER(1) : `${f1(cx(k - 1, G.TOP))},${G.TOP} ${f1(cx(k, G.TOP))},${G.TOP} ${f1(cx(k, G.FY))},${G.FY} ${f1(cx(k - 1, G.FY))},${G.FY}`);
const BAYS = [[-20, 37], [63, 157], [183, 277], [303, 397], [423, 517], [543, 660]];

/* pre-generated OSB flakes */
const FLAKES = (() => { const r = rng(11); const out = []; for (let i = 0; i < 440; i++) { const y = 10 + r() * 880; const x = cx(2, y) - 16 + r() * (G.cut[3] - G.cut[2] + 46); out.push({ x, y, w: 14 + r() * 22, h: 5 + r() * 6, rot: r() * 180, c: C.osbFl[Math.floor(r() * C.osbFl.length)] }); } return out; })();

function defs(id) {
  let clips = '';
  for (let k = 1; k <= 5; k++) clips += `<clipPath id="cL${k}${id}"><polygon points="${P_LAYER(k)}"/></clipPath><clipPath id="cR${k}${id}"><polygon points="${P_REGION(k)}"/></clipPath>`;
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="wallMask${id}" maskUnits="userSpaceOnUse" x="-60" y="-200" width="1200" height="1700"><rect x="-60" y="-200" width="1200" height="240" fill="#000"/><rect x="-60" y="40" width="1200" height="150" fill="url(#fade${id})"/><rect x="-60" y="190" width="1200" height="1310" fill="#fff"/></mask>
  ${clips}
  <pattern id="wrapPat${id}" width="58" height="58" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)"><line x1="6" y1="14" x2="28" y2="14" stroke="${C.wrapD}" stroke-width="4" stroke-linecap="round" opacity="0.75"/><line x1="34" y1="43" x2="52" y2="43" stroke="${C.wrapD}" stroke-width="4" stroke-linecap="round" opacity="0.45"/></pattern>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}

function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

/* ---------- wall layers (u = suffix that keeps generated ids unique) ---------- */
function drawOutdoors() {
  const gy = G.FY - 58; const r = rng(5); let blades = '';
  for (let i = 0; i < 9; i++) { const x = 988 + i * 11 + r() * 5; const h = 12 + r() * 14; blades += `<path d="M${f1(x)},${gy + 4} q${f1(-3 + r() * 6)},${f1(-h * 0.6)} ${f1(-4 + r() * 8)},${f1(-h)}" stroke="${r() > 0.5 ? C.grass : C.grassD}" stroke-width="4" fill="none" stroke-linecap="round"/>`; }
  return `<g><rect x="900" y="${gy}" width="200" height="60" fill="${C.grass}"/><rect x="900" y="${gy + 22}" width="200" height="38" fill="${C.grassD}"/>
    <circle cx="1076" cy="${gy - 40}" r="52" fill="${C.grassD}"/><circle cx="1034" cy="${gy - 24}" r="36" fill="${C.grass}"/><circle cx="1024" cy="${gy - 38}" r="7" fill="#8ED36B"/>${blades}</g>`;
}
function drawFloor() {
  const y = G.FY; let pl = '';
  const rows = [0, 54, 124, 218, 348, 600];
  for (let i = 1; i < rows.length; i++) pl += `<line x1="0" y1="${y + rows[i]}" x2="1080" y2="${y + rows[i]}" stroke="${C.woodD}" stroke-width="2.5" opacity="0.5"/>`;
  const r = rng(31);
  for (let i = 0; i < rows.length - 1; i++) for (let x = 90 + r() * 240; x < 1080; x += 300 + r() * 160) pl += `<line x1="${f1(x)}" y1="${y + rows[i]}" x2="${f1(x)}" y2="${y + rows[i + 1]}" stroke="${C.woodD}" stroke-width="2.5" opacity="0.5"/>`;
  return `<g><rect x="0" y="${y}" width="1080" height="${G.H - y}" fill="${C.wood}"/>${pl}<rect x="0" y="${y}" width="1080" height="7" fill="${C.woodL}"/></g>`;
}
function drawSiding(id, p = 1, u = '') {
  if (p <= 0) return '';
  const h = 60, n = 15; let b = '';
  for (let i = 0; i < n; i++) {
    const lp = clamp(p * (n * 0.55 + 1) - i * 0.55); if (lp <= 0) continue;
    const y = G.FY - (i + 1) * h; const e = easeOut(lp);
    b += `<g transform="translate(${f1((1 - e) * 110)},0)" opacity="${clamp(lp * 2).toFixed(2)}"><rect x="-20" y="${y}" width="1200" height="${h}" fill="${C.siding}"/><rect x="-20" y="${y}" width="1200" height="6" fill="${C.sidingL}"/><rect x="-20" y="${y + h - 9}" width="1200" height="9" fill="${C.sidingD}"/></g>`;
  }
  return `<g clip-path="url(#cL5${id})">${b}<polygon points="${band(5, -6, 0)}" fill="${C.sidingD}" opacity="${clamp(p * 4 - 3).toFixed(2)}"/></g>`;
}
function drawWrap(id, p = 1, u = '') {
  if (p <= 0) return '';
  const x0 = cx(3, G.FY) - 20, x1 = cx(4, 0) + 40;
  const rx = p >= 1 ? 1200 : lerp(x0, x1, easeInOut(p));
  let caps = '';
  for (let y = 150, i = 0; y < G.FY - 20; y += 92, i++) { const f = i % 2 ? 0.74 : 0.28; const x = cx(3, y) + (cx(4, y) - cx(3, y)) * f; caps += `<circle cx="${f1(x)}" cy="${y}" r="6" fill="#8FA3B8"/><circle cx="${f1(x)}" cy="${y}" r="2.2" fill="#55677C"/>`; }
  const body = `<rect x="-20" y="${G.TOP}" width="1200" height="${G.FY - G.TOP}" fill="${C.wrap}"/><rect x="-20" y="${G.TOP}" width="1200" height="${G.FY - G.TOP}" fill="url(#wrapPat${id})"/>
    <rect x="-20" y="${G.SEAM + 46}" width="1200" height="7" fill="#0B1026" opacity="0.07"/><line x1="-20" y1="${G.SEAM + 46}" x2="1200" y2="${G.SEAM + 46}" stroke="${C.wrapD}" stroke-width="3"/>${caps}
    <polygon points="${band(4, -5, 0)}" fill="${C.wrapD}"/>`;
  const roll = p < 1 ? `<g opacity="${clamp((1 - p) * 8).toFixed(2)}"><rect x="${f1(rx - 6)}" y="24" width="34" height="${G.FY - 24}" rx="15" fill="${C.wrapD}"/><rect x="${f1(rx)}" y="24" width="9" height="${G.FY - 24}" rx="4" fill="#fff" opacity="0.85"/><rect x="${f1(rx - 6)}" y="24" width="34" height="${G.FY - 24}" rx="15" fill="none" stroke="#8FA3B8" stroke-width="3"/></g>` : '';
  return `<clipPath id="cWr${id}${u}"><rect x="-20" y="${G.TOP}" width="${f1(rx + 20)}" height="${G.FY - G.TOP}"/></clipPath><g clip-path="url(#cL4${id})"><g clip-path="url(#cWr${id}${u})">${body}</g></g>${roll}`;
}
function drawDrops(id, a, t, still) {
  if (a <= 0) return '';
  let d = '';
  const y0 = 215, span = G.FY - 30 - y0;
  const fixed = [[0.3, 0.52], [0.72, 0.68], [0.3, 0.86]];
  const list = still ? fixed : [0, 1, 2, 3].map(i => [i % 2 ? 0.72 : 0.28, (t * 0.4 + i * 0.27) % 1]);
  for (const [f, ph] of list) {
    const y = y0 + ph * span; const x = cx(3, y) + (cx(4, y) - cx(3, y)) * f;
    const fade = still ? 1 : clamp(ph * 7) * clamp((1 - ph) * 7);
    d += `<g transform="translate(${f1(x)},${f1(y)})" opacity="${(a * fade).toFixed(2)}"><rect x="-3" y="-52" width="6" height="36" rx="3" fill="${C.drop}" opacity="0.35"/><path d="M0,-20 C10,-5 14,3 14,10 A14,14 0 1 1 -14,10 C-14,3 -10,-5 0,-20 z" fill="${C.drop}"/><ellipse cx="-5" cy="8" rx="3" ry="5.5" fill="#fff" opacity="0.75"/></g>`;
  }
  return `<g clip-path="url(#cR4${id})">${d}</g>`;
}
function drawVapor(a, t, ys) {
  if (a <= 0) return '';
  let d = '';
  ys.forEach((y, i) => {
    const x = cx(3, y) + 20 + 5 * Math.sin(t * 5 + i * 2);
    const path = `M${f1(x)},${y} q13,-15 26,0 t26,0 t26,0`;
    const hx = x + 78;
    d += `<g opacity="${a.toFixed(2)}"><path d="${path}" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"/><path d="M${f1(hx - 2)},${y - 17} l22,17 l-22,17 z" fill="#fff" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>
      <path d="${path}" fill="none" stroke="${C.orange}" stroke-width="8" stroke-linecap="round"/><path d="M${f1(hx - 2)},${y - 17} l22,17 l-22,17 z" fill="${C.orange}"/></g>`;
  });
  return d;
}
function drawSheathing(id, p = 1, u = '') {
  if (p <= 0) return '';
  let fl = '';
  for (const f of FLAKES) fl += `<rect x="${f1(f.x - f.w / 2)}" y="${f1(f.y - f.h / 2)}" width="${f1(f.w)}" height="${f1(f.h)}" rx="2" transform="rotate(${f.rot.toFixed(0)} ${f1(f.x)} ${f1(f.y)})" fill="${f.c}" opacity="0.85"/>`;
  const base = `<rect x="-20" y="${G.TOP}" width="1200" height="${G.FY - G.TOP}" fill="${C.osb}"/>${fl}`;
  const lo = easeOut(seg(p, 0, 0.6)), hi = easeOut(seg(p, 0.3, 0.95));
  const panel = (name, yA, yB, e) => e <= 0 ? '' : `<clipPath id="cP${name}${id}${u}"><rect x="-20" y="${yA}" width="1200" height="${yB - yA}"/></clipPath><g transform="translate(0,${f1(-(1 - e) * 620)})"><g clip-path="url(#cP${name}${id}${u})">${base}</g></g>`;
  let nails = '';
  const na = clamp(p * 6 - 5);
  if (na > 0) {
    for (let y = 214; y < G.FY - 10; y += 62) nails += `<circle cx="650" cy="${y}" r="4.5" fill="#6E5126"/>`;
    for (let x = 590; x < 760; x += 44) nails += `<circle cx="${x}" cy="${G.SEAM - 13}" r="4" fill="#6E5126"/><circle cx="${x}" cy="${G.SEAM + 13}" r="4" fill="#6E5126"/>`;
    nails = `<g opacity="${na.toFixed(2)}"><line x1="-20" y1="${G.SEAM}" x2="1200" y2="${G.SEAM}" stroke="${C.osbD}" stroke-width="4"/>${nails}</g>`;
  }
  return `<g clip-path="url(#cL3${id})">${panel('a', G.SEAM, G.FY, lo)}${panel('b', G.TOP, G.SEAM, hi)}${nails}<polygon points="${band(3, -7, 0)}" fill="${C.osbD}" opacity="${clamp(p * 6 - 5).toFixed(2)}"/></g>`;
}
function drawFrame(id, p = 1, bp = 1, u = '') {
  if (p <= 0) return '';
  const base = G.FY - G.PL;
  let ins = '';
  if (bp > 0) {
    const yEnd = bp >= 1 ? base : lerp(30, base, easeInOut(bp));
    let waves = '';
    BAYS.forEach(([a, b], bi) => { const q = (b - a) / 4; for (let y = 34, r = 0; y < base - 10; y += 46, r++) { const up = (r + bi) % 2 ? -1 : 1; waves += `<path d="M${a},${y} q${f1(q)},${-17 * up} ${f1(2 * q)},0 t${f1(2 * q)},0" fill="none" stroke="${C.battD}" stroke-width="4" stroke-linecap="round" opacity="0.85"/>`; } });
    ins = `<clipPath id="cB${id}${u}"><rect x="-20" y="${G.TOP}" width="1200" height="${f1(yEnd - G.TOP)}"/></clipPath><g clip-path="url(#cB${id}${u})"><rect x="-20" y="${G.TOP}" width="1200" height="${G.FY - G.TOP}" fill="${C.batt}"/>${waves}<polygon points="${band(2, -7, 0)}" fill="${C.battD}"/></g>`
      + (bp < 1 ? `<rect x="-20" y="${f1(yEnd - 14)}" width="700" height="16" rx="8" fill="${C.battD}"/>` : '');
  }
  let studs = '';
  G.studs.forEach((x, i) => {
    const j = Math.max(0, i - 2);
    const e = easeOut(clamp((p - 0.15 - j * 0.14) / 0.45)); if (e <= 0) return;
    const yT = e >= 1 ? G.TOP : base - (base - 20) * e;
    studs += `<rect x="${x - G.SW / 2}" y="${f1(yT)}" width="${G.SW}" height="${f1(base - yT + 2)}" fill="${C.pine}"/><rect x="${x - G.SW / 2}" y="${f1(yT)}" width="5" height="${f1(base - yT + 2)}" fill="${C.pineL}"/><rect x="${x + G.SW / 2 - 6}" y="${f1(yT)}" width="6" height="${f1(base - yT + 2)}" fill="${C.pineD}" opacity="0.75"/>`;
  });
  const pw = 700 * easeOut(seg(p, 0, 0.25));
  let nails = '';
  G.studs.forEach(x => { nails += `<circle cx="${x - 5}" cy="${base + 15}" r="3" fill="${C.pineD}"/><circle cx="${x + 5}" cy="${base + 15}" r="3" fill="${C.pineD}"/>`; });
  const plate = `<rect x="-20" y="${base}" width="${f1(pw)}" height="${G.PL}" fill="${C.pine}"/><rect x="-20" y="${base}" width="${f1(pw)}" height="5" fill="${C.pineL}"/><rect x="-20" y="${G.FY - 6}" width="${f1(pw)}" height="6" fill="${C.pineD}" opacity="0.75"/>` + (p >= 1 ? nails : '');
  return `<g clip-path="url(#cL2${id})">${ins}${studs}${plate}</g>`;
}
function plantOnShelf() {
  return `<g transform="translate(70,452) scale(0.62) translate(-970,-402)"><path d="M962,344 q-36,-70 -6,-120 q14,56 10,120 z" fill="${C.grassD}"/><path d="M972,344 q30,-80 64,-96 q-10,62 -56,98 z" fill="${C.grass}"/><path d="M966,344 q-52,-34 -66,-80 q46,14 70,78 z" fill="${C.grass}"/><path d="M940,344 h60 l-8,58 h-44 z" fill="${C.orange}"/><rect x="934" y="336" width="72" height="14" rx="5" fill="${C.orangeD}"/></g>`;
}
/* o: {paint 0..1, props 0..1, xray 0..1, t} */
function drawDrywall(id, p = 1, o = {}, u = '') {
  if (p <= 0) return '';
  const paint = o.paint ?? 1, props = o.props ?? 1, xray = o.xray ?? 0, t = o.t ?? 0;
  const dx = -(1 - easeOut(p)) * 360;
  const SH = 452;
  const yP = paint >= 1 ? G.FY : lerp(20, G.FY, easeInOut(paint));
  let wall = `<rect x="-20" y="${G.TOP}" width="1200" height="${G.FY - G.TOP}" fill="${C.board}"/>`;
  for (let y = 150; y < G.FY - 30; y += 170) for (const x of G.studs.slice(0, 2)) wall += `<circle cx="${x}" cy="${y}" r="4" fill="${C.boardD}"/>`;
  if (paint > 0) wall += `<clipPath id="cPt${id}${u}"><rect x="-20" y="${G.TOP}" width="1200" height="${f1(yP - G.TOP)}"/></clipPath><g clip-path="url(#cPt${id}${u})"><rect x="-20" y="${G.TOP}" width="1200" height="${G.FY - G.TOP}" fill="${C.room}"/></g>` + (paint < 1 ? `<rect x="-20" y="${f1(yP - 12)}" width="400" height="12" fill="${C.roomD}"/>` : '');
  const pe = props >= 1 ? 1 : Math.max(0.001, easeBack(clamp(props)));
  const base = props > 0 ? `<g opacity="${clamp(props * 3).toFixed(2)}"><rect x="-20" y="${G.FY - 38}" width="400" height="38" fill="#fff"/><rect x="-20" y="${G.FY - 40}" width="400" height="5" fill="${C.roomD}"/></g>` : '';
  let xr = '';
  if (xray > 0) {
    G.studs.slice(0, 2).forEach(x => { xr += `<rect x="${x - G.SW / 2}" y="204" width="${G.SW}" height="${G.FY - 42 - 204}" fill="${C.orange}" fill-opacity="0.2" stroke="${C.orange}" stroke-width="4" stroke-dasharray="15 9"/>`; });
    xr = `<g opacity="${xray.toFixed(2)}">${xr}</g>`;
  }
  const brackets = G.studs.slice(0, 2).map(x => `<rect x="${x - 7}" y="${SH + 14}" width="14" height="54" rx="4" fill="${C.navy}"/><circle cx="${x}" cy="${SH + 28}" r="3.5" fill="#AEB7D4"/><circle cx="${x}" cy="${SH + 54}" r="3.5" fill="#AEB7D4"/>`).join('');
  const shelf = props > 0 ? `<g transform="translate(115,${SH}) scale(${pe.toFixed(3)}) translate(-115,${-SH})" opacity="${clamp(props * 3).toFixed(2)}">${brackets}
      <rect x="22" y="${SH}" width="186" height="16" rx="4" fill="${C.woodD}"/><rect x="22" y="${SH}" width="186" height="5" rx="2" fill="${C.woodL}"/>
      ${plantOnShelf()}
      <rect x="126" y="${SH - 72}" width="20" height="72" rx="3" fill="${C.teal}"/><rect x="126" y="${SH - 58}" width="20" height="6" fill="${C.tealD}"/>
      <rect x="148" y="${SH - 86}" width="22" height="86" rx="3" fill="${C.navy2}"/><rect x="148" y="${SH - 70}" width="22" height="6" fill="${C.hint}"/>
      <rect x="172" y="${SH - 64}" width="18" height="64" rx="3" fill="${C.hint}"/><rect x="172" y="${SH - 50}" width="18" height="5" fill="${C.orangeD}"/></g>` : '';
  let screws = '';
  if (xray > 0) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 7);
    G.studs.slice(0, 2).forEach(x => [SH + 28, SH + 54].forEach(y => { screws += `<circle cx="${x}" cy="${y}" r="${f1(11 + 7 * pulse)}" fill="none" stroke="${C.orange}" stroke-width="4" opacity="${(0.9 - 0.6 * pulse).toFixed(2)}"/><circle cx="${x}" cy="${y}" r="7" fill="${C.orange}" stroke="#fff" stroke-width="2.5"/>`; }));
    screws = `<g opacity="${xray.toFixed(2)}">${screws}</g>`;
  }
  const edge = `<polygon points="${band(1, -14, 0)}" fill="#fff"/><polygon points="${band(1, -3, 0)}" fill="${C.boardD}"/><polygon points="${band(1, -16, -14)}" fill="${C.roomD}"/>`;
  return `<g transform="translate(${f1(dx)},0)" opacity="${clamp(p * 3).toFixed(2)}"><g clip-path="url(#cL1${id})">${wall}${base}${edge}${xr}${shelf}${screws}</g></g>`;
}
const edgeShadow = (k, a) => (a <= 0 ? '' : `<polygon points="${band(k, 0, 20)}" fill="#0B1026" opacity="${(0.09 * a).toFixed(3)}"/><polygon points="${band(k, 0, 9)}" fill="#0B1026" opacity="${(0.13 * a).toFixed(3)}"/>`);

function dim16(id, a = 1, sc = 1) {
  if (a <= 0) return '';
  const y = 252, x0 = G.studs[2], x1 = G.studs[3];
  const ln = (col, w) => `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/><line x1="${x0}" y1="${y - 18}" x2="${x0}" y2="${y + 18}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/><line x1="${x1}" y1="${y - 18}" x2="${x1}" y2="${y + 18}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  return `<g opacity="${a.toFixed(2)}">${ln('#fff', 14)}${ln(C.orange, 7)}<g transform="translate(${(x0 + x1) / 2},${y - 50}) scale(${sc.toFixed(3)})"><rect x="-66" y="-27" width="132" height="54" rx="27" fill="#fff" filter="url(#soft${id})"/><text x="0" y="12" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="34" fill="${C.navy}">16 in.</text></g></g>`;
}
function wind(a, t0, t, ys) {
  if (a <= 0) return '';
  let d = '';
  ys.forEach((y, i) => {
    const k = clamp((t - t0 - i * 0.14) / 0.9); if (k <= 0 || k >= 1) return;
    const tip = cx(3, y) + 34; const x = lerp(1120, tip, easeOut(k)); const o = clamp(k * 5) * clamp((1 - k) * 3.5) * a;
    const sw = `M${f1(x + 160)},${y} c-44,-22 -96,-22 -160,0`, hd = `M${f1(x + 24)},${y - 25} l-30,25 l34,14 z`;
    d += `<g opacity="${o.toFixed(2)}"><path d="${sw}" fill="none" stroke="${C.navy}" stroke-opacity="0.16" stroke-width="20" stroke-linecap="round"/><path d="${hd}" fill="${C.navy}" fill-opacity="0.16" stroke="${C.navy}" stroke-opacity="0.16" stroke-width="13" stroke-linejoin="round"/>
      <path d="${sw}" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/><path d="${hd}" fill="#fff" stroke="#fff" stroke-width="7" stroke-linejoin="round"/></g>`;
  });
  return d;
}

/* full wall. st: {dry, paint, props, frame, batt, osb, wrap, siding} 0..1, drops, vapor, xray, ghost, wallA, highlight: 1..5|null */
function section(id, st) {
  const s = Object.assign({ dry: 1, paint: 1, props: 1, frame: 1, batt: 1, osb: 1, wrap: 1, siding: 1, drops: 0, still: false, vapor: 0, xray: 0, t: 0, ghost: 0, wallA: 1, highlight: null }, st);
  const both = (a, b) => clamp((Math.min(a, b) - 0.85) / 0.15);
  const layers = (q, u) => drawSiding(id, q.siding, u) + edgeShadow(4, both(q.wrap, q.siding)) + drawWrap(id, q.wrap, u) + edgeShadow(3, both(q.osb, q.wrap)) + drawSheathing(id, q.osb, u)
    + edgeShadow(2, both(q.batt, q.osb)) + drawFrame(id, q.frame, q.batt, u) + edgeShadow(1, both(q.dry, q.frame)) + drawDrywall(id, q.dry, q, u);
  const full = { dry: 1, paint: 1, props: 1, frame: 1, batt: 1, osb: 1, wrap: 1, siding: 1, xray: 0, t: 0 };
  let out = drawOutdoors() + `<g mask="url(#wallMask${id})">` + (s.ghost > 0 ? `<g opacity="${s.ghost}">${layers(full, 'g')}</g>` : '')
    + `<g opacity="${s.wallA}">${layers(s, '')}${drawDrops(id, s.drops, s.t, s.still)}</g></g>` + drawFloor();
  if (s.highlight) {
    const k = s.highlight;
    out += `<rect x="0" y="-1200" width="1080" height="${G.H + 1200}" fill="#EAF4FB" opacity="0.72"/>`;
    const again = [null, () => drawDrywall(id, 1, {}, 'h'), () => drawFrame(id, 1, 1, 'h'), () => drawSheathing(id, 1, 'h'), () => drawWrap(id, 1, 'h') + drawDrops(id, 1, 0, true), () => drawSiding(id, 1, 'h')][k]();
    out += `<g mask="url(#wallMask${id})"><g clip-path="url(#cR${k}${id})">${again}</g><polygon points="${P_REGION(k)}" fill="none" stroke="${C.orange}" stroke-width="10" stroke-linejoin="round"/></g>`;
    if (k === 2) out += dim16(id);
    if (k === 4) out += drawVapor(1, 0, [236]);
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

/* badge positions on layers (local coords), set per format after setFloor() */
let BP = {};
const STEPS = [
  { key: 1, n: '1', title: 'Drywall', body: ['Gypsum board, typically 1/2 in. thick,', 'screwed to the studs. It is the smooth', 'surface you see and paint.'], reel: ['The half-inch gypsum panel', 'you see and paint.'] },
  { key: 2, n: '2', title: 'Studs + insulation', body: ['Wood studs, typically 16 in. apart,', 'carry the weight above. Insulation', 'between them slows heat flow.'], reel: ['Studs about 16 in. apart,', 'with insulation between.'] },
  { key: 3, n: '3', title: 'Sheathing', body: ['Plywood or OSB panels nailed across', 'the studs. They brace the frame', 'against wind pushing it sideways.'], reel: ['Wood panels that brace', 'the frame against wind.'] },
  { key: 4, n: '4', title: 'House wrap', body: ['A water-resistive barrier. It sheds', 'rain that gets past the siding, but', 'still lets the wall dry out.'], reel: ['It sheds rain, but lets', 'the wall dry out.'] },
  { key: 5, n: '5', title: 'Siding', body: ['The outer skin: vinyl, wood or fiber', 'cement. It takes the sun and wind,', 'and sheds most of the rain.'], reel: ['The outer skin. It takes', 'the sun and the storms.'] }
];
const HOOK = [{ t: 'What’s inside', size: 92 }, { t: 'your wall?', size: 92, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it’s not just studs.`, size: 40, w: 500, gap: 26 }];

/* ---------- carousel slides 1080x1350 ---------- */
window.SLIDES = 7;
window.drawSlide = function (n) {
  const W = 1080, H = 1350, id = 's' + n, OY = 420, LAST = window.SLIDES;
  setFloor(700); BP = badgePos([286, 372, 470, 340, 470]);
  let inner = n === LAST ? '' : clouds(W, 470);
  let top = '';
  let st = {};
  let overlay = '';
  if (n === 1) {
    top = card(id, 60, 64, 960, HOOK, { center: true, pad: 50 }).svg;
    overlay = Object.values(BP).map(([x, y]) => badge(x, y, '?', 30)).join('');
  } else if (n < LAST) {
    const s = STEPS[n - 2];
    const c = card(id, 60, 64, 960, [{ t: s.title, size: 70 }, ...s.body.map((b, i) => ({ t: b, size: 39, w: 500, gap: i ? 10 : 30, c: '#E8ECF7', indent: false }))], { badge: s.n, pad: 48 });
    top = c.svg; st = { highlight: s.key };
    const [bx, by] = BP[s.key]; overlay = badge(bx, by, s.n, 38);
  } else {
    const row = (i, x, y) => badge(x, y, STEPS[i].n, 26) + `<text x="${x + 44}" y="${y + 13}" font-family="${FONT}" font-weight="500" font-size="36" fill="#fff">${STEPS[i].title}</text>`;
    const c = card(id, 60, 64, 960, [{ t: '5 layers.', size: 78 }, { t: 'One warm, dry wall.', size: 78, gap: 4, c: C.hint }, { t: ' ', size: 270, gap: 0 }], { pad: 48 });
    top = c.svg + `<g>${row(0, 142, 330)}${row(1, 560, 330)}${row(2, 142, 404)}${row(3, 560, 404)}${row(4, 142, 478)}</g>`
      + `<text x="108" y="548" font-family="${FONT}" font-weight="500" font-size="25" fill="#AEB7D4">Typical wood-frame wall. Varies with soil, climate and local code.</text>`;
    overlay = STEPS.map(s => badge(BP[s.key][0], BP[s.key][1], s.n, 32)).join('');
  }
  inner += `<g transform="translate(0,${OY})">${section(id, st)}${overlay}</g>` + top;
  inner += footer(id, 1236, n === LAST ? 'Save + follow' : (n === 1 ? 'Swipe  →' : `${n} / ${LAST}  →`));
  stage(W, H, inner, id);
};

/* ---------- story 1080x1920 ---------- */
window.drawStory = function () {
  const W = 1080, H = 1920, id = 'st', OY = 700;
  setFloor(700);
  let inner = clouds(W, 760);
  const c = card(id, 60, 250, 960, [
    { t: 'QUICK QUIZ', size: 34, c: C.orange, ls: 4 },
    { t: 'How many layers', size: 78, gap: 22 }, { t: 'are inside your wall?', size: 78, gap: 6 }
  ], { center: true, pad: 50 });
  const oy = 250 + c.h + 66;
  const op = (x, l, txt) => pill(id, x, oy, '', { size: 36, w: 290, fill: '#fff', c: C.navy, raw: `<tspan fill="${C.orangeD}">${l}</tspan>\u00A0\u00A0\u00A0${txt}` });
  const opts = op(205, 'A', '2 layers') + op(540, 'B', '3 layers') + op(875, 'C', '5 layers');
  const q = (x, y, size, col) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${col}">?</text>`;
  const veil = `<g mask="url(#wallMask${id})"><polygon points="${f1(cx(1, G.TOP))},${G.TOP} 1100,${G.TOP} 1100,${G.FY} ${f1(cx(1, G.FY))},${G.FY}" fill="${C.navy}"/>
    ${q(450, 330, 96, C.navy2)}${q(940, 300, 110, C.navy2)}${q(400, 640, 120, C.navy2)}${q(960, 640, 90, C.navy2)}</g>
    <polyline points="${f1(cx(1, 150))},150 ${f1(cx(1, G.FY))},${G.FY} 1080,${G.FY}" fill="none" stroke="${C.orange}" stroke-width="7" stroke-dasharray="26 16" stroke-linejoin="round"/>
    ${q(668, 566, 270, C.orange)}`;
  inner += `<g transform="translate(0,${OY})">${section(id, { frame: 0, batt: 0, osb: 0, wrap: 0, siding: 0 })}${veil}</g>` + c.svg + opts;
  inner += pill(id, 540, 1492, 'Answer in today’s post', { size: 40, w: 640 });
  inner += footer(id, 1566, 'New post');
  stage(W, H, inner, id);
};

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r', OY = 560;
  setFloor(860); BP = badgePos([286, 420, 610, 380, 610]);
  const T = window.REEL_T || { tear0: 3.26, s1: 3.71, s2: 7.24, s3: 11.9, s4: 16.04, s5: 20.03, fin: 23.18, cta: 26.01, len: 29.31 };
  const tear = seg(t, T.tear0, T.tear0 + 0.45);
  const pre = t < T.s1;
  const GHOST = 0.13;
  const st = pre ? { wallA: lerp(1, GHOST, easeInOut(tear)) } : {
    ghost: GHOST, t,
    dry: seg(t, T.s1 + 0.05, T.s1 + 0.85), paint: seg(t, T.s1 + 1.0, T.s1 + 1.9), props: seg(t, T.s1 + 2.0, T.s1 + 2.4),
    frame: seg(t, T.s2 + 0.1, T.s2 + 1.4), batt: seg(t, T.s2 + 2.5, T.s2 + 3.7),
    osb: seg(t, T.s3 + 0.15, T.s3 + 1.5),
    wrap: seg(t, T.s4 + 0.15, T.s4 + 1.25), drops: seg(t, T.s4 + 1.3, T.s4 + 1.6) * (1 - seg(t, T.fin - 0.3, T.fin + 0.1)),
    siding: seg(t, T.s5 + 0.15, T.s5 + 1.6),
    xray: seg(t, T.fin + 0.5, T.fin + 0.9)
  };
  let ov = '';
  if (pre) {
    const a = 1 - seg(t, T.tear0, T.tear0 + 0.3);
    Object.values(BP).forEach(([x, y], i) => { const p = easeBack(seg(t, 0.5 + i * 0.12, 0.85 + i * 0.12)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(x, y, '?', 30, a * clamp(p * 2), Math.max(0.001, p) * pulse); });
  } else {
    // step extras: stud spacing, wind on the sheathing, vapor through the wrap
    const d16 = seg(t, T.s2 + 1.5, T.s2 + 1.85) * (1 - seg(t, T.s3 - 0.25, T.s3));
    ov += dim16(id, d16, Math.max(0.001, easeBack(seg(t, T.s2 + 1.5, T.s2 + 1.85))));
    ov += wind(1, T.s3 + 2.2, t, [300, 480, 660]);
    ov += drawVapor(seg(t, T.s4 + 2.3, T.s4 + 2.7) * (1 - seg(t, T.s5 - 0.2, T.s5 + 0.2)), t, [250, 540]);
    const at = [T.s1 + 0.85, T.s2 + 3.6, T.s3 + 1.5, T.s4 + 1.25, T.s5 + 1.6];
    STEPS.forEach((s, i) => { const p = seg(t, at[i], at[i] + 0.35); if (p > 0) ov += badge(BP[s.key][0], BP[s.key][1], s.n, 34, clamp(p * 2), Math.max(0.001, easeBack(p))); });
  }
  // cards
  const cardIn = (a, b) => { const i = seg(t, a, a + 0.35), o = seg(t, b - 0.25, b); return { a: clamp(i * 1.6) * (1 - o), dy: (1 - easeOut(i)) * -40 + o * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a, b, lines, opt = {}) => { if (t >= a && t < b) { const k = cardIn(a, b); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.45, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.s5, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: 72 }, { t: s.reel[0], size: 44, w: 500, gap: 30, c: '#E8ECF7', indent: false }, { t: s.reel[1], size: 44, w: 500, gap: 10, c: '#E8ECF7', indent: false }], { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: 'Hanging something heavy?', size: 60 }, { t: 'Find a stud.', size: 104, gap: 10, c: C.hint }], { center: true, pad: 52 });
  // CTA
  let cta = '';
  const cp = seg(t, T.cta, T.cta + 0.4);
  if (cp > 0) {
    const sc = Math.max(0.001, easeBack(cp));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1526) scale(${sc})" opacity="${clamp(cp * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a builder</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + `<g transform="translate(0,${OY})">${section(id, st)}${ov}</g>` + cards + cta;
  stage(W, H, inner, id);
};
