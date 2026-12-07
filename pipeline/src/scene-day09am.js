/* The Section Cut — Day 9 AM scene: Stem wall vs. monolithic slab. One pour (the floor and its thick edge are one piece),
   or three parts (a footing, a short wall, then the slab) (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. One picture, a cut through the edge of a house on a slab (outdoors | wall | room),
   drawn with either foundation. It is shown two ways:
   - full screen (steps 1 to 4): the monolithic slab first, then the stem wall;
   - as two panels side by side (hook and payoff): monolithic on the left, stem wall on the right.
   Not to scale. Everything that matters stays above y = 1620; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA', steel: '#2B3147',
  wood: '#CB9257', woodD: '#A8733D', woodL: '#DDAA72',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993', osb: '#D3A862', batt: '#F6D77A', battD: '#E2B94F',
  room: '#F6EFE4', roomD: '#E9DFD0', pit: '#2B3350', grass: '#6CBF4B', grassD: '#4E9E33',
  siding: '#52B3AC', sidingD: '#2C8580', board: '#E3E7EC', boardD: '#BFC6D0',
  hot: '#FF4B2B', green: '#2FB673', greenL: '#5FE0A0',
  water: '#3FA9EC', waterD: '#1E88E5', waterL: '#C9EBFD', ice: '#CFEBFB',
  cream: '#FFF6E2', creamD: '#EBDCB8', slate: '#3A4462', sun: '#FFC93C',
  gravelBg: '#56617A', stoneE: '#7C8799', cloud: '#EDF2F8', cloudD: '#C3CEDD'
};
const FONT = "Poppins, 'Inter', sans-serif";
const STONE = [C.concrete, C.concreteL, '#B5BDC9', C.concreteD];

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
const ptsStr = a => a.map(p => `${f1(p[0])},${f1(p[1])}`).join(' ');
function pack(seed, tries, r0, r1, box, inside, list = []) {
  const r = rng(seed);
  for (let i = 0; i < tries; i++) {
    const rr = r0 + r() * (r1 - r0), x = box[0] + r() * (box[2] - box[0]), y = box[1] + r() * (box[3] - box[1]), c = Math.floor(r() * 4);
    if (!inside(x, y, rr)) continue;
    let ok = true;
    for (const q of list) if (Math.hypot(x - q.x, y - q.y) < (rr + q.r) * 0.94) { ok = false; break; }
    if (ok) list.push({ x, y, r: rr, c });
  }
  return list;
}
const stones = list => list.map(q => `<circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="${f1(q.r)}" fill="${STONE[q.c]}" stroke="${C.stoneE}" stroke-width="1.8"/>`).join('');
function specks(seed, n, box, inside) { const r = rng(seed), out = []; for (let i = 0; i < n; i++) { const x = box[0] + r() * (box[2] - box[0]), y = box[1] + r() * (box[3] - box[1]), rr = 1.6 + r() * 2.6, l = r() > 0.5; if (inside(x - 7, y - 7) && inside(x + 7, y + 7) && inside(x + 7, y - 7) && inside(x - 7, y + 7)) out.push({ x, y, r: rr, l }); } return out; }
const drawSp = list => list.map(p => `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.concreteL : C.concreteD}"/>`).join('');

/* ---------- geometry (the full-screen picture) ---------- */
const G = 1040;                 // the ground outside
const F = 960;                  // the top of the floor slab
const SL = 56;                  // the slab
const X0 = 300, INX = X0 + 84;  // the outside face of the wall and of the concrete; the room side of the drywall
const GB = F + SL + 44;         // the bottom of the gravel under the slab
/* monolithic: the slab turns down into a thick edge */
const EB = 1240, EW = 240, HX = 660;
const MONO = [[X0, F], [1100, F], [1100, F + SL], [HX, F + SL], [X0 + EW, EB], [X0, EB]];
const hauX = y => HX - (y - (F + SL)) / (EB - (F + SL)) * (HX - (X0 + EW));
const inMono = (x, y) => x > X0 && y > F && ((y < F + SL && x < 1100) || (y < EB && x < hauX(y)));
/* stem wall: a footing, a short wall on it, and the slab inside */
const SW = 112, FT = 1400, FH = 84, FX0 = 216, FX1 = 496;
const FOOT = [FX0, FT, FX1 - FX0, FH], WALL = [X0, F, SW, FT - F], SLAB = [X0 + SW, F, 1100 - X0 - SW, SL];
const FL = 1320;                // the frost line
const inRect = R => (x, y) => x > R[0] && x < R[0] + R[2] && y > R[1] && y < R[1] + R[3];

