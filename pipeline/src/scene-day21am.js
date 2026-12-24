/* The Section Cut — Day 21 AM scene: How a pivot door works. A regular door hangs on side hinges, and its weight pulls on
   the frame; a pivot door stands on a pivot in the floor, so the floor carries the weight; a top pivot keeps it in place,
   and the door turns between the two; set the pivots in from the edge and a short tail swings the other way
   (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. Two pictures. The front view: a floor-to-ceiling door seen from outside, between
   a floor slab and a ceiling slab that are cut through; the door turns about a vertical line and is drawn with a simple
   perspective so the swing can be seen. The view from above (step 4): the wall cut through, the door turning about its pivot.
   The hardware is drawn several times larger than it is. Not to scale. Everything that matters stays above y = 1620;
   below that the Instagram caption covers it. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA',
  slate: '#3A4462', slateL: '#5B6688', metal: '#C9CFDA', metalD: '#8792A8',
  hot: '#FF4B2B', green: '#2FB673', cold: '#2E7FD9',
  wall: '#FBF3E2', wallD: '#EADDC2', wallS: '#D6C6A4',
  door: '#C98A4B', doorD: '#A66C35', doorDD: '#6F4420', doorL: '#E0A96C', core: '#F6E6CB', coreD: '#DDBE8E',
  room: '#4A557C', roomD: '#39436A', roomFl: '#8590B0',
  skin: '#EDB98F', skinD: '#C98F63', shirt: '#35B0A8', shirtD: '#22827C', pants: '#222C52', hair: '#141B34',
  floorIn: '#F3E3C6', floorInD: '#E0CAA2', pave: '#DDE3EA', paveD: '#C3CCD7'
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
const pts = a => a.map(p => f1(p[0]) + ',' + f1(p[1])).join(' ');

/* ---------- geometry (screen coordinates) ---------- */
const FL = 1440;                 // the floor
const CE = 716;                  // the underside of the ceiling slab: the head of the opening
const DX0 = 330, DX1 = 750;      // the opening
const XA = 400;                  // the pivot axis
const TAIL = XA - DX0 - 4, LEAD = DX1 - 4 - XA;   // the short part and the long part of the door
const DTOP = CE + 8, DBOT = FL - 10;
const TH = 34;                   // the thickness of the door (drawn thicker than it is)
const EYE = 1170, DEPTH = 1500;  // the perspective of the front view
const PY = 1040;                 // the middle of the wall in the view from above

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="700" fill="#000"/><rect x="-100" y="600" width="1300" height="30" fill="url(#fade${id})"/><rect x="-100" y="630" width="1300" height="1500" fill="#fff"/></mask>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}
function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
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
/* a small arrowhead at (x,y), pointing along ang (radians) */
function head(x, y, ang, col, a = 1) {
  if (a <= 0.01) return '';
  return `<g opacity="${a.toFixed(2)}" transform="translate(${f1(x)},${f1(y)}) rotate(${(ang * 180 / Math.PI).toFixed(1)})"><polygon points="20,0 -14,-19 -14,19" fill="#fff" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><polygon points="18,0 -12,-16 -12,16" fill="${col}"/></g>`;
}

