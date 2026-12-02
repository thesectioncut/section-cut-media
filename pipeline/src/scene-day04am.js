/* The Section Cut — Day 4 AM scene: What's under your shingles? Why a roof has layers (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. A low roof seen from the front right, leaning back against a taller wall
   on the left, with the layers cut back in steps: framing | 1 deck | 2 drip edge | 3 underlayment | 4 shingles | 5 flashing. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993', attic: '#2C3558',
  osb: '#D3A862', osbD: '#A1742F', osbFl: ['#C29049', '#E5C487', '#B48338', '#DDB673', '#CDA058'],
  metal: '#EEF2F7', metalL: '#DCE3EC', metalD: '#AEB8C8', metalS: '#8492A8',
  ul: '#B9C4D6', ulD: '#8E9BB4', ulL: '#D6DDE9', ulN: '#6F7C96',
  sh: ['#4A556F', '#414C66', '#55617C', '#3B455E'], shD: '#272F47',
  siding: '#52B3AC', sidingD: '#2C8580', sidingL: '#8AD2CC', sidingF: '#49A8A1',
  wrap: '#D3DEEA', trim: '#F7F9FC', trimD: '#C3CCD8', gut: '#E9EDF3', gutIn: '#5E6B85',
  water: '#2F9BF0', waterL: '#A6D6FF', glass: '#BFE3F7', glassL: '#E3F3FC', green: '#2FB673'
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
const h2 = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

/* ---------- geometry ----------
   Roof coordinates: u runs along the eave (0 at the tall wall), v runs up the slope (0 at the eave), z is height
   above the framing. P() turns them into screen points; RT() is the same thing as an SVG transform, so each layer
   is drawn flat in (u, v) and skewed into place. */
const KX = 0.374, KY = 0.721, X0 = 60, Y0 = 1400;
const P = (u, v, z = 0) => [X0 + u + KX * v, Y0 - KY * v - z];
const pp = a => a.map(p => f1(p[0]) + ',' + f1(p[1])).join(' ');
const RT = (z = 0, dy = 0) => `matrix(1,0,${KX},${-KY},${X0},${f1(Y0 - z + dy)})`;
/* a strip hanging th px below the line u = const, drawn inside an RT() group: the cut edge of a layer */
const sideU = (u, v0, v1, th, fill) => { const du = KX * th / KY, dv = th / KY; return `<polygon points="${u},${v0} ${u},${v1} ${f1(u + du)},${f1(v1 - dv)} ${f1(u + du)},${f1(v0 - dv)}" fill="${fill}"/>`; };
const VT = 1330;                                            // how far up the slope the drawing runs (it fades into the sky)
const FADE = [600, 690];
const R = { sh: 400, ul: { u: 590, v: 668 }, dk: { u: 780, v: 850 } };   // where each layer is cut back to
const Z = { dk: 10, drip: 11, ul: 13, sh: 20 };
const ROW = 52, NROW = 9;                                   // shingle rows
const GAP = { j: 6, k: [1, 2], c: [346, 1136] };            // the shingle that goes missing in the payoff
const BP = { 1: [838, 1210], 2: [766, 1378], 3: [667, 1171], 4: [329, 1286], 5: [188, 1120] };

function wallPoly(z) {
  const a = P(0, 0, z), b = P(0, VT, z);
  return `-20,1960 84,1960 84,1440 60,1440 ${f1(a[0])},${f1(a[1])} ${f1(b[0])},${f1(b[1])} -20,${f1(b[1])}`;
}

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="${FADE[0] + 100}" fill="#000"/><rect x="-100" y="${FADE[0]}" width="1300" height="${FADE[1] - FADE[0]}" fill="url(#fade${id})"/><rect x="-100" y="${FADE[1]}" width="1300" height="1500" fill="#fff"/></mask>
  <clipPath id="sd${id}"><polygon points="${wallPoly(50)}"/></clipPath>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}

function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