const SP_MONO = specks(61, 520, [X0, F, 1100, EB], inMono);
const SP_PART = [specks(62, 110, [FX0, FT, FX1, FT + FH], inRect(FOOT)), specks(63, 150, [X0, F, X0 + SW, FT], inRect(WALL)), specks(64, 150, [X0 + SW, F, 1100, F + SL], inRect(SLAB))];
const GRAVEL = pack(33, 1500, 5, 9, [X0 + SW, F + SL, 1100, GB], (x, y, r) => x > X0 + SW + r && y > F + SL + 3 + r && y < GB - 2 - r);
const PEBBLES = (() => { const r = rng(7), out = []; for (let i = 0; i < 210; i++) { const x = r() * 1080, y = G + 30 + r() * 900; if (x > X0 && y < GB + 12) continue; out.push({ x, y, r: 2.5 + r() * 6.5, l: r() > 0.5 }); } return out; })();
const FLAKES = (() => { const r = rng(17), out = []; for (let i = 0; i < 9; i++) out.push({ x: 28 + (i % 3) * 92 + r() * 30, y: G + 62 + Math.floor(i / 3) * 80 + r() * 26, s: 0.8 + r() * 0.4 }); return out; })();

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="720" fill="#000"/><rect x="-100" y="620" width="1300" height="80" fill="url(#fade${id})"/><rect x="-100" y="700" width="1300" height="1500" fill="#fff"/></mask>
  <clipPath id="monoShape${id}"><polygon points="${ptsStr(MONO)}"/></clipPath>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}

function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}
function snowCloud(x, y, s, a) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${f1(x)},${y}) scale(${s})" opacity="${a.toFixed(2)}"><g fill="${C.cloudD}"><ellipse cx="0" cy="10" rx="78" ry="34"/><ellipse cx="-60" cy="20" rx="52" ry="26"/><ellipse cx="64" cy="22" rx="58" ry="26"/></g><g fill="${C.cloud}"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g></g>`;
}
function snow(t, x0, x1, y0, y1, a, n) {
  if (a <= 0.01) return '';
  let s = '';
  for (let i = 0; i < n; i++) {
    const u = (t * 0.32 + i * 0.619) % 1, x = x0 + ((i * 97) % 100) / 100 * (x1 - x0) + 10 * Math.sin(t * 2 + i), y = lerp(y0, y1, u);
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${i % 3 ? 6 : 8}" fill="#fff" opacity="${(a * clamp(u * 6) * clamp((1 - u) * 6)).toFixed(2)}"/>`;
  }
  return s;
}
function sun(x, y, p, t) {
  if (p <= 0.01) return '';
  const sc = Math.max(0.001, easeBack(p)); let rays = '';
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + t * 0.5; rays += `<line x1="${f1(Math.cos(a) * 60)}" y1="${f1(Math.sin(a) * 60)}" x2="${f1(Math.cos(a) * 80)}" y2="${f1(Math.sin(a) * 80)}" stroke="${C.sun}" stroke-width="9" stroke-linecap="round"/>`; }
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${clamp(p * 2).toFixed(2)}">${rays}<circle r="48" fill="${C.sun}"/><circle r="48" fill="none" stroke="${C.orange}" stroke-width="5"/></g>`;
}

/* ---------- labels ---------- */
function label(id, x, y, text, a, sc, opt = {}) {
  if (a <= 0.01) return '';
  const size = opt.size ?? 26, w = opt.w ?? (text.length * size * 0.56 + 44), h = size * 1.7;
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${opt.fill ?? '#fff'}" ${opt.fill ? 'stroke="#fff" stroke-width="3"' : `stroke="${C.navy}" stroke-width="3"`} filter="url(#soft${id})"/><text x="0" y="${size * 0.35}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${opt.c ?? C.navy}">${esc(text)}</text></g>`;
}
function leader(x0, y0, x1, y1, a) {
  if (a <= 0.01) return '';
  return `<g opacity="${a.toFixed(2)}"><line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="#fff" stroke-width="9" stroke-linecap="round"/><line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${C.navy}" stroke-width="4.5" stroke-linecap="round"/><circle cx="${x1}" cy="${y1}" r="7" fill="${C.navy}" stroke="#fff" stroke-width="3"/></g>`;
}
function check(x, y, a, sc) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="33" fill="#fff"/><circle r="28" fill="${C.green}"/><path d="M-13,1 L-4,10 L13,-9" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

