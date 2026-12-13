/* The Section Cut — Day 15 AM scene: What a vapor barrier does in a wall. In winter, moisture in warm indoor air pushes out
   through the wall; at the cold sheathing it turns to water, which can mean mold and rot; so in cold climates a vapor barrier
   goes on the warm side, behind the drywall; in hot, humid climates the vapor flows the other way, and plastic on the inside
   would trap it (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. One picture: a cut down through an outside wall. Outdoors is on the left, the room
   on the right. From left to right: siding, house wrap, sheathing, insulation, the plastic sheet, drywall. The wall is drawn
   much thicker than it is, so the moisture can be seen moving through it. Water vapor is drawn as small pale dots, liquid
   water as drops. Not to scale. Everything that matters stays above y = 1620; below that the Instagram caption covers it. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993',
  grass: '#6CBF4B', grassD: '#4E9E33', hill: '#93D276',
  board: '#E3E7EC', boardD: '#BFC6D0', slate: '#3A4462', slateL: '#5B6688', metal: '#C9CFDA', metalD: '#8792A8',
  hot: '#FF4B2B', green: '#2FB673', cold: '#2E7FD9',
  water: '#3FA9EC', waterD: '#1E88E5', waterL: '#C9EBFD',
  cream: '#FFF6E2', creamD: '#EBDCB8', sun: '#FFC93C',
  batt: '#FBE08C', battD: '#E2B040', battL: '#FDF0BF',
  osb: '#D3A862', osbD: '#A1742F', osbFl: ['#C29049', '#E5C487', '#B48338', '#DDB673', '#CDA058'],
  wrap: '#F4F8FB', wrapD: '#C5D3E0',
  siding: '#52B3AC', sidingD: '#2C8580', sidingL: '#8AD2CC',
  poly: '#8FD0F7', polyD: '#1769B5', snowD: '#C9DFF2', flake: '#8FBFE6',
  mold: '#3E4A33', moldL: '#5E6F4A'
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

/* ---------- geometry (screen coordinates) ---------- */
const TOPY = 540;               // the picture starts here (hidden behind the cards and faded in below them)
const FL = 1400;                // the floor of the room: the top of the slab
const GR = 1440;                // the ground outdoors
const XS0 = 286, XS1 = 320;     // siding
const XW1 = 326;                // house wrap ends, sheathing starts
const XH1 = 364;                // the inside face of the sheathing
const XV0 = 668, XV1 = 684;     // the plastic sheet
const XD1 = 722;                // the room face of the drywall
const PLATE = FL - 40;          // the top of the bottom plate
const NP = 44;                  // dots of vapor

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="700" fill="#000"/><rect x="-100" y="600" width="1300" height="50" fill="url(#fade${id})"/><rect x="-100" y="650" width="1300" height="1500" fill="#fff"/></mask>
  <clipPath id="cav${id}"><rect x="${XH1}" y="${TOPY}" width="${XV1 - XH1}" height="${PLATE - TOPY}"/></clipPath>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}
function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}
function sun(x, y, p, t) {
  if (p <= 0.01) return '';
  const sc = Math.max(0.001, easeBack(p)); let rays = '';
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + t * 0.5; rays += `<line x1="${f1(Math.cos(a) * 60)}" y1="${f1(Math.sin(a) * 60)}" x2="${f1(Math.cos(a) * 80)}" y2="${f1(Math.sin(a) * 80)}" stroke="${C.sun}" stroke-width="9" stroke-linecap="round"/>`; }
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${clamp(p * 2).toFixed(2)}">${rays}<circle r="48" fill="${C.sun}"/><circle r="48" fill="none" stroke="${C.orange}" stroke-width="5"/></g>`;
}

