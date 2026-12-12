/* The Section Cut — Day 14 AM scene: How grading moves water away from a house. Rain that pools by a house soaks the soil
   around the foundation and can leak inside; so the ground is graded to slope away, at least 6 inches of fall in the first
   10 feet; downspouts should let the roof water out at least 5 feet from the house; where there is no room to slope, a swale,
   a channel dug in the yard, carries the water away (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. One picture: a cut through the yard and the edge of a house. The house is on the
   right, cut open (roof, wall, first floor, foundation wall, basement); the yard runs off to the left. The ground line is a
   function of x that blends four shapes: sloping toward the house (bad), sloping away (good), squeezed flat against a lot
   line (pre), and with a swale dug in it (swl). 10 feet is drawn as 400 px; the 6-inch fall is drawn much taller than it is.
   Not to scale. Everything that matters stays above y = 1620; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993',
  grass: '#6CBF4B', grassD: '#4E9E33', hill: '#93D276', hillD: '#7FC463',
  board: '#E3E7EC', boardD: '#BFC6D0', metal: '#C9CFDA', metalD: '#8792A8', slate: '#3A4462', slateL: '#5B6688',
  hot: '#FF4B2B', green: '#2FB673',
  water: '#3FA9EC', waterD: '#1E88E5', waterL: '#C9EBFD',
  cream: '#FFF6E2', creamD: '#EBDCB8', sun: '#FFC93C', room: '#DCE3EE', roomD: '#C2CCDB',
  pvc: '#F6F8FB', pvcD: '#A9B3C2', cloud: '#EDF2F8', cloudD: '#C3CEDD', box: '#D9A866', boxD: '#A9743C', road: '#8792A8'
};
const FONT = "Poppins, 'Inter', sans-serif";

/* ---------- helpers ---------- */
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const s3 = u => { u = clamp(u); return u * u * (3 - 2 * u); };
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const f1 = v => v.toFixed(1);
const pp = a => a.map(p => `${f1(p[0])},${f1(p[1])}`).join(' ');
/* the first part (0..1 of its length) of a line through pts */
function cutPath(pts, p) {
  if (p >= 1) return pts;
  let L = 0; const d = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); d.push(l); L += l; }
  let rest = L * clamp(p); const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) { if (rest >= d[i - 1]) { out.push(pts[i]); rest -= d[i - 1]; } else { const k = rest / d[i - 1]; out.push([lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)]); break; } }
  return out;
}

