/* The Section Cut — Day 12 AM scene: What hurricane straps do. High wind lifts a roof; some older roofs are held down only by
   toenails (nails driven at an angle), which can pull out; a hurricane strap is a steel tie that goes over the truss and nails
   into the wall; more connectors tie the walls down to the foundation, one path to the ground (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   One picture: the outside wall of a house with its skin taken off, seen from outside. On top, the edge of the roof and the ends
   of the trusses resting on the wall's top plates; below, the studs, the bottom plate and the foundation.
   The picture is drawn in its own coordinates (x 0..1080, y = 0 at the top of the wall) and a camera places it on the 1080x1920
   screen: close on the top of the wall for the hook and steps 1 to 3, pulled back to show the whole wall for step 4.
   Not to scale. Everything that matters stays above y = 1620 on screen; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA', steel: '#2B3147',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993',
  grass: '#6CBF4B', grassD: '#4E9E33', grassL: '#8ED36B',
  hot: '#FF4B2B', green: '#2FB673',
  shingle: '#4A5573', shingleD: '#343C56', shingleL: '#5C6889',
  pink: '#F0A3B6', pinkL: '#F9D2DB',
  steelL: '#E6EAF0', steelM: '#C3CAD6', steelE: '#6F7A8E',
  attic: '#232B47'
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

/* ---------- geometry (picture coordinates) ---------- */
const TR = [-20, 260, 540, 820, 1100];                         // the trusses (their ends), each over a stud
const ST = [-20, 120, 260, 400, 540, 680, 820, 960, 1100];     // the studs
const MW = 50, HW = MW / 2;      // how wide a stud or a truss end is drawn
const TH = 96;                   // the truss end: from y = -TH to 0
const DK = 114;                  // the top of the roof deck edge
const P2 = 72;                   // two top plates: 0..36 and 36..72
const SB = 440, BP = 476;        // the studs end at SB; the bottom plate is SB..BP; the foundation starts at BP
const GR = 572;                  // the ground
const BOLT = [190, 470, 750, 1030];   // anchor bolts, between the studs
const LIFT = 62;                 // how far the roof lifts when the toenails pull out

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="690" fill="#000"/><rect x="-100" y="590" width="1300" height="50" fill="url(#fade${id})"/><rect x="-100" y="640" width="1300" height="1500" fill="#fff"/></mask>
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