/* ---------- the front view: what does not move ---------- */
function speckle(r, x0, y0, w, h, n) {
  let s = '';
  for (let i = 0; i < n; i++) s += `<circle cx="${f1(x0 + r() * w)}" cy="${f1(y0 + r() * h)}" r="${f1(1.5 + r() * 3)}" fill="${r() > 0.5 ? C.concreteD : C.concreteL}"/>`;
  return s;
}
const FRONT_BG = (() => {
  const r = rng(2101); let s = '';
  // the ground under the slab
  s += `<rect x="-20" y="${FL + 110}" width="1120" height="420" fill="${C.soil}"/>`;
  for (let i = 0; i < 110; i++) s += `<circle cx="${f1(-10 + r() * 1100)}" cy="${f1(FL + 124 + r() * 380)}" r="${f1(2.5 + r() * 6)}" fill="${r() > 0.5 ? C.soilL : C.soilD}" opacity=".75"/>`;
  // the floor slab and the ceiling slab, cut through
  s += `<rect x="-20" y="${FL}" width="1120" height="110" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>` + speckle(r, -10, FL + 8, 1100, 94, 120);
  s += `<rect x="-20" y="${CE - 84}" width="1120" height="84" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>` + speckle(r, -10, CE - 76, 1100, 68, 90);
  // the room seen through the opening
  s += `<rect x="${DX0}" y="${CE}" width="${DX1 - DX0}" height="${FL - CE}" fill="${C.room}"/>`;
  s += `<rect x="${DX0 + 64}" y="${CE + 52}" width="${DX1 - DX0 - 128}" height="${FL - 112 - CE - 52}" fill="${C.roomD}"/>`;
  s += `<polygon points="${DX0},${FL} ${DX1},${FL} ${DX1 - 64},${FL - 112} ${DX0 + 64},${FL - 112}" fill="${C.roomFl}"/>`;
  s += `<polygon points="${DX0},${CE} ${DX1},${CE} ${DX1 - 64},${CE + 52} ${DX0 + 64},${CE + 52}" fill="#5A668F"/>`;
  s += `<line x1="610" y1="${CE + 40}" x2="610" y2="906" stroke="${C.navy}" stroke-width="4"/><circle cx="610" cy="950" r="96" fill="${C.hint}" opacity=".18"/><path d="M572,944 Q610,884 648,944 Z" fill="${C.orange}"/><circle cx="610" cy="948" r="11" fill="#FFF3C4"/>`;
  s += `<rect x="556" y="1236" width="130" height="12" rx="4" fill="${C.navy}"/><rect x="566" y="1248" width="8" height="82" fill="${C.navy}"/><rect x="668" y="1248" width="8" height="82" fill="${C.navy}"/>`;
  s += `<path d="M606,1236 l6,-34 h28 l6,34 z" fill="${C.orangeD}"/><path d="M626,1202 q-34,-30 -30,-70 q26,22 30,70 z M626,1202 q34,-30 30,-76 q-26,26 -30,76 z M626,1202 q-4,-52 4,-92 q14,44 -4,92 z" fill="${C.green}"/>`;
  // the wall, seen from outside
  s += `<rect x="-20" y="${CE}" width="${DX0 + 20}" height="${FL - CE}" fill="${C.wall}"/><rect x="${DX1}" y="${CE}" width="${1100 - DX1}" height="${FL - CE}" fill="${C.wall}"/>`;
  for (let k = 1; k < 4; k++) { const y = CE + k * (FL - CE) / 4; s += `<line x1="-20" y1="${y}" x2="${DX0 - 8}" y2="${y}" stroke="${C.wallD}" stroke-width="4"/><line x1="${DX1 + 8}" y1="${y}" x2="1100" y2="${y}" stroke="${C.wallD}" stroke-width="4"/>`; }
  s += `<rect x="${DX0 - 8}" y="${CE}" width="8" height="${FL - CE}" fill="${C.wallS}"/><rect x="${DX1}" y="${CE}" width="8" height="${FL - CE}" fill="${C.wallS}"/>`;
  // a planter by the door
  s += `<path d="M96,${FL} l-10,-92 h112 l-10,92 z" fill="${C.slateL}" stroke="${C.slate}" stroke-width="4" stroke-linejoin="round"/><path d="M142,${FL - 92} q-64,-50 -50,-140 q52,40 50,140 z M142,${FL - 92} q64,-50 54,-132 q-54,36 -54,132 z M142,${FL - 92} q-8,-96 6,-176 q22,84 -6,176 z" fill="${C.green}" stroke="#1E8E57" stroke-width="3" stroke-linejoin="round"/>`;
  return s;
})();

/* a point on the door. d: along the door from the pivot axis (the long part is positive); y: height on screen when shut;
   th: how far the door has turned (radians; the long part swings away from us); off: depth into the door from its face */