/* ---------- geometry (screen coordinates) ---------- */
const WX = 700;                 // the outside face of the foundation wall
const FT = 1100;                // the top of the foundation wall
const BF = 1496;                // the basement floor
const GW = 1150;                // the ground at the wall when the yard is graded right
const FT10 = 400, DROP = 56;    // 10 feet, and the 6-inch fall (drawn tall)
const LOT = 330, LOW = 410;     // the lot line, and the bottom of the swale
const PUD = 34;                 // how deep the water gets at the wall
const good = x => (x >= WX - FT10 ? GW + (WX - x) / FT10 * DROP : GW + DROP + (WX - FT10 - x) / 300 * 16);
const bad = x => 1150 + 60 * clamp(x / WX);
const pre = x => (x >= LOT ? GW + 10 * (WX - x) / (WX - LOT) : GW + 10 - (LOT - x) / LOT * 56);
const swl = x => (x >= LOW ? GW + 54 * s3((WX - x) / (WX - LOW)) : x >= LOT ? GW + 54 - 40 * s3((LOW - x) / (LOW - LOT)) : GW + 14 - (LOT - x) / LOT * 58);
/* st: {k: 0 toward the house .. 1 away, n: 0..1 the lot line squeezes the yard, w: 0..1 the swale is dug} */
const G = (x, st) => { x = Math.min(x, WX); return lerp(lerp(bad(x), good(x), st.k), lerp(pre(x), swl(x), st.w), st.n); };
const groundPts = (st, x0 = -20, x1 = WX, dy = 0, step = 10) => { const a = []; for (let x = x0; x < x1; x += step) a.push([x, G(x, st) + dy]); a.push([x1, G(x1, st) + dy]); return a; };
const DS = [[579, 770], [579, 792], [682, 846], [682, 1108], [652, 1136]];      // the downspout
const EXT_X = WX - 200;                                                          // 5 feet out
const PEB = (() => { const r = rng(31), out = []; for (let i = 0; i < 300; i++) { const x = -10 + r() * 1100, y = 1120 + r() * 800; if (x > 664 && y < 1580) continue; out.push({ x, y, r: 2.5 + r() * 6.5, l: r() > 0.5 }); } return out; })();

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="700" fill="#000"/><rect x="-100" y="600" width="1300" height="50" fill="url(#fade${id})"/><rect x="-100" y="650" width="1300" height="1500" fill="#fff"/></mask>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}
function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}
function rainCloud(x, y, s, a) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${s})" opacity="${a.toFixed(2)}"><g fill="${C.cloudD}"><ellipse cx="0" cy="10" rx="78" ry="34"/><ellipse cx="-60" cy="20" rx="52" ry="26"/><ellipse cx="64" cy="22" rx="58" ry="26"/></g><g fill="${C.cloud}"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g></g>`;
}
function rain(t, x0, x1, y0, st, a, n) {
  if (a <= 0.01) return '';
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i * 97) % 100) / 100 * (x1 - x0), u = (t * 1.5 + i * 0.619) % 1, y = lerp(y0, G(x, st) - 30, u);
    s += `<line x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x - 5)}" y2="${f1(y + 26)}" stroke="${C.water}" stroke-width="5.5" stroke-linecap="round" opacity="${(a * (0.55 + 0.45 * Math.sin(Math.PI * u))).toFixed(2)}"/>`;
  }
  return s;
}
function sun(x, y, p, t) {
  if (p <= 0.01) return '';
  const sc = Math.max(0.001, easeBack(p)); let rays = '';
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + t * 0.5; rays += `<line x1="${f1(Math.cos(a) * 60)}" y1="${f1(Math.sin(a) * 60)}" x2="${f1(Math.cos(a) * 80)}" y2="${f1(Math.sin(a) * 80)}" stroke="${C.sun}" stroke-width="9" stroke-linecap="round"/>`; }
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${clamp(p * 2).toFixed(2)}">${rays}<circle r="48" fill="${C.sun}"/><circle r="48" fill="none" stroke="${C.orange}" stroke-width="5"/></g>`;
}
/* water: beads that move along a line, from its first point toward its last */
function beads(pts, t, p, a, stroke = C.water, w = 13, gap = 30, speed = 120) {
  if (p <= 0.005 || a <= 0.01 || pts.length < 2) return '';
  const line = pp(cutPath(pts, p)), off = -((t * speed) % gap);
  const ln = (sw, col) => `<polyline points="${line}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.1 ${gap}" stroke-dashoffset="${f1(off)}"/>`;
  return `<g opacity="${a.toFixed(2)}">${ln(w + 7, '#fff')}${ln(w, stroke)}</g>`;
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
/* a measuring line with a tick at each end */
function dim(x0, y0, x1, y1, a, col = C.orange) {
  if (a <= 0.01) return '';
  const ang = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(ang) * 15, ny = Math.cos(ang) * 15;
  const ln = (w, c) => `<g stroke="${c}" stroke-width="${w}" stroke-linecap="round"><line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(x1)}" y2="${f1(y1)}"/><line x1="${f1(x0 - nx)}" y1="${f1(y0 - ny)}" x2="${f1(x0 + nx)}" y2="${f1(y0 + ny)}"/><line x1="${f1(x1 - nx)}" y1="${f1(y1 - ny)}" x2="${f1(x1 + nx)}" y2="${f1(y1 + ny)}"/></g>`;
  return `<g opacity="${a.toFixed(2)}">${ln(14, '#fff')}${ln(7, col)}</g>`;
}
/* a dashed line drawn from its start, as far as p (0..1) */
function dashed(x0, y0, x1, y1, p, a, col = C.navy) {
  if (a <= 0.01 || p <= 0.01) return '';
  const xe = lerp(x0, x1, p), ye = lerp(y0, y1, p);
  return `<g opacity="${a.toFixed(2)}"><line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(xe)}" y2="${f1(ye)}" stroke="#fff" stroke-width="10" stroke-linecap="round"/><line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(xe)}" y2="${f1(ye)}" stroke="${col}" stroke-width="5" stroke-dasharray="16 12"/></g>`;
}

/* ---------- the house, cut open (fixed parts) ---------- */
const yRoofU = x => 760 - 0.5 * (x - 606);          // the underside of the roof
const HOUSE_BACK = (() => {
  let s = '';
  // the attic, the room on the first floor and the basement
  s += `<polygon points="748,744 1120,744 1120,${yRoofU(1120)} 748,${yRoofU(748)}" fill="${C.creamD}"/>`;
  s += `<rect x="748" y="744" width="372" height="320" fill="${C.cream}"/><rect x="748" y="1046" width="372" height="18" fill="#fff"/><rect x="748" y="1044" width="372" height="3" fill="${C.creamD}"/>`;
  s += `<rect x="748" y="736" width="372" height="9" fill="${C.board}"/>`;
  s += `<rect x="750" y="${FT}" width="370" height="${BF - FT}" fill="${C.room}"/><rect x="750" y="${BF - 60}" width="370" height="60" fill="${C.roomD}" opacity=".5"/>`;
  // a picture on the wall and a plant
  s += `<rect x="868" y="822" width="124" height="92" rx="6" fill="${C.navy}"/><rect x="878" y="832" width="104" height="72" fill="${C.skyTop}"/><polygon points="878,904 912,860 936,884 956,866 982,904" fill="${C.hillD}"/><circle cx="960" cy="850" r="9" fill="${C.sun}"/>`;
  s += `<path d="M1006,1046 L1014,988 L1062,988 L1070,1046 Z" fill="${C.orangeD}"/><rect x="1008" y="982" width="60" height="12" rx="4" fill="${C.orange}"/>`;
  s += `<g fill="${C.grassD}"><ellipse cx="1038" cy="940" rx="13" ry="46"/><ellipse cx="1012" cy="952" rx="12" ry="38" transform="rotate(-28 1012 952)"/><ellipse cx="1064" cy="952" rx="12" ry="38" transform="rotate(28 1064 952)"/></g><g fill="${C.grass}"><ellipse cx="1026" cy="950" rx="8" ry="32" transform="rotate(-12 1026 950)"/><ellipse cx="1050" cy="950" rx="8" ry="32" transform="rotate(12 1050 950)"/></g>`;
  // boxes in the basement
  const box = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.box}" stroke="${C.boxD}" stroke-width="4"/><rect x="${x + w / 2 - 7}" y="${y}" width="14" height="${h}" fill="${C.pineL}" opacity=".8"/><line x1="${x}" y1="${y + 16}" x2="${x + w}" y2="${y + 16}" stroke="${C.boxD}" stroke-width="3"/>`;
  s += box(880, 1418, 96, 78) + box(982, 1432, 84, 64) + box(900, 1350, 74, 68);
  return s;
})();
const HOUSE_FRONT = (() => {
  let s = '';
  const r = rng(77);
  // the foundation wall, the footing and the basement slab (concrete)
  s += `<rect x="672" y="1520" width="112" height="42" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>`;
  s += `<rect x="750" y="${BF}" width="370" height="26" fill="${C.concreteL}" stroke="${C.concreteD}" stroke-width="4"/>`;
  s += `<rect x="${WX}" y="${FT}" width="50" height="${1522 - FT}" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>`;
  for (let i = 0; i < 46; i++) { const x = WX + 6 + r() * 38, y = FT + 8 + r() * 440; s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(1.5 + r() * 3)}" fill="${r() > 0.5 ? C.concreteD : C.concreteL}"/>`; }
  for (let i = 0; i < 12; i++) { const x = 678 + r() * 100, y = 1526 + r() * 30; s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(1.5 + r() * 3)}" fill="${r() > 0.5 ? C.concreteD : C.concreteL}"/>`; }
  // the first floor: rim board, joist, subfloor
  s += `<rect x="712" y="1072" width="408" height="28" fill="${C.pine}"/><rect x="712" y="1084" width="408" height="3" fill="${C.pineD}" opacity=".5"/><rect x="${WX}" y="1072" width="14" height="28" fill="${C.pineD}"/><rect x="${WX}" y="1062" width="420" height="10" fill="${C.pineL}" stroke="${C.pineD}" stroke-width="2"/>`;
  // the outside wall: siding, framing, drywall
  s += `<polygon points="${WX},1062 ${WX},${yRoofU(WX)} 748,${yRoofU(748)} 748,1062" fill="${C.pine}"/>`;
  for (let y = 780; y < 1060; y += 70) s += `<rect x="712" y="${y}" width="28" height="4" fill="${C.pineD}" opacity=".45"/>`;
  s += `<rect x="740" y="744" width="9" height="302" fill="${C.board}" stroke="${C.boardD}" stroke-width="2"/>`;
  s += `<rect x="${WX - 2}" y="${f1(yRoofU(WX) + 2)}" width="14" height="${f1(1066 - yRoofU(WX))}" fill="${C.cream}" stroke="${C.creamD}" stroke-width="2"/>`;
  for (let y = 740; y < 1060; y += 26) s += `<line x1="${WX - 2}" y1="${y}" x2="${WX + 12}" y2="${y}" stroke="${C.creamD}" stroke-width="3"/>`;
  // the roof: rafters, shingles, soffit and fascia
  s += `<polygon points="612,758 ${WX},758 ${WX},${yRoofU(WX)}" fill="#fff" stroke="${C.boardD}" stroke-width="3" stroke-linejoin="round"/>`;
  s += `<polygon points="606,726 1120,469 1120,503 606,760" fill="${C.pine}"/>`;
  s += `<polygon points="596,718 1120,456 1120,470 596,732" fill="${C.slate}"/><polygon points="596,718 1120,456 1120,460 596,722" fill="${C.slateL}"/>`;
  s += `<rect x="598" y="728" width="13" height="38" fill="#fff" stroke="${C.boardD}" stroke-width="3"/>`;
  return s;
})();