/* ---------- labels and marks ---------- */
function label(id, x, y, text, a, sc, opt = {}) {
  if (a <= 0.01) return '';
  const size = opt.size ?? 26, w = opt.w ?? (text.length * size * 0.56 + 44), h = size * 1.7;
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${opt.fill ?? '#fff'}" ${opt.fill ? 'stroke="#fff" stroke-width="3"' : `stroke="${C.navy}" stroke-width="3"`} filter="url(#soft${id})"/><text x="0" y="${size * 0.35}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${opt.c ?? C.navy}">${esc(text)}</text></g>`;
}
function leader(x0, y0, x1, y1, a) {
  if (a <= 0.01) return '';
  return `<g opacity="${a.toFixed(2)}"><line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(x1)}" y2="${f1(y1)}" stroke="#fff" stroke-width="9" stroke-linecap="round"/><line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(x1)}" y2="${f1(y1)}" stroke="${C.navy}" stroke-width="4.5" stroke-linecap="round"/><circle cx="${f1(x1)}" cy="${f1(y1)}" r="7" fill="${C.navy}" stroke="#fff" stroke-width="3"/></g>`;
}
function check(x, y, a, sc) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="33" fill="#fff"/><circle r="28" fill="${C.green}"/><path d="M-13,1 L-4,10 L13,-9" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>`;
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

/* ---------- outdoors ---------- */
const PEB = (() => { const r = rng(31), out = []; for (let i = 0; i < 260; i++) { const x = -10 + r() * 1100, y = GR + 14 + r() * 480; if (x > XW1 - 8 && y < 1660 && (x < 704 || y < FL + 64)) continue; out.push({ x, y, r: 2.5 + r() * 6.5, l: r() > 0.5 }); } return out; })();
const GROUND = (() => {
  const r = rng(77);
  let s = `<rect x="-20" y="${GR}" width="1120" height="${1960 - GR}" fill="${C.soil}"/>`;
  for (const p of PEB) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`;
  // the slab, with its thick edge under the wall
  s += `<path d="M${XW1},${FL} L1100,${FL} L1100,${FL + 52} L760,${FL + 52} L690,1640 L${XW1},1640 Z" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4" stroke-linejoin="round"/>`;
  for (let i = 0; i < 46; i++) { const x = XW1 + 8 + r() * 340, y = FL + 8 + r() * 222; s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(1.5 + r() * 3)}" fill="${r() > 0.5 ? C.concreteD : C.concreteL}"/>`; }
  for (let i = 0; i < 26; i++) { const x = 740 + r() * 340, y = FL + 8 + r() * 36; s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(1.5 + r() * 3)}" fill="${r() > 0.5 ? C.concreteD : C.concreteL}"/>`; }
  // the lawn
  s += `<rect x="-20" y="${GR - 8}" width="${XW1 + 20}" height="24" fill="${C.grass}"/><rect x="-20" y="${GR - 8}" width="${XW1 + 20}" height="6" fill="${C.hill}"/>`;
  return s;
})();
/* an evergreen in the yard; snow: 0..1 */
function tree(snow) {
  const x = 138, b = GR - 6; let s = `<rect x="${x - 10}" y="${b - 48}" width="20" height="50" fill="${C.pineD}"/>`;
  const tiers = [[b - 36, b - 170, 100], [b - 112, b - 228, 80], [b - 178, b - 284, 58]];
  for (const [y0, y1, hw] of tiers) s += `<polygon points="${x},${y1} ${x + hw},${y0} ${x - hw},${y0}" fill="${C.grassD}"/><polygon points="${x},${y1} ${x},${y0} ${x - hw},${y0}" fill="${C.grass}"/>`;
  if (snow > 0.01) {
    let w = '';
    for (const [y0, y1, hw] of tiers) { const k = 0.5, yb = lerp(y1, y0, k), h = hw * k; w += `<path d="M${x},${y1 - 4} L${f1(x + h + 4)},${f1(yb)} q${f1(-h * 0.25)},14 ${f1(-h * 0.5)},0 q${f1(-h * 0.25)},16 ${f1(-h * 0.5)},0 q${f1(-h * 0.25)},14 ${f1(-h * 0.5)},0 q${f1(-h * 0.25)},16 ${f1(-h * 0.5 - 8)},0 Z" fill="#fff" stroke="${C.snowD}" stroke-width="3" stroke-linejoin="round"/>`; }
    s += `<g opacity="${snow.toFixed(2)}">${w}</g>`;
  }
  return s;
}
function snowCover(snow) {
  if (snow <= 0.01) return '';
  return `<path d="M-20,${GR - 34} Q70,${GR - 52} 160,${GR - 38} T${XS0 - 4},${GR - 34} L${XW1},${GR - 24} L${XW1},${GR + 8} L-20,${GR + 8} Z" fill="#fff" stroke="${C.snowD}" stroke-width="4" stroke-linejoin="round" opacity="${snow.toFixed(2)}"/>`;
}
function snowfall(t, a) {
  if (a <= 0.01) return '';
  let s = '';
  for (let i = 0; i < 22; i++) {
    const u = (t * 0.22 + i * 0.619) % 1, x = 16 + ((i * 97) % 100) / 100 * 250 + 10 * Math.sin(t * 1.4 + i), y = lerp(640, GR - 40, u);
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${i % 3 ? 6 : 8}" fill="#fff" stroke="${C.flake}" stroke-width="2.5" opacity="${(a * clamp((1 - u) * 8)).toFixed(2)}"/>`;
  }
  return s;
}
/* a thermometer: level 0..1; the liquid is col0, crossfading to col1 with k */
function thermo(x, y, level, col0, col1, k) {
  const top = y + 150 - level * 128;
  const liq = (c, a) => a <= 0.01 ? '' : `<g opacity="${a.toFixed(2)}"><circle cx="${x}" cy="${y + 166}" r="16" fill="${c}"/><rect x="${x - 5}" y="${f1(top)}" width="10" height="${f1(y + 160 - top)}" rx="5" fill="${c}"/></g>`;
  let s = `<rect x="${x - 12}" y="${y}" width="24" height="160" rx="12" fill="#fff" stroke="${C.navy}" stroke-width="4"/><circle cx="${x}" cy="${y + 166}" r="25" fill="#fff" stroke="${C.navy}" stroke-width="4"/><rect x="${x - 10}" y="${y + 130}" width="20" height="24" fill="#fff"/>`;
  s += liq(col0, 1 - k) + liq(col1, k);
  for (let i = 0; i < 4; i++) s += `<line x1="${x + 16}" y1="${y + 30 + i * 30}" x2="${x + 28}" y2="${y + 30 + i * 30}" stroke="${C.navy}" stroke-width="4" stroke-linecap="round"/>`;
  return s;
}

