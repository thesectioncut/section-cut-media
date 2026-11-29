/* The Section Cut — shared scene drawing (runs in the browser page). */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  compact: '#5C3A23', compactL: '#70482D',
  gravel: '#8F897E', stone: ['#DCD7CD', '#A8A297', '#C8C2B7', '#EDE9E1', '#B7B1A6'],
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA',
  vapor: '#1E88E5', vaporL: '#9CD0FF',
  steel: '#2B3147',
  wood: '#CB9257', woodD: '#A8733D', woodL: '#DDAA72',
  wall: '#BCC3CC', wallD: '#9AA3AF', stucco: '#F1EADD',
  room: '#F6EFE4', roomD: '#E9DFD0', grass: '#6CBF4B', grassD: '#4E9E33',
  teal: '#3BA7A0', tealD: '#2C8580'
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

/* ---------- section geometry (local coords, 1080 wide) ---------- */
const G = { wallX0: 300, wallX1: 384, slabTop: 430, slabBot: 520, footBot: 700, footX1: 470, slopeX: 600, grade: 540, floorTop: 408, gravBot: 612, H: 1300 };
G.gravX = G.slopeX - (G.gravBot - G.slabBot) * ((G.slopeX - G.footX1) / (G.footBot - G.slabBot)); // x on slope at gravel bottom
const P_CONCRETE = `${G.wallX0},${G.slabTop} 1080,${G.slabTop} 1080,${G.slabBot} ${G.slopeX},${G.slabBot} ${G.footX1},${G.footBot} ${G.wallX0},${G.footBot}`;
const P_GRAVEL = `${G.slopeX},${G.slabBot} 1080,${G.slabBot} 1080,${G.gravBot} ${G.gravX},${G.gravBot}`;
const P_SOIL = `0,${G.grade} ${G.wallX0},${G.grade} ${G.wallX0},${G.footBot} ${G.footX1},${G.footBot} ${G.gravX},${G.gravBot} 1080,${G.gravBot} 1080,${G.H} 0,${G.H}`;
const P_COMPACT = `236,${G.footBot} ${G.footX1},${G.footBot} ${G.gravX},${G.gravBot} 1080,${G.gravBot} 1080,${G.gravBot + 84} ${G.gravX + 30},${G.gravBot + 84} ${G.footX1 + 26},${G.footBot + 84} 236,${G.footBot + 84}`;
const D_VAPOR = `M1080,${G.slabBot} L${G.slopeX},${G.slabBot} L${G.footX1},${G.footBot}`;
const VAPOR_LEN = (1080 - G.slopeX) + Math.hypot(G.slopeX - G.footX1, G.footBot - G.slabBot);

/* pre-generated textures */
const STONES = (() => { const r = rng(7); const out = []; for (let i = 0; i < 300; i++) { const sy = G.slabBot + 8 + r() * (G.gravBot - G.slabBot - 16); const sx = 520 + r() * 580; const edge = G.slopeX - (sy - G.slabBot) * ((G.slopeX - G.footX1) / (G.footBot - G.slabBot)); if (sx < edge + 16) continue; out.push({ x: sx, y: sy, rx: 9 + r() * 12, ry: 7 + r() * 7, rot: r() * 180, c: C.stone[Math.floor(r() * C.stone.length)], d: r() }); } return out.sort((a, b) => b.y - a.y).map((s, i, arr) => ({ ...s, d: (i / arr.length) * 0.62 + s.d * 0.08 })); })();
const SPECK = (() => { const r = rng(21); const out = []; for (let i = 0; i < 260; i++) out.push({ x: 300 + r() * 780, y: G.slabTop + r() * (G.footBot - G.slabTop), r: 1.5 + r() * 3.2, o: 0.25 + r() * 0.4 }); return out; })();
const PEBBLES = (() => { const r = rng(99); const out = []; for (let i = 0; i < 150; i++) out.push({ x: r() * 1080, y: G.grade + 30 + r() * (G.H - G.grade - 30), r: 2 + r() * 6, l: r() > 0.5 }); return out; })();

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="houseMask${id}" maskUnits="userSpaceOnUse" x="0" y="-200" width="1080" height="900"><rect x="0" y="-200" width="1080" height="240" fill="#000"/><rect x="0" y="40" width="1080" height="150" fill="url(#fade${id})"/><rect x="0" y="190" width="1080" height="600" fill="#fff"/></mask>
  <clipPath id="cGravel${id}"><polygon points="${P_GRAVEL}"/></clipPath>
  <clipPath id="cConcrete${id}"><polygon points="${P_CONCRETE}"/></clipPath>
  <clipPath id="cCompact${id}"><polygon points="${P_COMPACT}"/></clipPath>
  <clipPath id="cSoil${id}"><polygon points="${P_SOIL}"/></clipPath>
  <pattern id="hatch${id}" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)"><rect width="22" height="22" fill="${C.compact}"/><line x1="0" y1="0" x2="0" y2="22" stroke="${C.compactL}" stroke-width="7"/></pattern>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}

