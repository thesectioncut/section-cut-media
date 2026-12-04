/* The Section Cut — Day 6 AM scene: Why is there steel inside concrete? Squeeze, pull, a loaded beam, steel where it stretches
   (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. A cut along a small concrete bridge: bank | abutment | beam over a creek | abutment | bank,
   with a mixer truck for the load. The road and the top of the beam are at y = 1040.
   Steps 1 and 2 are a test on a block of concrete, shown in a panel above the bridge.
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
  water: '#3FA9EC', waterL: '#C9EBFD', panel: '#F7FAFD'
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
const R = 1040;                                   // road, and the top of the beam
const BD = 130;                                   // depth of the beam
const BX0 = 150, BX1 = 930;                       // ends of the beam
const SUP0 = 215, SUP1 = 865;                     // where it rests on the abutments
const BAR = R + 100;                              // the steel bar, near the bottom
const WATER = 1392, BED = 1450;
const PAN = { x: 150, y: 580, w: 780, h: 336 };   // the test panel
const PAN_K = 1.18, PAN_DY = 54;                    // the panel is drawn at 780 x 336, then enlarged and moved down
const BLK = { cx: 630, y0: 694, y1: 820, hw: 110 };
const GA = { x: 206, w: 36, y0: 636, y1: 846 };     // the force meter
const ZB = { cx: 540, cy: 1346, r: 140 };         // the close-up in the payoff
/* how far the beam hangs at x when it sags d at the middle */
const sagAt = (x, d) => { const u = (x - SUP0) / (SUP1 - SUP0); return u <= 0 || u >= 1 ? 0 : d * Math.sin(Math.PI * u); };

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <clipPath id="zoom${id}"><circle cx="${ZB.cx}" cy="${ZB.cy}" r="${ZB.r}"/></clipPath>
  <clipPath id="meter${id}"><rect x="${GA.x}" y="${GA.y0}" width="${GA.w}" height="${GA.y1 - GA.y0}" rx="${GA.w / 2}"/></clipPath>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}

function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

/* ---------- the fixed setting: banks, abutments, the creek ---------- */
const PEBBLES = (() => { const r = rng(7), out = []; for (let i = 0; i < 230; i++) { const x = r() * 1080, y = R + 30 + r() * 880; if (x > BX0 - 6 && x < BX1 + 6 && y < BED + 14) continue; out.push({ x, y, r: 2.5 + r() * 6.5, l: r() > 0.5 }); } return out; })();
const ABSPECK = (() => { const r = rng(61), out = []; for (let i = 0; i < 90; i++) { const left = i % 2 === 0; out.push({ x: (left ? BX0 : 800) + 10 + r() * 110, y: R + BD + 10 + r() * 300, r: 1.6 + r() * 2.6, l: r() > 0.5 }); } return out; })();
function drawGround(t) {
  // far hills behind the creek
  let s = `<ellipse cx="330" cy="${WATER + 30}" rx="330" ry="150" fill="${C.hill}" opacity="0.75"/><ellipse cx="760" cy="${WATER + 40}" rx="300" ry="118" fill="${C.hillD}" opacity="0.7"/>`;
  // water
  s += `<rect x="${BX0}" y="${WATER}" width="${BX1 - BX0}" height="${BED - WATER + 4}" fill="${C.water}"/><rect x="${BX0}" y="${WATER}" width="${BX1 - BX0}" height="6" fill="${C.waterL}"/>`;
  for (let i = 0; i < 6; i++) { const x = 300 + ((i * 97 + t * 26) % 470), y = WATER + 18 + (i % 3) * 13; s += `<rect x="${f1(x)}" y="${y}" width="${28 + (i % 2) * 14}" height="5" rx="2.5" fill="${C.waterL}" opacity="0.8"/>`; }
  // soil: the two banks and the creek bed
  s += `<rect x="-20" y="${R}" width="${BX0 + 20}" height="900" fill="${C.soil}"/><rect x="${BX1}" y="${R}" width="200" height="900" fill="${C.soil}"/><rect x="-20" y="${BED}" width="1120" height="500" fill="${C.soil}"/>`;
  for (const p of PEBBLES) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`;
  // the road on each bank
  for (const x of [-20, BX1]) s += `<rect x="${x}" y="${R}" width="${BX0 + 20}" height="20" fill="${C.asphalt}"/><rect x="${x}" y="${R}" width="${BX0 + 20}" height="6" fill="${C.slateL}"/><rect x="${x}" y="${R + 20}" width="${BX0 + 20}" height="10" fill="#A39584"/>`;
  // abutments
  for (const x of [BX0, 800]) s += `<rect x="${x}" y="${R + BD}" width="130" height="340" fill="${C.concrete}"/><rect x="${x}" y="${R + BD}" width="130" height="7" fill="${C.concreteL}"/><rect x="${x + 2.5}" y="${R + BD + 2.5}" width="125" height="335" fill="none" stroke="${C.concreteD}" stroke-width="5"/>`;
  for (const p of ABSPECK) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.concreteL : C.concreteD}"/>`;
  // bearing pads
  s += `<rect x="${SUP0 - 34}" y="${R + BD - 5}" width="68" height="10" rx="3" fill="${C.slate}"/><rect x="${SUP1 - 34}" y="${R + BD - 5}" width="68" height="10" rx="3" fill="${C.slate}"/>`;
  return s;
}