/* ---------- the picture (picture coordinates) ---------- */
const board = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${C.pine}" stroke="${C.pineD}" stroke-width="4"/>`;
const ROOF = (() => {
  // the shingles, seen from outside: the roof slopes up and away
  let s = `<rect x="-140" y="-480" width="1360" height="${480 - DK}" fill="${C.shingle}"/>`;
  const r = rng(12);
  for (let k = 0, y = -DK - 46; y > -490; y -= 46, k++) {
    for (let x = -140 + (k % 2) * 46; x < 1220; x += 92) {
      const v = r();
      if (v > 0.62) s += `<rect x="${x}" y="${y}" width="92" height="46" fill="${v > 0.82 ? C.shingleL : C.shingleD}" opacity="0.45"/>`;
      s += `<line x1="${x}" y1="${y + 5}" x2="${x}" y2="${y + 46}" stroke="${C.shingleD}" stroke-width="3"/>`;
    }
    s += `<line x1="-140" y1="${y + 46}" x2="1220" y2="${y + 46}" stroke="${C.shingleD}" stroke-width="5"/>`;
  }
  // the dark attic between the truss ends, the edge of the roof deck, the edge of the shingles
  s += `<rect x="-140" y="${-TH}" width="1360" height="${TH}" fill="${C.attic}"/>`;
  s += `<rect x="-140" y="${-DK}" width="1360" height="${DK - TH}" fill="${C.pineL}" stroke="${C.pineD}" stroke-width="3"/>`;
  s += `<rect x="-140" y="${-DK - 12}" width="1360" height="14" rx="4" fill="${C.shingleD}"/>`;
  // the truss ends: the top chord sitting on the bottom chord
  for (const x of TR) {
    s += board(x - HW, -TH, MW, TH) + `<line x1="${x - HW}" y1="-46" x2="${x + HW}" y2="-46" stroke="${C.pineD}" stroke-width="3.5"/>`;
    s += `<path d="M${x - 15},-8 q15,-34 30,0 M${x - 8},-8 q8,-18 16,0 M${x - 15},-56 q15,-34 30,0 M${x - 8},-56 q8,-18 16,0" fill="none" stroke="${C.pineD}" stroke-width="2.5" opacity="0.55"/>`;
  }
  return s;
})();
const WALL = (() => {
  // the insulation between the studs
  let s = `<rect x="-140" y="0" width="1360" height="${BP}" fill="${C.pinkL}"/>`;
  const r = rng(5);
  for (let i = 0; i < 230; i++) { const x = -130 + r() * 1320, y = P2 + 14 + r() * (SB - P2 - 30); s += `<path d="M${f1(x)},${f1(y)} q9,-13 18,0 t18,0" fill="none" stroke="${C.pink}" stroke-width="4" stroke-linecap="round" opacity="0.7"/>`; }
  // studs, then the plates
  for (const x of ST) s += board(x - HW, P2 - 4, MW, SB - P2 + 8) + `<line x1="${x - 9}" y1="${P2 + 10}" x2="${x - 9}" y2="${SB - 10}" stroke="${C.pineD}" stroke-width="2" opacity="0.4"/><line x1="${x + 11}" y1="${P2 + 30}" x2="${x + 11}" y2="${SB - 40}" stroke="${C.pineL}" stroke-width="3" opacity="0.8"/>`;
  s += board(-140, 0, 1360, 36) + board(-140, 36, 1360, 36) + board(-140, SB, 1360, BP - SB);
  for (const y of [12, 24, 48, 60, SB + 12, SB + 24]) s += `<line x1="-140" y1="${y}" x2="1220" y2="${y}" stroke="${C.pineD}" stroke-width="1.6" opacity="0.35"/>`;
  return s;
})();
const FOUND = (() => {
  let s = `<rect x="-140" y="${BP}" width="1360" height="300" fill="${C.concrete}"/>`;
  const r = rng(61);
  for (let i = 0; i < 260; i++) s += `<circle cx="${f1(-130 + r() * 1340)}" cy="${f1(BP + 8 + r() * (GR - BP - 10))}" r="${f1(1.6 + r() * 2.8)}" fill="${r() > 0.5 ? C.concreteL : C.concreteD}"/>`;
  s += `<rect x="-140" y="${BP}" width="1360" height="6" fill="${C.concreteD}"/>`;
  // the ground in front of it
  s += `<rect x="-140" y="${GR}" width="1360" height="1100" fill="${C.soil}"/>`;
  const q = rng(7);
  for (let i = 0; i < 300; i++) { const l = q() > 0.5; s += `<circle cx="${f1(-130 + q() * 1340)}" cy="${f1(GR + 34 + q() * 700)}" r="${f1(2.5 + q() * 6.5)}" fill="${l ? C.soilL : C.soilD}" opacity="0.75"/>`; }
  s += `<rect x="-140" y="${GR - 6}" width="1360" height="24" fill="${C.grass}"/><rect x="-140" y="${GR + 12}" width="1360" height="6" fill="${C.grassD}"/>`;
  for (let x = -120; x < 1220; x += 37) s += `<path d="M${x},${GR - 4} q4,-16 10,-2 q5,-20 12,0 Z" fill="${C.grass}"/>`;
  return s;
})();