/* ---------- the fixed setting ---------- */
/* the taller wall on the left: house wrap, then (passed in) the upturned legs of the flashing, then siding that stops short of the roof */
function drawTallWall(id, legs) {
  let b = '';
  for (let c = 280; c < 2400; c += 62) {
    const y = x => c - 0.714 * (x - 60);
    b += `<polygon points="-20,${f1(y(-20))} 620,${f1(y(620))} 620,${f1(y(620) + 62)} -20,${f1(y(-20) + 62)}" fill="${C.siding}"/>
      <line x1="-20" y1="${f1(y(-20) + 3)}" x2="620" y2="${f1(y(620) + 3)}" stroke="${C.sidingL}" stroke-width="5" opacity=".75"/>
      <line x1="-20" y1="${f1(y(-20) + 57)}" x2="620" y2="${f1(y(620) + 57)}" stroke="${C.sidingD}" stroke-width="9"/>`;
  }
  const a = P(0, 0, 50), e = P(0, VT, 50);
  return `<polygon points="${wallPoly(0)}" fill="${C.wrap}"/>${legs}<g clip-path="url(#sd${id})">${b}</g>
    <line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(e[0])}" y2="${f1(e[1])}" stroke="${C.sidingD}" stroke-width="6"/>`;
}
/* the front wall under the eave */
function drawLowWall() {
  let s = `<rect x="84" y="1440" width="1016" height="500" fill="${C.sidingF}"/>`;
  for (let y = 1440; y < 1920; y += 44) s += `<rect x="84" y="${y}" width="1016" height="5" fill="${C.sidingL}" opacity=".6"/><rect x="84" y="${y + 36}" width="1016" height="8" fill="${C.sidingD}"/>`;
  s += `<rect x="84" y="1484" width="1016" height="40" fill="#0B1026" opacity=".16"/><rect x="84" y="1440" width="14" height="500" fill="#0B1026" opacity=".12"/>`;
  s += `<rect x="330" y="1706" width="430" height="260" rx="6" fill="${C.trim}"/><rect x="348" y="1724" width="394" height="230" fill="${C.glass}"/>
    <polygon points="372,1724 452,1724 382,1920 348,1920 348,1790" fill="${C.glassL}" opacity=".8"/><polygon points="560,1724 600,1724 520,1920 480,1920" fill="${C.glassL}" opacity=".8"/>
    <rect x="538" y="1724" width="14" height="230" fill="${C.trim}"/><rect x="318" y="1694" width="454" height="18" rx="4" fill="${C.trim}"/><rect x="318" y="1710" width="454" height="4" fill="${C.trimD}"/>`;
  return s;
}
/* the roof framing: rafters over the open attic */
function drawFraming() {
  let s = `<polygon points="${pp([P(0, 0), P(1100, 0), P(1100, VT), P(0, VT)])}" fill="${C.attic}"/>`;
  for (let k = 0; k < 8; k++) {
    const u = 20 + k * 140;
    s += `<polygon points="${pp([P(u + 26, 0), P(u + 26, VT), P(u + 26, VT, -56), P(u + 26, 0, -56)])}" fill="${C.pineD}"/>
      <g transform="${RT()}"><rect x="${u}" y="0" width="26" height="${VT}" fill="${C.pine}"/><rect x="${u}" y="0" width="6" height="${VT}" fill="${C.pineL}"/></g>`;
  }
  return s;
}