/* ---------- the beam, cut open. d: how far it sags in the middle ---------- */
const BSPECK = (() => { const r = rng(88), out = []; for (let i = 0; i < 150; i++) out.push({ x: BX0 + 10 + r() * (BX1 - BX0 - 20), y: 12 + r() * (BD - 24), r: 1.6 + r() * 2.8, l: r() > 0.5 }); return out; })();
function edge(y, d, x0 = BX0, x1 = BX1, step = 15) { const p = []; for (let x = x0; x <= x1 + 0.1; x += step) p.push([x, y + sagAt(x, d)]); return p; }
const ptsStr = a => a.map(p => `${f1(p[0])},${f1(p[1])}`).join(' ');
/* tintT, tintB: 0..1 show where it is squeezed (green, top) and where it is stretched (red, bottom) */
function drawBeam(d, tintT = 0, tintB = 0) {
  const top = edge(R, d), bot = edge(R + BD, d);
  let s = `<polygon points="${ptsStr(top.concat(bot.slice().reverse()))}" fill="${C.concrete}"/>`;
  const band = (ya, yb, col, a) => (a > 0.01 ? `<polygon points="${ptsStr(edge(ya, d, SUP0 + 30, SUP1 - 30).concat(edge(yb, d, SUP0 + 30, SUP1 - 30).reverse()))}" fill="${col}" opacity="${(0.3 * a).toFixed(2)}"/>` : '');
  s += band(R + 6, R + 46, C.green, tintT) + band(R + BD - 50, R + BD - 5, C.hot, tintB);
  for (const p of BSPECK) s += `<circle cx="${f1(p.x)}" cy="${f1(R + p.y + sagAt(p.x, d))}" r="${f1(p.r)}" fill="${p.l ? C.concreteL : C.concreteD}"/>`;
  s += `<polyline points="${ptsStr(edge(R + 3.5, d))}" fill="none" stroke="${C.concreteL}" stroke-width="7"/>`;
  s += `<polygon points="${ptsStr(edge(R + 2.5, d, BX0 + 2.5, BX1 - 2.5).concat(edge(R + BD - 2.5, d, BX0 + 2.5, BX1 - 2.5).reverse()))}" fill="none" stroke="${C.concreteD}" stroke-width="5" stroke-linejoin="round"/>`;
  return s;
}
/* the steel bar: a ribbed bar near the bottom with a hook at each end. rev 0..1 slides it in from the left; glow 0..1 */
function drawBar(d, rev, glow = 0, a = 1) {
  if (rev <= 0.002 || a <= 0.01) return '';
  const x0 = 186, x1 = 894, xe = lerp(x0, x1, clamp(rev));
  const pts = [[x0, BAR - 46], [x0, BAR - 16], [x0 + 4, BAR - 5], [x0 + 16, BAR]];
  for (let x = x0 + 30; x <= x1 - 30; x += 15) pts.push([x, BAR + sagAt(x, d)]);
  pts.push([x1 - 16, BAR], [x1 - 4, BAR - 5], [x1, BAR - 16], [x1, BAR - 46]);
  const vis = pts.filter(p => p[0] <= xe + 0.1);
  if (vis.length < 2) return '';
  const line = ptsStr(vis);
  let s = '';
  if (glow > 0.01) s += `<polyline points="${line}" fill="none" stroke="${C.orange}" stroke-width="27" stroke-linecap="round" stroke-linejoin="round" opacity="${(0.55 * glow).toFixed(2)}"/>`;
  s += `<polyline points="${line}" fill="none" stroke="${C.steel}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>`;
  for (let x = x0 + 34; x <= Math.min(xe, x1 - 34); x += 21) { const y = BAR + sagAt(x, d); s += `<line x1="${f1(x - 3)}" y1="${f1(y - 6)}" x2="${f1(x + 3)}" y2="${f1(y + 6)}" stroke="${C.steelL}" stroke-width="3.5" stroke-linecap="round"/>`; }
  return `<g opacity="${a.toFixed(2)}">${s}</g>`;
}
/* little chairs under the bar: p 0..1 */
const CHAIRS = [262, 373, 484, 596, 707, 818];
function drawChairs(d, p) {
  if (p <= 0.01) return '';
  let s = '';
  CHAIRS.forEach((x, i) => {
    const q = easeBack(seg(p, i * 0.1, 0.5 + i * 0.1)); if (q <= 0.01) return;
    const y = sagAt(x, d), yb = R + BD - 5 + y, yt = BAR + 8 + y;
    s += `<g transform="translate(${x},${f1(yb)}) scale(${Math.max(0.001, q).toFixed(3)}) translate(${-x},${f1(-yb)})"><path d="M${x - 13},${f1(yb)} L${x - 6},${f1(yt)} L${x + 6},${f1(yt)} L${x + 13},${f1(yb)}" fill="#fff" stroke="${C.orangeD}" stroke-width="4" stroke-linejoin="round"/></g>`;
  });
  return s;
}
/* a crack rising from the bottom of the beam at x. h: how high it reaches, p 0..1 */
function crack(x, h, d, p) {
  if (p <= 0.01) return '';
  const y0 = R + BD + sagAt(x, d), n = 6, pts = [];
  for (let i = 0; i <= n; i++) pts.push([x + (i === 0 ? 0 : (i % 2 ? -8 : 7)), y0 - (h * p) * i / n]);
  // wider at the bottom, where it opens first
  return `<polyline points="${ptsStr(pts.slice(0, 3))}" fill="none" stroke="${C.steel}" stroke-width="${f1(5 + 5 * p)}" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${ptsStr(pts)}" fill="none" stroke="${C.steel}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
}
/* a fat arrow from (x0,y) to (x1,y) with a white edge */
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

/* ---------- the load: a mixer truck, wheels on y ---------- */
function drawTruck(x, y, t) {
  if (x < -200 || x > 1280) return '';
  const K = 1.25, rot = (x / (23 * K)) * 180 / Math.PI, drum = (t * 150) % 360;
  const wheel = wx => `<g transform="translate(${wx},-23)"><circle r="23" fill="${C.navy}"/><circle r="10" fill="${C.metal}"/><g transform="rotate(${f1(rot)})" stroke="${C.metalD}" stroke-width="3"><line x1="-9" y1="0" x2="9" y2="0"/><line x1="0" y1="-9" x2="0" y2="9"/></g></g>`;
  // the drum, with stripes that go round
  let stripes = '';
  for (let i = 0; i < 4; i++) { const u = ((drum / 360 + i / 4) % 1), sx = -70 + u * 140; stripes += `<path d="M${f1(sx - 12)},-46 Q${f1(sx + 6)},0 ${f1(sx - 12)},46" fill="none" stroke="#fff" stroke-width="7" opacity="0.75"/>`; }
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${K})">
    <polygon points="-112,-58 -70,-58 -88,-96" fill="${C.slate}"/>
    <g transform="translate(-34,-104) rotate(-11)"><clipPath id="drumC"><ellipse rx="80" ry="45"/></clipPath><ellipse rx="80" ry="45" fill="${C.orange}"/><g clip-path="url(#drumC)">${stripes}<rect x="-80" y="22" width="160" height="30" fill="${C.orangeD}" opacity="0.45"/></g><polygon points="-76,-16 -104,-34 -104,6 -76,16" fill="${C.orangeD}"/></g>
    <polygon points="-124,-150 -92,-150 -100,-122 -116,-122" fill="${C.slate}"/>
    <rect x="-124" y="-60" width="246" height="20" rx="6" fill="${C.slate}"/>
    <path d="M52,-60 L52,-128 Q52,-140 64,-140 L94,-140 Q104,-140 109,-130 L122,-100 Q124,-96 124,-90 L124,-60 Z" fill="${C.teal}"/>
    <path d="M70,-126 L92,-126 Q98,-126 101,-120 L112,-96 L70,-96 Z" fill="#DDF0FC"/>
    <rect x="112" y="-70" width="16" height="14" rx="4" fill="${C.metalD}"/>
    ${wheel(-86)}${wheel(-36)}${wheel(84)}</g>`;
}