/* a toenail: a nail driven at an angle through the side of the truss end into the top plate */
function toenails(x, a) {
  if (a <= 0.01) return '';
  const one = (d) => { const x0 = x + d * 35, y0 = -50, x1 = x + d * 5, y1 = 24, nx = (y1 - y0) / 80 * 9, ny = -(x1 - x0) / 80 * 9;
    return `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="#fff" stroke-width="11" stroke-linecap="round"/><line x1="${f1(x0 - nx)}" y1="${f1(y0 - ny)}" x2="${f1(x0 + nx)}" y2="${f1(y0 + ny)}" stroke="#fff" stroke-width="12" stroke-linecap="round"/><line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${C.steel}" stroke-width="6" stroke-linecap="round"/><line x1="${f1(x0 - nx)}" y1="${f1(y0 - ny)}" x2="${f1(x0 + nx)}" y2="${f1(y0 + ny)}" stroke="${C.steel}" stroke-width="7" stroke-linecap="round"/>`; };
  return `<g opacity="${clamp(a * 2).toFixed(2)}">${one(-1)}${one(1)}</g>`;
}
/* a hurricane strap: a steel band over the top of the truss, its two ends nailed to the wall's top plates
   p: it drops into place (0..1); hi: orange glow; nails: its nails (0..1) */
function strap(x, p, hi, nails) {
  if (p <= 0.01) return '';
  const d = `M${x - 47},58 L${x - 47},-106 Q${x - 47},-114 ${x - 39},-114 L${x + 39},-114 Q${x + 47},-114 ${x + 47},-106 L${x + 47},58 L${x + 27},58 L${x + 27},-95 L${x - 27},-95 L${x - 27},58 Z`;
  let s = `<g opacity="${clamp(p * 2).toFixed(2)}" transform="translate(0,${f1((1 - easeOut(p)) * -70)})">`;
  if (hi > 0.01) s += `<path d="${d}" fill="none" stroke="${C.orange}" stroke-width="22" stroke-linejoin="round" opacity="${hi.toFixed(2)}"/>`;
  s += `<path d="${d}" fill="#fff" stroke="#fff" stroke-width="9" stroke-linejoin="round"/><path d="${d}" fill="${C.steelL}" stroke="${C.steelE}" stroke-width="3.5" stroke-linejoin="round"/>`;
  s += `<line x1="${x - 41}" y1="-100" x2="${x - 41}" y2="52" stroke="${C.steelM}" stroke-width="4"/><line x1="${x + 33}" y1="-90" x2="${x + 33}" y2="52" stroke="${C.steelM}" stroke-width="4"/>`;
  if (nails > 0.01) { const rr = 4.6 * Math.max(0.001, easeBack(nails)); for (const sx of [x - 37, x + 37]) for (const y of [11, 28, 46]) s += `<circle cx="${sx}" cy="${y}" r="${f1(rr)}" fill="${C.steel}"/>`; }
  return s + `</g>`;
}
/* a small steel tie across the joint between a stud and a plate */
function tie(x, y0, p) {
  if (p <= 0.01) return '';
  let s = `<g opacity="${clamp(p * 2).toFixed(2)}" transform="translate(${x},${y0 + 36}) scale(${Math.max(0.001, easeBack(p)).toFixed(3)})">`;
  s += `<rect x="-17" y="-39" width="34" height="78" rx="5" fill="#fff"/><rect x="-14" y="-36" width="28" height="72" rx="3" fill="${C.steelL}" stroke="${C.steelE}" stroke-width="3"/>`;
  for (const y of [-24, -10, 10, 24]) s += `<circle cx="${y % 20 ? 5 : -5}" cy="${y}" r="3.6" fill="${C.steel}"/>`;
  return s + `</g>`;
}
/* an anchor bolt: through the bottom plate and down into the concrete, with a hook at the end */
function bolt(x, p) {
  if (p <= 0.01) return '';
  const d = `M${x},${SB - 8} L${x},${BP + 56} q0,14 16,14`;
  let s = `<g opacity="${clamp(p * 2).toFixed(2)}" transform="translate(${x},${BP}) scale(${Math.max(0.001, easeBack(p)).toFixed(3)}) translate(${-x},${-BP})">`;
  s += `<path d="${d}" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${C.steel}" stroke-width="8" stroke-linecap="round"/>`;
  s += `<rect x="${x - 21}" y="${SB - 9}" width="42" height="9" rx="2" fill="${C.steelL}" stroke="${C.steel}" stroke-width="3"/><rect x="${x - 12}" y="${SB - 25}" width="24" height="16" rx="3" fill="${C.steelL}" stroke="${C.steel}" stroke-width="3"/>`;
  return s + `</g>`;
}
/* the wind: streaks blowing across the roof */
function wind(t, a) {
  if (a <= 0.01) return '';
  let s = '';
  for (let i = 0; i < 7; i++) {
    const u = (t * 0.6 + i * 0.37) % 1, y = -150 - i * 36 - (i % 2) * 10, len = 150 + (i % 3) * 46, x = -260 + u * 1500;
    s += `<path d="M${f1(x)},${y} q${len / 4},-13 ${len / 2},0 t${len / 2},0" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity="${(a * 0.85 * clamp(u * 5) * clamp((1 - u) * 5)).toFixed(2)}"/>`;
  }
  return s;
}