function Pt(d, y, th, off = 0) {
  const cx = Math.cos(th), sn = Math.sin(th);
  const x = XA + d * cx - off * sn, z = d * sn + off * cx;
  const s = DEPTH / (DEPTH + z);
  return [540 + (x - 540) * s, EYE + (y - EYE) * s];
}
const fq = (d0, y0, d1, y1, th, attr) => `<polygon points="${pts([Pt(d0, y0, th), Pt(d1, y0, th), Pt(d1, y1, th), Pt(d0, y1, th)])}" ${attr}/>`;
const fl = (d0, y0, d1, y1, th, attr) => { const a = Pt(d0, y0, th), b = Pt(d1, y1, th); return `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" ${attr}/>`; };
function hatch(d0, y0, d1, y1, th) {
  let s = ''; const H = y1 - y0;
  for (let c = d0 - H; c < d1; c += 26) { const a = Math.max(c, d0), b = Math.min(c + H, d1); if (b > a) s += fl(a, y1 - (a - c), b, y1 - (b - c), th, `stroke="${C.coreD}" stroke-width="3"`); }
  return s;
}
/* the plates that are fixed to the building: one in the floor, one in the ceiling. a: alpha; glowF: the floor plate glows */
function plates(a, glowF) {
  if (a <= 0.01) return '';
  let s = '';
  if (glowF > 0.01) s += `<rect x="${XA - 66}" y="${FL - 20}" width="132" height="42" rx="14" fill="${C.orange}" opacity="${(glowF * 0.75).toFixed(2)}"/>`;
  s += `<line x1="${XA - 34}" y1="${FL + 6}" x2="${XA - 34}" y2="${FL + 46}" stroke="${C.slate}" stroke-width="7" stroke-linecap="round"/><line x1="${XA + 34}" y1="${FL + 6}" x2="${XA + 34}" y2="${FL + 46}" stroke="${C.slate}" stroke-width="7" stroke-linecap="round"/>`;
  s += `<rect x="${XA - 52}" y="${FL - 7}" width="104" height="16" rx="5" fill="${C.slateL}" stroke="${C.navy}" stroke-width="3.5"/>`;
  s += `<line x1="${XA - 26}" y1="${CE - 40}" x2="${XA - 26}" y2="${CE - 6}" stroke="${C.slate}" stroke-width="7" stroke-linecap="round"/><line x1="${XA + 26}" y1="${CE - 40}" x2="${XA + 26}" y2="${CE - 6}" stroke="${C.slate}" stroke-width="7" stroke-linecap="round"/>`;
  s += `<rect x="${XA - 44}" y="${CE - 10}" width="88" height="14" rx="5" fill="${C.slateL}" stroke="${C.navy}" stroke-width="3.5"/>`;
  return `<g opacity="${a.toFixed(2)}">${s}</g>`;
}
/* the door. th: how far it has turned; o: {cutB, cutT: the bottom and the top of the door cut open; glowB, glowT; piv: the pivots are there} */
function door(th, o) {
  let s = '';
  // the end of the tail, seen once the door has turned
  if (th > 0.005) s += `<polygon points="${pts([Pt(-TAIL, DTOP, th, TH), Pt(-TAIL, DTOP, th, 0), Pt(-TAIL, DBOT, th, 0), Pt(-TAIL, DBOT, th, TH)])}" fill="${C.doorD}" stroke="${C.doorDD}" stroke-width="3" stroke-linejoin="round"/>`;
  // the face
  s += fq(-TAIL, DTOP, LEAD, DBOT, th, `fill="${C.door}" stroke="${C.doorDD}" stroke-width="4" stroke-linejoin="round"`);
  for (let k = 1; k < 7; k++) { const d = -TAIL + k * (TAIL + LEAD) / 7; s += fl(d, DTOP + 3, d, DBOT - 3, th, `stroke="${C.doorD}" stroke-width="3.5"`); }
  s += fl(-TAIL + 8, DTOP + 10, -TAIL + 8, DBOT - 10, th, `stroke="${C.doorL}" stroke-width="5" stroke-linecap="round" opacity=".85"`);
  // the pull handle
  const hd = LEAD - 44;
  s += fl(hd - 9, 1010, hd - 9, 1262, th, `stroke="${C.doorDD}" stroke-width="12" stroke-linecap="round" opacity=".35"`);
  s += fl(hd, 1000, hd, 1256, th, `stroke="${C.navy}" stroke-width="13" stroke-linecap="round"`) + fl(hd + 2, 1010, hd + 2, 1100, th, `stroke="${C.slateL}" stroke-width="4" stroke-linecap="round"`);
  // the bottom of the door cut open: the pivot hinge inside it
  if (o.cutB > 0.01) {
    const d0 = -TAIL + 8, d1 = 204, y0 = 1296, y1 = DBOT - 3;
    let w = fq(d0, y0, d1, y1, th, `fill="${C.core}"`) + hatch(d0, y0, d1, y1, th);
    if (o.glowB > 0.01) w += fq(-54, 1336, 188, 1424, th, `fill="${C.orange}" opacity="${(o.glowB * 0.8).toFixed(2)}"`);
    w += fq(-44, 1346, 178, 1416, th, `fill="${C.metal}" stroke="${C.slate}" stroke-width="4" stroke-linejoin="round"`);
    w += fq(36, 1360, 164, 1402, th, `fill="${C.metalD}"`) + fl(50, 1381, 150, 1381, th, `stroke="#fff" stroke-width="4" stroke-dasharray="9 8" opacity=".85"`);
    w += fq(d0, y0, d1, y1, th, `fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"`);
    w += `<rect x="${XA - 12}" y="1372" width="24" height="${FL - 1372}" rx="5" fill="${C.slate}" stroke="${C.navy}" stroke-width="3"/><circle cx="${XA}" cy="1380" r="17" fill="${C.slateL}" stroke="${C.navy}" stroke-width="3.5"/><circle cx="${XA}" cy="1380" r="6" fill="#fff"/>`;
    s += `<g opacity="${o.cutB.toFixed(2)}">${w}</g>`;
  }
  // the top of the door cut open: the top pivot
  if (o.cutT > 0.01) {
    const d0 = -TAIL + 8, d1 = 150, y0 = DTOP + 3, y1 = 842;
    let w = fq(d0, y0, d1, y1, th, `fill="${C.core}"`) + hatch(d0, y0, d1, y1, th);
    if (o.glowT > 0.01) w += fq(-46, DTOP + 6, 104, 806, th, `fill="${C.orange}" opacity="${(o.glowT * 0.8).toFixed(2)}"`);
    w += fq(-36, DTOP + 14, 94, 796, th, `fill="${C.metal}" stroke="${C.slate}" stroke-width="4" stroke-linejoin="round"`);
    w += fq(30, DTOP + 28, 82, 782, th, `fill="${C.metalD}"`);
    w += fq(d0, y0, d1, y1, th, `fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"`);
    w += `<rect x="${XA - 9}" y="${CE - 2}" width="18" height="66" rx="5" fill="${C.slate}" stroke="${C.navy}" stroke-width="3"/><circle cx="${XA}" cy="770" r="14" fill="${C.slateL}" stroke="${C.navy}" stroke-width="3.5"/><circle cx="${XA}" cy="770" r="5" fill="#fff"/>`;
    s += `<g opacity="${o.cutT.toFixed(2)}">${w}</g>`;
  }
  return s;
}
/* three side hinges, for the regular door. sag: how far the door has dropped (degrees). The leaf on the frame stays; the
   leaf on the door goes with the door, so a gap opens at the top hinge */