/* the gutter on the fascia, and the downspout back to the wall and down to the ground. glow: 0..1 */
function gutterAndSpout(t, rainA, glow) {
  let s = '';
  const dp = pp(DS);
  if (glow > 0.01) s += `<g opacity="${glow.toFixed(2)}"><polyline points="${dp}" fill="none" stroke="${C.orange}" stroke-width="46" stroke-linejoin="round" stroke-linecap="round" opacity=".55"/><rect x="548" y="726" width="62" height="58" rx="14" fill="${C.orange}" opacity=".55"/></g>`;
  s += `<polyline points="${dp}" fill="none" stroke="${C.pvcD}" stroke-width="28" stroke-linejoin="round"/><polyline points="${dp}" fill="none" stroke="${C.pvc}" stroke-width="20" stroke-linejoin="round"/>`;
  s += `<rect x="666" y="900" width="32" height="9" rx="3" fill="${C.pvcD}"/><rect x="666" y="1040" width="32" height="9" rx="3" fill="${C.pvcD}"/>`;
  if (rainA > 0.01) s += `<polyline points="${dp}" fill="none" stroke="${C.water}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="18 22" stroke-dashoffset="${f1(-((t * 200) % 40))}" opacity="${(rainA * 0.9).toFixed(2)}"/>`;
  // the gutter, seen end-on
  s += `<path d="M558,736 L558,758 Q558,774 574,774 L598,774 L598,736 Z" fill="${C.slate}"/>`;
  if (rainA > 0.01) s += `<path d="M562,750 L562,758 Q562,770 574,770 L594,770 L594,750 Z" fill="${C.water}" opacity="${rainA.toFixed(2)}"/>`;
  s += `<path d="M558,736 L558,758 Q558,774 574,774 L598,774 L598,736" fill="none" stroke="${C.pvcD}" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/><path d="M558,736 L558,758 Q558,774 574,774 L598,774 L598,736" fill="none" stroke="${C.pvc}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>`;
  return s;
}
/* the extension on the bottom of the downspout: q 0..1 how far it has slid out; and the water leaving the downspout */
function extension(t, st, q, rainA) {
  const end = [EXT_X, G(EXT_X, st) - 15], e = [lerp(DS[4][0], end[0], q), lerp(DS[4][1], end[1], q)];
  let s = '';
  if (q > 0.01) {
    const g0 = G(EXT_X + 6, st), g1 = G(EXT_X - 64, st);
    s += `<polygon points="${f1(EXT_X + 6)},${f1(g0 + 2)} ${f1(EXT_X - 64)},${f1(g1 + 2)} ${f1(EXT_X - 64)},${f1(g1 - 9)} ${f1(EXT_X + 6)},${f1(g0 - 5)}" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="3" stroke-linejoin="round" opacity="${seg(q, 0.7, 1).toFixed(2)}"/>`;
    const ln = pp([[662, 1127], DS[4], e]);
    s += `<polyline points="${ln}" fill="none" stroke="${C.pvcD}" stroke-width="28" stroke-linejoin="round"/><polyline points="${ln}" fill="none" stroke="${C.pvc}" stroke-width="20" stroke-linejoin="round"/>`;
    if (rainA > 0.01) s += `<polyline points="${ln}" fill="none" stroke="${C.water}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="18 22" stroke-dashoffset="${f1(-((t * 200) % 40))}" opacity="${(rainA * 0.9).toFixed(2)}"/>`;
  }
  if (rainA > 0.01) {
    // the water falls from the end of the pipe to the ground
    const gx = e[0] - 16, gy = G(gx, st) + 2, d = `M${f1(e[0] - 2)},${f1(e[1] + 3)} Q${f1(e[0] - 14)},${f1(e[1] + 6)} ${f1(gx)},${f1(gy)}`;
    s += `<g opacity="${rainA.toFixed(2)}"><path d="${d}" fill="none" stroke="#fff" stroke-width="20" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${C.water}" stroke-width="13" stroke-linecap="round"/>`;
    for (let i = 0; i < 4; i++) { const u = (t * 2.2 + i * 0.25) % 1, dx = (i % 2 ? 1 : -1) * (8 + 22 * u); s += `<circle cx="${f1(gx + dx)}" cy="${f1(gy - 6 - 34 * Math.sin(Math.PI * u))}" r="${f1(5.5 - 2 * u)}" fill="${C.water}" stroke="#fff" stroke-width="2.5" opacity="${(1 - u * 0.6).toFixed(2)}"/>`; }
    s += `</g>`;
  }
  return s;
}
/* standing water in a low spot: grown left and right from xs while the ground is below the level. It stops at the wall
   (x1 = WX); anywhere else, running out of range means there is no basin to hold it */
