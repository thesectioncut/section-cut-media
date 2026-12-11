/* The Section Cut — Day 13 AM scene: Where roof leaks start (flashing). Most leaks start at a joint, like where the roof meets
   a wall; the joint gets step flashing, L-shaped metal with one piece at every row of shingles; each piece overlaps the one
   below, so water steps down from piece to piece; house wrap and siding cover the top edge, and at the bottom a kick-out
   turns the water into the gutter (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   One picture: the corner where a lower roof runs up along a taller wall, seen from the front left. The roof is on the left
   and the wall on the right. Roof coordinates: a = distance from the wall, v = distance up the slope from the eave. Wall
   coordinates: v, and z = height above the roof. P() turns them into picture points; RT and WT are the same thing as SVG
   transforms, so each layer is drawn flat and skewed into place. A camera places the picture on the 1080x1920 screen: on the
   joint for the hook and steps 1 to 3, down at the eave for the kick-out, then pulled back for the payoff.
   Not to scale. Everything that matters stays above y = 1620 on screen; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  osb: '#D3A862', osbD: '#A1742F', osbFl: ['#C29049', '#E5C487', '#B48338', '#DDB673', '#CDA058'],
  metal: '#F1F4F8', metalL: '#DCE3EC', metalD: '#AEB8C8', metalS: '#7C8AA2',
  ul: '#B9C4D6', ulD: '#8E9BB4', ulL: '#D6DDE9',
  sh: ['#4A556F', '#414C66', '#55617C', '#3B455E'], shD: '#272F47', shHead: '#59657F',
  siding: '#8FBF8A', sidingD: '#5C9762', sidingL: '#BCE0B5', sidingF: '#82B47E',
  wrap: '#D6E0EC', wrapD: '#98AAC4',
  trim: '#F7F9FC', trimD: '#C3CCD8', gut: '#E9EDF3', gutD: '#AEB8C8', gutIn: '#5E6B85',
  water: '#2F9BF0', waterL: '#A6D6FF', hot: '#FF4B2B', green: '#2FB673'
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
const pp = a => a.map(p => f1(p[0]) + ',' + f1(p[1])).join(' ');

/* ---------- geometry (picture coordinates) ---------- */
const KX = 0.5, KY = 0.65, XJ = 1364, Y0 = 1960;     // the joint meets the eave at (XJ, Y0)
const ROW = 190, NC = 12, VT = 2300;                 // a row of shingles; how many rows; how far up the slope the drawing runs
const LEG_A = 132, LEG_Z = 140, PL = 262;            // one piece of step flashing: onto the roof, up the wall, and its length
const WRZ = 70, SDZ = 56;                            // the house wrap and the siding stop this far above the roof
const P = (a, v, z = 0) => [XJ - a - KX * v, Y0 - KY * v - z];
const RT = `matrix(-1,0,${-KX},${-KY},${XJ},${Y0})`;       // the roof plane: (a, v)
const WT = `matrix(${-KX},${-KY},0,-1,${XJ},${Y0})`;        // the wall plane: (v, z)
const pv = k => (k + 1) * ROW + 8;                   // where piece k starts: on the top half of row k, under row k + 1
const NS = 'vector-effect="non-scaling-stroke"';
/* the part of the wall that shows, from z up (wall coordinates): above the roof, and all of it past the eave */
const wallClip = z => `${VT + 100},${z} 0,${z} 0,-2400 -1600,-2400 -1600,2800 ${VT + 100},2800`;

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="690" fill="#000"/><rect x="-100" y="590" width="1300" height="50" fill="url(#fade${id})"/><rect x="-100" y="640" width="1300" height="1500" fill="#fff"/></mask>
  <clipPath id="sdA${id}"><polygon transform="${WT}" points="${wallClip(0)}"/></clipPath>
  <clipPath id="sdB${id}"><polygon transform="${WT}" points="${wallClip(SDZ)}"/></clipPath>
  <clipPath id="wrC${id}"><polygon transform="${WT}" points="${wallClip(WRZ)}"/></clipPath>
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