/* ---------- the room ---------- */
function room(t, steam) {
  let s = `<rect x="${XD1}" y="${TOPY}" width="${1100 - XD1}" height="${FL - TOPY}" fill="${C.cream}"/>`;
  s += `<rect x="${XD1}" y="${FL - 36}" width="${1100 - XD1}" height="28" fill="#fff" stroke="${C.creamD}" stroke-width="3"/><rect x="${XD1}" y="${FL - 8}" width="${1100 - XD1}" height="8" fill="${C.pine}"/>`;
  // a side table with a kettle on it
  s += `<rect x="884" y="1300" width="176" height="16" rx="4" fill="${C.pine}" stroke="${C.pineD}" stroke-width="4"/><rect x="898" y="1316" width="12" height="76" fill="${C.pineD}"/><rect x="1034" y="1316" width="12" height="76" fill="${C.pineD}"/>`;
  s += `<path d="M946,1240 Q972,1196 998,1240" fill="none" stroke="${C.navy}" stroke-width="8" stroke-linecap="round"/><path d="M936,1264 L906,1240 L914,1232 L940,1248 Z" fill="${C.slateL}" stroke="${C.slate}" stroke-width="4" stroke-linejoin="round"/><path d="M930,1298 L936,1246 Q972,1222 1008,1246 L1014,1298 Z" fill="${C.slateL}" stroke="${C.slate}" stroke-width="4" stroke-linejoin="round"/><rect x="940" y="1262" width="64" height="8" rx="4" fill="${C.metal}" opacity=".7"/><circle cx="972" cy="1232" r="8" fill="${C.orange}" stroke="${C.navy}" stroke-width="3"/>`;
  if (steam > 0.01) {
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.5 + i / 3) % 1, x = 906 - 16 * u + (i - 1) * 9, y = 1232 - 86 * u, w = 9 * Math.sin(t * 4 + i * 2);
      s += `<path d="M${f1(x)},${f1(y)} q${f1(-12 + w)},-14 0,-28 t0,-28" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity="${(steam * Math.sin(Math.PI * u) * 0.9).toFixed(2)}"/><path d="M${f1(x)},${f1(y)} q${f1(-12 + w)},-14 0,-28 t0,-28" fill="none" stroke="${C.water}" stroke-width="6" stroke-linecap="round" opacity="${(steam * Math.sin(Math.PI * u) * 0.9).toFixed(2)}"/>`;
    }
  }
  return s;
}