/* ---------- the ground and the house (the same in both pictures) ---------- */
const GROUND = (() => {
  let s = `<rect x="-20" y="${G}" width="1120" height="960" fill="${C.soil}"/>`;
  for (const p of PEBBLES) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`;
  // gravel under the slab
  s += `<rect x="${X0 + SW}" y="${F + SL}" width="${1100 - X0 - SW}" height="${GB - F - SL}" fill="${C.gravelBg}"/>` + stones(GRAVEL);
  return s;
})();
function grass(snowA) {
  let blades = ''; const r = rng(5);
  for (let i = 0; i < 23; i++) { const x = 6 + i * 11.6 + r() * 5, h = 12 + r() * 16; blades += `<path d="M${f1(x)},${G + 4} q${f1(-3 + r() * 6)},${f1(-h * 0.6)} ${f1(-4 + r() * 8)},${f1(-h)}" stroke="${r() > 0.5 ? C.grass : C.grassD}" stroke-width="4" fill="none" stroke-linecap="round"/>`; }
  let s = `<g><circle cx="52" cy="${G - 46}" r="44" fill="${C.grassD}"/><circle cx="106" cy="${G - 58}" r="52" fill="${C.grass}"/><circle cx="160" cy="${G - 40}" r="40" fill="${C.grassD}"/><circle cx="90" cy="${G - 78}" r="9" fill="#8ED36B"/><circle cx="132" cy="${G - 46}" r="7" fill="#8ED36B"/></g>`;
  s += `<rect x="-20" y="${G}" width="${X0 + 20}" height="24" fill="${C.grass}"/><rect x="-20" y="${G + 18}" width="${X0 + 20}" height="8" fill="${C.grassD}"/>${blades}`;
  if (snowA > 0.01) s += `<g opacity="${snowA.toFixed(2)}"><rect x="-20" y="${G - 8}" width="${X0 - 14}" height="22" rx="10" fill="#fff"/><ellipse cx="106" cy="${G - 104}" rx="46" ry="14" fill="#fff"/><ellipse cx="52" cy="${G - 84}" rx="30" ry="10" fill="#fff"/><ellipse cx="164" cy="${G - 74}" rx="28" ry="10" fill="#fff"/></g>`;
  return s;
}
/* frozen ground down to the frost line */
function frostBand(a) {
  if (a <= 0.01) return '';
  let s = `<rect x="-20" y="${G + 24}" width="${X0 + 20}" height="${FL - G - 24}" fill="#E3F4FD" opacity="0.88"/>`;
  for (const k of FLAKES) s += `<g transform="translate(${f1(k.x)},${f1(k.y)}) scale(${k.s.toFixed(2)})" stroke="#fff" stroke-width="5" stroke-linecap="round"><line x1="-13" y1="0" x2="13" y2="0"/><line x1="-6.5" y1="-11" x2="6.5" y2="11"/><line x1="-6.5" y1="11" x2="6.5" y2="-11"/></g>`;
  s += `<line x1="-20" y1="${FL}" x2="${X0 - 4}" y2="${FL}" stroke="${C.navy}" stroke-width="10" stroke-dasharray="18 14" opacity="0.35"/><line x1="-20" y1="${FL}" x2="${X0 - 4}" y2="${FL}" stroke="#fff" stroke-width="6" stroke-dasharray="18 14"/>`;
  return `<g opacity="${a.toFixed(2)}">${s}</g>`;
}
const HOUSE = (() => {
  let s = '';
  // the room, the baseboard, a plant
  s += `<rect x="${INX}" y="480" width="740" height="${F - 480}" fill="${C.room}"/><rect x="${INX}" y="${F - 38}" width="740" height="32" fill="#fff"/><rect x="${INX}" y="${F - 42}" width="740" height="5" fill="${C.roomD}"/><rect x="${INX}" y="${F - 7}" width="740" height="8" fill="${C.woodD}"/>`;
  s += `<g transform="translate(20,${F - 778})"><path d="M900,720 q-34,-50 -12,-108 q26,52 12,108 M900,720 q-4,-70 34,-112 q4,62 -34,112 M900,720 q-52,-22 -66,-74 q46,16 66,74" fill="${C.grass}"/><path d="M872,716 h56 l-8,56 h-40 z" fill="${C.orange}"/><rect x="868" y="708" width="64" height="14" rx="4" fill="${C.orangeD}"/></g>`;
  // the wall: insulation over a bottom plate, drywall inside, sheathing and lap siding outside
  s += `<rect x="${X0}" y="480" width="72" height="${F - 20 - 480}" fill="${C.batt}"/>`;
  for (let y = 520; y < F - 34; y += 34) s += `<path d="M${X0 + 4},${y} q16,-13 32,0 t32,0" fill="none" stroke="${C.battD}" stroke-width="4" stroke-linecap="round"/>`;
  s += `<rect x="${X0}" y="${F - 20}" width="72" height="20" fill="${C.pine}"/><rect x="${X0}" y="${F - 20}" width="72" height="5" fill="${C.pineL}"/><rect x="${X0 + 72}" y="480" width="12" height="${F - 480}" fill="${C.board}"/><rect x="${X0 + 81}" y="480" width="3" height="${F - 480}" fill="${C.boardD}"/>`;
  s += `<rect x="${X0 - 10}" y="480" width="10" height="${F + 6 - 480}" fill="${C.osb}"/>`;
  for (let y = F + 12 - 52 - 46 * 10; y <= F + 12 - 52; y += 46) s += `<polygon points="${X0 - 10},${y} ${X0 - 10},${y + 52} ${X0 - 32},${y + 52} ${X0 - 23},${y}" fill="${C.siding}"/><rect x="${X0 - 32}" y="${y + 45}" width="22" height="7" fill="${C.sidingD}"/>`;
  return s;
})();

/* ---------- the monolithic slab. o: {cA (how solid), pour 0..1 (how full), form (the form board), hi (highlight)} ---------- */
function mono(id, o) {
  const yl = lerp(EB, F, o.pour);
  let s = `<polyline points="${ptsStr([[1100, F + SL], [HX, F + SL], [X0 + EW, EB]])}" fill="none" stroke="${C.navy}" stroke-width="4"/>`;
  if (o.cA < 0.99 || o.pour < 0.999) s += `<polygon points="${ptsStr(MONO)}" fill="${C.pit}" opacity="0.85"/>`;
  if (o.form > 0.01) s += `<g opacity="${o.form.toFixed(2)}"><rect x="${X0 - 16}" y="${F - 10}" width="16" height="${G - F + 34}" fill="${C.pine}" stroke="${C.pineD}" stroke-width="3"/><polygon points="${X0 - 44},${G + 20} ${X0 - 34},${G + 20} ${X0 - 16},${F + 14} ${X0 - 16},${F + 34}" fill="${C.pineD}"/></g>`;
  const body = `<polygon points="${ptsStr(MONO)}" fill="${C.concrete}"/>${drawSp(SP_MONO)}<rect x="${X0}" y="${F}" width="800" height="7" fill="${C.concreteL}"/>
    <polygon points="${ptsStr(MONO)}" fill="none" stroke="${C.concreteD}" stroke-width="5" stroke-linejoin="round"/>
    <circle cx="${X0 + 56}" cy="${EB - 36}" r="9" fill="${C.steel}"/><circle cx="${X0 + EW - 62}" cy="${EB - 36}" r="9" fill="${C.steel}"/>
    <line x1="${X0 + 30}" y1="${F + 30}" x2="1100" y2="${F + 30}" stroke="${C.steel}" stroke-width="4" stroke-dasharray="3 26" stroke-linecap="round"/>`;
  if (o.cA > 0.01) s += `<clipPath id="mp${id}"><rect x="-40" y="${f1(yl)}" width="1200" height="1200"/></clipPath><g opacity="${o.cA.toFixed(2)}" clip-path="url(#mp${id})">${body}</g>`;
  if (o.pour > 0.01 && o.pour < 0.995) s += `<g clip-path="url(#monoShape${id})"><rect x="0" y="${f1(yl)}" width="1200" height="8" fill="#fff" opacity="0.95"/></g>`;
  if (o.hi > 0.01) s += `<polygon points="${ptsStr(MONO)}" fill="none" stroke="${C.orange}" stroke-width="14" stroke-linejoin="round" opacity="${(0.9 * o.hi).toFixed(2)}"/>`;
  return s;
}
/* ---------- the stem wall. o: {p: [footing, wall, slab] each 0..1, ghost (outline of what is still to come), hi: [..]} ---------- */
function stem(id, o) {
  let s = `<line x1="${X0 + SW}" y1="${F + SL}" x2="1100" y2="${F + SL}" stroke="${C.navy}" stroke-width="4"/>`;
  [FOOT, WALL, SLAB].forEach((R, i) => {
    const p = o.p[i], [x, y, w, h] = R;
    if (p < 0.999) {
      s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.pit}" opacity="0.85"/>`;
      if (o.ghost > 0.01) s += `<rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 6}" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="14 10" opacity="${o.ghost.toFixed(2)}"/>`;
    }
    if (p > 0.005) {
      const clip = i === 2 ? `<rect x="${x}" y="${y}" width="${f1(w * p)}" height="${h}"/>` : `<rect x="${x}" y="${f1(y + h * (1 - p))}" width="${w}" height="${f1(h * p)}"/>`;
      s += `<clipPath id="sp${i}${id}">${clip}</clipPath><g clip-path="url(#sp${i}${id})"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.concrete}"/>${drawSp(SP_PART[i])}<rect x="${x}" y="${y}" width="${w}" height="7" fill="${C.concreteL}"/><rect x="${x + 2.5}" y="${y + 2.5}" width="${w - 5}" height="${h - 5}" fill="none" stroke="${C.concreteD}" stroke-width="5"/>`;
      if (i === 0) s += `<circle cx="${x + 56}" cy="${y + h - 30}" r="9" fill="${C.steel}"/><circle cx="${x + w - 56}" cy="${y + h - 30}" r="9" fill="${C.steel}"/>`;
      if (i === 2) s += `<line x1="${x + 20}" y1="${y + 30}" x2="1100" y2="${y + 30}" stroke="${C.steel}" stroke-width="4" stroke-dasharray="3 26" stroke-linecap="round"/>`;
      s += `</g>`;
      if (p < 0.995) s += i === 2 ? `<rect x="${f1(x + w * p - 8)}" y="${y}" width="8" height="${h}" fill="#fff" opacity="0.95"/>` : `<rect x="${x}" y="${f1(y + h * (1 - p))}" width="${w}" height="8" fill="#fff" opacity="0.95"/>`;
    }
    if (o.hi[i] > 0.01) s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${C.orange}" stroke-width="14" stroke-linejoin="round" opacity="${(0.9 * o.hi[i]).toFixed(2)}"/>`;
  });
  return s;
}