/* ---------- the fixed parts of the picture (picture coordinates) ---------- */
/* the tall wall with its skin off: wood sheathing panels */
const WALLBASE = (() => {
  const top = P(0, VT);
  let s = `<polygon points="${f1(top[0])},${f1(top[1])} 1900,${f1(top[1])} 1900,2900 ${XJ},2900 ${XJ},${Y0}" fill="${C.osb}"/>`;
  const r = rng(40);
  for (let i = 0; i < 520; i++) {
    const x = 230 + r() * 900, y = 540 + r() * 1180, w = 14 + r() * 22, h = 5 + r() * 5, c = C.osbFl[Math.floor(r() * 5)], rot = Math.round(r() * 180);
    if (x < XJ - KX * (Y0 - y) / KY + 18) continue;
    s += `<rect x="${f1(x - w / 2)}" y="${f1(y - h / 2)}" width="${f1(w)}" height="${f1(h)}" fill="${c}" transform="rotate(${rot} ${f1(x)} ${f1(y)})"/>`;
  }
  s += `<g transform="${WT}" fill="none" stroke="${C.osbD}" stroke-width="4" opacity=".7">`;
  for (const H of [760, 1480, 2200]) s += `<line ${NS} x1="-200" y1="${H + 100}" x2="${VT}" y2="${H - 0.5 * VT}"/>`;
  for (const v of [520, 1240, 1960]) s += `<line ${NS} x1="${v}" y1="${760 - 0.5 * v}" x2="${v}" y2="${1480 - 0.5 * v}"/><line ${NS} x1="${v + 360}" y1="${40 - 0.5 * v}" x2="${v + 360}" y2="${760 - 0.5 * (v + 360)}"/>`;
  return s + `</g>`;
})();
/* the front wall under the eave, and the fascia board the gutter hangs on */
const FRONT = (() => {
  let s = `<rect x="-300" y="${Y0 + 60}" width="${XJ + 300}" height="1000" fill="${C.sidingF}"/>`;
  for (let y = Y0 + 118; y < 2960; y += 62) s += `<rect x="-300" y="${y}" width="${XJ + 300}" height="5" fill="${C.sidingL}" opacity=".55"/><rect x="-300" y="${y - 9}" width="${XJ + 300}" height="9" fill="${C.sidingD}"/>`;
  s += `<rect x="-300" y="${Y0 + 76}" width="${XJ + 300}" height="46" fill="#0B1026" opacity=".16"/>`;
  s += `<rect x="-300" y="${Y0 - 2}" width="${XJ + 300}" height="80" fill="${C.trim}"/><rect x="-300" y="${Y0 + 72}" width="${XJ + 300}" height="6" fill="${C.trimD}"/>`;
  s += `<rect x="${XJ - 14}" y="${Y0 + 60}" width="14" height="1000" fill="#0B1026" opacity=".14"/>`;
  return s;
})();
/* under the shingles: the underlayment (roof coordinates) */
const ROOFBASE = (() => {
  let s = `<rect x="0" y="-6" width="1700" height="${VT + 200}" fill="${C.ul}"/>`;
  for (let v = 330; v < VT; v += 520) s += `<rect x="0" y="${v}" width="1700" height="7" fill="${C.ulD}"/><rect x="0" y="${v + 7}" width="1700" height="5" fill="${C.ulL}"/>`;
  const r = rng(9);
  for (let i = 0; i < 90; i++) s += `<circle cx="${f1(40 + r() * 1300)}" cy="${f1(500 + r() * 1750)}" r="5" fill="${C.ulD}"/>`;
  return s;
})();
/* one row of shingles (roof coordinates): the half that shows, with its tabs, and the plain top half the next row covers */
const COURSE = Array.from({ length: NC }, (_, k) => {
  const v0 = k * ROW, TAB = 250;
  let s = `<rect x="7" y="${v0 + ROW - 2}" width="1700" height="${ROW - 12}" fill="${C.shHead}"/>`;
  for (let a = 60; a < 1700; a += 125) s += `<circle cx="${a}" cy="${v0 + ROW + 30}" r="4.5" fill="${C.shD}"/>`;
  s += `<rect x="7" y="${v0 + ROW + 70}" width="1700" height="4" fill="${C.shD}" opacity=".35"/>`;
  s += `<rect x="7" y="${v0 - 14}" width="1700" height="14" fill="${C.shD}"/>`;          // the thick lower edge
  for (let a0 = 7 - (k % 2) * TAB / 2, i = 0; a0 < 1700; a0 += TAB, i++) {
    const x0 = Math.max(7, a0), x1 = a0 + TAB;
    s += `<rect x="${x0}" y="${v0}" width="${x1 - x0}" height="${ROW}" fill="${C.sh[Math.floor(h2(k + 3, i + 1) * 4)]}"/>`;
    if (a0 > 7) s += `<rect x="${a0 - 3}" y="${v0}" width="6" height="${ROW - 8}" fill="${C.shD}"/>`;
  }
  s += `<rect x="7" y="${v0 + ROW - 5}" width="1700" height="5" fill="${C.shD}" opacity=".45"/>`;
  return s;
});
/* the siding boards (wall coordinates): level in the real world, so they cross the roof line at an angle */
const SIDING = (() => {
  const v0 = -1600, v1 = VT + 100;
  let s = `<rect x="${v0}" y="-2400" width="${v1 - v0}" height="5200" fill="${C.siding}"/>`;
  for (let H = -3200; H < 4000; H += 86) s += `<line ${NS} x1="${v0}" y1="${H - 0.5 * v0}" x2="${v1}" y2="${H - 0.5 * v1}" stroke="${C.sidingD}" stroke-width="9"/><line ${NS} x1="${v0}" y1="${H - 9 - 0.5 * v0}" x2="${v1}" y2="${H - 9 - 0.5 * v1}" stroke="${C.sidingL}" stroke-width="5" opacity=".8"/>`;
  return s;
})();
const WRAPIN = (() => {
  const v0 = -1600, v1 = VT + 100;
  let s = `<rect x="${v0}" y="-2400" width="${v1 - v0}" height="5200" fill="${C.wrap}"/>`;
  for (let H = -3200; H < 4000; H += 150) s += `<line ${NS} x1="${v0}" y1="${H - 0.5 * v0}" x2="${v1}" y2="${H - 0.5 * v1}" stroke="${C.wrapD}" stroke-width="4" stroke-dasharray="26 18" opacity=".9"/>`;
  return s;
})();