/* o: {lift, rot: the roof lifts off the wall; nails: [toenails per truss 0..1]; strap: [per truss 0..1]; hi: [glow per truss];
       snail: the straps' nails; ties, bolts: 0..1; path: the load path 0..1; pathA: its opacity; wind: 0..1} */
function picture(id, t, o) {
  let s = FOUND + WALL;
  // the holes the toenails leave in the top plate
  const out = seg(o.lift, 18, 30);
  if (out > 0.01) TR.forEach((x, i) => { if (o.nails[i] > 0.5) s += `<ellipse cx="${x - 15}" cy="3" rx="6" ry="3.4" fill="${C.steel}" opacity="${out.toFixed(2)}"/><ellipse cx="${x + 15}" cy="3" rx="6" ry="3.4" fill="${C.steel}" opacity="${out.toFixed(2)}"/>`; });
  // anchor bolts and stud ties
  BOLT.forEach((x, i) => { s += bolt(x, seg(o.bolts, i * 0.12, 0.64 + i * 0.12)); });
  TR.forEach((x, i) => { s += tie(x, 40, seg(o.ties, i * 0.08, 0.5 + i * 0.08)) + tie(x, SB - 36, seg(o.ties, 0.3 + i * 0.08, 0.8 + i * 0.08)); });   // on the studs under the trusses
  // the roof
  s += `<g transform="translate(0,${f1(-o.lift)}) rotate(${o.rot.toFixed(3)},540,0)">${ROOF}${TR.map((x, i) => toenails(x, o.nails[i])).join('')}</g>`;
  // the straps
  TR.forEach((x, i) => { s += strap(x, o.strap[i], o.hi[i], o.snail); });
  // the load path: from each truss down its stud to the foundation
  if (o.path > 0.01) {
    [260, 540, 820].forEach((x, i) => {
      const q = easeInOut(seg(o.path, i * 0.1, 0.8 + i * 0.1)), y1 = lerp(-60, BP + 34, q);
      s += `<g opacity="${o.pathA.toFixed(2)}"><line x1="${x}" y1="-60" x2="${x}" y2="${f1(y1)}" stroke="#fff" stroke-width="19" stroke-linecap="round" stroke-dasharray="0.1 30" stroke-dashoffset="${f1(-t * 60)}"/><line x1="${x}" y1="-60" x2="${x}" y2="${f1(y1)}" stroke="${C.orange}" stroke-width="12" stroke-linecap="round" stroke-dasharray="0.1 30" stroke-dashoffset="${f1(-t * 60)}"/>`;
      if (q > 0.97) s += `<polygon points="${x},${BP + 78} ${x - 24},${BP + 40} ${x + 24},${BP + 40}" fill="${C.orange}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>`;
      s += `</g>`;
    });
  }
  return s + wind(t, o.wind);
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
  { n: '1', title: 'Wind lifts the roof', reel: ["High wind doesn't just push", 'on a roof. It lifts it.'] },
  { n: '2', title: 'Only toenails', reel: ['Some older roofs are held down only', 'by angled nails. They can pull out.'] },
  { n: '3', title: 'The hurricane strap', reel: ['A steel tie. It goes over the truss,', 'and nails into the wall.'] },
  { n: '4', title: 'Tied to the ground', reel: ['More connectors tie the walls down', 'to the foundation. One path.'] }
];
const HOOK = [{ t: 'What keeps your roof on', size: 62 }, { t: 'in a storm?', size: 80, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it's this little strap.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29.45;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.829, s1: 4.179, s2: 7.235, s3: 12.969, s4: 18.163, fin: 23.012, cta: 26.053, len: 29.45 };
  const pre = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  const D2 = T.s3 - T.s2;
  let a, sc, p;

  /* ----- the camera: close on the top of the wall, then pulled back to show the whole wall ----- */
  const z = t < T.s4 ? 0 : easeInOut(seg(d4, 0.05, 1.0));
  const K = lerp(1.45, 1, z), Y0 = lerp(1150, 960, z);
  const P = (x, y) => [(x - 540) * K + 540, y * K + Y0];

  /* ----- the state of the roof and its fasteners ----- */
  const o = { lift: 0, rot: 0, nails: [0, 0, 0, 0, 0], strap: [0, 0, 0, 0, 0], hi: [0, 0, 0, 0, 0], snail: 1, ties: 0, bolts: 0, path: 0, pathA: 1, wind: 0.75 };
  const shake = Math.sin(t * 19) * (0.6 + 0.4 * Math.sin(t * 2.7));
  let gust = 0;      // the wind pulling up on a roof that holds
  if (pre) {
    const k = 1 - seg(t, T.tear0, T.s1 - 0.02);
    o.strap = TR.map(() => k);
    o.hi[2] = seg(t, 2.25, 2.5) * (1 - seg(t, 3.45, 3.8)) * (0.75 + 0.25 * Math.sin(t * 9));
    o.lift = 1.6 * shake; gust = 1 - seg(t, T.tear0 - 0.3, T.tear0);
  } else if (t < T.s2) {
    // step 1: nothing holds the roof yet, and the wind lifts it
    o.wind = 1;
    const up = easeOut(seg(d1, 1.55, 2.1));
    o.lift = 18 * up + 3 * up * Math.sin(t * 8);
  } else if (t < T.s3) {
    // step 2: toenails, and then they pull out
    o.wind = 1;
    const u2 = d2 / D2, g = easeInOut(seg(u2, 0.71, 0.84));
    o.nails = TR.map((x, i) => seg(d2, 0.45 + i * 0.12, 0.75 + i * 0.12));
    o.lift = 18 * (1 - easeInOut(seg(d2, 0, 0.35))) + LIFT * g + 3 * g * Math.sin(t * 7); o.rot = -1.1 * g;
  } else if (t < T.s4) {
    // step 3: the roof is set back down and a strap goes over each truss
    const back = 1 - easeInOut(seg(d3, 0, 0.45));
    o.lift = LIFT * back; o.rot = -1.1 * back;
    o.nails = TR.map(() => 1 - seg(d3, 0.35, 0.65));
    o.strap = TR.map((x, i) => seg(d3, 0.6 + i * 0.13, 1.0 + i * 0.13));
    const h = seg(d3, 2.3, 2.6) * (1 - seg(d3, 3.3, 3.6)); o.hi = TR.map(() => h * (0.75 + 0.25 * Math.sin(t * 9)));
    o.snail = seg(d3, 3.5, 3.85);
    gust = seg(d3, 4.1, 4.4); o.lift += 1.6 * shake * gust; o.wind = lerp(0.75, 1, gust);
  } else if (!post) {
    // step 4: the camera pulls back; ties and anchor bolts carry on down to the foundation
    o.strap = TR.map(() => 1);
    o.ties = seg(d4, 0.9, 1.9); o.bolts = seg(d4, 1.7, 2.6);
    o.path = seg(d4, 2.9, 4.1);
  } else {
    o.strap = TR.map(() => 1); o.ties = 1; o.bolts = 1; o.path = 1; o.pathA = lerp(1, 0.55, seg(df, 0.1, 0.6));
    o.hi = TR.map((x, i) => { const u = df - 0.9 - i * 0.16; return seg(u, 0, 0.25) * (1 - seg(u, 0.9, 1.3)); });
    gust = seg(df, 0.3, 0.7); o.lift = 1.6 * shake * gust; o.wind = 1;
  }
  const pic = `<g mask="url(#topMask${id})"><g transform="translate(540,${f1(Y0)}) scale(${K.toFixed(4)}) translate(-540,0)">${picture(id, t, o)}</g></g>`;

  /* ----- marks on the picture (screen coordinates) ----- */
  let ov = '';
  const bob = 6 + 6 * Math.sin(t * 8);
  // an arrow lifting the roof at picture x
  const upArrow = (x, al, grow = 1, y0 = -150, len = 140) => { const b = P(x, y0 - o.lift), e = P(x, y0 - o.lift - len * grow); return arrow(b[0], b[1] - (grow >= 1 ? bob : 0), e[0], e[1] - (grow >= 1 ? bob : 0), al); };
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.25);
    [330, 750].forEach((x, i) => { const q = seg(t, 0.12 + i * 0.14, 0.5 + i * 0.14); ov += upArrow(x, qa * clamp(q * 2), easeOut(q)); });
    { const q = easeBack(seg(t, 0.35, 0.7)), pulse = 1 + 0.06 * Math.sin(t * 6); ov += badge(540, 800, '?', 34, qa * clamp(q * 2), Math.max(0.001, q) * pulse); }
    [a, sc] = pop(1.1); ov += label(id, 122, 700, 'wind', a * qa, sc, { size: 30, w: 128 });
    [a, sc] = pop(2.3); { const e = P(540 + 39, 34); ov += leader(752, 1380, e[0], e[1], a * qa) + label(id, 806, 1408, 'this strap', a * qa, sc, { size: 32, w: 236, fill: C.orangeD, c: '#fff' }); }
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.2, T.s2), o2 = 1 - seg(t, T.s3 - 0.2, T.s3), o3 = 1 - seg(t, T.s4 - 0.2, T.s4);
    if (t < T.s2) {
      // step 1: the wind lifts the roof
      [a, sc, p] = pop(T.s1 + 0.25); if (p > 0) ov += badge(960, 700, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 0.2); ov += label(id, 122, 700, 'wind', a * o1, sc, { size: 30, w: 128 });
      [330, 540, 750].forEach((x, i) => { const q = seg(d1, 1.35 + i * 0.1, 1.7 + i * 0.1); ov += upArrow(x, clamp(q * 2) * o1, easeOut(q)); });
      [a, sc] = pop(T.s1 + 1.85); ov += label(id, 692, 880, 'lifts', a * o1, sc, { size: 32, w: 150, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s1 + 0.5); { const e = P(400, 36); ov += label(id, e[0], e[1], 'wall', a * o1, sc, { size: 28, w: 120 }); }
    } else if (t < T.s3) {
      // step 2: toenails; they pull out
      const u2 = d2 / D2, g = seg(u2, 0.71, 0.84);
      [a, sc, p] = pop(T.s2 + 0.25); if (p > 0) ov += badge(960, 700, '2', 30, a * o2, sc);
      [a, sc] = pop(T.s2 + 2.5); { const e = P(540 + 30, -40 - o.lift); ov += leader(760, 1380, e[0] + 6, e[1], a * o2) + label(id, 806, 1408, 'toenails', a * o2, sc, { size: 32, w: 212 }); }
      [330, 540, 750].forEach((x, i) => { const q = seg(u2, 0.66 + i * 0.02, 0.74 + i * 0.02); ov += upArrow(x, clamp(q * 2) * o2, easeOut(q)); });
      [a, sc] = pop(T.s2 + 0.79 * D2); ov += cross(96, 1408, a * o2, sc) + label(id, 246, 1408, 'pulls out', a * o2, sc, { size: 32, w: 216, fill: C.hot, c: '#fff' });
    } else if (t < T.s4) {
      // step 3: the strap
      [a, sc, p] = pop(T.s3 + 0.25); if (p > 0) ov += badge(960, 700, '3', 30, a * o3, sc);
      [a, sc] = pop(T.s3 + 1.2); { const e = P(540 + 39, -40); ov += leader(760, 1380, e[0], e[1], a * o3) + label(id, 806, 1408, 'steel strap', a * o3, sc, { size: 32, w: 250 }); }
      [a, sc] = pop(T.s3 + 2.4); { const e = P(260 + 8, -26); ov += leader(292, 1040, e[0], e[1], a * o3 * (1 - seg(d3, 3.4, 3.7))) + label(id, 340, 1030, 'truss', a * o3 * (1 - seg(d3, 3.4, 3.7)), sc, { size: 30, w: 140 }); }
      [a, sc] = pop(T.s3 + 3.6); { const e = P(540 - 37, 30); ov += leader(330, 1380, e[0] - 8, e[1], a * o3) + label(id, 250, 1408, 'nailed to the wall', a * o3, sc, { size: 30, w: 330 }); }
      [400, 680].forEach((x, i) => { const q = seg(d3, 4.1 + i * 0.1, 4.4 + i * 0.1); ov += upArrow(x, clamp(q * 2) * o3, easeOut(q), -160, 120); });
      [a, sc] = pop(T.s3 + 4.5); ov += check(84, 706, a * o3, sc) + label(id, 208, 706, 'holds', a * o3, sc, { size: 32, w: 150, fill: C.green, c: '#fff' });
    } else {
      // step 4: on down to the foundation
      [a, sc, p] = pop(T.s4 + 0.3); if (p > 0) ov += badge(960, 700, '4', 30, a, sc);
      [a, sc] = pop(T.s4 + 1.3); ov += leader(762, 1204, 804, 1078, a) + leader(762, 1232, 804, 1398, a) + label(id, 680, 1218, 'stud ties', a, sc, { size: 30, w: 196 });
      [a, sc] = pop(T.s4 + 2.0); ov += leader(430, 1322, 466, 1384, a) + label(id, 392, 1296, 'anchor bolts', a, sc, { size: 30, w: 244 });
      [a, sc] = pop(T.s4 + 2.5); ov += label(id, 326, 1486, 'foundation', a, sc, { size: 30, w: 216 });
      [a, sc] = pop(T.s4 + 3.5); ov += label(id, 540, 1584, 'one path to the ground', a, sc, { size: 30, w: 412, fill: C.orangeD, c: '#fff' });
    }
    ov = `<g opacity="${(1 - seg(t, T.fin, T.fin + 0.2)).toFixed(2)}">${ov}</g>`;
  }
  if (post) {
    // the payoff: the wind pulls, every truss is strapped, the roof stays on
    [400, 680].forEach((x, i) => { const q = seg(df, 0.35 + i * 0.12, 0.7 + i * 0.12); ov += upArrow(x, clamp(q * 2), easeOut(q), -150, 110); });
    [a, sc] = pop(T.fin + 0.4); ov += label(id, 172, 700, 'wind', a, sc, { size: 30, w: 136 });
    [a, sc] = pop(T.fin + 1.5); ov += check(398, 1218, a, sc) + label(id, 582, 1218, 'roof stays on', a, sc, { size: 32, w: 290, fill: C.green, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `In high-wind areas,`, size: 50 }, { raw: `<tspan fill="${C.hint}">every truss should have one.</tspan>`, size: 50, gap: 18 }], { center: true, pad: 50 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const s2 = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${s2})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to the coast</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pic + ov + cards + cta;
  stage(W, H, inner, id);
};