/* ---------- labels ---------- */
function label(id, x, y, text, a, sc, opt = {}) {
  if (a <= 0.01) return '';
  const size = opt.size ?? 26, w = opt.w ?? (text.length * size * 0.56 + 44), h = size * 1.7;
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${opt.fill ?? '#fff'}" ${opt.fill ? 'stroke="#fff" stroke-width="3"' : `stroke="${C.navy}" stroke-width="3"`} filter="url(#soft${id})"/><text x="0" y="${size * 0.35}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${opt.c ?? C.navy}">${esc(text)}</text></g>`;
}
function check(x, y, a, sc) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="31" fill="#fff"/><circle r="26" fill="${C.green}"/><path d="M-12,1 L-3,10 L13,-9" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

/* ---------- steps 1 and 2: the test panel ---------- */
const KSPECK = (() => { const r = rng(31), out = []; for (let i = 0; i < 46; i++) out.push({ x: BLK.cx - BLK.hw + 10 + r() * (2 * BLK.hw - 20), y: BLK.y0 + 10 + r() * (BLK.y1 - BLK.y0 - 20), r: 1.8 + r() * 2.8, l: r() > 0.5 }); return out; })();
const JAG = [[6, 0], [-8, 0.24], [10, 0.46], [-10, 0.72], [4, 1]];           // the break line through the block
function gauge(id, frac, marks) {
  const G = GA, h = G.y1 - G.y0, yl = f => G.y1 - h * clamp(f);
  let s = `<rect x="${G.x}" y="${G.y0}" width="${G.w}" height="${h}" rx="${G.w / 2}" fill="${C.board}"/>`;
  if (frac > 0.004) s += `<g clip-path="url(#meter${id})"><rect x="${G.x}" y="${f1(yl(frac))}" width="${G.w}" height="${f1(G.y1 - yl(frac) + 2)}" fill="${C.orange}"/></g>`;
  s += `<rect x="${G.x}" y="${G.y0}" width="${G.w}" height="${h}" rx="${G.w / 2}" fill="none" stroke="${C.metalD}" stroke-width="4"/>`;
  for (const m of marks) { if (m.a <= 0.01) continue; const y = yl(m.f); s += `<g opacity="${m.a.toFixed(2)}"><line x1="${G.x - 9}" y1="${f1(y)}" x2="${G.x + G.w + 9}" y2="${f1(y)}" stroke="${m.col}" stroke-width="7" stroke-linecap="round"/><text x="${G.x + G.w + 20}" y="${f1(y + 9)}" font-family="${FONT}" font-weight="700" font-size="25" fill="${m.col}">${m.t}</text></g>`; }
  s += `<text x="${G.x + G.w / 2}" y="${G.y1 + 40}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="23" fill="${C.navy}" letter-spacing="2">FORCE</text>`;
  return s;
}
/* press 0..1: the plates squeeze. pull 0..1: the grips pull. split 0..1: the two halves part */
function block(press, pull, split, t) {
  const B = BLK, sq = 3 * press, dx = 26 * easeOut(split) + 2 * pull * (1 - split);
  const yt = B.y0 + sq, yb = B.y1, xl = B.cx - B.hw, xr = B.cx + B.hw;
  const jag = JAG.map(([ox, f]) => [B.cx + ox, lerp(yt, yb, f)]);
  const half = (side) => {
    const sh = side * dx, pts = side < 0 ? [[xl, yt]].concat(jag, [[xl, yb]]) : [[xr, yt]].concat(jag, [[xr, yb]]);
    let s = `<polygon points="${ptsStr(pts.map(p => [p[0] + sh, p[1]]))}" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="5" stroke-linejoin="round"/>`;
    for (const p of KSPECK) { const left = p.x < B.cx - 12, right = p.x > B.cx + 12; if ((side < 0 && left) || (side > 0 && right)) s += `<circle cx="${f1(p.x + sh)}" cy="${f1(p.y + sq * 0.5)}" r="${f1(p.r)}" fill="${p.l ? C.concreteL : C.concreteD}"/>`; }
    return s;
  };
  let s = half(-1) + half(1);
  if (split < 0.01) s += `<rect x="${B.cx - 16}" y="${f1(yt + 3)}" width="32" height="${f1(yb - yt - 6)}" fill="${C.concrete}"/>`;   // one solid block until it breaks
  else s += `<polyline points="${ptsStr(jag.map(p => [p[0] - dx, p[1]]))}" fill="none" stroke="${C.steel}" stroke-width="5" stroke-linejoin="round"/><polyline points="${ptsStr(jag.map(p => [p[0] + dx, p[1]]))}" fill="none" stroke="${C.steel}" stroke-width="5" stroke-linejoin="round"/>`;
  return s;
}
function panel(id, t, T) {
  const pin = seg(t, T.s1 - 0.05, T.s1 + 0.3), pout = 1 - seg(t, T.s3 - 0.05, T.s3 + 0.25);
  if (pin <= 0 || pout <= 0) return '';
  const P = PAN, B = BLK, two = t >= T.s2;
  // step 1: squeeze
  const press = two ? 1 - seg(t, T.s2, T.s2 + 0.3) : easeOut(seg(t, T.s1 + 0.35, T.s1 + 1.3));
  const plateA = two ? 1 - seg(t, T.s2 + 0.05, T.s2 + 0.35) : seg(t, T.s1 + 0.1, T.s1 + 0.35);
  // step 2: pull
  const gripA = seg(t, T.s2 + 0.25, T.s2 + 0.5);
  const pull = seg(t, T.s2 + 0.5, T.s2 + 1.25), split = seg(t, T.s2 + 1.25, T.s2 + 1.6);
  const FS = 0.88, FP = 0.088;      // the pull that breaks it is about a tenth of the squeeze it takes
  const frac = two ? Math.max(FS * (1 - easeOut(seg(t, T.s2, T.s2 + 0.35))), FP * easeInOut(pull) * (1 - easeOut(seg(t, T.s2 + 1.25, T.s2 + 1.55)))) : FS * easeOut(seg(t, T.s1 + 0.35, T.s1 + 1.3));
  const marks = [{ f: FS, a: seg(t, T.s1 + 1.3, T.s1 + 1.5), col: C.green, t: 'squeeze' }, { f: FP, a: seg(t, T.s2 + 1.25, T.s2 + 1.4), col: C.hot, t: 'pull' }];
  let s = `<rect x="${P.x}" y="${P.y}" width="${P.w}" height="${P.h}" rx="40" fill="${C.panel}" stroke="${C.navy}" stroke-width="4" filter="url(#shadow${id})"/>`;
  s += gauge(id, frac, marks);
  // the press: two plates
  if (plateA > 0.01) {
    const ty = B.y0 - 26 + 3 * press - 16 * (1 - plateA);
    s += `<g opacity="${plateA.toFixed(2)}"><rect x="${B.cx - 136}" y="${f1(ty)}" width="272" height="26" rx="7" fill="${C.slate}"/><rect x="${B.cx - 136}" y="${B.y1}" width="272" height="26" rx="7" fill="${C.slate}"/></g>`;
    const pu = 4 * Math.sin(t * 9) * press;
    s += varrow(B.cx, P.y + 20 + pu, ty - 3, C.orange, plateA) + varrow(B.cx, P.y + P.h - 14 - pu, B.y1 + 29, C.orange, plateA);
  }
  s += block(press, pull, split, t);
  // the grips and the pull
  if (gripA > 0.01) {
    const dx = 26 * easeOut(split) + 2 * pull * (1 - split), pu = 5 * Math.sin(t * 10) * (1 - split);
    const grip = (side) => { const x = B.cx + side * (B.hw + dx + 4); return `<rect x="${f1(x - 12)}" y="${B.y0 + 22}" width="24" height="${B.y1 - B.y0 - 44}" rx="7" fill="${C.slate}"/>`; };
    s += `<g opacity="${gripA.toFixed(2)}">${grip(-1)}${grip(1)}</g>`;
    s += harrow(B.cx - B.hw - dx - 22, B.cx - B.hw - dx - 96 - pu, (B.y0 + B.y1) / 2, C.orange, gripA) + harrow(B.cx + B.hw + dx + 22, B.cx + B.hw + dx + 96 + pu, (B.y0 + B.y1) / 2, C.orange, gripA);
  }
  // results
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p))]; };
  let [a, sc] = pop(T.s1 + 1.45); const o1 = 1 - seg(t, T.s2 - 0.05, T.s2 + 0.2);
  s += label(id, 834, 664, 'strong', a * o1, sc, { fill: C.green, c: '#fff', size: 28, w: 150 }) + check(834, 757, a * o1, sc);
  [a, sc] = pop(T.s2 + 1.35); s += label(id, B.cx, 640, 'it cracks', a, sc, { fill: C.hot, c: '#fff', size: 28, w: 176 });
  [a, sc] = pop(T.s2 + 1.95); s += label(id, B.cx, 882, 'about 10x weaker', a, sc, { size: 26, w: 290 });
  // which step
  const bp = two ? seg(t, T.s2, T.s2 + 0.3) : seg(t, T.s1 + 0.2, T.s1 + 0.5);
  s += badge(P.x + 8, P.y + 8, two ? '2' : '1', 30, clamp(bp * 2), Math.max(0.001, easeBack(bp)));
  const k = lerp(0.9, 1, easeOut(pin));
  return `<g opacity="${(clamp(pin * 1.6) * pout).toFixed(2)}" transform="translate(${P.x + P.w / 2},${P.y + P.h / 2 + PAN_DY}) scale(${(k * PAN_K).toFixed(3)}) translate(${-(P.x + P.w / 2)},${-(P.y + P.h / 2)})">${s}</g>`;
}