/* ---------- the moving parts ---------- */
function course(k, q) {
  if (q <= 0.01) return '';
  return `<g transform="translate(${f1((1 - easeOut(q)) * -260)},0)" opacity="${clamp(q * 2.5).toFixed(2)}"><g transform="${RT}">${COURSE[k]}</g></g>`;
}
/* one piece of step flashing: an L of sheet metal, one leg on the roof and one up the wall. q: it drops into place; hi: orange glow */
function piece(k, q, hi) {
  if (q <= 0.01) return '';
  const v0 = pv(k), c = [P(0, v0), P(0, v0 + PL), P(0, v0 + PL, LEG_Z), P(0, v0, LEG_Z)];
  let s = `<g opacity="${clamp(q * 2.5).toFixed(2)}" transform="translate(0,${f1((1 - easeOut(q)) * -100)})">`;
  s += `<g transform="${RT}"><rect ${NS} x="0" y="${v0}" width="${LEG_A}" height="${PL}" fill="${C.metal}" stroke="${C.metalS}" stroke-width="3.5"/><rect x="${LEG_A - 22}" y="${v0 + 8}" width="9" height="${PL - 16}" fill="#fff"/><rect x="14" y="${v0 + 8}" width="${LEG_A - 46}" height="${PL - 16}" fill="${C.metalL}" opacity=".5"/></g>`;
  s += `<polygon points="${pp([P(0, v0 - 12), P(0, v0), P(0, v0, LEG_Z), P(0, v0 - 12, LEG_Z)])}" fill="#0B1026" opacity=".2"/>`;   // its shadow on the piece below
  s += `<polygon points="${pp(c)}" fill="${C.metalL}" stroke="${C.metalS}" stroke-width="3.5" stroke-linejoin="round"/>`;
  s += `<polygon points="${pp([P(0, v0 + 10, LEG_Z - 26), P(0, v0 + PL - 10, LEG_Z - 26), P(0, v0 + PL - 10, LEG_Z - 12), P(0, v0 + 10, LEG_Z - 12)])}" fill="#fff" opacity=".85"/>`;
  s += `<line x1="${f1(c[0][0])}" y1="${f1(c[0][1])}" x2="${f1(c[1][0])}" y2="${f1(c[1][1])}" stroke="${C.metalS}" stroke-width="5" stroke-linecap="round"/>`;   // the fold
  if (hi > 0.01) s += `<polygon points="${pp(c)}" fill="${C.orange}" fill-opacity="${(hi * 0.3).toFixed(2)}" stroke="${C.orange}" stroke-width="8" stroke-linejoin="round" stroke-opacity="${hi.toFixed(2)}"/>`;
  return s + `</g>`;
}
/* where piece k + 1 laps over piece k (on the wall) */
function lapMark(k, a) {
  if (a <= 0.01) return '';
  const v0 = pv(k + 1), v1 = pv(k) + PL;
  return `<polygon points="${pp([P(0, v0), P(0, v1), P(0, v1, LEG_Z), P(0, v0, LEG_Z)])}" fill="${C.orange}" fill-opacity="${(a * 0.55).toFixed(2)}" stroke="${C.orange}" stroke-width="6" stroke-linejoin="round" stroke-opacity="${a.toFixed(2)}"/>`;
}
/* the kick-out: a bent piece at the bottom of the joint that stands up off the roof and turns out over the gutter */
const KF = [[XJ - 20, Y0 - 36], [XJ - 106, Y0 + 30]];
function kickout(q, hi) {
  if (q <= 0.01) return '';
  const d = [KF[0], KF[1], [KF[1][0], KF[1][1] - 66], [KF[0][0], KF[0][1] - 112]];
  let s = `<g opacity="${clamp(q * 2.5).toFixed(2)}" transform="translate(0,${f1((1 - easeOut(q)) * -120)})">`;
  if (hi > 0.01) s += `<polygon points="${pp(d)}" fill="none" stroke="${C.orange}" stroke-width="22" stroke-linejoin="round" opacity="${hi.toFixed(2)}"/>`;
  s += `<polygon points="${pp(d)}" fill="${C.metal}" stroke="${C.metalS}" stroke-width="4" stroke-linejoin="round"/>`;
  s += `<line x1="${d[3][0] - 8}" y1="${d[3][1] + 16}" x2="${d[2][0] + 8}" y2="${d[2][1] + 10}" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`;
  s += `<line x1="${d[0][0] - 6}" y1="${d[0][1] - 4}" x2="${d[1][0] + 6}" y2="${d[1][1] - 6}" stroke="${C.metalD}" stroke-width="6" stroke-linecap="round"/>`;
  return s + `</g>`;
}
function gutter(t, wl) {
  const y = Y0 + 16, x1 = XJ - 18;
  let s = `<rect x="-300" y="${y}" width="${x1 + 300}" height="30" fill="${C.gutIn}"/>`;
  if (wl > 0.01) s += `<rect x="-300" y="${y + 8}" width="${x1 + 292}" height="22" fill="${C.water}" opacity="${wl.toFixed(2)}"/><line x1="-300" y1="${y + 16}" x2="${x1 - 12}" y2="${y + 16}" stroke="${C.waterL}" stroke-width="6" stroke-linecap="round" stroke-dasharray="34 56" stroke-dashoffset="${f1(t * 240)}" opacity="${wl.toFixed(2)}"/>`;
  s += `<rect x="-300" y="${y + 26}" width="${x1 + 300}" height="62" rx="7" fill="${C.gut}" stroke="${C.gutD}" stroke-width="3"/><rect x="-300" y="${y + 33}" width="${x1 + 296}" height="8" fill="#fff"/><rect x="-300" y="${y + 72}" width="${x1 + 296}" height="7" fill="${C.gutD}" opacity=".55"/>`;
  s += `<rect x="${x1 - 10}" y="${y - 3}" width="13" height="93" rx="4" fill="${C.gutD}"/>`;
  return s;
}
/* rain in the air, and drops running down the shingles */
function rain(t, a) {
  if (a <= 0.01) return '';
  let s = '';
  for (let i = 0; i < 48; i++) {
    const y = 380 + ((h2(i, 2) * 2500 + t * 1500 * (0.8 + 0.5 * h2(i, 3))) % 2500), x = -100 + (((h2(i, 1) * 2100 - (y - 380) * 0.22) % 2100) + 2100) % 2100;
    s += `<line x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x - 9)}" y2="${f1(y + 40)}" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="${(a * (0.35 + 0.3 * h2(i, 4))).toFixed(2)}"/>`;
  }
  for (let i = 0; i < 30; i++) {
    const A = 90 + h2(i, 7) * 1250, v = 2300 - ((h2(i, 9) * 2300 + t * 520 * (0.7 + 0.6 * h2(i, 8))) % 2300), p = P(A, v), q = P(A, v + 46);
    s += `<line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}" stroke="${C.waterL}" stroke-width="6" stroke-linecap="round" opacity="${(a * 0.7).toFixed(2)}"/>`;
  }
  return s;
}
/* no flashing: water running down beside the wall slips into the joint */
function leak(t, a) {
  if (a <= 0.01) return '';
  const j0 = P(0, 300), j1 = P(0, VT);
  let s = `<line x1="${f1(j0[0])}" y1="${f1(j0[1])}" x2="${f1(j1[0])}" y2="${f1(j1[1])}" stroke="${C.water}" stroke-width="7" opacity="${a.toFixed(2)}"/>`;
  for (let i = 0; i < 16; i++) {
    const u = (t * 0.9 + i / 16 + h2(i, 5) * 0.4) % 1, v = 2260 - i * 112 - u * 230, A = 46 - 44 * u * u;
    const p = P(A, v), q = P(A + 5 * (1 - u), v + 40 * (1 - 0.6 * u));
    s += `<line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}" stroke="#fff" stroke-width="15" stroke-linecap="round" opacity="${(a * 0.9 * clamp(u * 6) * clamp((1 - u) * 4)).toFixed(2)}"/><line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}" stroke="${C.water}" stroke-width="9" stroke-linecap="round" opacity="${(a * clamp(u * 6) * clamp((1 - u) * 4)).toFixed(2)}"/>`;
  }
  return s;
}
/* with flashing: the water stays on top and steps down from row to row. g: how far it has run (0..1); kick: it turns into the gutter */
function stream(t, g, a, kick) {
  if (a <= 0.01 || g <= 0.005) return '';
  const A = 26, pts = [P(A, 2270, 13)];
  for (let k = NC - 1; k >= 1; k--) { const p = P(A, k * ROW); pts.push([p[0], p[1] - 13], [p[0] + 3, p[1] + 3]); }
  if (kick) pts.push([XJ - 44, Y0 - 28], [XJ - 110, Y0 + 26], [XJ - 114, Y0 + 50]);
  else { const e = P(A, -260); pts.push(e); }
  let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const d = pp(pts);
  let s = `<g opacity="${a.toFixed(2)}" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="${d}" stroke="#fff" stroke-width="22" stroke-dasharray="${f1(L * g)} ${f1(L + 50)}"/><polyline points="${d}" stroke="${C.water}" stroke-width="14" stroke-dasharray="${f1(L * g)} ${f1(L + 50)}"/>`;
  if (g > 0.98) s += `<polyline points="${d}" stroke="${C.waterL}" stroke-width="6" stroke-dasharray="26 54" stroke-dashoffset="${f1(-t * 260)}"/>`;
  return s + `</g>`;
}