/* the whole picture with one foundation. o also has: house (how solid), sun, frost */
function sectionView(id, type, t, o) {
  let s = GROUND + frostBand(o.frost) + grass(o.frost);
  s += type === 'mono' ? mono(id, o) : stem(id, o);
  s += `<g opacity="${o.house.toFixed(2)}" mask="url(#topMask${id})">${HOUSE}</g>`;
  const wk = o.wk ?? 1, wx = lerp(208, 140, wk), ws = lerp(0.58, 1, wk);     // the weather sits closer to the house in a panel
  if (o.sun > 0.01) s += `<g transform="translate(${f1(wx)},${f1(lerp(772, 760, wk))}) scale(${ws.toFixed(3)})">${sun(0, 0, o.sun, t)}</g>`;
  if (o.frost > 0.01) s += snowCloud(lerp(206, 128, wk), lerp(752, 740, wk), lerp(0.5, 0.95, wk), o.frost) + snow(t, lerp(150, 20, wk), 250, lerp(784, 780, wk), G - 6, o.frost, 9);
  return s;
}

/* ---------- two layouts: k = 0 a panel (monolithic left, stem wall right), k = 1 the full screen ---------- */
const SRC = { x: 150, y: 620 }, P = { w: 490, h: 860, y: 610, s: 0.875 }, PX = { mono: 40, stem: 550 };
const mapP = (type, x, y) => [PX[type] + (x - SRC.x) * P.s, P.y + (y - SRC.y) * P.s];
function panel(type, k, a, inner, dx = 0) {
  if (a <= 0.01) return '';
  const s = lerp(P.s, 1, k), tx = lerp(PX[type] - SRC.x * P.s, 0, k) + dx, ty = lerp(P.y - SRC.y * P.s, 0, k);
  const cx = lerp(PX[type], -20, k) + dx, cy = lerp(P.y, -20, k), cw = lerp(P.w, 1120, k), ch = lerp(P.h, 1960, k), rx = lerp(36, 0, k);
  const fr = 1 - seg(k, 0, 0.5), rect = `x="${f1(cx)}" y="${f1(cy)}" width="${f1(cw)}" height="${f1(ch)}" rx="${f1(rx)}"`;
  return `<g opacity="${a.toFixed(2)}"><clipPath id="pc${type}"><rect ${rect}/></clipPath><g clip-path="url(#pc${type})">${fr > 0.01 ? `<rect ${rect} fill="#fff" opacity="${(0.45 * fr).toFixed(2)}"/>` : ''}<g transform="translate(${f1(tx)},${f1(ty)}) scale(${s.toFixed(4)})">${inner}</g></g>${fr > 0.01 ? `<rect ${rect} fill="none" stroke="#fff" stroke-width="8" opacity="${fr.toFixed(2)}"/>` : ''}</g>`;
}