/* ---------- 1 the deck: wood panels, staggered, nailed along the rafters ---------- */
const PANELS = (() => {
  const out = [];
  [[0, 232], [232, 464], [464, 696], [696, R.dk.v]].forEach(([v0, v1], r) => { for (let u0 = (r % 2 ? -232 : 0); u0 < R.dk.u; u0 += 464) out.push({ u0: Math.max(0, u0), u1: Math.min(R.dk.u, u0 + 464), v0, v1 }); });
  out.forEach((p, i) => {
    const r = rng(40 + i), n = Math.round((p.u1 - p.u0) * (p.v1 - p.v0) / 1150);
    let fl = '';
    for (let k = 0; k < n; k++) {
      const w = 14 + r() * 20, h = 5 + r() * 5, x = p.u0 + 15 + r() * (p.u1 - p.u0 - 30), y = p.v0 + 15 + r() * (p.v1 - p.v0 - 30);
      fl += `<rect x="${f1(x - w / 2)}" y="${f1(y - h / 2)}" width="${f1(w)}" height="${f1(h)}" fill="${C.osbFl[Math.floor(r() * 5)]}" transform="rotate(${Math.round(r() * 180)} ${f1(x)} ${f1(y)})"/>`;
    }
    let nails = '';
    for (let k = 0; k < 6; k++) { const u = 33 + k * 140; if (u < p.u0 + 6 || u > p.u1 - 6) continue; for (let v = p.v0 + 24; v < p.v1 - 8; v += 62) nails += `<circle cx="${u}" cy="${v}" r="3.2" fill="${C.osbD}"/>`; }
    p.fl = fl; p.nails = nails;
  });
  return out;
})();
const panelQ = (t, tin, i) => (tin === null ? 1 : seg(t, tin + i * 0.15, tin + i * 0.15 + 0.4));
function drawDeck(t, tin) {
  let s = '';
  PANELS.forEach((p, i) => {
    const q = panelQ(t, tin, i); if (q <= 0) return;
    const w = p.u1 - p.u0, h = p.v1 - p.v0;
    s += `<g transform="${RT(Z.dk, (1 - easeOut(q)) * -80)}" opacity="${clamp(q * 3).toFixed(2)}">${p.u1 >= R.dk.u ? sideU(R.dk.u, p.v0, p.v1, Z.dk, C.osbD) : ''}<rect x="${p.u0}" y="${p.v0}" width="${w}" height="${h}" fill="${C.osb}"/>${p.fl}<rect x="${p.u0 + 1.5}" y="${p.v0 + 1.5}" width="${w - 3}" height="${h - 3}" fill="none" stroke="${C.osbD}" stroke-width="3" opacity=".8"/>${p.nails}</g>`;
  });
  return s;
}

/* ---------- 2 the drip edge: a metal strip on the deck at the eave, with a lip that hangs over the fascia ---------- */
function drawDripFlange(p) {
  if (p <= 0) return '';
  const w = f1(R.dk.u * p);
  return `<g transform="${RT(Z.drip)}"><rect x="0" y="-4" width="${w}" height="52" fill="${C.metal}"/><rect x="0" y="40" width="${w}" height="8" fill="${C.metalD}"/><rect x="0" y="8" width="${w}" height="6" fill="#fff"/></g>`;
}
function drawDripLip(p, glint) {
  if (p <= 0) return '';
  const a = P(0, -4, Z.drip), bx = P(R.dk.u * p, -4, Z.drip)[0], y = a[1];
  let s = `<rect x="${f1(a[0])}" y="${f1(y)}" width="${f1(bx - a[0])}" height="30" fill="${C.metalL}"/><rect x="${f1(a[0])}" y="${f1(y)}" width="${f1(bx - a[0])}" height="5" fill="#fff"/><rect x="${f1(a[0])}" y="${f1(y + 25)}" width="${f1(bx - a[0])}" height="5" fill="${C.metalS}"/>`;
  if (glint > 0 && glint < 1) { const x = lerp(a[0], bx, glint); s += `<polygon points="${f1(x)},${f1(y)} ${f1(x + 34)},${f1(y)} ${f1(x + 20)},${f1(y + 30)} ${f1(x - 14)},${f1(y + 30)}" fill="#fff" opacity="${Math.sin(Math.PI * glint).toFixed(2)}"/>`; }
  return s;
}

/* ---------- 3 underlayment: rolled out in rows from the eave up, each row lapping over the one below ---------- */
const UL_ROWS = [[6, 196], [180, 386], [370, 576], [560, R.ul.v]];
function drawUnderlay(t, tin) {
  let s = '';
  UL_ROWS.forEach(([v0, v1], i) => {
    const q = tin === null ? 1 : easeInOut(seg(t, tin + i * 0.38, tin + i * 0.38 + 0.62)); if (q <= 0) return;
    const w = R.ul.u * q, h = v1 - v0;
    s += (q >= 1 ? sideU(R.ul.u, v0, v1, 3, C.ulD) : '') + `<rect x="0" y="${v0}" width="${f1(w)}" height="${h}" fill="${C.ul}"/><rect x="0" y="${v0}" width="${f1(w)}" height="4" fill="${C.ulD}"/>`;
    for (const dv of [52, 100, 148]) if (dv < h - 12) s += `<line x1="0" y1="${v0 + dv}" x2="${f1(w)}" y2="${v0 + dv}" stroke="${C.ulL}" stroke-width="3" stroke-dasharray="22 16"/>`;
    for (let u = 46; u < w - 10; u += 108) s += `<circle cx="${u}" cy="${v0 + 26}" r="4.5" fill="${C.ulN}"/>` + (h > 120 ? `<circle cx="${u + 54}" cy="${v1 - 30}" r="4.5" fill="${C.ulN}"/>` : '');
    if (q < 1) s += `<rect x="${f1(w - 12)}" y="${v0}" width="26" height="${h}" rx="12" fill="${C.ulD}"/><rect x="${f1(w - 6)}" y="${v0}" width="6" height="${h}" rx="3" fill="${C.ulL}"/>`;
  });
  return `<g transform="${RT(Z.ul)}">${s}</g>`;
}