const HINGE_Y = [806, 1078, 1350];
function hingesFrame(a, sag) {
  if (a <= 0.01) return '';
  let s = '';
  for (const y of HINGE_Y) s += `<rect x="${DX0 - 15}" y="${y - 30}" width="17" height="60" rx="4" fill="${C.metal}" stroke="${C.slate}" stroke-width="3.5"/><circle cx="${DX0 - 7}" cy="${y - 16}" r="3.5" fill="${C.slate}"/><circle cx="${DX0 - 7}" cy="${y + 16}" r="3.5" fill="${C.slate}"/>`;
  // the frame gives way at the top hinge
  const k = clamp(sag / 2.2);
  if (k > 0.02) s += `<g opacity="${k.toFixed(2)}"><circle cx="${DX0 - 6}" cy="${HINGE_Y[0]}" r="${f1(40 + 8 * k)}" fill="${C.hot}" opacity=".28"/><path d="M${DX0 - 16},${HINGE_Y[0] - 22} l-22,-16 l-8,-26 M${DX0 - 16},${HINGE_Y[0] + 4} l-30,6 l-18,-12 M${DX0 - 16},${HINGE_Y[0] + 26} l-20,22 l-26,4" fill="none" stroke="${C.hot}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  return `<g opacity="${a.toFixed(2)}">${s}</g>`;
}
function hingesDoor(a) {
  if (a <= 0.01) return '';
  let s = '';
  for (const y of HINGE_Y) s += `<rect x="${DX0 + 4}" y="${y - 30}" width="17" height="60" rx="4" fill="${C.metal}" stroke="${C.slate}" stroke-width="3.5"/><circle cx="${DX0 + 12}" cy="${y - 16}" r="3.5" fill="${C.slate}"/><circle cx="${DX0 + 12}" cy="${y + 16}" r="3.5" fill="${C.slate}"/><rect x="${DX0 - 3}" y="${y - 34}" width="9" height="68" rx="4.5" fill="${C.slateL}" stroke="${C.navy}" stroke-width="3"/>`;
  return `<g opacity="${a.toFixed(2)}">${s}</g>`;
}
/* someone standing outside, to the right of the door. push: 0 the arm hangs down, 1 one finger is on the door */
function person(push) {
  const sx = 868, sy = 1246;
  const hx = lerp(866, 772, push), hy = lerp(1346, 1228, push), ex = lerp(876, 824, push), ey = lerp(1298, 1268, push);
  let s = '';
  s += `<ellipse cx="884" cy="${FL + 2}" rx="64" ry="9" fill="#0B1026" opacity=".16"/>`;
  s += `<rect x="884" y="1326" width="26" height="108" rx="11" fill="${C.navy}"/><path d="M878,${FL} q0,-17 16,-17 h18 v17 z" fill="${C.navy}"/>`;
  s += `<rect x="862" y="1326" width="26" height="108" rx="11" fill="${C.pants}"/><path d="M850,${FL} q0,-17 18,-17 h22 v17 z" fill="${C.pants}"/>`;
  s += `<rect x="856" y="1216" width="60" height="128" rx="26" fill="${C.shirt}"/>`;
  s += `<rect x="874" y="1196" width="20" height="30" rx="8" fill="${C.skinD}"/><circle cx="884" cy="1180" r="31" fill="${C.skin}"/><path d="M857,1168 A31,31 0 0 1 915,1176 L915,1196 Q906,1164 878,1162 Q864,1162 857,1168 Z" fill="${C.hair}"/><circle cx="866" cy="1182" r="3.5" fill="${C.navy}"/>`;
  s += `<line x1="${sx}" y1="${sy}" x2="${f1(ex)}" y2="${f1(ey)}" stroke="${C.shirtD}" stroke-width="24" stroke-linecap="round"/><line x1="${f1(ex)}" y1="${f1(ey)}" x2="${f1(hx)}" y2="${f1(hy)}" stroke="${C.skin}" stroke-width="17" stroke-linecap="round"/>`;
  const fk = seg(push, 0.3, 0.8);
  if (fk > 0.01) s += `<line x1="${f1(hx)}" y1="${f1(hy - 1)}" x2="${f1(hx - 26 * fk)}" y2="${f1(hy - 3)}" stroke="${C.skin}" stroke-width="9" stroke-linecap="round"/>`;
  return s;
}
/* o: {th, cutB, cutT, glowB, glowT, glowF, piv, hin, sag, push, glowSlab} */
function front(id, t, o) {
  let s = FRONT_BG;
  if (o.glowSlab > 0.01) s += `<ellipse cx="${XA}" cy="${FL + 58}" rx="290" ry="48" fill="${C.orange}" opacity="${(o.glowSlab * 0.55).toFixed(2)}"/>`;
  s += plates(o.piv, o.glowF) + hingesFrame(o.hin, o.sag);
  const d = door(o.th, o) + hingesDoor(o.hin);
  s += o.sag > 0.01 ? `<g transform="rotate(${o.sag.toFixed(2)} ${DX0} ${HINGE_Y[2]})">${d}</g>` : d;
  s += person(o.push);
  return s;
}

/* ---------- the view from above ---------- */
const PLAN_BG = (() => {
  let s = `<rect x="-20" y="540" width="1120" height="${PY - 540}" fill="${C.floorIn}"/>`;
  for (let x = 42; x < 1100; x += 98) s += `<line x1="${x}" y1="540" x2="${x}" y2="${PY}" stroke="${C.floorInD}" stroke-width="3"/>`;
  for (let k = 0; k < 24; k++) { const x = 42 + (k % 12) * 98, y = 660 + ((k * 137) % 330); s += `<line x1="${x - 98}" y1="${y}" x2="${x}" y2="${y}" stroke="${C.floorInD}" stroke-width="3"/>`; }
  s += `<rect x="-20" y="${PY}" width="1120" height="900" fill="${C.pave}"/>`;
  for (let x = 60; x < 1100; x += 160) s += `<line x1="${x}" y1="${PY}" x2="${x}" y2="1940" stroke="${C.paveD}" stroke-width="3"/>`;
  for (let y = PY + 190; y < 1940; y += 160) s += `<line x1="-20" y1="${y}" x2="1100" y2="${y}" stroke="${C.paveD}" stroke-width="3"/>`;
  // a rug indoors
  s += `<rect x="470" y="700" width="330" height="200" rx="12" fill="#E7B98A" stroke="${C.orangeD}" stroke-width="4" opacity=".8"/><rect x="490" y="720" width="290" height="160" rx="6" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="14 10" opacity=".8"/>`;
  // a doormat and a planter outdoors
  s += `<rect x="440" y="1104" width="190" height="104" rx="8" fill="${C.slateL}" stroke="${C.slate}" stroke-width="4"/>`;
  for (let k = 0; k < 4; k++) s += `<line x1="458" y1="${1126 + k * 20}" x2="612" y2="${1126 + k * 20}" stroke="${C.metalD}" stroke-width="5" stroke-linecap="round"/>`;
  s += `<circle cx="132" cy="1400" r="56" fill="${C.slateL}" stroke="${C.slate}" stroke-width="4"/><circle cx="132" cy="1400" r="42" fill="${C.soilD}"/>`;
  for (let k = 0; k < 6; k++) s += `<ellipse cx="132" cy="1352" rx="17" ry="50" transform="rotate(${k * 60 + 15} 132 1400)" fill="${C.green}" stroke="#1E8E57" stroke-width="3"/>`;
  // the wall, cut through
  const r = rng(77);
  for (const [x0, x1] of [[-20, DX0], [DX1, 1100]]) s += `<rect x="${x0}" y="${PY - 34}" width="${x1 - x0}" height="68" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>` + speckle(r, x0 + 8, PY - 28, x1 - x0 - 16, 56, 44);
  return s;
})();
/* deg: how far the door has turned; o: {glowP: the pivot glows; tailHi: the tail is coloured; push} */
function plan(id, t, deg, o) {
  const a = deg * Math.PI / 180, HT = 17;
  let s = PLAN_BG;
  if (deg > 0.5) {
    const lx = XA + LEAD * Math.cos(a), ly = PY - LEAD * Math.sin(a), tx = XA - TAIL * Math.cos(a), ty = PY + TAIL * Math.sin(a);
    s += `<path d="M${XA},${PY} L${XA + LEAD},${PY} A${LEAD},${LEAD} 0 0 0 ${f1(lx)},${f1(ly)} Z" fill="#fff" opacity=".45"/><path d="M${XA + LEAD},${PY} A${LEAD},${LEAD} 0 0 0 ${f1(lx)},${f1(ly)}" fill="none" stroke="${C.navy}" stroke-width="5" stroke-dasharray="14 12" stroke-linecap="round"/>`;
    s += `<path d="M${XA},${PY} L${XA - TAIL},${PY} A${TAIL},${TAIL} 0 0 0 ${f1(tx)},${f1(ty)} Z" fill="${C.orange}" opacity=".4"/><path d="M${XA - TAIL},${PY} A${TAIL},${TAIL} 0 0 0 ${f1(tx)},${f1(ty)}" fill="none" stroke="${C.orangeD}" stroke-width="5" stroke-dasharray="10 9" stroke-linecap="round"/>`;
  }
  // the door
  let d = `<rect x="${XA - TAIL}" y="${PY - HT}" width="${TAIL + LEAD}" height="${2 * HT}" rx="3" fill="${C.door}" stroke="${C.doorDD}" stroke-width="4"/>`;
  if (o.tailHi > 0.01) d += `<rect x="${XA - TAIL}" y="${PY - HT}" width="${TAIL}" height="${2 * HT}" rx="3" fill="${C.orange}" stroke="${C.doorDD}" stroke-width="4" opacity="${o.tailHi.toFixed(2)}"/>`;
  d += `<rect x="${XA + LEAD - 64}" y="${PY + HT}" width="34" height="10" rx="4" fill="${C.navy}"/><rect x="${XA + LEAD - 64}" y="${PY - HT - 10}" width="34" height="10" rx="4" fill="${C.navy}"/>`;
  s += `<g transform="rotate(${(-deg).toFixed(2)} ${XA} ${PY})">${d}</g>`;
  // the pivot
  if (o.glowP > 0.01) s += `<circle cx="${XA}" cy="${PY}" r="30" fill="${C.orange}" opacity="${(o.glowP * 0.75).toFixed(2)}"/>`;
  s += `<circle cx="${XA}" cy="${PY}" r="13" fill="${C.navy}" stroke="#fff" stroke-width="4"/><circle cx="${XA}" cy="${PY}" r="4" fill="#fff"/>`;
  // someone outside, seen from above
  const hx = lerp(742, 716, o.push), hy = lerp(1150, 1082, o.push);
  s += `<ellipse cx="704" cy="1196" rx="62" ry="30" fill="${C.shirt}" stroke="${C.shirtD}" stroke-width="4"/><line x1="748" y1="1186" x2="${f1(hx)}" y2="${f1(hy)}" stroke="${C.skin}" stroke-width="17" stroke-linecap="round"/>`;
  if (o.push > 0.5) s += `<line x1="${f1(hx)}" y1="${f1(hy)}" x2="${f1(hx - 2)}" y2="${f1(hy - 22)}" stroke="${C.skin}" stroke-width="9" stroke-linecap="round"/>`;
  s += `<circle cx="704" cy="1188" r="30" fill="${C.hair}"/><path d="M690,1162 q14,-14 28,0 z" fill="${C.skin}"/>`;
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
  { n: '1', title: 'A regular door', reel: ['A regular door hangs on side hinges.', 'Its weight pulls on the frame.'] },
  { n: '2', title: 'The bottom pivot', reel: ['A pivot door stands on a pivot in the', 'floor. The floor carries the weight.'] },
  { n: '3', title: 'The top pivot', reel: ['A top pivot keeps it in place.', 'The door turns between the two.'] },
  { n: '4', title: 'The tail', reel: ['Set the pivots in from the edge, and', 'a short tail swings the other way.'] }
];
const HOOK = [{ t: 'How does a giant door', size: 60 }, { t: 'swing with one finger?', size: 66, gap: 8 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> look down.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
// The three pages the owner posts on, all under one handle. Every video names them twice:
// on this pill (bottom left, on every frame before the closing card) and on the closing card.
const HANDLE = '@the_section_cut', PAGES = 'Instagram \u00b7 TikTok \u00b7 YouTube';
function pagesPill(a = 0.9) {
  const logo = window.LOGO ? `<clipPath id="pgc"><rect x="62" y="1392" width="64" height="64" rx="14"/></clipPath><image href="${window.LOGO}" x="62" y="1392" width="64" height="64" clip-path="url(#pgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
  return `<g opacity="${a}"><rect x="48" y="1378" width="484" height="92" rx="32" fill="${C.navy}" opacity="0.82"/>${logo}
    <text x="142" y="1419" font-family="${FONT}" font-weight="500" font-size="30" fill="#fff">${HANDLE}</text>
    <text x="142" y="1453" font-family="${FONT}" font-weight="500" font-size="25" fill="${C.hint}">${PAGES}</text></g>`;
}