function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

/* ---------- section layers ---------- */
function drawOutside() {
  let blades = '';
  const r = rng(5);
  for (let i = 0; i < 26; i++) { const x = 6 + i * 11.3 + r() * 5; const h = 12 + r() * 16; blades += `<path d="M${x},${G.grade + 4} q${-3 + r() * 6},${-h * 0.6} ${-4 + r() * 8},${-h}" stroke="${r() > 0.5 ? C.grass : C.grassD}" stroke-width="4" fill="none" stroke-linecap="round"/>`; }
  return `<g>
    <g><circle cx="92" cy="${G.grade - 52}" r="50" fill="${C.grassD}"/><circle cx="150" cy="${G.grade - 64}" r="58" fill="${C.grass}"/><circle cx="206" cy="${G.grade - 44}" r="44" fill="${C.grassD}"/><circle cx="132" cy="${G.grade - 84}" r="10" fill="#8ED36B"/><circle cx="176" cy="${G.grade - 50}" r="8" fill="#8ED36B"/></g>
    ${blades}</g>`;
}
function drawSoil(id) {
  let peb = '';
  for (const p of PEBBLES) peb += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r.toFixed(1)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`;
  return `<g><polygon points="${P_SOIL}" fill="${C.soil}"/><g clip-path="url(#cSoil${id})">${peb}</g>
    <rect x="0" y="${G.grade}" width="${G.wallX0}" height="24" fill="${C.grass}"/><rect x="0" y="${G.grade + 18}" width="${G.wallX0}" height="8" fill="${C.grassD}"/></g>`;
}
function drawCompact(id, p = 1) {
  if (p <= 0) return '';
  const w = 236 + (1080 - 236) * easeInOut(p);
  return `<g clip-path="url(#cCompact${id})"><rect x="236" y="${G.gravBot - 4}" width="${w - 236}" height="320" fill="url(#hatch${id})"/></g>
    <g opacity="${clamp(p * 2)}"><polyline points="236,${G.footBot + 84} ${G.footX1 + 26},${G.footBot + 84} ${G.gravX + 30},${G.gravBot + 84} ${Math.min(w, 1080)},${G.gravBot + 84}" fill="none" stroke="${C.compactL}" stroke-width="4" stroke-dasharray="14 10" clip-path="url(#cSoil${id})"/></g>`;
}
function drawGravel(id, p = 1) {
  if (p <= 0) return '';
  let s = '';
  for (const st of STONES) {
    const lp = clamp((p - st.d) / 0.3); if (lp <= 0) continue;
    const dy = -(1 - easeOut(lp)) * 300;
    s += `<ellipse cx="${st.x.toFixed(1)}" cy="${(st.y + dy).toFixed(1)}" rx="${st.rx.toFixed(1)}" ry="${st.ry.toFixed(1)}" transform="rotate(${st.rot.toFixed(0)} ${st.x.toFixed(1)} ${(st.y + dy).toFixed(1)})" fill="${st.c}" stroke="#7B766C" stroke-width="1.5"/>`;
  }
  const clip = '';
  return `<polygon points="${P_GRAVEL}" fill="${C.gravel}" opacity="${clamp(p * 1.6)}"/><g ${clip}>${s}</g>`;
}
function drawVapor(p = 1, thick = 10) {
  if (p <= 0) return '';
  const off = VAPOR_LEN * (1 - easeInOut(p));
  return `<path d="${D_VAPOR}" fill="none" stroke="#fff" stroke-width="${thick + 8}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${VAPOR_LEN}" stroke-dashoffset="${off}" opacity="0.85"/>
    <path d="${D_VAPOR}" fill="none" stroke="${C.vapor}" stroke-width="${thick}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${VAPOR_LEN}" stroke-dashoffset="${off}"/>`;
}
function drawConcrete(id, p = 1, steelP = 1) {
  if (p <= 0) return '';
  const top = G.footBot - (G.footBot - G.slabTop) * easeInOut(p);
  let sp = '';
  for (const k of SPECK) sp += `<circle cx="${k.x.toFixed(1)}" cy="${k.y.toFixed(1)}" r="${k.r.toFixed(1)}" fill="${C.concreteD}" opacity="${k.o.toFixed(2)}"/>`;
  let steel = '';
  if (steelP > 0) {
    const x1 = 330 + (1080 - 330) * easeOut(steelP);
    let dots = '';
    for (let x = 360; x < x1; x += 72) dots += `<circle cx="${x}" cy="${G.slabTop + 46}" r="6" fill="${C.steel}"/>`;
    steel = `<g opacity="${clamp(steelP * 3)}"><line x1="330" y1="${G.slabTop + 46}" x2="${x1}" y2="${G.slabTop + 46}" stroke="${C.steel}" stroke-width="5" stroke-dasharray="26 10"/>${dots}
      <circle cx="346" cy="${G.footBot - 44}" r="11" fill="${C.steel}"/><circle cx="346" cy="${G.footBot - 44}" r="4" fill="#8E97B5"/>
      <circle cx="416" cy="${G.footBot - 44}" r="11" fill="${C.steel}"/><circle cx="416" cy="${G.footBot - 44}" r="4" fill="#8E97B5"/></g>`;
  }
  return `<clipPath id="cRise${id}"><rect x="0" y="${top}" width="1080" height="${G.footBot - top + 4}"/></clipPath>
    <g clip-path="url(#cRise${id})"><polygon points="${P_CONCRETE}" fill="${C.concrete}"/><g clip-path="url(#cConcrete${id})">${sp}<rect x="300" y="${G.slabTop}" width="780" height="10" fill="${C.concreteL}"/></g>
    <polygon points="${P_CONCRETE}" fill="none" stroke="${C.concreteD}" stroke-width="4" stroke-linejoin="round"/>${steel}</g>`;
}
function drawHouse(id, a = 1) {
  if (a <= 0) return '';
  let joints = '';
  for (let y = 28, row = 0; y < G.slabTop; y += 62, row++) {
    joints += `<line x1="${G.wallX0}" y1="${y}" x2="${G.wallX1}" y2="${y}" stroke="${C.wallD}" stroke-width="4"/>`;
    if (row % 2 === 0) joints += `<line x1="342" y1="${y}" x2="342" y2="${Math.min(y + 62, G.slabTop)}" stroke="${C.wallD}" stroke-width="4"/>`;
  }
  let planks = '';
  for (let x = 384 + 96; x < 1080; x += 148) planks += `<line x1="${x}" y1="${G.floorTop}" x2="${x}" y2="${G.slabTop}" stroke="${C.woodD}" stroke-width="3"/>`;
  return `<g opacity="${a}" mask="url(#houseMask${id})">
    <rect x="${G.wallX1}" y="-200" width="700" height="${G.floorTop + 200}" fill="${C.room}"/>
    <!-- picture -->
    <rect x="610" y="170" width="150" height="104" rx="6" fill="#fff" stroke="${C.navy}" stroke-width="6"/><path d="M622,262 l40,-46 l28,30 l22,-20 l36,36 z" fill="${C.teal}"/><circle cx="728" cy="198" r="11" fill="${C.orange}"/>
    <!-- sofa -->
    <rect x="560" y="292" width="270" height="84" rx="22" fill="${C.tealD}"/><rect x="548" y="318" width="294" height="66" rx="20" fill="${C.teal}"/><rect x="540" y="306" width="40" height="78" rx="16" fill="${C.tealD}"/><rect x="810" y="306" width="40" height="78" rx="16" fill="${C.tealD}"/><rect x="566" y="384" width="12" height="18" fill="${C.navy}"/><rect x="812" y="384" width="12" height="18" fill="${C.navy}"/>
    <!-- plant -->
    <path d="M962,344 q-36,-70 -6,-120 q14,56 10,120 z" fill="${C.grassD}"/><path d="M972,344 q30,-80 64,-96 q-10,62 -56,98 z" fill="${C.grass}"/><path d="M966,344 q-52,-34 -66,-80 q46,14 70,78 z" fill="${C.grass}"/><path d="M940,344 h60 l-8,58 h-44 z" fill="${C.orange}"/><rect x="934" y="336" width="72" height="14" rx="5" fill="${C.orangeD}"/>
    <!-- baseboard -->
    <rect x="${G.wallX1 + 10}" y="${G.floorTop - 22}" width="700" height="22" fill="#fff"/><rect x="${G.wallX1 + 10}" y="${G.floorTop - 24}" width="700" height="4" fill="${C.roomD}"/>
    <!-- wall -->
    <rect x="${G.wallX0}" y="-200" width="${G.wallX1 - G.wallX0}" height="${G.slabTop + 200}" fill="${C.wall}"/>${joints}
    <rect x="${G.wallX0 - 12}" y="-200" width="12" height="${G.slabTop + 214}" fill="${C.stucco}"/><rect x="${G.wallX0 - 12}" y="-200" width="3" height="${G.slabTop + 214}" fill="#D8CFBD"/>
    <rect x="${G.wallX1}" y="-200" width="10" height="${G.floorTop + 200}" fill="#fff"/><rect x="${G.wallX1 + 9}" y="-200" width="2" height="${G.floorTop + 200}" fill="${C.roomD}"/>
    <!-- finish floor -->
    <rect x="${G.wallX1}" y="${G.floorTop}" width="700" height="${G.slabTop - G.floorTop}" fill="${C.wood}"/><rect x="${G.wallX1}" y="${G.floorTop}" width="700" height="5" fill="${C.woodL}"/>${planks}
  </g>`;
}

/* full section. st: {compact,gravel,vapor,concrete,steel,house} 0..1, highlight: key|null */
function section(id, st) {
  const s = Object.assign({ compact: 1, gravel: 1, vapor: 1, concrete: 1, steel: 1, house: 1, highlight: null }, st);
  let out = drawOutside() + drawSoil(id) + drawCompact(id, s.compact) + drawGravel(id, s.gravel) + drawConcrete(id, s.concrete, s.steel) + drawVapor(s.vapor) + drawHouse(id, s.house);
  if (s.highlight) {
    out += `<rect x="0" y="-1200" width="1080" height="${G.H + 1200}" fill="#EAF4FB" opacity="0.72"/>`;
    const glow = (pts) => `<polygon points="${pts}" fill="none" stroke="${C.orange}" stroke-width="10" stroke-linejoin="round"/>`;
    if (s.highlight === 'compact') out += drawCompact(id, 1) + glow(P_COMPACT);
    if (s.highlight === 'gravel') out += drawGravel(id, 1) + glow(P_GRAVEL);
    if (s.highlight === 'vapor') out += `<path d="${D_VAPOR}" fill="none" stroke="${C.orange}" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" opacity="0.95"/>` + drawVapor(1, 14);
    if (s.highlight === 'concrete') out += drawConcrete(id, 1, 1) + glow(P_CONCRETE);
  }
  return out;
}