/* ---------- the wall, cut open (fixed parts) ---------- */
const WALL = (() => {
  const r = rng(11); let s = '';
  // siding: lap boards seen end-on
  for (let y = TOPY - 8; y < FL - 20; y += 62) s += `<polygon points="${XS1},${y} ${XS0 + 16},${y} ${XS0},${y + 62} ${XS1},${y + 62}" fill="${C.siding}" stroke="${C.sidingD}" stroke-width="3" stroke-linejoin="round"/><line x1="${XS0 + 15}" y1="${y + 8}" x2="${XS0 + 5}" y2="${y + 52}" stroke="${C.sidingL}" stroke-width="4" stroke-linecap="round"/>`;
  // house wrap
  s += `<rect x="${XS1}" y="${TOPY}" width="${XW1 - XS1}" height="${FL + 14 - TOPY}" fill="${C.wrap}" stroke="${C.wrapD}" stroke-width="2"/>`;
  // sheathing
  s += `<rect x="${XW1}" y="${TOPY}" width="${XH1 - XW1}" height="${FL - TOPY}" fill="${C.osb}"/>`;
  for (let i = 0; i < 150; i++) { const x = XW1 + 5 + r() * (XH1 - XW1 - 10), y = TOPY + r() * (FL - TOPY), w = 10 + r() * 12, h = 4 + r() * 4; s += `<rect x="${f1(x - w / 2)}" y="${f1(y - h / 2)}" width="${f1(w)}" height="${f1(h)}" rx="2" transform="rotate(${(60 + r() * 60).toFixed(0)} ${f1(x)} ${f1(y)})" fill="${C.osbFl[Math.floor(r() * 5)]}" opacity=".85"/>`; }
  s += `<rect x="${XW1}" y="${TOPY}" width="${XH1 - XW1}" height="${FL - TOPY}" fill="none" stroke="${C.osbD}" stroke-width="3"/>`;
  // insulation between the studs
  s += `<rect x="${XH1}" y="${TOPY}" width="${XV1 - XH1}" height="${PLATE - TOPY}" fill="${C.batt}"/><rect x="${XH1 + 2}" y="${TOPY}" width="18" height="${PLATE - TOPY}" fill="${C.battL}" opacity=".7"/>`;
  for (let y = TOPY + 24; y < PLATE - 16; y += 46) { let d = `M${XH1 + 6},${y}`; for (let k = 0; k < 7; k++) d += ` q22,${k % 2 ? 18 : -18} 44,0`; s += `<path d="${d}" fill="none" stroke="${C.battD}" stroke-width="4" stroke-linecap="round" opacity=".6"/>`; }
  // the bottom plate
  s += `<rect x="${XH1}" y="${PLATE}" width="${XV1 - XH1}" height="40" fill="${C.pine}" stroke="${C.pineD}" stroke-width="4"/><path d="M${XH1 + 4},${PLATE + 4} L${XV1 - 4},${FL - 4} M${XH1 + 4},${FL - 4} L${XV1 - 4},${PLATE + 4}" stroke="${C.pineD}" stroke-width="3" opacity=".55"/>`;
  // drywall
  s += `<rect x="${XV1}" y="${TOPY}" width="${XD1 - XV1}" height="${FL - TOPY}" fill="${C.board}" stroke="${C.boardD}" stroke-width="3"/><rect x="${XD1 - 5}" y="${TOPY}" width="5" height="${FL - TOPY}" fill="#fff"/>`;
  return s;
})();
/* the plastic sheet, from the top down to yb; a roll at its end while it is being rolled out or back up */
function sheet(yb, glow) {
  if (yb <= TOPY + 4) return '';
  let s = '';
  if (glow > 0.01) s += `<rect x="${XV0 - 13}" y="${TOPY}" width="${XV1 - XV0 + 26}" height="${f1(yb - TOPY)}" rx="12" fill="${C.orange}" opacity="${(glow * 0.6).toFixed(2)}"/>`;
  s += `<rect x="${XV0}" y="${TOPY}" width="${XV1 - XV0}" height="${f1(yb - TOPY)}" fill="${C.poly}" stroke="${C.polyD}" stroke-width="3.5"/><line x1="${XV0 + 5.5}" y1="${TOPY}" x2="${XV0 + 5.5}" y2="${f1(yb - 2)}" stroke="#fff" stroke-width="3.5" opacity=".95"/>`;
  if (yb < FL - 2) s += `<circle cx="${XV0 + 6}" cy="${f1(yb)}" r="19" fill="${C.poly}" stroke="${C.polyD}" stroke-width="4"/><circle cx="${XV0 + 6}" cy="${f1(yb)}" r="8" fill="#fff" stroke="${C.polyD}" stroke-width="3"/>`;
  return s;
}

/* ---------- moisture ---------- */
function dot(x, y, a) {
  if (a <= 0.02) return '';
  return `<g opacity="${a.toFixed(2)}"><circle cx="${f1(x)}" cy="${f1(y)}" r="12" fill="#fff"/><circle cx="${f1(x)}" cy="${f1(y)}" r="8" fill="${C.waterL}" stroke="${C.waterD}" stroke-width="3.5"/></g>`;
}
const LANES = (() => { const r = rng(909), ys = []; for (let i = 0; i < NP; i++) ys.push(706 + (i + 0.5) / NP * 630); for (let i = NP - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ys[i], ys[j]] = [ys[j], ys[i]]; } return ys.map((y, i) => ({ y, ph: (i + r() * 0.8) / NP })); })();
const laneY = i => LANES[i].y, lanePh = i => LANES[i].ph;
/* winter: vapor leaves the room and goes into the wall. front: 0..1 how far the first dots have got;
   yb: the bottom end of the plastic sheet. Above it the dots are stopped and turn back; below it they go through */