window.REEL_LEN = 29.22;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.927, s1: 4.227, s2: 8.614, s3: 13.007, s4: 16.881, fin: 20.957, cta: 26.012, len: 29.22 };
  const pre_ = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  const pulse = 0.75 + 0.25 * Math.sin(t * 9);
  let a, sc, p;

  /* ----- the state of the picture ----- */
  const o = { th: 0, cutB: 0, cutT: 0, glowB: 0, glowT: 0, glowF: 0, glowSlab: 0, piv: 1, hin: 0, sag: 0, push: 0 };
  let planA = 0, deg = 0; const po = { glowP: 0, tailHi: 0, push: 1 };
  if (pre_) {
    // the hook: one finger, and the giant door swings open and shut again
    o.th = 1.05 * easeInOut(seg(t, -0.35, 1.3)) * (1 - easeInOut(seg(t, 2.5, 3.7)));
    o.push = lerp(1, 0.45, easeInOut(seg(t, 0.45, 1.2)));
    o.glowF = seg(t, 0.2, 0.5) * pulse;
  } else if (t < T.s2) {
    // step 1: the same door on side hinges. Its weight pulls on the frame and the door drops
    o.push = 0.45 * (1 - easeInOut(seg(d1, 0, 0.4)));
    o.piv = 1 - seg(d1, 0, 0.3); o.hin = seg(d1, 0.1, 0.4);
    o.sag = 2.2 * easeInOut(seg(d1, 2.3, 3.1));
  } else if (t < T.s3) {
    // step 2: the hinges go, the door stands on a pivot in the floor
    o.hin = 1 - seg(d2, 0, 0.3); o.sag = 2.2 * (1 - easeInOut(seg(d2, 0, 0.5)));
    o.piv = seg(d2, 0.2, 0.5); o.cutB = seg(d2, 0.3, 0.7);
    o.glowB = seg(d2, 0.7, 0.9) * (1 - seg(d2, 1.9, 2.2)) * pulse;
    o.glowF = seg(d2, 2.3, 2.6) * pulse; o.glowSlab = seg(d2, 2.5, 2.9) * (0.7 + 0.3 * Math.sin(t * 6));
  } else if (t < T.s4) {
    // step 3: the top pivot, and the door turns between the two
    o.cutB = 1; o.cutT = seg(d3, 0.1, 0.5);
    o.glowT = seg(d3, 0.5, 0.7) * (1 - seg(d3, 1.5, 1.8)) * pulse;
    o.th = 0.95 * Math.sin(Math.PI * easeInOut(seg(d3, 1.9, 3.95)));
    planA = seg(t, T.s4 - 0.01, T.s4);
  } else if (!post) {
    // step 4: seen from above. The pivot sits in from the edge, and the tail swings the other way
    planA = 1; o.cutB = 1; o.cutT = 1;
    po.glowP = seg(d4, 0.4, 0.6) * (1 - seg(d4, 1.7, 2.0)) * pulse;
    deg = 82 * easeInOut(seg(d4, 2.0, 3.5));
    po.tailHi = seg(d4, 1.9, 2.2); po.push = 1 - easeInOut(seg(d4, 2.3, 3.0)) * 0.6;
  } else {
    // the payoff: back to the front, one finger again
    o.cutB = 1; o.cutT = 1;
    const u = (df - 0.6) % 5.2;
    o.th = df < 0.6 ? 0 : 1.05 * easeInOut(seg(u, 0, 1.5)) * (1 - easeInOut(seg(u, 2.9, 4.6)));
    o.push = df < 0.6 ? seg(df, 0.2, 0.6) : lerp(1, 0.45, easeInOut(seg(u, 0.5, 1.2))) + 0.55 * seg(u, 4.6, 5.2);
    o.glowSlab = 0.5 * seg(df, 1.6, 2.0) * (0.7 + 0.3 * Math.sin(t * 6));
    deg = 82; po.tailHi = 1; po.push = 0.4;
    planA = 1 - seg(df, 0, 0.35);
  }
  if (!pre_ && !post && t >= T.s4) planA = seg(d4, 0, 0.35);
  let pic = '';
  if (planA < 0.99) pic += front(id, t, o);
  if (planA > 0.01) pic += `<g opacity="${planA.toFixed(2)}">${plan(id, t, deg, po)}</g>`;
  pic = `<g mask="url(#topMask${id})">${pic}</g>`;

  /* ----- marks on the picture ----- */
  const LX = 162, RX = 918;   // the middle of the wall on the left and on the right
  let ov = '';
  if (pre_) {
    const out = 1 - seg(t, T.tear0, T.s1);
    { const q = easeBack(seg(t, 0.15, 0.5)); ov += badge(XA + 118, FL + 56, '?', 36, clamp(q * 2) * out, Math.max(0.001, q) * (1 + 0.06 * Math.sin(t * 6))); }
    [a, sc] = pop(0.7); ov += leader(RX - 60, 1058, lerp(772, 866, 1 - o.push) - 30, lerp(1228, 1346, 1 - o.push) - 22, a * out) + label(id, RX, 1030, 'one finger', a * out, sc, { size: 32, w: 230, fill: C.orangeD, c: '#fff' });
    [a, sc] = pop(1.5); ov += leader(LX + 60, 930, DX0 + 6, 930, a * out) + label(id, LX, 902, 'no side hinges', a * out, sc, { size: 30, w: 276 });
    [a, sc] = pop(2.1); ov += label(id, 574, 1120, 'a giant door', a * out, sc, { size: 30, w: 240, fill: C.navy, c: '#fff' });
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.2, T.s2), o2 = 1 - seg(t, T.s3 - 0.2, T.s3), o3 = 1 - seg(t, T.s4 - 0.2, T.s4), o4 = 1 - seg(t, T.fin - 0.2, T.fin);
    if (t < T.s2) {
      // step 1
      [a, sc, p] = pop(T.s1 + 0.4); if (p > 0) ov += badge(LX - 96, 1078, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 0.4); ov += leader(LX + 60, 1078, DX0 - 10, 1078, a * o1) + label(id, LX + 26, 1078, 'side hinges', a * o1, sc, { size: 30, w: 216 });
      [a, sc] = pop(T.s1 + 2.0); ov += arrow(560, 900, 560, 1110, a * o1) + label(id, 560, 866, 'weight', a * o1, sc, { size: 32, w: 170, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s1 + 2.8); ov += arrow(DX0 + 40, 760, DX0 + 170, 760, a * o1, C.hot);
      [a, sc] = pop(T.s1 + 3.1); ov += cross(DX0 + 226, 760, a * o1, sc) + label(id, LX, 912, 'pulls on the frame', a * o1, sc, { size: 27, w: 300, fill: C.hot, c: '#fff' });
    } else if (t < T.s3) {
      // step 2
      [a, sc, p] = pop(T.s2 + 0.7); if (p > 0) ov += badge(LX - 110, 1270, '2', 30, a * o2, sc);
      [a, sc] = pop(T.s2 + 0.7); ov += leader(LX + 70, 1298, XA - 30, 1372, a * o2) + label(id, LX + 22, 1270, 'bottom pivot', a * o2, sc, { size: 30, w: 232, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s2 + 2.0); ov += arrow(XA + 70, 1010, XA + 70, 1270, a * o2) + label(id, XA + 70, 976, 'weight', a * o2, sc, { size: 32, w: 170, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s2 + 2.5);
      if (a > 0.01) for (const dx of [-70, 0, 70]) ov += `<g opacity="${(a * o2).toFixed(2)}"><line x1="${XA + dx * 0.5}" y1="${FL + 30}" x2="${XA + dx}" y2="${FL + 72}" stroke="#fff" stroke-width="14" stroke-linecap="round"/><line x1="${XA + dx * 0.5}" y1="${FL + 30}" x2="${XA + dx}" y2="${FL + 72}" stroke="${C.orangeD}" stroke-width="7" stroke-linecap="round"/></g>` + head(XA + dx * 1.1, FL + 82, Math.atan2(42, dx * 0.5), C.orangeD, a * o2);
      [a, sc] = pop(T.s2 + 2.9); ov += check(574, FL + 56, a * o2, sc) + label(id, 770, FL + 56, 'the floor carries it', a * o2, sc, { size: 30, w: 330, fill: C.green, c: '#fff' });
    } else if (t < T.s4) {
      // step 3
      ov += leader(LX + 70, 1298, XA - 30, 1372, o3) + label(id, LX + 22, 1270, 'bottom pivot', o3, 1, { size: 30, w: 232 });
      [a, sc, p] = pop(T.s3 + 0.5); if (p > 0) ov += badge(LX - 96, 800, '3', 30, a * o3, sc);
      [a, sc] = pop(T.s3 + 0.5); ov += leader(LX + 60, 800, XA - 24, 772, a * o3) + label(id, LX + 26, 800, 'top pivot', a * o3, sc, { size: 30, w: 200, fill: C.orangeD, c: '#fff' });
      const ax = seg(d3, 1.6, 2.0);
      if (ax > 0.01) ov += `<g opacity="${o3.toFixed(2)}"><line x1="${XA}" y1="${CE - 4}" x2="${XA}" y2="${f1(lerp(CE - 4, FL + 4, ax))}" stroke="#fff" stroke-width="12" stroke-linecap="round"/><line x1="${XA}" y1="${CE - 4}" x2="${XA}" y2="${f1(lerp(CE - 4, FL + 4, ax))}" stroke="${C.orange}" stroke-width="6" stroke-dasharray="20 14" stroke-linecap="round"/></g>`;
      [a, sc] = pop(T.s3 + 2.0); ov += leader(LX + 50, 1040, XA - 4, 1040, a * o3) + label(id, LX, 1040, 'it turns here', a * o3, sc, { size: 30, w: 250 });
    } else {
      // step 4
      [a, sc] = pop(T.s4 + 0.3); ov += label(id, 206, 690, 'seen from above', a * o4, sc, { size: 30, w: 310, fill: C.navy, c: '#fff' });
      [a, sc] = pop(T.s4 + 0.4); ov += label(id, 930, 962, 'inside', a * o4, sc, { size: 28, w: 150 });
      [a, sc] = pop(T.s4 + 0.5); ov += label(id, 918, 1330, 'outside', a * o4, sc, { size: 28, w: 168 });
      [a, sc, p] = pop(T.s4 + 0.5); if (p > 0) ov += badge(74, 900, '4', 30, a * o4, sc);
      [a, sc] = pop(T.s4 + 0.5); ov += leader(214, 926, XA - 8, PY - 10, a * o4) + label(id, 196, 900, 'pivot', a * o4, sc, { size: 32, w: 150, fill: C.orangeD, c: '#fff' });
      // how far the pivot sits in from the edge
      const dm = seg(d4, 0.9, 1.2) * (1 - seg(d4, 1.9, 2.1)) * o4;
      if (dm > 0.01) {
        const y = PY + 62, x0 = XA - TAIL, x1 = XA;
        ov += `<g opacity="${dm.toFixed(2)}"><path d="M${x0},${y} L${x1},${y} M${x0},${y - 16} L${x0},${y + 16} M${x1},${y - 16} L${x1},${y + 16}" stroke="#fff" stroke-width="12" stroke-linecap="round" fill="none"/><path d="M${x0},${y} L${x1},${y} M${x0},${y - 16} L${x0},${y + 16} M${x1},${y - 16} L${x1},${y + 16}" stroke="${C.navy}" stroke-width="5" stroke-linecap="round" fill="none"/></g>`;
        ov += leader(250, 1170, (x0 + x1) / 2, y + 8, dm) + label(id, 232, 1196, 'in from the edge', dm, 1, { size: 30, w: 310 });
      }
      // the two arcs, and the tail
      const ar = deg * Math.PI / 180;
      if (deg > 8) {
        const q = clamp((deg - 8) / 10) * o4, am = ar * 0.55;
        ov += head(XA + (LEAD + 0) * Math.cos(am), PY - LEAD * Math.sin(am), Math.atan2(-Math.cos(am), -Math.sin(am)), C.navy, q);
        ov += head(XA - TAIL * Math.cos(ar * 0.9) - 14 * Math.cos(ar * 0.9), PY + (TAIL + 14) * Math.sin(ar * 0.9), Math.atan2(Math.cos(ar * 0.9), Math.sin(ar * 0.9)), C.orangeD, q);
      }
      [a, sc] = pop(T.s4 + 2.4); ov += leader(240, 1172, XA - TAIL * Math.cos(ar) * 0.6, PY + TAIL * Math.sin(ar) * 0.6, a * o4) + label(id, 220, 1196, 'the tail', a * o4, sc, { size: 32, w: 190, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s4 + 3.0); ov += label(id, 660, 790, 'the door swings in', a * o4, sc, { size: 28, w: 316 });
    }
  } else {
    [a, sc] = pop(T.fin + 1.5); ov += leader(LX + 70, 1298, XA - 30, 1372, a) + label(id, LX + 22, 1270, 'bottom pivot', a, sc, { size: 30, w: 232 });
    { const q = 1 - seg(t, T.cta - 0.3, T.cta); [a, sc] = pop(T.fin + 1.8); ov += check(574, FL + 56, a * q, sc) + label(id, 770, FL + 56, 'over 1,000 lb', a * q, sc, { size: 32, w: 290, fill: C.green, c: '#fff' }); }
    [a, sc] = pop(T.fin + 0.9); ov += label(id, RX, 1030, 'one finger', a, sc, { size: 32, w: 230, fill: C.orangeD, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 21 ? 58 : s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: Math.max(...s.reel.map(x => x.length)) > 37 ? 42 : 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `That's why pivot doors can be huge.`, size: 46 }, { raw: `<tspan fill="${C.hint}">Some pivots carry</tspan>`, size: 56, gap: 18 }, { raw: `<tspan fill="${C.hint}">over 1,000 pounds.</tspan>`, size: 56, gap: 8 }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const s2 = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-75" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-75" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${s2})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-120" width="820" height="200" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-52" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a designer</text>
      <text x="-244" y="0" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow ${HANDLE}</text>
      <text x="-244" y="46" font-family="${FONT}" font-weight="500" font-size="32" fill="${C.hint}">on ${PAGES}</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pic + ov + cards + (t < T.cta ? pagesPill() : '') + cta;
  stage(W, H, inner, id);
};