/* ---------- the payoff close-up: the bar on a chair, then the concrete goes in ---------- */
const ZSPECK = (() => { const r = rng(17), out = []; for (let i = 0; i < 60; i++) out.push({ x: ZB.cx - ZB.r + r() * 2 * ZB.r, y: ZB.cy - ZB.r + r() * (ZB.r + 72), r: 2.4 + r() * 3.6, l: r() > 0.5 }); return out; })();
function zoom(id, p, fill, t, d) {
  if (p <= 0.01) return '';
  const Z = ZB, sc = Math.max(0.001, easeBack(p)), form = Z.cy + 76, by = Z.cy - 30, lvl = lerp(form, Z.cy - Z.r - 6, easeInOut(fill));
  let s = `<circle cx="${Z.cx}" cy="${Z.cy}" r="${Z.r}" fill="#EEF6FC"/>`;
  s += `<g clip-path="url(#zoom${id})">`;
  if (fill > 0.005) {
    s += `<rect x="${Z.cx - Z.r}" y="${f1(lvl)}" width="${2 * Z.r}" height="${f1(form - lvl)}" fill="${C.concrete}"/><rect x="${Z.cx - Z.r}" y="${f1(lvl)}" width="${2 * Z.r}" height="6" fill="${C.concreteL}"/>`;
    for (const q of ZSPECK) if (q.y > lvl + 8 && q.y < form - 6) s += `<circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="${f1(q.r)}" fill="${q.l ? C.concreteL : C.concreteD}"/>`;
  }
  // the form under it
  s += `<rect x="${Z.cx - Z.r}" y="${form}" width="${2 * Z.r}" height="80" fill="${C.pine}"/><rect x="${Z.cx - Z.r}" y="${form}" width="${2 * Z.r}" height="7" fill="${C.pineL}"/><rect x="${Z.cx - 70}" y="${form + 26}" width="120" height="4" rx="2" fill="${C.pineD}" opacity=".5"/>`;
  // the chair
  s += `<path d="M${Z.cx - 46},${form} L${Z.cx - 20},${by + 20} Q${Z.cx},${by + 34} ${Z.cx + 20},${by + 20} L${Z.cx + 46},${form}" fill="none" stroke="#fff" stroke-width="19" stroke-linejoin="round" stroke-linecap="round"/><path d="M${Z.cx - 46},${form} L${Z.cx - 20},${by + 20} Q${Z.cx},${by + 34} ${Z.cx + 20},${by + 20} L${Z.cx + 46},${form}" fill="none" stroke="${C.orangeD}" stroke-width="11" stroke-linejoin="round" stroke-linecap="round"/>`;
  // the bar
  s += `<rect x="${Z.cx - Z.r}" y="${by - 15}" width="${2 * Z.r}" height="30" fill="${C.steel}"/>`;
  for (let x = Z.cx - Z.r + 12; x < Z.cx + Z.r; x += 30) s += `<line x1="${x - 5}" y1="${by - 12}" x2="${x + 5}" y2="${by + 12}" stroke="${C.steelL}" stroke-width="6" stroke-linecap="round"/>`;
  s += `</g><circle cx="${Z.cx}" cy="${Z.cy}" r="${Z.r}" fill="none" stroke="#fff" stroke-width="12"/><circle cx="${Z.cx}" cy="${Z.cy}" r="${Z.r + 6}" fill="none" stroke="${C.navy}" stroke-width="4"/>`;
  // where it is on the beam
  const yb = R + BD - 14 + sagAt(Z.cx, d);
  const lead = `<line x1="${Z.cx}" y1="${f1(yb + 22)}" x2="${Z.cx}" y2="${Z.cy - Z.r - 8}" stroke="${C.navy}" stroke-width="5" stroke-dasharray="3 11" stroke-linecap="round" opacity="${clamp(p * 2).toFixed(2)}"/>`;
  return lead + `<g transform="translate(${Z.cx},${Z.cy}) scale(${sc.toFixed(3)}) translate(${-Z.cx},${-Z.cy})" opacity="${clamp(p * 2).toFixed(2)}" filter="url(#shadow${id})">${s}</g>`;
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
  { n: '1', title: 'Squeeze it', reel: ['Squeeze concrete, and', 'it’s incredibly strong.'] },
  { n: '2', title: 'Pull on it', reel: ['Pull on it, and it cracks.', 'About 10x weaker.'] },
  { n: '3', title: 'Load a beam', reel: ['The top gets squeezed.', 'The bottom gets stretched.'] },
  { n: '4', title: 'Add steel', reel: ['Steel bars go where it', 'stretches. Steel takes the pull.'] }
];
const HOOK = [{ t: 'Why is there steel', size: 66 }, { t: 'inside concrete?', size: 92, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> concrete has a weak side.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29.39;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 4.598, s1: 4.948, s2: 7.726, s3: 11.358, s4: 16.548, fin: 20.474, cta: 25.892, len: 29.39 };
  const pre = t < T.s1;

  // the truck: in during the hook, away for the test, back for step 3
  const tx = t < T.tear0 ? lerp(-200, 540, easeOut(seg(t, -0.35, 1.05)))
    : (t < T.s3 ? 540 + 760 * easeIn(seg(t, T.tear0, T.tear0 + 0.7)) : lerp(-200, 540, easeInOut(seg(t, T.s3 + 0.15, T.s3 + 1.45))));
  const onSpan = clamp(Math.sin(Math.PI * clamp((tx - SUP0) / (SUP1 - SUP0))));
  // the steel
  const barIn = easeInOut(seg(t, T.s4 + 0.25, T.s4 + 1.15));
  const barA = t < T.s3 ? 1 - seg(t, T.tear0, T.tear0 + 0.35) : 1;
  const barRev = t < T.s3 ? 1 : barIn;
  const hasSteel = t < T.tear0 || barIn > 0.5;
  // the cracks in the plain beam
  const cr = easeOut(seg(t, T.s3 + 3.35, T.s3 + 4.2)) * (1 - seg(t, T.s4 + 0.3, T.s4 + 0.95));
  // how far the beam sags under the truck
  const stiff = t < T.s3 ? 5 : lerp(lerp(15, 30, easeOut(seg(t, T.s3 + 3.35, T.s3 + 4.2))), 6, barIn);
  const shake = cr > 0.02 && cr < 0.98 && t < T.s4 ? 2.4 * Math.sin(t * 50) * (1 - cr) : 0;
  const d = stiff * onSpan + shake;
  const tintOut = 1 - seg(t, T.s4 + 0.3, T.s4 + 0.8), tintT = seg(t, T.s3 + 1.6, T.s3 + 1.95) * tintOut, tintB = seg(t, T.s3 + 2.85, T.s3 + 3.2) * tintOut;

  let scene = drawGround(t) + drawBeam(d, tintT, tintB);
  scene += crack(540, 92, d, cr) + crack(462, 58, d, seg(cr, 0.3, 1)) + crack(617, 62, d, seg(cr, 0.45, 1));
  const sweep = pre ? seg(t, 2.5, 4.3) : 0, glowT = seg(t, T.s4 + 1.75, T.s4 + 2.1) * (1 - seg(t, T.fin + 0.1, T.fin + 0.5));
  const glow = Math.max(pre ? Math.sin(Math.PI * sweep) * 0.9 : 0, seg(t, T.s4 + 0.25, T.s4 + 0.5) * (1 - seg(t, T.s4 + 1.15, T.s4 + 1.5)), glowT * (0.75 + 0.25 * Math.sin(t * 8)));
  scene += drawChairs(d, seg(t, T.fin + 0.25, T.fin + 1.35)) + drawBar(d, barRev, glow, barA);
  scene += drawTruck(tx, R + sagAt(tx, d), t);

  // markers
  let ov = '';
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.3);
    [[330, BAR - 44], [760, BAR - 44]].forEach(([x, y], i) => { const q = easeBack(seg(t, 0.55 + i * 0.16, 0.9 + i * 0.16)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(x, y + sagAt(x, d), '?', 30, qa * clamp(q * 2), Math.max(0.001, q) * pulse); });
    const lq = seg(t, 1.25, 1.6);
    ov += label(id, 540, R + BD + 66, 'steel bar (rebar)', clamp(lq * 2) * qa, Math.max(0.001, easeBack(lq)), { size: 30, w: 330 });
    if (lq > 0) ov += `<line x1="540" y1="${R + BD + 36}" x2="540" y2="${BAR + 14}" stroke="${C.navy}" stroke-width="5" stroke-linecap="round" opacity="${(clamp(lq * 2) * qa).toFixed(2)}"/>`;
  } else {
    ov += panel(id, t, T);
    // step 3: the plain beam under load
    const o3 = 1 - seg(t, T.s4 + 0.1, T.s4 + 0.4);
    let [a, sc, p] = pop(T.s3 + 1.2); ov += label(id, 166, R - 52, 'no steel', a * o3, sc, { size: 29, w: 172 });
    [a, sc, p] = pop(T.s3 + 0.35); if (p > 0) ov += badge(292, R + 70 + sagAt(292, d), '3', 30, a, sc);
    const sqA = seg(t, T.s3 + 1.7, T.s3 + 2.0) * o3, stA = seg(t, T.s3 + 2.95, T.s3 + 3.25) * o3, pu = 5 * Math.sin(t * 9);
    ov += harrow(402 - pu, 510 - pu, R + 27 + sagAt(456, d), C.green, sqA) + harrow(678 + pu, 570 + pu, R + 27 + sagAt(624, d), C.green, sqA);
    ov += harrow(510 - pu, 402 - pu, R + BD - 28 + sagAt(456, d), C.hot, stA) + harrow(570 + pu, 678 + pu, R + BD - 28 + sagAt(624, d), C.hot, stA);
    [a, sc] = pop(T.s3 + 1.8); ov += label(id, 842, R - 52, 'squeezed', a * o3, sc, { fill: C.green, c: '#fff', size: 29, w: 188 });
    [a, sc] = pop(T.s3 + 3.05); ov += label(id, 720, R + BD + 80, 'stretched', a * o3, sc, { fill: C.hot, c: '#fff', size: 29, w: 192 });
    [a, sc] = pop(T.s3 + 3.75); ov += label(id, 372, R + BD + 80, 'it cracks', a * o3, sc * (1 + 0.04 * Math.sin(t * 12)), { fill: C.hot, c: '#fff', size: 29, w: 180 });
    // step 4: the steel
    [a, sc, p] = pop(T.s4 + 1.0); if (p > 0) ov += badge(806, BAR - 46 + sagAt(806, d), '4', 30, a, sc);
    const o4 = 1 - seg(t, T.fin + 0.1, T.fin + 0.4);
    const pa = seg(t, T.s4 + 1.8, T.s4 + 2.1) * o4;
    ov += harrow(500 - pu, 372 - pu, R + BD + 32 + sagAt(540, d), C.orange, pa) + harrow(580 + pu, 708 + pu, R + BD + 32 + sagAt(540, d), C.orange, pa);
    [a, sc] = pop(T.s4 + 1.9); ov += label(id, 540, R + BD + 100, 'steel takes the pull', a * o4, sc, { size: 30, w: 366 });
    [a, sc] = pop(T.s4 + 2.3); ov += check(728, R - 186, a, sc);
    // payoff: the chairs, close up
    ov += zoom(id, seg(t, T.fin + 0.55, T.fin + 0.95), seg(t, T.fin + 3.35, T.fin + 4.5), t, d);
    const zl = (a0, x, y, text, opt) => { const [za, zs] = pop(a0); return label(id, x, y, text, za, zs, opt); };
    ov += zl(T.fin + 1.0, ZB.cx + 176, ZB.cy - 66, 'rebar', { size: 29, w: 128 }) + zl(T.fin + 1.3, ZB.cx - 180, ZB.cy + 40, 'chair', { size: 29, w: 124, fill: C.orangeD, c: '#fff' });
    ov += zl(T.fin + 4.4, ZB.cx + 186, ZB.cy + 40, 'inside', { size: 29, w: 136, fill: C.green, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: 'Rebar sits on chairs', size: 64 }, { t: 'before the pour,', size: 64, gap: 4 }, { t: 'so it ends up inside the concrete.', size: 44, gap: 24, c: C.hint }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const sc = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${sc})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a builder</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + scene + ov + cards + cta;
  stage(W, H, inner, id);
};