function winterDots(t, a, front, yb) {
  if (a <= 0.01) return '';
  let s = ''; const fx = lerp(1070, XH1 - 24, front);
  for (let i = 0; i < NP; i++) {
    const y0 = laneY(i), u = (t / 3.4 + lanePh(i)) % 1, y = y0 + 7 * Math.sin(t * 2.4 + i * 1.7), b = clamp((yb - y0) / 40);
    if (b < 0.98) { const x = lerp(1056, XH1 + 8, u); s += dot(x, y, a * (1 - b) * clamp(u * 12) * clamp((1 - u) * 14) * clamp((x - fx) / 30)); }
    if (b > 0.02) { const x = u < 0.6 ? lerp(1056, XV1 + 12, u / 0.6) : lerp(XV1 + 12, 850, easeOut((u - 0.6) / 0.4)); s += dot(x, y, a * b * clamp(u * 12) * (u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4)); }
  }
  return s;
}
/* summer: vapor comes in from outdoors. With the plastic in place it stops at the sheet; without it, it goes on into the room */
function summerDots(t, a, front, yb) {
  if (a <= 0.01) return '';
  let s = ''; const fx = lerp(10, XV1 + 10, front);
  for (let i = 0; i < NP; i++) {
    const y0 = laneY(i), y = y0 + 7 * Math.sin(t * 2.4 + i * 1.7), b = clamp((yb - y0) / 40);
    if (b > 0.02) { const u = (t / 3.4 + lanePh(i)) % 1, x = lerp(24, XV0 - 10, u); s += dot(x, y, a * b * clamp(u * 12) * clamp((1 - u) * 14) * clamp((fx - x) / 30)); }
    if (b < 0.98) { const u = (t / 5.1 + lanePh(i)) % 1, x = lerp(24, 990, u); s += dot(x, y, a * (1 - b) * clamp(u * 12) * clamp((1 - u) * 6)); }
  }
  return s;
}
/* drops that form on a cold face and run down it */
function drops(t, xf, a) {
  if (a <= 0.01) return '';
  let s = '';
  for (let j = 0; j < 5; j++) {
    const v = (t / 2.4 + j * 0.2) % 1, ys = 770 + ((j * 2) % 5) * 100;
    let y = ys, sc = 0.9, al = 1;
    if (v < 0.35) sc = 0.9 * (0.3 + 0.7 * v / 0.35); else { const q = (v - 0.35) / 0.65; y = lerp(ys, PLATE - 22, q * q); al = clamp((1 - q) * 5); }
    s += `<g transform="translate(${f1(xf)},${f1(y)}) scale(${sc.toFixed(2)})" opacity="${(a * al).toFixed(2)}"><path d="M0,-20 C10,-5 14,3 14,10 A14,14 0 1 1 -14,10 C-14,3 -10,-5 0,-20 z" fill="${C.waterD}" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><ellipse cx="-5" cy="8" rx="3" ry="5.5" fill="#fff" opacity=".8"/></g>`;
  }
  return s;
}
/* wet insulation at the foot of a face: xf the face, dir +1 grows to the right, -1 to the left; w 0..1 */
function wet(id, xf, dir, w, a) {
  if (a <= 0.01 || w <= 0.01) return '';
  const hgt = 340 * w, wid = 150 * w;
  const d = `M${xf},${PLATE} L${xf},${f1(PLATE - hgt)} Q${f1(xf + dir * wid)},${f1(PLATE - hgt * 0.35)} ${f1(xf + dir * wid)},${PLATE} Z`;
  const px = dir > 0 ? xf + 3 : xf - 3 - 150 * w;
  return `<g opacity="${a.toFixed(2)}" clip-path="url(#cav${id})"><path d="${d}" fill="${C.waterD}" opacity=".5"/><path d="${d}" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="14 12" opacity=".9"/><rect x="${f1(px)}" y="${PLATE - 13}" width="${f1(150 * w)}" height="15" rx="7" fill="${C.water}" stroke="#fff" stroke-width="4"/></g>`;
}
const MOLD = (() => { const r = rng(5), out = []; for (let i = 0; i < 30; i++) out.push(i % 3 === 0 ? { x: XH1 + 8 + r() * 100, y: PLATE + 8 + r() * 24, r: 5 + r() * 6 } : { x: XW1 + 6 + r() * 44, y: 1010 + r() * 370, r: 5 + r() * 9 }); return out; })();
function mold(m, a) {
  if (a <= 0.01 || m <= 0.01) return '';
  let s = '';
  MOLD.forEach((p, i) => { const k = easeOut(seg(m, i / MOLD.length * 0.65, i / MOLD.length * 0.65 + 0.35)); if (k > 0.01) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r * k)}" fill="${i % 2 ? C.mold : C.moldL}"/>`; });
  return `<g opacity="${(a * 0.92).toFixed(2)}">${s}</g>`;
}