/* ---------- 4 shingles, with 5 the flashing woven in: one bent piece per row, lapped under the next row ---------- */
const SH_END = j => R.sh - (j % 2) * 26;
const SH_V0 = j => (j ? j * ROW : -8);
function tab(j, k) {
  const end = SH_END(j), u = k * 80 - (j % 2) * 40, a = Math.max(0, u), b = Math.min(end, u + 80) - 3;
  return b - a < 6 ? '' : `<rect x="${a}" y="${SH_V0(j)}" width="${b - a}" height="${(j + 1) * ROW - SH_V0(j)}" fill="${C.sh[Math.floor(h2(j, k) * C.sh.length)]}"/>`;
}
function rowTabs(j, skip) {
  const v0 = SH_V0(j), v1 = (j + 1) * ROW, end = SH_END(j);
  let s = `<rect x="0" y="${v0}" width="${end}" height="${v1 - v0}" fill="${C.shD}"/>`;
  for (let k = 0; k * 80 - 40 < end; k++) if (!(skip && skip.includes(k))) s += tab(j, k);
  if (j < NROW - 1) s += `<rect x="0" y="${v1 - 8}" width="${end}" height="8" fill="#0B1026" opacity=".38"/>`;
  return s + `<rect x="0" y="${v0}" width="${end}" height="3" fill="#fff" opacity=".12"/>`;
}
const rowQ = (t, tin, j) => (tin === null ? 1 : seg(t, tin + j * 0.13, tin + j * 0.13 + 0.38));
const flashQ = (t, tin, j) => (tin === null ? 1 : (tin < 0 ? 0 : seg(t, tin + j * 0.14, tin + j * 0.14 + 0.36)));
function drawShingles(t, tin, ftin, o) {
  let s = '';
  for (let j = 0; j < NROW; j++) {
    const q = rowQ(t, tin, j);
    if (q > 0) {
      const gap = j === GAP.j && o.miss > 0 && o.fix < 1;
      let row = sideU(SH_END(j), SH_V0(j), (j + 1) * ROW, 7, C.shD) + rowTabs(j, gap ? GAP.k : null);
      if (gap) {
        const v0 = j * ROW, a = GAP.k[0] * 80, w = GAP.k.length * 80 - 3;
        row += `<rect x="${a}" y="${v0}" width="${w}" height="${ROW}" fill="${C.ul}"/><line x1="${a}" y1="${v0 + 22}" x2="${a + w}" y2="${v0 + 22}" stroke="${C.ulL}" stroke-width="3" stroke-dasharray="22 16"/><rect x="${a}" y="${v0 + ROW - 9}" width="${w}" height="9" fill="#0B1026" opacity=".4"/><rect x="${a}" y="${v0}" width="5" height="${ROW}" fill="#0B1026" opacity=".25"/>`;
      }
      s += `<g transform="${RT(Z.sh, (1 - easeOut(q)) * -46)}" opacity="${clamp(q * 3).toFixed(2)}">${row}</g>`;
    }
    const f = flashQ(t, ftin, j);
    if (f > 0) s += `<g transform="${RT(Z.sh + 1, (1 - easeOut(f)) * -40)}" opacity="${clamp(f * 3).toFixed(2)}"><rect x="0" y="${j * ROW + 20}" width="30" height="42" fill="${C.metal}"/><rect x="0" y="${j * ROW + 20}" width="30" height="4" fill="${C.metalS}"/><rect x="24" y="${j * ROW + 20}" width="6" height="42" fill="${C.metalD}"/></g>`;
  }
  // the shingle that blows off, and the new one that goes back on
  const two = GAP.k.map(k => tab(GAP.j, k)).join('');
  if (o.miss > 0 && o.miss < 1) s += `<g transform="translate(${f1(o.miss * 330)},${f1(-o.miss * 250)}) rotate(${f1(o.miss * 55)} ${GAP.c[0]} ${GAP.c[1]})" opacity="${(1 - o.miss * o.miss).toFixed(2)}"><g transform="${RT(Z.sh)}">${two}</g></g>`;
  if (o.fix > 0 && o.fix < 1) s += `<g transform="${RT(Z.sh, (1 - easeOut(o.fix)) * -70)}" opacity="${clamp(o.fix * 3).toFixed(2)}">${two}</g>`;
  return s;
}
/* the legs of the flashing that turn up the wall, behind the siding */
function wallLegs(t, ftin, a) {
  let s = '';
  for (let j = 0; j < NROW; j++) {
    const f = flashQ(t, ftin, j); if (f <= 0) continue;
    const p = P(0, j * ROW + 12, Z.sh), q = P(0, j * ROW + 66, Z.sh);
    s += `<g transform="translate(0,${f1((1 - easeOut(f)) * -40)})" opacity="${(clamp(f * 3) * a).toFixed(2)}"><polygon points="${f1(p[0])},${f1(p[1])} ${f1(q[0])},${f1(q[1])} ${f1(q[0])},${f1(q[1] - 38)} ${f1(p[0])},${f1(p[1] - 38)}" fill="${C.metal}"/><line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(p[0])}" y2="${f1(p[1] - 38)}" stroke="${C.metalS}" stroke-width="3"/></g>`;
  }
  return s;
}