/* ---------- UI pieces ---------- */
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
function pill(id, cx, cy, text, opt = {}) {
  const size = opt.size ?? 34; const w = opt.w ?? (text.length * size * 0.6 + 70); const h = size * 2.1;
  return `<g opacity="${opt.a ?? 1}" transform="translate(${cx},${cy}) scale(${opt.sc ?? 1})"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${opt.fill ?? C.orange}" filter="url(#soft${id})"/><text x="0" y="${size * 0.35}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${opt.c ?? '#fff'}">${opt.raw ?? esc(text)}</text></g>`;
}
function stage(W, H, inner, id) {
  const el = document.getElementById('stage');
  el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('width', W); el.setAttribute('height', H);
  el.innerHTML = defs(id) + `<rect width="${W}" height="${H}" fill="url(#sky${id})"/>` + inner;
}

/* badge positions on layers (local coords) */
const BP = { concrete: [900, 474], vapor: [528, 620], gravel: [770, 566], compact: [900, 656] };
const STEPS = [
  { key: 'compact', n: '1', title: 'Compacted soil', body: ['The ground is leveled and packed tight', 'first, so the house does not settle', 'unevenly later.'] },
  { key: 'gravel', n: '2', title: 'Gravel base', body: ['A few inches of crushed stone (clean', 'sand in some regions) drains water and', 'gives the slab a firm, even bed.'] },
  { key: 'vapor', n: '3', title: 'Vapor barrier', body: ['A tough plastic sheet under the slab', 'keeps ground moisture from rising', 'into the concrete and your flooring.'] },
  { key: 'concrete', n: '4', title: 'Concrete + steel', body: ['About 4 in. of concrete in most homes.', 'Steel mesh or rebar holds cracks tight.', 'Thicker edges carry the walls.'] }
];