function pool(t, st, xs, x0, x1, level, a) {
  if (a <= 0.01) return '';
  let xa = xs, xb = xs;
  while (xa > x0 && G(xa - 4, st) > level + 1) xa -= 4;
  while (xb < x1 && G(xb + 4, st) > level + 1) xb += 4;
  if (xa <= x0 || (xb >= x1 && x1 < WX) || xb - xa < 12) return '';
  const top = [], bot = [];
  for (let x = xa; x <= xb; x += 4) { top.push([x, level]); bot.push([x, Math.max(level, G(x, st) + 4)]); }
  let s = `<g opacity="${a.toFixed(2)}"><polygon points="${pp(top.concat(bot.slice().reverse()))}" fill="${C.water}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>`;
  if (xb - xa > 60) s += `<line x1="${f1(xa + 22)}" y1="${f1(level + 6)}" x2="${f1(xb - 14)}" y2="${f1(level + 6)}" stroke="${C.waterL}" stroke-width="4" stroke-linecap="round" stroke-dasharray="26 40" stroke-dashoffset="${f1(-t * 60)}"/>`;
  return s + `</g>`;
}
function ball(x, y, rot, a) {
  if (a <= 0.01) return '';
  const r = 25, sec = (a0, col) => { const p = k => `${f1(r * Math.cos(k * Math.PI / 180))},${f1(r * Math.sin(k * Math.PI / 180))}`; return `<path d="M0,0 L${p(a0)} A${r},${r} 0 0 1 ${p(a0 + 60)} Z" fill="${col}"/>`; };
  return `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(rot)})" opacity="${a.toFixed(2)}"><circle r="${r}" fill="#fff"/>${sec(0, C.orange)}${sec(120, C.water)}${sec(240, C.hot)}<circle r="${r}" fill="none" stroke="${C.navy}" stroke-width="4"/><circle r="5" fill="${C.navy}"/></g>`;
}

/* o: {k, n, w: the shape of the ground; rain, sun; pud: water at the wall (0..1); wetG, wetA: soaked soil; leak, floor: water
       coming through the wall and on the basement floor; ext: the downspout extension; bIn, bOut, bSw: water running on the
       ground toward the house, away from it, and into the swale; sw: water in the swale; fence; glowDs, glowG, glowSw; fix} */