/* o: {course: [row 0..NC-1, 0..1], piece: [piece -1..NC-2], phi: [glow per piece], lap: [per overlap], sidA: siding down to the roof,
       sidB: siding stopped short, sidDy: it slides, wrap, wrapDy, kick, khi, gut, glow: along the joint, glowC, rain, leak, stream, sg, skick} */
function picture(id, t, o) {
  let s = WALLBASE + FRONT + `<g transform="${RT}">${ROOFBASE}</g>`;
  const j0 = P(0, -8), j1 = P(0, VT);
  s += `<line x1="${f1(j0[0])}" y1="${f1(j0[1])}" x2="${f1(j1[0])}" y2="${f1(j1[1])}" stroke="${C.navy}" stroke-width="10"/>`;   // the open joint
  for (let k = -1; k < NC; k++) {
    if (k >= 0) s += course(k, o.course[k]);
    if (k < NC - 1) s += piece(k, o.piece[k + 1], o.phi[k + 1]);
  }
  for (let k = 0; k < NC - 2; k++) s += lapMark(k, o.lap[k] || 0);
  if (o.wrap > 0.01) { const e0 = P(0, 0, WRZ), e1 = P(0, VT, WRZ); s += `<g opacity="${clamp(o.wrap * 2.5).toFixed(2)}" transform="translate(0,${f1(o.wrapDy)})"><g clip-path="url(#wrC${id})"><g transform="${WT}">${WRAPIN}</g></g><line x1="${f1(e0[0])}" y1="${f1(e0[1])}" x2="${f1(e1[0])}" y2="${f1(e1[1])}" stroke="${C.wrapD}" stroke-width="5"/></g>`; }
  const sid = (clip, z, a, dy) => { if (a <= 0.01) return ''; const e0 = P(0, 0, z), e1 = P(0, VT, z); return `<g opacity="${clamp(a * 2.5).toFixed(2)}" transform="translate(0,${f1(dy)})"><g clip-path="url(#${clip}${id})"><g transform="${WT}">${SIDING}</g></g><line x1="${f1(e0[0])}" y1="${f1(e0[1])}" x2="${f1(e1[0])}" y2="${f1(e1[1])}" stroke="${C.sidingD}" stroke-width="7"/></g>`; };
  s += sid('sdA', 0, o.sidA, o.sidDy) + sid('sdB', SDZ, o.sidB, o.sidDy);
  if (o.glow > 0.01) { const g0 = P(0, 420), g1 = P(0, VT); s += `<line x1="${f1(g0[0])}" y1="${f1(g0[1])}" x2="${f1(g1[0])}" y2="${f1(g1[1])}" stroke="${o.glowC}" stroke-width="30" stroke-linecap="round" opacity="${(o.glow * 0.55).toFixed(2)}"/><line x1="${f1(g0[0])}" y1="${f1(g0[1])}" x2="${f1(g1[0])}" y2="${f1(g1[1])}" stroke="${o.glowC}" stroke-width="10" stroke-linecap="round" opacity="${o.glow.toFixed(2)}"/>`; }
  s += leak(t, o.leak);
  s += stream(t, o.sg, o.stream, o.skick);
  s += kickout(o.kick, o.khi) + gutter(t, o.gut);
  return s + rain(t, o.rain);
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
  { n: '1', title: 'It starts at a joint', reel: ['Most start at a joint. Like here,', 'where the roof meets a wall.'] },
  { n: '2', title: 'Flashing', reel: ['L-shaped metal, one piece for', 'every row of shingles.'] },
  { n: '3', title: 'Each piece overlaps', reel: ['Each piece overlaps the one below,', 'so water steps down, piece to piece.'] },
  { n: '4', title: 'Covered, then kicked out', reel: ['House wrap and siding cover the top.', 'A kick-out turns water into the gutter.'] }
];
const HOOK = [{ t: 'Where do roof leaks', size: 66 }, { t: 'start?', size: 84, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> usually not in the shingles.`, size: 40, w: 500, gap: 24 }];

/* the camera: [scale, x, y]; screen = scale * picture + (x, y) */
const CAM = { base: [1, 0, 0], kick: [1, -604, -660], wide: [0.8, -292, -150] };

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29.84;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.764, s1: 4.064, s2: 7.73, s3: 12.525, s4: 17.07, fin: 22.872, cta: 26.69, len: 29.84 };
  const pre = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  let a, sc, p;

  /* ----- the camera ----- */
  const zk = easeInOut(seg(d4, 2.25, 3.15)), zw = easeInOut(seg(df, 0.15, 1.25));
  const cam = [0, 1, 2].map(i => lerp(lerp(CAM.base[i], CAM.kick[i], zk), CAM.wide[i], zw));
  const S = (q) => [cam[0] * q[0] + cam[1], cam[0] * q[1] + cam[2]];

  /* ----- the state of the roof and the wall ----- */
  const all = (n, v) => Array.from({ length: n }, () => v);
  const o = { course: all(NC, 1), piece: all(NC, 0), phi: all(NC, 0), lap: all(NC, 0), sidA: 1, sidB: 0, sidDy: 0, wrap: 0, wrapDy: 0, kick: 0, khi: 0, gut: 0,
    glow: 0, glowC: C.orange, rain: 1, leak: 0, stream: 0, sg: 0, skick: false };
  // when row k and piece k go on in step 2 (seconds after the step starts)
  const tc = k => (k <= 4 ? 0.6 + (k - 3) * 0.38 : 2.3 + (k - 5) * 0.34), tp = k => (k <= 3 ? 0.4 + (k - 2) * 0.38 : k === 4 ? 1.2 : 2.48 + (k - 5) * 0.34);
  if (pre) {
    o.glow = seg(t, 2.3, 2.6) * (0.7 + 0.3 * Math.sin(t * 9));
  } else if (t < T.s2) {
    // step 1: no flashing. Water running down beside the wall slips into the joint
    const lk = seg(d1, 1.2, 1.7);
    o.glow = Math.max(seg(d1, 0.3, 0.6) * (1 - lk), lk * 0.9) * (0.75 + 0.25 * Math.sin(t * 9)); o.glowC = lk > 0.5 ? C.hot : C.orange;
    o.leak = lk;
  } else if (t < T.s3) {
    // step 2: the siding and the upper rows come off; then a piece of flashing goes on with every row
    const off = seg(d2, 0, 0.4);
    o.rain = 1 - seg(d2, 0, 0.3); o.sidA = 1 - off; o.sidDy = -260 * easeInOut(off);
    o.piece = o.piece.map((x, i) => { const k = i - 1; return k < 2 ? seg(d2, 0.3, 0.5) : seg(d2, tp(k), tp(k) + 0.32); });
    o.course = o.course.map((x, k) => (k < 3 ? 1 : Math.max(1 - seg(d2, 0.02 + (k - 3) * 0.03, 0.3 + (k - 3) * 0.03), seg(d2, tc(k), tc(k) + 0.32))));
    o.phi[5] = seg(d2, 1.5, 1.75) * (1 - seg(d2, 2.1, 2.3)) * (0.75 + 0.25 * Math.sin(t * 9));
  } else if (t < T.s4) {
    // step 3: every piece laps over the one below; then the rain comes back and the water steps down on top
    o.sidA = 0; o.piece = all(NC, 1);
    o.lap = o.lap.map((x, k) => { const u = d3 - 0.3 - (10 - k) * 0.11; return seg(u, 0, 0.2) * (1 - seg(d3, 1.9, 2.2)); });
    o.rain = seg(d3, 1.7, 2.1); o.stream = 1; o.sg = easeInOut(seg(d3, 1.9, 2.9));
  } else if (!post) {
    // step 4: house wrap, then siding, over the top of the flashing; then down to the eave for the kick-out
    o.sidA = 0; o.piece = all(NC, 1);
    const w = seg(d4, 0.15, 0.85), sd = seg(d4, 1.05, 1.8);
    o.wrap = w; o.wrapDy = -420 * (1 - easeOut(w)); o.sidB = sd; o.sidDy = -420 * (1 - easeOut(sd));
    o.stream = 1 - seg(d4, 0, 0.2) + seg(d4, 3.75, 3.85); o.sg = d4 < 2 ? 1 : easeInOut(seg(d4, 3.8, 4.5)); o.skick = d4 >= 2;
    o.rain = d4 < 2 ? 1 - seg(d4, 0, 0.3) : seg(d4, 3.5, 3.9);
    o.kick = seg(d4, 3.1, 3.5); o.khi = seg(d4, 3.5, 3.7) * (1 - seg(d4, 4.3, 4.6)) * (0.75 + 0.25 * Math.sin(t * 9));
    o.gut = seg(d4, 4.4, 4.8);
  } else {
    o.sidA = 0; o.sidB = 1; o.wrap = 1; o.piece = all(NC, 1); o.kick = 1; o.gut = 1; o.stream = 1; o.sg = 1; o.skick = true;
    o.phi = o.phi.map((x, i) => { const u = df - 1.3 - (11 - i) * 0.07; return seg(u, 0, 0.2) * (1 - seg(u, 0.5, 0.9)); });
    o.khi = seg(df, 2.1, 2.3) * (1 - seg(df, 2.8, 3.2));
  }
  const pic = `<g mask="url(#topMask${id})"><g transform="translate(${f1(cam[1])},${f1(cam[2])}) scale(${cam[0].toFixed(4)})">${picture(id, t, o)}</g></g>`;

  /* ----- marks on the picture (screen coordinates) ----- */
  let ov = '';
  if (pre) {
    // three guesses; the hint crosses out the two on the shingles
    const spots = [[250, 1250], [500, 1500]];
    spots.forEach(([x, y], i) => {
      const q = easeBack(seg(t, 0.2 + i * 0.15, 0.55 + i * 0.15)), gone = seg(t, 2.35 + i * 0.15, 2.5 + i * 0.15);
      ov += badge(x, y, '?', 34, clamp(q * 2) * (1 - gone), Math.max(0.001, q) * (1 + 0.06 * Math.sin(t * 6 + i)));
      [a, sc] = pop(2.4 + i * 0.15); ov += cross(x, y, a, sc * 1.15);
    });
    { const q = easeBack(seg(t, 0.5, 0.85)), big = 1 + 0.18 * seg(t, 2.5, 2.8); ov += badge(700, 1096, '?', 34, clamp(q * 2), Math.max(0.001, q) * big * (1 + 0.06 * Math.sin(t * 6 + 2))); }
    [a, sc] = pop(1.0); ov += label(id, 250, 1350, 'shingles', a * (1 - seg(t, 2.3, 2.5)), sc, { size: 30, w: 200 });
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.2, T.s2), o2 = 1 - seg(t, T.s3 - 0.2, T.s3), o3 = 1 - seg(t, T.s4 - 0.2, T.s4);
    if (t < T.s2) {
      // step 1: the joint, and the water getting in
      [a, sc, p] = pop(T.s1 + 0.25); if (p > 0) ov += badge(960, 700, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 0.2); ov += label(id, 230, 1330, 'roof', a * o1, sc, { size: 32, w: 136 });
      [a, sc] = pop(T.s1 + 0.35); ov += label(id, 880, 900, 'wall', a * o1, sc, { size: 32, w: 136 });
      [a, sc] = pop(T.s1 + 0.6); ov += leader(380, 948, 566, 934, a * o1) + label(id, 290, 950, 'the joint', a * o1, sc, { size: 32, w: 210, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s1 + 2.0); ov += cross(96, 1520, a * o1, sc) + label(id, 268, 1520, 'water gets in', a * o1, sc, { size: 32, w: 272, fill: C.hot, c: '#fff' });
    } else if (t < T.s3) {
      // step 2: the pieces
      [a, sc, p] = pop(T.s2 + 0.25); if (p > 0) ov += badge(960, 700, '2', 30, a * o2, sc);
      [a, sc] = pop(T.s2 + 1.5); { const e = P(70, pv(4) + 150); const f = 1 - seg(d2, 2.6, 2.9); ov += leader(452, 1066, e[0], e[1], a * o2 * f) + label(id, 300, 1040, 'L-shaped metal', a * o2 * f, sc, { size: 32, w: 300 }); }
      [a, sc] = pop(T.s2 + 0.9); ov += label(id, 890, 900, 'wall', a * o2, sc, { size: 30, w: 130 });
      [a, sc] = pop(T.s2 + 3.0); ov += label(id, 286, 1040, 'one piece per row', a * o2, sc, { size: 32, w: 330, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s2 + 3.3); ov += label(id, 250, 1400, 'shingles', a * o2, sc, { size: 30, w: 200 });
    } else if (t < T.s4) {
      // step 3: the overlap, then the water on top
      [a, sc, p] = pop(T.s3 + 0.25); if (p > 0) ov += badge(960, 700, '3', 30, a * o3, sc);
      [a, sc] = pop(T.s3 + 0.7); { const e = P(0, pv(6) + 36, 80), f = 1 - seg(d3, 1.9, 2.2); ov += leader(816, 884, e[0], e[1], a * o3 * f) + label(id, 880, 860, 'overlap', a * o3 * f, sc, { size: 32, w: 190, fill: C.orangeD, c: '#fff' }); }
      [a, sc] = pop(T.s3 + 2.5); { const e = P(30, 1110); ov += leader(424, 1196, e[0] - 14, e[1], a * o3) + label(id, 268, 1180, 'water steps down', a * o3, sc, { size: 32, w: 330, fill: C.water, c: '#fff' }); }
      [a, sc] = pop(T.s3 + 3.3); ov += check(84, 1520, a * o3, sc) + label(id, 256, 1520, 'stays on top', a * o3, sc, { size: 32, w: 250, fill: C.green, c: '#fff' });
    } else {
      // step 4: house wrap and siding over the top; then the kick-out
      const up = 1 - seg(d4, 2.1, 2.3), dn = seg(d4, 3.1, 3.2);
      [a, sc, p] = pop(T.s4 + 0.25); if (p > 0) ov += badge(960, 700, '4', 30, a, sc);
      [a, sc] = pop(T.s4 + 0.8); ov += label(id, 860, 1010, 'house wrap', a * up * (1 - seg(d4, 1.2, 1.5)), sc, { size: 32, w: 236 });
      [a, sc] = pop(T.s4 + 1.75); ov += label(id, 870, 900, 'siding', a * up, sc, { size: 32, w: 160 });
      [a, sc] = pop(T.s4 + 3.5); { const e = S([KF[1][0] + 30, KF[1][1] - 46]); ov += leader(452, 1130, e[0], e[1], a * dn) + label(id, 330, 1110, 'kick-out', a * dn, sc, { size: 34, w: 220, fill: C.orangeD, c: '#fff' }); }
      [a, sc] = pop(T.s4 + 4.5); { const e = S([XJ - 520, Y0 + 70]); ov += leader(250, 1486, e[0], e[1], a * dn) + label(id, 250, 1500, 'gutter', a * dn, sc, { size: 32, w: 170 }); }
    }
    ov = `<g opacity="${(1 - seg(t, T.fin, T.fin + 0.2)).toFixed(2)}">${ov}</g>`;
  }
  if (post) {
    [a, sc] = pop(T.fin + 1.3); { const e = S(P(0, pv(2) + 130, 30)); ov += leader(352, 978, e[0] - 4, e[1], a) + label(id, 240, 960, 'flashing', a, sc, { size: 32, w: 200 }); }
    [a, sc] = pop(T.fin + 2.1); { const e = S([XJ - 300, Y0 + 60]); ov += check(e[0] - 180, e[1] - 250, a, sc) + label(id, e[0] + 16, e[1] - 250, 'water stays out', a, sc, { size: 32, w: 310, fill: C.green, c: '#fff' }); }
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 21 ? 58 : s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `A stain near a wall or chimney?`, size: 50 }, { raw: `<tspan fill="${C.hint}">Check the flashing first.</tspan>`, size: 54, gap: 18 }], { center: true, pad: 50 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const s2 = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${s2})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a homeowner</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pic + ov + cards + cta;
  stage(W, H, inner, id);
};