/* ---------- carousel slides 1080x1350 ---------- */
window.drawSlide = function (n) {
  const W = 1080, H = 1350, id = 's' + n, OY = 420;
  let inner = clouds(W, 470);
  let top = '';
  let st = {};
  let overlay = '';
  if (n === 1) {
    const c = card(id, 60, 64, 960, [
      { t: "What\u2019s under", size: 92 }, { t: 'your floor?', size: 92, gap: 6 },
      { raw: `<tspan fill="${C.hint}">Hint:</tspan> it\u2019s not just concrete.`, size: 40, w: 500, gap: 26 }
    ], { center: true, pad: 50 });
    top = c.svg;
    overlay = Object.values(BP).map(([x, y]) => badge(x, y, '?', 30)).join('');
  } else if (n >= 2 && n <= 5) {
    const s = STEPS[n - 2];
    const c = card(id, 60, 64, 960, [{ t: s.title, size: 70 }, ...s.body.map((b, i) => ({ t: b, size: 39, w: 500, gap: i ? 10 : 30, c: '#E8ECF7', indent: false }))], { badge: s.n, pad: 48 });
    top = c.svg; st = { highlight: s.key };
    const [bx, by] = BP[s.key]; overlay = badge(bx, by, s.n, 38);
  } else {
    const row = (i, x, y) => badge(x, y, STEPS[i].n, 26) + `<text x="${x + 44}" y="${y + 13}" font-family="${FONT}" font-weight="500" font-size="36" fill="#fff">${STEPS[i].title}</text>`;
    const c = card(id, 60, 64, 960, [{ t: '4 layers.', size: 78 }, { t: 'One solid floor.', size: 78, gap: 4, c: C.hint }, { t: ' ', size: 196, gap: 0 }], { pad: 48 });
    top = c.svg + `<g transform="translate(0,0)">${row(0, 142, 330)}${row(1, 592, 330)}${row(2, 142, 404)}${row(3, 592, 404)}</g>` + `<text x="108" y="474" font-family="${FONT}" font-weight="500" font-size="25" fill="#AEB7D4">Typical slab-on-grade. Details vary with soil, climate and local code.</text>`;
    overlay = STEPS.map(s => badge(BP[s.key][0], BP[s.key][1], s.n, 32)).join('');
  }
  inner += `<g transform="translate(0,${OY})">${section(id, st)}${overlay}</g>` + top;
  inner += footer(id, 1236, n === 6 ? 'Save + follow' : (n === 1 ? 'Swipe  →' : `${n} / 6  →`));
  stage(W, H, inner, id);
};