/* o: {snow, sun, steam; yb: the bottom end of the plastic sheet; glowS: the sheet glows; glowH: the sheathing glows;
       tOut, tOutK: the outdoor thermometer (level, 0 blue .. 1 red); tIn, tInK: the indoor one (0 orange .. 1 blue);
       wd, wf: winter dots (alpha, front); sd, sf: summer dots; dw, ds: drops on the sheathing, on the sheet;
       wetW, wetWA: wet at the sheathing; wetS, wetSA: wet at the sheet; mold, moldA} */
function picture(id, t, o) {
  let s = '';
  s += sun(100, 770, o.sun, t);
  s += tree(o.snow) + GROUND + snowCover(o.snow);
  s += thermo(232, 690, o.tOut, C.cold, C.hot, o.tOutK);
  s += room(t, o.steam);
  s += thermo(1004, 690, o.tIn, C.orange, C.cold, o.tInK);
  s += WALL;
  // the sheathing, wet from the bottom up, and glowing when it is named
  if (o.wetWA > 0.01 && o.wetW > 0.01) s += `<rect x="${XW1 + 2}" y="${f1(lerp(FL, 800, o.wetW))}" width="${XH1 - XW1 - 4}" height="${f1(FL - lerp(FL, 800, o.wetW))}" fill="#12305E" opacity="${(o.wetWA * 0.42).toFixed(2)}"/>`;
  if (o.glowH > 0.01) s += `<rect x="${XW1 - 6}" y="${TOPY}" width="${XH1 - XW1 + 12}" height="${FL - TOPY}" rx="8" fill="${C.orange}" opacity="${(o.glowH * 0.6).toFixed(2)}"/>`;
  s += wet(id, XH1, 1, o.wetW, o.wetWA) + wet(id, XV0, -1, o.wetS, o.wetSA);
  s += mold(o.mold, o.moldA);
  s += sheet(o.yb, o.glowS);
  s += winterDots(t, o.wd, o.wf, o.yb) + summerDots(t, o.sd, o.sf, o.yb);
  s += drops(t, XH1 + 17, o.dw) + drops(t + 1.1, XV0 - 17, o.ds);
  s += snowfall(t, o.snow);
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
function stage(W, H, inner, id) {
  const el = document.getElementById('stage');
  el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('width', W); el.setAttribute('height', H);
  el.innerHTML = defs(id) + `<rect width="${W}" height="${H}" fill="url(#sky${id})"/>` + inner;
}

const STEPS = [
  { n: '1', title: 'Moisture pushes out', reel: ['In winter, moisture in warm indoor', 'air pushes out through the wall.'] },
  { n: '2', title: 'It turns to water', reel: ['At the cold sheathing, it turns to', 'water. That can mean mold and rot.'] },
  { n: '3', title: 'The vapor barrier', reel: ['In cold climates, a vapor barrier goes', 'on the warm side, behind the drywall.'] },
  { n: '4', title: 'Hot, humid: it flips', reel: ['In hot, humid climates, vapor flows the', 'other way. Plastic inside would trap it.'] }
];
const HOOK = [{ t: 'Why put plastic', size: 66 }, { t: 'inside a wall?', size: 84, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it's not for rain.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29.37;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.696, s1: 3.996, s2: 8.017, s3: 12.188, s4: 17.42, fin: 22.761, cta: 26.343, len: 29.37 };
  const pre_ = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  const pulse = 0.75 + 0.25 * Math.sin(t * 9);
  const sheetY = p => lerp(TOPY, FL, p);
  let a, sc, p;

  /* ----- the state of the wall ----- */
  const o = { snow: 1, sun: 0, steam: 1, yb: FL, glowS: 0, glowH: 0, tOut: 0.16, tOutK: 0, tIn: 0.62, tInK: 0, wd: 0, wf: 1, sd: 0, sf: 1, dw: 0, ds: 0, wetW: 0, wetWA: 0, wetS: 0, wetSA: 0, mold: 0, moldA: 0 };
  if (pre_) {
    // the hook: winter, the wall with its plastic sheet
    o.glowS = seg(t, 0.2, 0.5) * (1 - seg(t, 3.0, 3.4)) * pulse;
  } else if (t < T.s2) {
    // step 1: the plastic is rolled back up; moisture from the room goes into the wall
    o.yb = sheetY(1 - easeInOut(seg(d1, 0, 0.6)));
    o.wd = seg(d1, 0.3, 0.6); o.wf = seg(d1, 0.4, 2.5);
  } else if (t < T.s3) {
    // step 2: at the cold sheathing the vapor turns to water; the wall gets wet, then mold
    o.yb = TOPY; o.wd = 1;
    o.glowH = seg(d2, 0.1, 0.3) * (1 - seg(d2, 1.0, 1.3)) * pulse;
    o.dw = seg(d2, 0.5, 0.8); o.wetW = easeOut(seg(d2, 0.9, 3.0)); o.wetWA = seg(d2, 0.9, 1.2);
    o.mold = seg(d2, 2.1, 3.7); o.moldA = 1;
  } else if (t < T.s4) {
    // step 3: the wall dries, the plastic is rolled out behind the drywall, and the vapor is stopped
    const out = 1 - seg(d3, 0.2, 0.9);
    o.wd = 1; o.dw = 1 - seg(d3, 0, 0.4); o.wetW = 1; o.wetWA = out; o.mold = 1; o.moldA = out;
    o.yb = sheetY(easeInOut(seg(d3, 1.0, 1.9)));
    o.glowS = seg(d3, 1.9, 2.1) * (1 - seg(d3, 3.0, 3.3)) * pulse;
  } else if (!post) {
    // step 4: summer in a hot, humid place. The vapor comes from outdoors and stops at the plastic, which is cool
    const k = easeInOut(seg(d4, 0.2, 1.0));
    o.snow = 1 - seg(d4, 0.1, 0.7); o.sun = seg(d4, 0.4, 0.9); o.steam = 1 - seg(d4, 0, 0.5);
    o.tOut = lerp(0.16, 0.88, k); o.tOutK = k; o.tIn = lerp(0.62, 0.5, k); o.tInK = k;
    o.wd = 1 - seg(d4, 0, 0.4);
    o.sd = seg(d4, 0.9, 1.2); o.sf = seg(d4, 1.0, 2.8);
    o.ds = seg(d4, 3.0, 3.3); o.wetS = easeOut(seg(d4, 3.2, 5.0)); o.wetSA = seg(d4, 3.2, 3.5);
  } else {
    // the payoff: without the plastic, the vapor goes on into the room and the wall can dry
    o.snow = 0; o.sun = 1; o.steam = 0; o.tOut = 0.88; o.tOutK = 1; o.tIn = 0.5; o.tInK = 1;
    o.sd = 1; o.yb = sheetY(1 - easeInOut(seg(df, 0.9, 1.7)));
    o.ds = 1 - seg(df, 0.9, 1.2); o.wetS = 1; o.wetSA = 1 - seg(df, 1.5, 2.3);
  }
  const pic = `<g mask="url(#topMask${id})">${picture(id, t, o)}</g>`;

  /* ----- marks on the picture ----- */
  const RX = 901, OX = 143, SX = XV0 + 8, HX = XW1 + 19;   // the middle of the room, of the yard, of the sheet, of the sheathing
  let ov = '';
  // which side is warm: two labels that stay up while the season lasts
  if (!pre_) {
    const win = 1 - seg(t, T.s4, T.s4 + 0.3);
    const bump = 1 + 0.14 * Math.sin(Math.PI * seg(d3, 2.8, 3.5));
    [a, sc] = pop(T.s1 + 0.3); ov += label(id, OX, 950, 'cold outside', a * win, sc, { size: 30, w: 250, fill: C.cold, c: '#fff' });
    [a, sc] = pop(T.s1 + 0.6); ov += label(id, RX, 950, 'warm inside', a * win, sc * bump, { size: 32, w: 256, fill: C.orangeD, c: '#fff' });
    [a, sc] = pop(T.s4 + 0.6); ov += label(id, OX, 950, 'hot + humid', a, sc, { size: 30, w: 244, fill: C.hot, c: '#fff' });
    [a, sc] = pop(T.s4 + 0.9); ov += label(id, RX, 950, 'cool inside', a, sc, { size: 32, w: 246, fill: C.cold, c: '#fff' });
  }
  if (pre_) {
    const out = 1 - seg(t, T.tear0, T.s1);
    { const q = easeBack(seg(t, 0.15, 0.5)); ov += badge(SX, 800, '?', 36, clamp(q * 2) * out, Math.max(0.001, q) * (1 + 0.06 * Math.sin(t * 6))); }
    [a, sc] = pop(0.9); ov += leader(RX - 142, 1040, SX + 2, 1040, a * out) + label(id, RX, 1040, 'plastic sheet', a * out, sc, { size: 32, w: 290, fill: C.orangeD, c: '#fff' });
    [a, sc] = pop(1.4); ov += leader(RX - 88, 1130, XV1 + 19, 1130, a * out) + label(id, RX, 1130, 'drywall', a * out, sc, { size: 32, w: 180 });
    [a, sc] = pop(1.8); ov += label(id, 516, 1210, 'insulation', a * out, sc, { size: 32, w: 230 });
    [a, sc] = pop(2.2); ov += leader(204, 1060, XS0 + 16, 1060, a * out) + label(id, 122, 1060, 'siding', a * out, sc, { size: 32, w: 164 });
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.2, T.s2), o2 = 1 - seg(t, T.s3 - 0.2, T.s3), o3 = 1 - seg(t, T.s4 - 0.2, T.s4), o4 = 1 - seg(t, T.fin - 0.2, T.fin);
    if (t < T.s2) {
      // step 1
      [a, sc, p] = pop(T.s1 + 1.1); if (p > 0) ov += badge(790, 1060, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 1.1); ov += label(id, 926, 1060, 'moisture', a * o1, sc, { size: 32, w: 200, fill: C.waterD, c: '#fff' });
      [a, sc] = pop(T.s1 + 2.3); ov += arrow(850, 850, XH1 + 14, 850, a * o1);
    } else if (t < T.s3) {
      // step 2
      [a, sc, p] = pop(T.s2 + 0.2); if (p > 0) ov += badge(HX, 790, '2', 30, a * o2, sc);
      [a, sc] = pop(T.s2 + 0.2); ov += leader(400, 890, HX, 890, a * o2) + label(id, 540, 890, 'cold sheathing', a * o2, sc, { size: 30, w: 286 });
      [a, sc] = pop(T.s2 + 1.1); ov += leader(480, 1030, XH1 + 24, 1070, a * o2) + label(id, 540, 1012, 'water', a * o2, sc, { size: 32, w: 150, fill: C.waterD, c: '#fff' });
      [a, sc] = pop(T.s2 + 2.5); ov += cross(416, 1250, a * o2, sc) + label(id, 552, 1250, 'mold + rot', a * o2, sc, { size: 30, w: 212, fill: C.hot, c: '#fff' });
    } else if (t < T.s4) {
      // step 3
      [a, sc, p] = pop(T.s3 + 2.0); if (p > 0) ov += badge(SX, 800, '3', 30, a * o3, sc);
      [a, sc] = pop(T.s3 + 2.0); ov += leader(RX - 142, 1040, SX + 2, 1040, a * o3) + label(id, RX, 1040, 'vapor barrier', a * o3, sc, { size: 32, w: 290, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s3 + 3.9); ov += leader(RX - 88, 1130, XV1 + 19, 1130, a * o3) + label(id, RX, 1130, 'drywall', a * o3, sc, { size: 32, w: 180 });
      [a, sc] = pop(T.s3 + 4.3); ov += check(420, 1250, a * o3, sc) + label(id, 544, 1250, 'stays dry', a * o3, sc, { size: 32, w: 200, fill: C.green, c: '#fff' });
    } else {
      // step 4
      [a, sc] = pop(T.s4 + 1.9); ov += arrow(300, 850, XV0 - 14, 850, a * o4);
      [a, sc, p] = pop(T.s4 + 3.1); if (p > 0) ov += badge(XV0 - 44, 760, '4', 30, a * o4, sc);
      [a, sc] = pop(T.s4 + 3.3); ov += leader(552, 1030, XV0 - 24, 1070, a * o4) + label(id, 492, 1012, 'water', a * o4, sc, { size: 32, w: 150, fill: C.waterD, c: '#fff' });
      [a, sc] = pop(T.s4 + 3.9); ov += cross(420, 1250, a * o4, sc) + label(id, 538, 1250, 'trapped', a * o4, sc, { size: 32, w: 176, fill: C.hot, c: '#fff' });
    }
  } else {
    const q1 = 1 - seg(df, 0.7, 0.95);
    ov += leader(552, 1030, XV0 - 24, 1070, q1) + label(id, 492, 1012, 'water', q1, 1, { size: 32, w: 150, fill: C.waterD, c: '#fff' });
    ov += cross(420, 1250, q1, 1) + label(id, 538, 1250, 'trapped', q1, 1, { size: 32, w: 176, fill: C.hot, c: '#fff' });
    [a, sc] = pop(T.fin + 1.7); ov += leader(RX - 116, 1040, SX, 1040, a) + label(id, RX, 1040, 'no plastic', a, sc, { size: 32, w: 236, fill: C.orangeD, c: '#fff' });
    [a, sc] = pop(T.fin + 2.4); ov += check(420, 1250, a, sc) + label(id, 548, 1250, 'it can dry', a, sc, { size: 32, w: 208, fill: C.green, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 21 ? 58 : s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: Math.max(...s.reel.map(x => x.length)) > 37 ? 42 : 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `Opening a wall?`, size: 48 }, { raw: `<tspan fill="${C.hint}">Check your climate</tspan>`, size: 56, gap: 18 }, { raw: `<tspan fill="${C.hint}">before adding plastic.</tspan>`, size: 56, gap: 8 }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const s2 = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${s2})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a remodeler</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pic + ov + cards + cta;
  stage(W, H, inner, id);
};