/* ---------- the eave from the front: deck edge, fascia, the lip of the drip edge, gutter ---------- */
function drawEave(e, t) {
  let s = `<rect x="60" y="1400" width="1040" height="78" fill="${C.trim}"/><rect x="60" y="1400" width="1040" height="5" fill="${C.trimD}" opacity=".7"/>`;
  [[60, 464, e.dk0], [524, 316, e.dk1]].forEach(([x, w, q]) => { if (q > 0) s += `<rect x="${x}" y="1390" width="${w}" height="11" fill="${C.osbD}" opacity="${(clamp(q * 3) * e.a).toFixed(2)}"/>`; });
  s += `<polygon points="60,1412 1100,1412 1100,1431 44,1431" fill="${C.gutIn}"/>`;
  if (e.wet > 0.01) s += `<polygon points="56,1417 1100,1417 1100,1431 46,1431" fill="${C.water}" opacity="${e.wet.toFixed(2)}"/><line x1="54" y1="1424" x2="1100" y2="1424" stroke="${C.waterL}" stroke-width="3" stroke-dasharray="26 44" stroke-dashoffset="${f1(-t * 170)}" opacity="${e.wet.toFixed(2)}"/>`;
  s += `<g opacity="${e.a.toFixed(2)}">${drawDripLip(e.drip, e.glint)}</g>`;
  s += `<rect x="42" y="1429" width="1060" height="56" fill="${C.gut}"/><rect x="42" y="1429" width="1060" height="7" fill="#fff"/><rect x="42" y="1456" width="1060" height="3" fill="${C.trimD}"/><rect x="42" y="1477" width="1060" height="8" fill="${C.trimD}"/><rect x="36" y="1425" width="11" height="62" rx="3" fill="${C.trimD}"/>`;
  if (e.sh0 > 0) { const p = P(0, -8, Z.sh); s += `<rect x="${f1(p[0])}" y="${f1(p[1] + (1 - easeOut(e.sh0)) * -46)}" width="${R.sh}" height="8" fill="${C.shD}" opacity="${(clamp(e.sh0 * 3) * e.a).toFixed(2)}"/>`; }
  return s;
}