/* ---------- story 1080x1920 ---------- */
window.drawStory = function () {
  const W = 1080, H = 1920, id = 'st', OY = 700;
  let inner = clouds(W, 760);
  const c = card(id, 60, 250, 960, [
    { t: 'QUICK QUIZ', size: 34, c: C.orange, ls: 4 },
    { t: 'How many layers', size: 78, gap: 22 }, { t: 'are under your floor?', size: 78, gap: 6 }
  ], { center: true, pad: 50 });
  const oy = 250 + c.h + 66;
  const op = (cx, l, txt) => pill(id, cx, oy, '', { size: 36, w: 290, fill: '#fff', c: C.navy, raw: `<tspan fill="${C.orangeD}">${l}</tspan>  ${txt}` });
  const opts = op(205, 'A', '1 layer') + op(540, 'B', '2 layers') + op(875, 'C', '4 layers');
  const x0 = G.wallX0 - 12, yT = G.slabTop + 3;
  const veil = `<g><polygon points="0,${G.grade} ${x0},${G.grade} ${x0},${yT} 1080,${yT} 1080,${G.H} 0,${G.H}" fill="${C.navy}"/>
    <polyline points="0,${G.grade} ${x0},${G.grade} ${x0},${yT} 1080,${yT}" fill="none" stroke="${C.orange}" stroke-width="7" stroke-dasharray="26 16" stroke-linejoin="round"/>
    <text x="690" y="${G.slabTop + 262}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="270" fill="${C.orange}">?</text>
    <text x="140" y="${G.grade + 150}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="110" fill="${C.navy2}">?</text>
    <text x="400" y="${G.slabTop + 150}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="90" fill="${C.navy2}">?</text>
    <text x="960" y="${G.slabTop + 190}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="120" fill="${C.navy2}">?</text></g>`;
  inner += `<g transform="translate(0,${OY})">${section(id, {})}${veil}</g>` + c.svg + opts;
  inner += pill(id, 540, 1492, 'Answer in today’s post', { size: 40, w: 640 });
  inner += footer(id, 1566, 'New post');
  stage(W, H, inner, id);
};

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 19.5;
const P_EDGE = `${G.wallX0},${G.slabTop} 640,${G.slabTop} 640,${G.slabBot} ${G.slopeX},${G.slabBot} ${G.footX1},${G.footBot} ${G.wallX0},${G.footBot}`;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r', OY = 640;
  const T = window.REEL_T || { tear0: 2.3, s1: 2.9, s2: 5.9, s3: 9.1, s4: 12.0, fin: 15.6, cta: 17.0, len: 19.5 };
  // layer progress
  const tear = seg(t, T.tear0, T.tear0 + 0.5);
  const pre = t < T.s1; // before rebuild: everything visible, fading during teardown
  const st = pre ? {} : {
    compact: seg(t, T.s1 + 0.2, T.s1 + 1.9), gravel: seg(t, T.s2 + 0.2, T.s2 + 2.6), vapor: seg(t, T.s3 + 0.9, T.s3 + 2.7),
    concrete: seg(t, T.s4 + 0.2, T.s4 + 2.4), steel: seg(t, T.s4 + 2.5, T.s4 + 3.7), house: lerp(0.16, 1, easeInOut(seg(t, T.fin, T.fin + 0.6)))
  };
  let sec;
  if (pre) {
    // full section, built layers fade out and house ghosts during teardown
    const a = 1 - tear;
    sec = drawOutside() + drawSoil(id) + `<g opacity="${a}">${drawCompact(id, 1)}${drawGravel(id, 1)}${drawConcrete(id, 1, 1)}${drawVapor(1)}</g>` + drawHouse(id, lerp(1, 0.16, tear));
  } else sec = section(id, st);
  // badges
  let ov = '';
  if (t < T.tear0 + 0.3) {
    const a = 1 - seg(t, T.tear0, T.tear0 + 0.3);
    Object.values(BP).forEach(([x, y], i) => { const p = easeBack(seg(t, 0.5 + i * 0.12, 0.85 + i * 0.12)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(x, y, '?', 30, a * clamp(p * 2), Math.max(0.001, p) * pulse); });
  } else {
    const at = [T.s1 + 1.7, T.s2 + 2.4, T.s3 + 2.5, T.s4 + 2.3];
    const ep = seg(t, T.s4 + 4.4, T.s4 + 4.8) * (1 - seg(t, T.fin - 0.1, T.fin + 0.3));
    if (ep > 0) ov = `<polygon points="${P_EDGE}" fill="${C.orange}" fill-opacity="${0.16 * ep}" stroke="${C.orange}" stroke-width="9" stroke-linejoin="round" opacity="${ep * (0.75 + 0.25 * Math.sin(t * 7))}"/>` + ov;
    STEPS.forEach((s, i) => { const p = seg(t, at[i], at[i] + 0.35); if (p > 0) ov += badge(BP[s.key][0], BP[s.key][1], s.n, 34, clamp(p * 2), Math.max(0.001, easeBack(p))); });
  }
  // cards
  const cardIn = (a, b) => { const i = seg(t, a, a + 0.35), o = seg(t, b - 0.25, b); return { a: clamp(i * 1.6) * (1 - o), dy: (1 - easeOut(i)) * -40 + o * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a, b, lines, opt = {}) => { if (t >= a && t < b) { const k = cardIn(a, b); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(0.15, T.tear0 + 0.45, [{ t: "What\u2019s under", size: 92 }, { t: 'your floor?', size: 92, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it\u2019s not just concrete.`, size: 40, w: 500, gap: 26 }], { center: true, pad: 50 });
  const rb = [['Packed tight, so the house', 'does not settle unevenly.'], ['Drains water and gives the', 'slab a firm, even bed.'], ['Plastic sheet that blocks', 'moisture from the ground.'], ['About 4 in. thick. Steel holds', 'cracks tight. Edges carry walls.']];
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.5];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: 72 }, { t: rb[i][0], size: 44, w: 500, gap: 30, c: '#E8ECF7', indent: false }, { t: rb[i][1], size: 44, w: 500, gap: 10, c: '#E8ECF7', indent: false }], { badge: s.n, pad: 48 }));
  add(T.fin + 0.5, 99, [{ t: '4 layers.', size: 88 }, { t: 'One solid floor.', size: 88, gap: 6, c: C.hint }], { center: true, pad: 52 });
  // CTA
  let cta = '';
  const cp = seg(t, T.cta, T.cta + 0.4);
  if (cp > 0) {
    const sc = Math.max(0.001, easeBack(cp));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1508) scale(${sc})" opacity="${clamp(cp * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Follow for one detail a day</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">@the_section_cut</text></g>`;
  }
  const inner = clouds(W, 640, t) + `<g transform="translate(0,${OY})">${sec}${ov}</g>` + cards + cta;
  stage(W, H, inner, id);
};