/* a small picture: the same wall on a sloped lot */
function slopeInset(id, x, y, a, sc) {
  if (a <= 0.01) return '';
  const w = 520, h = 340, gy = v => 190 + v * 0.2, hx0 = 100, hx1 = 388, fl = 160;
  let s = `<rect width="${w}" height="${h}" rx="30" fill="#fff" filter="url(#shadow${id})"/><clipPath id="in${id}"><rect x="6" y="6" width="${w - 12}" height="${h - 12}" rx="25"/></clipPath><g clip-path="url(#in${id})"><rect width="${w}" height="${h}" fill="#D9EFFC"/>`;
  // the wall: level on top, following the ground below
  s += `<polygon points="${hx0},${fl} ${hx1},${fl} ${hx1},${gy(hx1) + 30} ${hx0},${gy(hx0) + 30}" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>`;
  // the house
  s += `<rect x="${hx0}" y="80" width="${hx1 - hx0}" height="${fl - 80}" fill="${C.cream}"/>`;
  for (let yy = 96; yy < fl; yy += 16) s += `<line x1="${hx0}" y1="${yy}" x2="${hx1}" y2="${yy}" stroke="${C.creamD}" stroke-width="2.5"/>`;
  s += `<polygon points="${hx0 - 22},84 ${(hx0 + hx1) / 2},24 ${hx1 + 22},84" fill="${C.slate}"/><rect x="${hx0 + 34}" y="100" width="54" height="42" rx="4" fill="${C.waterL}" stroke="#fff" stroke-width="5"/><rect x="${hx1 - 90}" y="98" width="42" height="62" rx="4" fill="${C.siding}" stroke="#fff" stroke-width="5"/>`;
  // the sloping ground
  s += `<polygon points="0,${gy(0)} ${w},${gy(w)} ${w},${h} 0,${h}" fill="${C.soil}"/><polyline points="0,${gy(0)} ${w},${gy(w)}" fill="none" stroke="${C.grass}" stroke-width="13"/>`;
  // how much wall shows at each end
  const bar = (bx, y1) => `<line x1="${bx}" y1="${fl + 2}" x2="${bx}" y2="${f1(y1 - 8)}" stroke="#fff" stroke-width="13" stroke-linecap="round"/><line x1="${bx}" y1="${fl + 2}" x2="${bx}" y2="${f1(y1 - 8)}" stroke="${C.orange}" stroke-width="7" stroke-linecap="round"/>`;
  s += bar(hx0 - 16, gy(hx0 - 16)) + bar(hx1 + 16, gy(hx1 + 16)) + `</g>`;
  const tag = (tx, ty, text, tw) => `<g transform="translate(${tx},${ty})"><rect x="${-tw / 2}" y="-23" width="${tw}" height="46" rx="23" fill="${C.navy}"/><text x="0" y="10" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="28" fill="#fff">${text}</text></g>`;
  s += tag(92, 292, 'short', 120) + tag(424, 304, 'taller', 124) + tag(416, 44, 'on a slope', 184);
  return `<g transform="translate(${x + w / 2},${y + h / 2}) scale(${sc.toFixed(3)}) translate(${-w / 2},${-h / 2})" opacity="${a.toFixed(2)}">${s}</g>`;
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
  { n: '1', title: 'Monolithic slab', reel: ['One pour. Floor and thick', 'edge, in one piece.'] },
  { n: '2', title: 'Quicker, cheaper', reel: ['Common on flat lots', 'with mild winters.'] },
  { n: '3', title: 'Stem wall', reel: ['Three parts: a footing,', 'a short wall, then the slab.'] },
  { n: '4', title: 'Deeper and taller', reel: ['Footing below the frost line.', 'Wall taller on a slope.'] }
];
const HOOK = [{ t: 'Is your foundation', size: 62 }, { t: 'one piece or three?', size: 80, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> the ground decides.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29.31;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 4.297, s1: 4.647, s2: 9.248, s3: 13.217, s4: 17.524, fin: 21.884, cta: 26.039, len: 29.31 };
  const pre = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  let a, sc, p;

  const kIn = easeInOut(seg(t, T.tear0 + 0.02, T.s1 + 0.12));      // the monolithic panel opens to the full screen
  const kOut = easeInOut(seg(t, T.fin + 0.05, T.fin + 0.7));       // the stem wall goes back into its panel
  const x3 = easeInOut(seg(t, T.s3 - 0.18, T.s3 + 0.22));          // full screen: monolithic turns into stem wall

  /* ----- the monolithic picture ----- */
  let pics = '';
  const monoOn = t < T.s3 + 0.22 || post;
  if (monoOn) {
    const d1 = t - T.s1;
    const o = { cA: 1, pour: 1, form: 0, hi: 0, house: 1, sun: 0, frost: 0 };
    if (pre) o.hi = seg(t, 2.3, 2.5) * (1 - seg(t, 3.3, 3.7)) * (0.7 + 0.3 * Math.sin(t * 9));
    else if (!post) {
      // step 1: empty, then one pour
      if (d1 < 0.4) { o.cA = 1 - seg(d1, 0.05, 0.32); }
      else { o.pour = easeInOut(seg(d1, 0.4, 2.0)); }
      o.form = seg(d1, 0.05, 0.3) * (1 - seg(d1, 2.1, 2.5));
      o.house = lerp(1, 0.2, seg(d1, 0.05, 0.3) * (1 - seg(d1, 2.05, 2.55)));
      o.sun = seg(t, T.s2 + 2.3, T.s2 + 2.7);
    } else { o.sun = 1; o.wk = 0; }
    const view = sectionView(id, 'mono', t, o);
    pics += post ? panel('mono', 0, seg(t, T.fin + 0.35, T.fin + 0.75), view, -60 * (1 - easeOut(seg(t, T.fin + 0.35, T.fin + 0.8)))) : panel('mono', kIn, 1, view);
  }
  /* ----- the stem wall picture ----- */
  const stemOn = t < T.s1 + 0.12 || t > T.s3 - 0.18;
  if (stemOn) {
    const d3 = t - T.s3, d4 = t - T.s4;
    const o = { p: [1, 1, 1], ghost: 0, hi: [0, 0, 0], house: 1, sun: 0, frost: 0 };
    if (pre || t < T.s1 + 0.12) o.hi = [0, 1, 2].map(i => seg(t, 2.3 + i * 0.3, 2.5 + i * 0.3) * (1 - seg(t, 3.5, 3.9)) * (0.7 + 0.3 * Math.sin(t * 9)));
    else {
      // step 3: a footing, a short wall, then the slab
      o.p = [easeInOut(seg(d3, 1.85, 2.4)), easeInOut(seg(d3, 2.55, 3.15)), easeInOut(seg(d3, 3.25, 3.8))];
      o.ghost = 0.75 + 0.25 * Math.sin(t * 7);
      o.house = lerp(0.2, 1, seg(d3, 3.7, 4.2));
      o.frost = seg(d4, 0.2, 0.8);
      o.wk = post ? 1 - kOut : 1;
    }
    const view = sectionView(id, 'stem', t, o);
    pics += t < T.s1 + 0.12 ? panel('stem', 0, 1 - seg(t, T.tear0, T.tear0 + 0.3), view, 160 * kIn) : panel('stem', post ? 1 - kOut : 1, post ? 1 : x3, view);
  }

  /* ----- marks on the pictures ----- */
  let ov = '';
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.25);
    [['mono', 430, 1128], ['stem', 356, 1442], ['stem', 356, 1200], ['stem', 600, 988]].forEach(([ty, x, y], i) => {
      const q = easeBack(seg(t, 0.45 + i * 0.14, 0.8 + i * 0.14)), pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6), m = mapP(ty, x, y);
      ov += badge(f1(m[0]), f1(m[1]), '?', 28, qa * clamp(q * 2), Math.max(0.001, q) * pulse);
    });
    [a, sc] = pop(1.3); ov += label(id, 285, 1420, 'one piece', a * qa, sc, { size: 32, w: 230 });
    [a, sc] = pop(1.7); ov += label(id, 795, 1420, 'three pieces', a * qa, sc, { size: 32, w: 270 });
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.12, T.s2 + 0.15), o2 = 1 - seg(t, T.s3 - 0.25, T.s3 - 0.02), o3 = 1 - seg(t, T.s4 - 0.15, T.s4 + 0.1);
    // steps 1 and 2: one badge on the concrete
    if (t < T.s3) {
      [a, sc, p] = pop(T.s1 + 1.75); const two = t >= T.s2, b2 = seg(t, T.s2, T.s2 + 0.3);
      if (p > 0) ov += badge(430, 1128, two ? '2' : '1', 30, a * o2, sc * (two ? Math.max(0.6, easeBack(b2)) : 1));
      [a, sc] = pop(T.s1 + 2.3); ov += leader(840, 1108, 840, F + 30, a * o1) + label(id, 840, 1132, 'floor slab', a * o1, sc, { size: 28, w: 210 });
      [a, sc] = pop(T.s1 + 2.9); ov += leader(232, 1190, X0 + 26, 1190, a * o1) + label(id, 128, 1190, 'thick edge', a * o1, sc, { size: 28, w: 212 });
      [a, sc] = pop(T.s1 + 3.5); ov += check(520, 1330, a * o1, sc) + label(id, 742, 1330, 'one piece of concrete', a * o1, sc, { size: 28, w: 372, fill: C.green, c: '#fff' });
      // step 2
      [a, sc] = pop(T.s2 + 0.3); ov += check(690, 1160, a * o2, sc) + label(id, 822, 1160, 'quicker', a * o2, sc, { size: 30, w: 176 });
      [a, sc] = pop(T.s2 + 0.9); ov += check(690, 1250, a * o2, sc) + label(id, 846, 1250, 'costs less', a * o2, sc, { size: 30, w: 224 });
      const fa = seg(t, T.s2 + 1.6, T.s2 + 1.9) * o2;
      if (fa > 0.01) ov += `<g opacity="${fa.toFixed(2)}"><line x1="22" y1="${G + 78}" x2="262" y2="${G + 78}" stroke="#fff" stroke-width="12" stroke-linecap="round"/><line x1="22" y1="${G + 78}" x2="262" y2="${G + 78}" stroke="${C.orange}" stroke-width="6" stroke-linecap="round"/><polygon points="14,${G + 78} 40,${G + 62} 40,${G + 94}" fill="${C.orange}" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><polygon points="270,${G + 78} 244,${G + 62} 244,${G + 94}" fill="${C.orange}" stroke="#fff" stroke-width="4" stroke-linejoin="round"/></g>`;
      [a, sc] = pop(T.s2 + 1.75); ov += label(id, 142, G + 136, 'flat lot', a * o2, sc, { size: 30, w: 170 });
      [a, sc] = pop(T.s2 + 2.6); ov += label(id, 142, 868, 'mild winters', a * o2, sc, { size: 28, w: 236, fill: C.orangeD, c: '#fff' });
    }
    // steps 3 and 4: one badge on the wall
    if (t >= T.s3) {
      const d3 = t - T.s3, d4 = t - T.s4, four = t >= T.s4, b4 = seg(t, T.s4, T.s4 + 0.3);
      [a, sc, p] = pop(T.s3 + 0.3);
      if (p > 0) ov += badge(X0 + SW / 2, 1240, four ? '4' : '3', 30, a, sc * (four ? Math.max(0.6, easeBack(b4)) : 1));
      [a, sc] = pop(T.s3 + 2.0); ov += label(id, FX0 + 140, FT + FH + 52, 'a footing', a * o3, sc, { size: 30, w: 210 });
      [a, sc] = pop(T.s3 + 2.7); ov += leader(226, 1130, X0 + 22, 1130, a * o3) + label(id, 122, 1130, 'short wall', a * o3, sc, { size: 28, w: 206 });
      [a, sc] = pop(T.s3 + 3.4); ov += leader(840, 1108, 840, F + 30, a * o3) + label(id, 840, 1132, 'then the slab', a * o3, sc, { size: 28, w: 256 });
      // step 4: the frost line, then the slope
      [a, sc] = pop(T.s4 + 0.9); ov += label(id, 126, FL, 'frost line', a, sc, { size: 28, w: 196, fill: C.waterD, c: '#fff' });
      [a, sc] = pop(T.s4 + 1.5); ov += check(FX0 + 30, FT + FH + 54, a, sc * (1 + 0.04 * Math.sin(t * 7))) + label(id, FX0 + 190, FT + FH + 54, 'below the frost', a, sc, { size: 28, w: 276, fill: C.green, c: '#fff' });
      [a, sc, p] = pop(T.s4 + 2.3); ov += slopeInset(id, 536, 1108, a, sc);
    }
    ov = `<g opacity="${(1 - seg(t, T.fin, T.fin + 0.2)).toFixed(2)}">${ov}</g>`;
  }
  if (post) {
    [a, sc] = pop(T.fin + 0.85); ov += label(id, 285, P.y, 'Monolithic slab', a, sc, { size: 30, w: 310, fill: C.navy, c: '#fff' });
    [a, sc] = pop(T.fin + 1.0); ov += label(id, 795, P.y, 'Stem wall', a, sc, { size: 30, w: 220, fill: C.navy, c: '#fff' });
    [a, sc] = pop(T.fin + 1.2); ov += check(150, 1420, a, sc) + label(id, 318, 1420, 'flat + mild', a, sc, { size: 30, w: 250, fill: C.green, c: '#fff' });
    [a, sc] = pop(T.fin + 2.6); ov += check(636, 1420, a, sc) + label(id, 826, 1420, 'frost or slope', a, sc, { size: 30, w: 294, fill: C.green, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `Flat and mild? <tspan fill="${C.hint}">One pour.</tspan>`, size: 58 }, { raw: `Frost or a slope? <tspan fill="${C.hint}">Stem wall.</tspan>`, size: 58, gap: 18 }], { center: true, pad: 50 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const s2 = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${s2})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a builder</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pics + ov + cards + cta;
  stage(W, H, inner, id);
};