/* ---------- water ---------- */
/* drops running down the slope, drawn in roof coordinates */
function slideDrops(us, vmax, z, a, t, rate, k = 1) {
  if (a <= 0.01) return '';
  let s = '';
  us.forEach((u, i) => { const cyc = (t * rate + i * 0.381) % 1, v = vmax * (1 - cyc) - 8; s += `<g opacity="${clamp(cyc * 7).toFixed(2)}"><ellipse cx="${u}" cy="${f1(v)}" rx="${5.5 * k}" ry="${12 * k}" fill="${C.water}"/><ellipse cx="${u - 1.5 * k}" cy="${f1(v + 4 * k)}" rx="${1.8 * k}" ry="${4.5 * k}" fill="#fff" opacity=".85"/></g>`; });
  return `<g transform="${RT(z)}" opacity="${a.toFixed(2)}">${s}</g>`;
}
const SH_DROPS = Array.from({ length: 12 }, (_, i) => 48 + ((i * 97) % 330));
function rain(a, t) {
  if (a <= 0.01) return '';
  let s = '';
  for (let i = 0; i < 26; i++) { const x = ((i * 173.3) % 1160) - 30, y = 540 + (((t * 1.3 + i * 0.37) % 1) * 960); s += `<line x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x - 9)}" y2="${f1(y + 50)}" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity="${(0.55 * clamp((y - 560) / 60) * clamp((1480 - y) / 80)).toFixed(2)}"/>`; }
  return `<g opacity="${a.toFixed(2)}">${s}</g>`;
}
/* water running down the wall, onto the flashing, then down the roof beside the wall */
function wallDrops(a, t) {
  if (a <= 0.01) return '';
  let s = '';
  [430, 330, 230, 130].forEach((v0, i) => {
    const cyc = (t * 0.5 + i * 0.27) % 1;
    let p, ry = 11;
    if (cyc < 0.4) { const k = cyc / 0.4; p = P(0, v0, lerp(250, 26, k * k)); p[0] -= 4; }
    else { const k = (cyc - 0.4) / 0.6; p = P(15, lerp(v0, -8, k), Z.sh + 2); ry = 8; }
    s += `<g opacity="${(clamp(cyc * 8) * clamp((1 - cyc) * 12)).toFixed(2)}"><ellipse cx="${f1(p[0])}" cy="${f1(p[1])}" rx="6.5" ry="${ry}" fill="${C.water}"/><ellipse cx="${f1(p[0] - 2)}" cy="${f1(p[1] - 3)}" rx="2" ry="3.5" fill="#fff" opacity=".85"/></g>`;
  });
  return `<g opacity="${a.toFixed(2)}">${s}</g>`;
}
function check(x, y, a, sc) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="31" fill="#fff"/><circle r="26" fill="${C.green}"/><path d="M-12,1 L-3,10 L13,-9" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></g>`;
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
  { n: '1', title: 'The deck', reel: ['Wood panels nailed', 'to the framing.'] },
  { n: '2', title: 'Drip edge', reel: ['Metal at the edge keeps', 'water off the wood.'] },
  { n: '3', title: 'Underlayment', reel: ['A backup layer', 'under the shingles.'] },
  { n: '4', title: 'Shingles', reel: ['Each row overlaps the last,', 'so rain runs off.'] },
  { n: '5', title: 'Flashing', reel: ['Where the roof meets a wall,', 'it steers water away.'] }
];
const HOOK = [{ t: 'What’s under', size: 66 }, { t: 'your shingles?', size: 98, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> your roof has a backup.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29.5;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.521, s1: 3.921, s2: 7.25, s3: 10.57, s4: 13.94, s5: 18.26, fin: 21.6, cta: 26.2, len: 29.5 };
  const strip = seg(t, T.tear0, T.tear0 + 0.35);
  const pre = t < T.tear0 + 0.35;           // the opening: every layer in place, then lifted off
  const missT = T.fin + 0.45, fixT = T.fin + 2.35;

  // when each layer goes on (null = already in place)
  const tin = pre ? { dk: null, ul: null, sh: null, fl: null } : { dk: T.s1 + 0.1, ul: T.s3 + 0.1, sh: T.s4 + 0.1, fl: t < T.s5 ? -1 : T.s5 + 0.15 };
  const drip = pre ? 1 : easeInOut(seg(t, T.s2 + 0.15, T.s2 + 1.05));
  const a = pre ? 1 - strip : 1, lift = pre ? -36 * easeInOut(strip) : 0;
  const o = { miss: pre ? 0 : seg(t, missT, missT + 0.55), fix: pre ? 0 : seg(t, fixT, fixT + 0.4) };
  const rainA = pre ? 1 - strip : seg(t, T.s4 + 1.45, T.s4 + 1.9);

  let layers = drawDeck(t, tin.dk) + drawDripFlange(drip);
  if (pre || t >= T.s3) layers += drawUnderlay(t, tin.ul);
  if (pre || t >= T.s4) layers += drawShingles(t, tin.sh, tin.fl, o);
  let scene = `<g mask="url(#topMask${id})">${drawTallWall(id, wallLegs(t, tin.fl, a))}${drawFraming()}<g opacity="${a.toFixed(2)}" transform="translate(0,${f1(lift)})">${layers}</g></g>`;
  scene += drawLowWall();
  scene += drawEave({ a, dk0: panelQ(t, tin.dk, 0), dk1: panelQ(t, tin.dk, 1), drip, glint: pre ? 0 : seg(t, T.s2 + 1.05, T.s2 + 1.6), sh0: pre || t >= T.s4 ? rowQ(t, tin.sh, 0) : 0, wet: Math.max(rainA, pre ? 0 : seg(t, T.s2 + 1.7, T.s2 + 2.0) * (1 - seg(t, T.s3 - 0.2, T.s3 + 0.2))) }, t);

  // water: a few drops off the drip edge in step 2, rain from step 4 on, and down the wall in step 5
  scene += slideDrops([150, 330, 520, 690], 250, Z.drip + 1, pre ? 0 : seg(t, T.s2 + 1.15, T.s2 + 1.4) * (1 - seg(t, T.s3 - 0.15, T.s3 + 0.1)), t, 0.8, 1.35);
  // step 2: a pulse around the new metal edge
  const dp = pre ? 0 : seg(t, T.s2 + 1.0, T.s2 + 1.3) * (1 - seg(t, T.s3 - 0.4, T.s3 - 0.1));
  if (dp > 0.01) scene += `<rect x="46" y="1352" width="806" height="78" rx="16" fill="none" stroke="${C.orange}" stroke-width="7" opacity="${(dp * (0.65 + 0.35 * Math.sin((t - T.s2) * 7))).toFixed(2)}"/>`;
  scene += slideDrops(SH_DROPS, 468, Z.sh + 1, rainA, t, 0.42) + rain(rainA * 0.8, t);
  scene += wallDrops(pre ? 0 : seg(t, T.s5 + 1.5, T.s5 + 1.8), t);

  // markers
  let ov = '';
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.3);
    [BP[1], BP[3], BP[4], BP[5]].forEach(([x, y], i) => { const p = easeBack(seg(t, 0.5 + i * 0.14, 0.85 + i * 0.14)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(x, y, '?', 30, qa * clamp(p * 2), Math.max(0.001, p) * pulse); });
  } else {
    const at = [T.s1 + 1.0, T.s2 + 0.9, T.s3 + 1.0, T.s4 + 1.0, T.s5 + 1.0];
    at.forEach((a0, i) => { const p = seg(t, a0, a0 + 0.35); if (p > 0) ov += badge(BP[i + 1][0], BP[i + 1][1], String(i + 1), 30, clamp(p * 2), Math.max(0.001, easeBack(p))); });
    // the missing shingle: a ring around the gap, then a check when it is fixed
    const rp = seg(t, missT + 0.35, missT + 0.7) * (1 - seg(t, fixT, fixT + 0.3));
    if (rp > 0.01) ov += `<ellipse cx="${GAP.c[0]}" cy="${GAP.c[1]}" rx="${f1(112 + 6 * Math.sin(t * 7))}" ry="${f1(48 + 4 * Math.sin(t * 7))}" fill="none" stroke="${C.orange}" stroke-width="8" opacity="${rp.toFixed(2)}"/>`;
    const cp = seg(t, fixT + 0.4, fixT + 0.75);
    ov += check(GAP.c[0] + 128, GAP.c[1] - 26, clamp(cp * 2), Math.max(0.001, easeBack(cp)));
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.45, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.s5, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: 72 }, { t: s.reel[0], size: 44, w: 500, gap: 30, c: '#E8ECF7', indent: false }, { t: s.reel[1], size: 44, w: 500, gap: 10, c: '#E8ECF7', indent: false }], { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: 'Missing a shingle?', size: 60 }, { t: 'Fix it fast.', size: 88, gap: 6, c: C.hint }, { t: 'The underlayment is only a backup.', size: 40, w: 500, gap: 22, c: '#E8ECF7' }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const sc = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1572) scale(${sc})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="39" fill="${C.orange}">Save + send to a homeowner</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + scene + ov + cards + cta;
  stage(W, H, inner, id);
};