function picture(id, t, o) {
  const st = o, gw = G(WX, st);
  let s = '';
  s += sun(150, 770, o.sun, t);
  s += rainCloud(200 - (1 - o.rain) * 60, 700, 1.35, o.rain) + rainCloud(455 + (1 - o.rain) * 60, 684, 1.2, o.rain);
  s += HOUSE_BACK;
  // the neighbour's yard: a bush and a small tree behind the lot line
  if (o.fence > 0.01) {
    const a = o.fence, gb = G(120, st), gt = G(232, st);
    s += `<g opacity="${a.toFixed(2)}"><rect x="225" y="${f1(gt - 150)}" width="14" height="160" fill="${C.pineD}"/><circle cx="232" cy="${f1(gt - 176)}" r="58" fill="${C.grassD}"/><circle cx="208" cy="${f1(gt - 150)}" r="40" fill="${C.grass}"/><circle cx="258" cy="${f1(gt - 156)}" r="42" fill="${C.grass}"/><circle cx="232" cy="${f1(gt - 200)}" r="40" fill="${C.hill}"/>`;
    s += `<ellipse cx="120" cy="${f1(gb - 20)}" rx="66" ry="40" fill="${C.grassD}"/><ellipse cx="96" cy="${f1(gb - 30)}" rx="40" ry="30" fill="${C.grass}"/><ellipse cx="146" cy="${f1(gb - 34)}" rx="38" ry="28" fill="${C.grass}"/></g>`;
  }
  // the soil, cut open
  const gp = groundPts(st);
  s += `<polygon points="${pp(gp.concat([[WX, 1960], [-20, 1960]]))}" fill="${C.soil}"/><rect x="${WX - 1}" y="1480" width="421" height="480" fill="${C.soil}"/>`;
  for (const p of PEB) if (p.x > WX || p.y > G(p.x, st) + 34) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`;
  // soil added against the wall (the payoff): the wedge between the old ground and the new
  if (o.fix > 0.01) {
    const a = [], b = [];
    for (let x = 250; x <= WX; x += 10) { const g = G(x, st), g0 = bad(x); if (g < g0 - 1) { a.push([x, g + 14]); b.push([x, g0 + 16]); } }
    if (a.length > 2) s += `<polygon points="${pp(a.concat(b.slice().reverse()))}" fill="${C.orange}" opacity="${(o.fix * 0.5).toFixed(2)}"/><polyline points="${pp(b)}" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="12 10" opacity="${(o.fix * 0.9).toFixed(2)}"/>`;
  }
  // soaked soil beside the foundation wall
  if (o.wetA > 0.01 && o.wetG > 0.01) {
    const rx = 60 + 230 * o.wetG, ry = 80 + 310 * o.wetG;
    s += `<clipPath id="soilc${id}"><polygon points="${pp(groundPts(st, -20, WX, 16).concat([[WX, 1700], [-20, 1700]]))}"/></clipPath>`;
    s += `<g clip-path="url(#soilc${id})" opacity="${o.wetA.toFixed(2)}"><ellipse cx="${WX}" cy="${f1(gw + 20)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="${C.waterD}" opacity=".55"/><ellipse cx="${WX}" cy="${f1(gw + 20)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="14 12" opacity=".9"/>`;
    for (let i = 0; i < 14; i++) { const u = (t * 0.5 + i * 0.37) % 1, x = WX - 22 - ((i * 53) % 190) * o.wetG, y = gw + 40 + u * (ry - 70) * (1 - (WX - x) / (rx + 40)); s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="6" fill="${C.waterL}" stroke="${C.waterD}" stroke-width="2.5" opacity="${(Math.sin(Math.PI * u) * 0.95).toFixed(2)}"/>`; }
    s += `</g>`;
  }
  // the lot line, a fence post on it
  if (o.fence > 0.01) {
    const g = G(LOT, st), dy = (1 - easeBack(clamp(o.fence))) * -60;
    s += `<g opacity="${clamp(o.fence * 2).toFixed(2)}"><line x1="${LOT}" y1="${f1(g + 30)}" x2="${LOT}" y2="1640" stroke="#fff" stroke-width="5" stroke-dasharray="16 12" opacity=".85"/><g transform="translate(0,${f1(dy)})"><rect x="${LOT - 9}" y="${f1(g - 118)}" width="18" height="150" fill="${C.pineL}" stroke="${C.pineD}" stroke-width="4"/><polygon points="${LOT - 13},${f1(g - 118)} ${LOT + 13},${f1(g - 118)} ${LOT},${f1(g - 138)}" fill="${C.pine}" stroke="${C.pineD}" stroke-width="4" stroke-linejoin="round"/></g></g>`;
  }
  s += HOUSE_FRONT;
  // a crack in the foundation wall, the water coming through it and spreading on the basement floor
  if (o.leak > 0.01) {
    s += `<g opacity="${o.leak.toFixed(2)}"><polyline points="${WX},1352 714,1361 724,1355 736,1366 750,1362" fill="none" stroke="${C.navy}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><polyline points="${WX},1352 714,1361 724,1355 736,1366 750,1362" fill="none" stroke="${C.water}" stroke-width="2.5" stroke-linejoin="round"/>`;
    s += `<line x1="754" y1="1364" x2="754" y2="${BF - 4}" stroke="#fff" stroke-width="13" stroke-linecap="round"/><line x1="754" y1="1364" x2="754" y2="${BF - 4}" stroke="${C.water}" stroke-width="8" stroke-linecap="round"/><line x1="754" y1="1364" x2="754" y2="${BF - 4}" stroke="${C.waterL}" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="10 16" stroke-dashoffset="${f1(-((t * 90) % 26))}"/></g>`;
  }
  if (o.floor > 0.01) { const L = 30 + 250 * o.floor; s += `<rect x="751" y="${BF - 13}" width="${f1(L)}" height="15" rx="7" fill="${C.water}" stroke="#fff" stroke-width="4" opacity="${clamp(o.floor * 4 * (o.floorA ?? 1)).toFixed(2)}"/>`; }
  // the lawn
  const lawn = pp(groundPts(st, -20, WX + 1));
  s += `<polyline points="${lawn}" fill="none" stroke="${C.grass}" stroke-width="18" stroke-linejoin="round" transform="translate(0,9)"/><polyline points="${lawn}" fill="none" stroke="${C.hill}" stroke-width="5" stroke-linejoin="round" transform="translate(0,2.5)"/>`;
  if (o.glowG > 0.01) s += `<polyline points="${pp(groundPts(st, WX - FT10, WX, 2))}" fill="none" stroke="${C.orange}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" opacity="${o.glowG.toFixed(2)}"/>`;
  if (o.glowSw > 0.01) s += `<polyline points="${pp(groundPts(st, LOT + 6, 600, 2))}" fill="none" stroke="${C.orange}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" opacity="${o.glowSw.toFixed(2)}"/>`;
  s += `<rect x="${WX - 2}" y="${f1(gw - 4)}" width="4" height="30" fill="${C.concreteD}"/>`;
  // water standing at the wall, and in the swale
  if (o.pud > 0.01) s += pool(t, st, WX - 4, 0, WX, lerp(gw, gw - PUD, o.pud), clamp(o.pud * 5));
  if (o.sw > 0.01) s += pool(t, st, LOW, LOT - 20, 660, lerp(G(LOW, st), G(LOW, st) - 22, o.sw), clamp(o.sw * 5));
  // water running on the ground
  if (o.bIn > 0.01) { let xe = WX - 90; if (o.pud > 0.01) { const lv = lerp(gw, gw - PUD, o.pud); for (let x = 0; x < WX; x += 5) if (G(x, st) > lv + 1) { xe = Math.min(xe, x - 14); break; } } s += beads(groundPts(st, 10, Math.max(40, xe), -9, 20), t, 1, o.bIn); }
  if (o.bOut > 0.01) s += beads(groundPts(st, -20, (o.ext > 0.5 ? EXT_X - 70 : 610), -9, 20).reverse(), t, 1, o.bOut);
  if (o.bSw > 0.01) s += beads(groundPts(st, 0, LOW - 44, -9, 20), t, 1, o.bSw) + beads(groundPts(st, LOW + 122, EXT_X - 60, -9, 20).reverse(), t, 1, o.bSw);
  s += gutterAndSpout(t, o.rain, o.glowDs) + extension(t, st, o.ext, o.rain);
  s += rain(t, 40, 590, 730, st, o.rain, 30);
  if (o.rain > 0.01) s += beads([[760, yRoofU(760) - 52], [604, yRoofU(604) - 52], [582, 748]], t, 1, o.rain * 0.9, C.water, 9, 26, 150);
  return s;
}
/* step 4: the same yard seen from above. The swale runs along the lot line and out to the street */
function inset(id, t, a, sc) {
  if (a <= 0.01) return '';
  const x = 40, y = 1262, w = 430, h = 350, d = `M420,44 L196,44 Q146,44 146,94 L146,${h - 112}`;
  let s = `<g transform="translate(${x + w / 2},${y + h / 2}) scale(${sc.toFixed(3)}) translate(${-w / 2},${-h / 2})" opacity="${a.toFixed(2)}">`;
  s += `<rect width="${w}" height="${h}" rx="34" fill="#fff" filter="url(#shadow${id})"/><clipPath id="insc${id}"><rect x="9" y="9" width="${w - 18}" height="${h - 18}" rx="26"/></clipPath><g clip-path="url(#insc${id})">`;
  s += `<rect x="9" y="9" width="${w - 18}" height="${h - 18}" fill="${C.hill}"/><rect x="9" y="9" width="76" height="${h - 18}" fill="${C.hillD}"/>`;
  s += `<rect x="9" y="${h - 72}" width="${w - 18}" height="70" fill="${C.road}"/>`;
  s += `<line x1="85" y1="9" x2="85" y2="${h - 72}" stroke="#fff" stroke-width="5" stroke-dasharray="14 10"/>`;
  s += `<rect x="210" y="84" width="180" height="150" rx="6" fill="${C.slate}" stroke="${C.navy}" stroke-width="5"/><line x1="300" y1="84" x2="300" y2="234" stroke="${C.navy}" stroke-width="4" opacity=".7"/><rect x="262" y="140" width="76" height="38" rx="6" fill="${C.slate}"/><text x="300" y="169" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="30" fill="#fff">house</text>`;
  s += `<path d="${d}" fill="none" stroke="#fff" stroke-width="38" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${C.water}" stroke-width="27" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${C.waterL}" stroke-width="9" stroke-linecap="round" stroke-dasharray="18 24" stroke-dashoffset="${f1(-((t * 120) % 42))}"/>`;
  s += `<polygon points="112,${h - 120} 180,${h - 120} 146,${h - 72}" fill="${C.water}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>`;
  s += `<text x="300" y="${h - 28}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="30" fill="#fff">street</text></g>`;
  s += `<rect width="${w}" height="${h}" rx="34" fill="none" stroke="${C.navy}" stroke-width="6"/>`;
  s += `<rect x="24" y="-26" width="218" height="52" rx="26" fill="${C.navy}"/><text x="133" y="10" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="30" fill="#fff">from above</text>`;
  return s + `</g>`;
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
  { n: '1', title: 'Water at the wall', reel: ['Rain that pools by a house', 'soaks the soil, and can leak inside.'] },
  { n: '2', title: 'Slope it away', reel: ['The ground slopes away: at least', '6 inches of fall in the first 10 feet.'] },
  { n: '3', title: 'Longer downspouts', reel: ['Downspouts help too. They should let', 'water out at least 5 feet away.'] },
  { n: '4', title: 'No room? A swale', reel: ['A swale, a channel dug in the yard,', 'carries the water away.'] }
];
const HOOK = [{ t: "Why isn't your", size: 66 }, { t: 'yard flat?', size: 84, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it's on purpose.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 27.81;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.084, s1: 3.384, s2: 7.278, s3: 11.837, s4: 15.753, fin: 20.663, cta: 24.503, len: 27.81 };
  const pre_ = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  const pulse = 0.75 + 0.25 * Math.sin(t * 9);
  let a, sc, p;

  /* ----- the state of the yard ----- */
  const o = { k: 1, n: 0, w: 0, rain: 0, sun: 1, pud: 0, wetG: 0, wetA: 0, leak: 0, floor: 0, floorA: 1, ext: 0, bIn: 0, bOut: 0, bSw: 0, sw: 0, fence: 0, glowDs: 0, glowG: 0, glowSw: 0, fix: 0 };
  let bx = null, bRef = 590;                          // the ball: where it is, and where it started rolling
  if (pre_) {
    const u = Math.max(0, t - 0.45); bx = 590 - 100 * u * u;
  } else if (t < T.s2) {
    // step 1: the yard tips toward the house; rain pools at the wall, soaks the soil and gets in
    o.k = 1 - easeInOut(seg(d1, 0, 0.6)); o.sun = 1 - seg(d1, 0, 0.3); o.rain = seg(d1, 0.2, 0.6);
    o.bIn = seg(d1, 0.6, 0.9); o.pud = easeInOut(seg(d1, 0.7, 1.9));
    o.wetG = easeOut(seg(d1, 1.3, 2.9)); o.wetA = seg(d1, 1.3, 1.6);
    o.leak = seg(d1, 2.3, 2.7); o.floor = easeOut(seg(d1, 2.6, 3.7));
    bx = lerp(-40, 470, easeOut(seg(d1, 0.5, 2.3))); bRef = -40;
  } else if (t < T.s3) {
    // step 2: the ground is regraded to fall away from the wall; the water runs off
    o.k = easeInOut(seg(d2, 0.3, 0.9)); o.sun = 0; o.rain = Math.max(1 - seg(d2, 0, 0.3), seg(d2, 2.8, 3.1));
    o.bIn = 1 - seg(d2, 0, 0.2); o.pud = 1 - seg(d2, 0, 0.35);
    o.wetG = 1; o.wetA = 1 - seg(d2, 0.2, 1.0); o.leak = 1 - seg(d2, 0.2, 0.8); o.floor = 1; o.floorA = 1 - seg(d2, 0.2, 0.9);
    o.glowG = seg(d2, 0.7, 0.9) * (1 - seg(d2, 1.3, 1.6)) * pulse;
    o.bOut = seg(d2, 3.0, 3.3);
    const u = Math.max(0, d2 - 0.4); bx = 470 - 170 * u * u; bRef = 470;
  } else if (t < T.s4) {
    // step 3: the downspout gets an extension that lets the roof water out 5 feet away
    o.sun = 0; o.rain = 1; o.bOut = 1; o.ext = easeInOut(seg(d3, 1.3, 1.9));
    o.glowDs = seg(d3, 0.15, 0.4) * (1 - seg(d3, 1.1, 1.4)) * pulse;
  } else if (!post) {
    // step 4: a lot line squeezes the yard; a swale is dug and carries the water away
    o.sun = 0; o.ext = 1; o.n = easeInOut(seg(d4, 0.1, 0.8)); o.fence = seg(d4, 0.15, 0.6); o.w = easeInOut(seg(d4, 1.3, 2.0));
    o.rain = Math.max(1 - seg(d4, 0, 0.3), seg(d4, 2.2, 2.5)); o.bOut = 1 - seg(d4, 0, 0.3);
    o.bSw = seg(d4, 2.4, 2.7); o.sw = easeInOut(seg(d4, 2.5, 3.2));
    o.glowSw = seg(d4, 1.5, 1.8) * (1 - seg(d4, 2.4, 2.7)) * pulse;
  } else {
    // the payoff: a puddle by the wall; soil is added against the wall and sloped away; the water runs off
    const fx = easeInOut(seg(df, 2.05, 2.8));
    o.ext = 1; o.n = 1 - easeInOut(seg(df, 0, 0.5)); o.w = 1; o.k = fx; o.fence = 1 - seg(df, 0, 0.3);
    o.sun = seg(df, 3.7, 4.1); o.rain = 1 - seg(df, 3.4, 3.8);
    o.sw = 1 - seg(df, 0, 0.3); o.bSw = 1 - seg(df, 0, 0.2);
    o.bIn = seg(df, 0.5, 0.7) * (1 - seg(df, 1.8, 2.0)); o.pud = easeInOut(seg(df, 0.5, 1.3)) * (1 - seg(df, 1.75, 2.05));
    o.bOut = seg(df, 2.7, 3.0) * (1 - seg(df, 3.7, 4.3)); o.fix = seg(df, 2.0, 2.4);
  }
  let pic = picture(id, t, o);
  if (bx !== null && bx > -60) {
    const g = G(bx, o), lvl = lerp(G(WX, o), G(WX, o) - PUD, o.pud), afloat = o.pud > 0.05 && g > lvl - 6;
    const by = afloat ? Math.min(g - 23, lvl - 12 + 3 * Math.sin(t * 5)) : g - 23;
    pic += ball(bx, by, (bx - bRef) / 25 * 180 / Math.PI, 1);
  }
  pic = `<g mask="url(#topMask${id})">${pic}</g>`;

  /* ----- marks on the picture ----- */
  let ov = '';
  if (pre_) {
    const out = 1 - seg(t, T.tear0, T.s1);
    { const q = easeBack(seg(t, 0.15, 0.5)); ov += badge(360, 1046, '?', 36, clamp(q * 2) * out, Math.max(0.001, q) * (1 + 0.06 * Math.sin(t * 6))); }
    ov += dashed(WX - 6, GW, 60, GW, easeInOut(seg(t, 0.9, 1.6)), out);
    [a, sc] = pop(1.5); ov += label(id, 520, GW - 42, 'level', a * out, sc, { size: 30, w: 136 });
    [a, sc] = pop(1.75); ov += arrow(150, GW + 6, 150, G(150, o) + 2, a * out);
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.2, T.s2), o2 = 1 - seg(t, T.s3 - 0.2, T.s3), o3 = 1 - seg(t, T.s4 - 0.2, T.s4), o4 = 1 - seg(t, T.fin - 0.2, T.fin);
    if (t < T.s2) {
      // step 1
      [a, sc] = pop(T.s1 + 1.0); ov += leader(430, 1052, 560, G(560, o) - 4, a * o1) + label(id, 330, 1030, 'water pools', a * o1, sc, { size: 32, w: 250, fill: C.waterD, c: '#fff' });
      [a, sc, p] = pop(T.s1 + 1.15); if (p > 0) ov += badge(172, 1030, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 1.9); ov += leader(408, 1400, 560, 1370, a * o1) + label(id, 280, 1400, 'soaked soil', a * o1, sc, { size: 32, w: 250 });
      [a, sc] = pop(T.s1 + 2.8); ov += cross(806, 1250, a * o1, sc) + label(id, 944, 1250, 'leaks in', a * o1, sc, { size: 32, w: 190, fill: C.hot, c: '#fff' });
    } else if (t < T.s3) {
      // step 2
      const f = 1 - seg(d2, 1.5, 1.7);
      [a, sc, p] = pop(T.s2 + 0.9); if (p > 0) ov += badge(596, 1086, '2', 30, a * o2, sc);
      [a, sc] = pop(T.s2 + 0.9); ov += arrow(600, G(600, o) - 22 + 0, 330, G(330, o) - 22, a * o2 * f);
      [a, sc] = pop(T.s2 + 1.0); ov += label(id, 400, 1070, 'slopes away', a * o2 * f, sc, { size: 32, w: 250, fill: C.orangeD, c: '#fff' });
      // the measurement: a level line 10 feet out from the wall, and the fall at the end of it
      const lv = easeInOut(seg(d2, 1.6, 2.1)), wd = seg(d2, 2.1, 2.4);
      if (wd > 0.01) ov += `<polygon points="${pp([[WX - 4, GW]].concat(groundPts(o, WX - FT10, WX - 4, 0).reverse(), [[WX - FT10, GW]]))}" fill="${C.orange}" opacity="${(wd * 0.3 * o2).toFixed(2)}"/>`;
      ov += dashed(WX - 6, GW, WX - FT10, GW, lv, o2);
      [a, sc] = pop(T.s2 + 1.9); ov += label(id, 450, GW - 46, '10 ft', a * o2, sc, { size: 34, w: 150 });
      [a, sc] = pop(T.s2 + 2.3); ov += dim(WX - FT10, GW, WX - FT10, GW + DROP, a * o2) + label(id, 196, GW + 26, '6 in', a * o2, sc, { size: 34, w: 136, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s2 + 3.4); ov += check(84, 1340, a * o2, sc) + label(id, 284, 1340, 'water runs away', a * o2, sc, { size: 32, w: 320, fill: C.green, c: '#fff' });
    } else if (t < T.s4) {
      // step 3
      [a, sc] = pop(T.s3 + 0.3); ov += leader(506, 758, 552, 756, a * o3) + label(id, 420, 760, 'gutter', a * o3, sc, { size: 32, w: 170 });
      [a, sc] = pop(T.s3 + 0.55); ov += leader(566, 950, 664, 950, a * o3) + label(id, 446, 950, 'downspout', a * o3, sc, { size: 32, w: 240 });
      [a, sc, p] = pop(T.s3 + 1.8); if (p > 0) ov += badge(574, 1092, '3', 30, a * o3, sc);
      [a, sc] = pop(T.s3 + 2.0); ov += dashed(EXT_X, G(EXT_X, o) + 26, EXT_X, 1262, 1, a * o3 * 0.9, C.navy) + dim(EXT_X, 1262, WX - 6, 1262, a * o3) + label(id, 596, 1262, '5 ft', a * o3, sc, { size: 34, w: 126, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s3 + 2.7); ov += check(84, 1340, a * o3, sc) + label(id, 300, 1340, 'away from the wall', a * o3, sc, { size: 32, w: 350, fill: C.green, c: '#fff' });
    } else {
      // step 4
      [a, sc] = pop(T.s4 + 0.6); ov += label(id, LOT, G(LOT, o) - 178, 'lot line', a * o4, sc, { size: 32, w: 190 });
      [a, sc, p] = pop(T.s4 + 1.9); if (p > 0) ov += badge(404, 1076, '4', 30, a * o4, sc);
      [a, sc] = pop(T.s4 + 1.9); ov += leader(500, 1100, 440, G(440, o) - 4, a * o4) + label(id, 520, 1076, 'swale', a * o4, sc, { size: 34, w: 164, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s4 + 3.1); ov += inset(id, t, a * o4, sc);
    }
  } else {
    const q1 = 1 - seg(df, 1.75, 1.95);
    [a, sc] = pop(T.fin + 0.9); ov += leader(432, 1062, 560, G(560, o) - 4, a * q1) + label(id, 320, 1040, 'a puddle', a * q1, sc, { size: 32, w: 210, fill: C.waterD, c: '#fff' });
    [a, sc] = pop(T.fin + 2.3); ov += leader(440, 1062, 610, G(610, o) + 34, a) + label(id, 330, 1040, 'add soil', a, sc, { size: 32, w: 200, fill: C.orangeD, c: '#fff' });
    [a, sc] = pop(T.fin + 2.9); ov += arrow(600, G(600, o) - 22, 330, G(330, o) - 22, a * (1 - seg(df, 3.9, 4.2)));
    [a, sc] = pop(T.fin + 3.2); ov += check(84, 1340, a, sc) + label(id, 284, 1340, 'water runs away', a, sc, { size: 32, w: 320, fill: C.green, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 21 ? 58 : s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `Puddles by your wall after rain?`, size: 48 }, { raw: `<tspan fill="${C.hint}">The slope needs fixing.</tspan>`, size: 56, gap: 18 }], { center: true, pad: 50 });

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
