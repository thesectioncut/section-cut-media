/* The Section Cut — Day 23 AM scene: How a bookcase hides a secret door. Full of books, it is heavy, and regular side
   hinges would sag; so many turn on a pivot in the floor, and the floor carries the weight; a deep bookcase swings wide,
   so it needs a gap, and the trim hides it; a hidden catch holds it shut, and on some you pull a book to open it; but it
   needs a gap at the floor to swing, and that is where to look (runs in the browser page, reel only).
   UI pieces (card, badge, stage, pill, CTA) are the same as scene-day22am.js; the illustration is new.
   Drawn in screen coordinates, 1080x1920. Two pictures. The front view: a wall seen from a room, with a bookcase set in
   an opening and trim around it; the bookcase swings in, away from the viewer, about a pivot near its back corner, and is
   drawn with a simple perspective (every point of it goes through Pt). The view from above (step 3): the wall cut
   through, the bookcase turning about its pivot, the gap beside it and the trim that covers the gap.
   Not to scale; the gaps are drawn several times wider than they are. Everything that matters stays above y = 1620, and
   nothing that moves or is labelled sits under the pill (x 48 to 532, y 1378 to 1470): the floor is at 1366. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA',
  slate: '#3A4462', slateL: '#5B6688', metal: '#C9CFDA', metalD: '#8792A8', metalL: '#E3E7EE',
  hot: '#FF4B2B', green: '#2FB673', cold: '#2E7FD9',
  wall: '#FBF3E2', wallD: '#EADDC2', wallS: '#D6C6A4',
  stud: '#E6BE85', studD: '#B88848',
  caseW: '#C98F53', caseD: '#8A5A2B', caseIn: '#6A4323', caseSide: '#B37C42', caseL: '#E3B682',
  room: '#2E3657', roomD: '#232A47', roomFl: '#5A668F', roomC: '#3D4770', glowY: '#FFE08A',
  floorIn: '#F3E3C6', floorInD: '#E0CAA2', dry: '#F8F3E9', dryD: '#B5AC9B', hollow: '#2B3558',
  secFl: '#4A557C', secFlD: '#3B4569'
};
const BOOKC = ['#C8553D', '#2E6F95', '#E9C46A', '#3D8B6E', '#7B4B94', '#D98C3F', '#4A6FA5', '#B23A48', '#5FA8A0', '#E7E0D0', '#1F4E5F'];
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
const RAD = Math.PI / 180;

/* ---------- geometry (screen coordinates) ---------- */
// the front view
const FL = 1366;                    // the floor
const X0 = 300, X1 = 660;           // the opening in the wall
const HEAD = 724;                   // the head of the opening
const CT = HEAD + 4, CB = FL - 14;  // the top and the bottom of the bookcase: it stops 14 px short of the floor
const GH = 4.5, GS = 13.5;          // the gap beside it: on the pivot side, and on the other side
const AF = 12, PF = 77, DF = 100;   // the pivot: in from the side of the case; behind its face; and the depth of the case
const XA = X0 + GH + AF;            // the pivot axis
const DL = -AF, DR = X1 - GS - XA;  // the face of the case, measured from the axis
const EYE = 1060, DEPTH = 1400, VX = 480;   // the perspective of the front view
// the view from above (the same bookcase, drawn one third larger)
const PY = 1010, WT = 32;           // the middle of the wall, and half its thickness
const PL = 300, PR = 780;           // the opening
const PGH = 6, PGS = 18;            // the gaps
const PA = 16, PB = 30, PD = 133;   // the pivot: in from the side, in from the back; and the depth of the case
const PPX = PL + PGH + PA, PPY = PY + WT - 2 - (PD - PB);   // the pivot
const PW = PR - PGS - PL - PGH;     // the width of the case
const PRAD = Math.hypot(PW - PA, PD - PB), PANG0 = Math.atan2(PD - PB, PW - PA);   // the front corner on the far side: how far from the pivot, and where it starts

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="700" fill="#000"/><rect x="-100" y="600" width="1300" height="30" fill="url(#fade${id})"/><rect x="-100" y="630" width="1300" height="1500" fill="#fff"/></mask>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  <filter id="blur${id}" x="-30%" y="-300%" width="160%" height="700%"><feGaussianBlur stdDeviation="9"/></filter>
  <clipPath id="open${id}"><rect x="${X0}" y="${HEAD}" width="${X1 - X0}" height="${FL - HEAD}"/></clipPath>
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
function burst(x, y, a, sc) {
  if (a <= 0.01) return '';
  const p = []; for (let i = 0; i < 16; i++) { const r = i % 2 ? 20 : 44, an = i * Math.PI / 8; p.push([Math.cos(an) * r, Math.sin(an) * r]); }
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><polygon points="${pts(p)}" fill="${C.hot}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></g>`;
}

/* ---------- the front view ---------- */
function speckle(r, x0, y0, w, h, n) {
  let s = '';
  for (let i = 0; i < n; i++) s += `<circle cx="${f1(x0 + r() * w)}" cy="${f1(y0 + r() * h)}" r="${f1(1.5 + r() * 3)}" fill="${r() > 0.5 ? C.concreteD : C.concreteL}"/>`;
  return s;
}
/* a point of the bookcase on the screen. d: along its face from the pivot axis; y: its height; th: how far it has turned;
   off: how far behind the axis (the face is PF in front of it) */
function Pt(d, y, th, off = -PF) {
  const cs = Math.cos(th), sn = Math.sin(th);
  const x = XA + d * cs - off * sn, z = d * sn + off * cs + PF;
  const s = DEPTH / (DEPTH + z);
  return [VX + (x - VX) * s, EYE + (y - EYE) * s];
}
const fq = (d0, y0, d1, y1, th, attr) => `<polygon points="${pts([Pt(d0, y0, th), Pt(d1, y0, th), Pt(d1, y1, th), Pt(d0, y1, th)])}" ${attr}/>`;
const fl = (d0, y0, d1, y1, th, attr) => { const a = Pt(d0, y0, th), b = Pt(d1, y1, th); return `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" ${attr}/>`; };
// the shelves: five spaces, four boards
const SH = (() => { const top = CT + 14, bot = CB - 46, n = 5, bd = 10, h = (bot - top - (n - 1) * bd) / n; return Array.from({ length: n }, (_, k) => [top + k * (h + bd), top + k * (h + bd) + h]); })();
const BOOKS = (() => {
  const r = rng(2311), out = [];
  SH.forEach(([y0, y1], k) => {
    let x = DL + 18;
    while (x < DR - 36) {
      const w = 15 + r() * 15, h = (y1 - y0) * (0.62 + r() * 0.3);
      if (r() < 0.1) { x += 18 + r() * 22; continue; }
      if (x + w > DR - 17) break;
      out.push({ k, d0: x, d1: x + w, y0: y1 - h, y1, c: BOOKC[Math.floor(r() * BOOKC.length)] });
      x += w + 1.5;
    }
  });
  // the book that works the latch: on the middle shelf, with room beside it to lean
  const mid = out.filter(b => b.k === 2);
  const sp = mid.reduce((m, b) => (Math.abs((b.d0 + b.d1) / 2 - 190) < Math.abs((m.d0 + m.d1) / 2 - 190) ? b : m));
  sp.special = true; sp.c = '#E63946'; sp.y0 = sp.y1 - (SH[2][1] - SH[2][0]) * 0.9; sp.d1 = sp.d0 + 24;
  const i = out.indexOf(sp); let gap = 0;
  while (out[i + 1] && out[i + 1].k === 2 && out[i + 1].d0 < sp.d1 + 36) out.splice(i + 1, 1);
  return out;
})();
const SPECIAL = BOOKS.find(b => b.special);
/* the corners of a book, leaning by ph about its bottom corner on the right */
function bookQ(b, ph) {
  const c = Math.cos(ph), n = Math.sin(ph), w = b.d1 - b.d0, h = b.y1 - b.y0;
  const R = (dx, dy) => [b.d1 + dx * c - dy * n, b.y1 + dx * n + dy * c];
  return { q: [R(-w, -h), R(0, -h), R(0, 0), R(-w, 0)], R };
}
/* the bookcase. th: how far it has turned; o: {pull: the latch book leans; glowB: it glows} */
function bookcase(th, o = {}) {
  let s = '';
  // its side, seen once it has turned
  if (th > 0.005) s += `<polygon points="${pts([Pt(DL, CT, th, -PF), Pt(DL, CT, th, DF - PF), Pt(DL, CB, th, DF - PF), Pt(DL, CB, th, -PF)])}" fill="${C.caseSide}" stroke="${C.caseD}" stroke-width="3" stroke-linejoin="round"/>`;
  s += fq(DL, CT, DR, CB, th, `fill="${C.caseW}" stroke="${C.caseD}" stroke-width="4" stroke-linejoin="round"`);
  s += fq(DL + 14, CT + 14, DR - 14, CB - 46, th, `fill="${C.caseIn}"`);
  for (const b of BOOKS) {
    const { q, R } = bookQ(b, b.special ? (o.pull || 0) * 17 * RAD : 0), h = b.y1 - b.y0, w = b.d1 - b.d0;
    const P = q.map(p => Pt(p[0], p[1], th));
    if (b.special && o.glowB > 0.01) s += `<polygon points="${pts(P)}" fill="none" stroke="${C.glowY}" stroke-width="13" stroke-linejoin="round" opacity="${(o.glowB * 0.9).toFixed(2)}"/>`;
    s += `<polygon points="${pts(P)}" fill="${b.c}" stroke="#0B1026" stroke-opacity=".4" stroke-width="2" stroke-linejoin="round"/>`;
    for (const u of [0.16, 0.24]) { const a = Pt(...R(-w + 2.5, -h * (1 - u)), th), c = Pt(...R(-2.5, -h * (1 - u)), th); s += `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(c[0])}" y2="${f1(c[1])}" stroke="${b.special ? '#FFD166' : '#fff'}" stroke-width="${b.special ? 3.5 : 2}" opacity="${b.special ? 1 : 0.55}"/>`; }
  }
  for (let k = 0; k < SH.length - 1; k++) s += fq(DL + 14, SH[k][1], DR - 14, SH[k][1] + 10, th, `fill="${C.caseW}" stroke="${C.caseD}" stroke-width="2" stroke-linejoin="round"`);
  s += fq(DL + 14, CB - 46, DR - 14, CB - 36, th, `fill="${C.caseW}" stroke="${C.caseD}" stroke-width="2" stroke-linejoin="round"`);
  s += fq(DL + 12, CB - 34, DR - 12, CB - 1, th, `fill="${C.caseD}"`);                         // the toe kick
  s += fl(DL + 5, CT + 7, DR - 5, CT + 7, th, `stroke="${C.caseL}" stroke-width="3.5" stroke-linecap="round" opacity=".8"`);
  if (th > 0.005) s += fq(DL, CT, DR, CB, th, `fill="#0B1026" opacity="${(0.32 * Math.sin(th)).toFixed(2)}"`);
  return s;
}
/* the ground and the floor slab, cut through */
const GROUND = (() => {
  const r = rng(2301); let s = '';
  s += `<rect x="-20" y="${FL + 160}" width="1120" height="420" fill="${C.soil}"/>`;
  for (let i = 0; i < 100; i++) s += `<circle cx="${f1(-10 + r() * 1100)}" cy="${f1(FL + 176 + r() * 380)}" r="${f1(2.5 + r() * 6)}" fill="${r() > 0.5 ? C.soilL : C.soilD}" opacity=".75"/>`;
  s += `<rect x="-20" y="${FL + 96}" width="1120" height="64" fill="#B9B2A6"/>`;
  for (let i = 0; i < 150; i++) s += `<ellipse cx="${f1(-10 + r() * 1100)}" cy="${f1(FL + 104 + r() * 48)}" rx="${f1(6 + r() * 7)}" ry="${f1(5 + r() * 5)}" fill="${['#8F8A80', '#A39C90', '#D2CCC1', '#7C776E'][Math.floor(r() * 4)]}"/>`;
  s += `<rect x="-20" y="${FL}" width="1120" height="96" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>` + speckle(r, -10, FL + 8, 1100, 80, 110);
  return s;
})();
/* the secret room, seen through the opening */
const ROOM = (() => {
  let s = `<rect x="${X0}" y="${HEAD}" width="${X1 - X0}" height="${FL - HEAD}" fill="${C.room}"/>`;
  s += `<rect x="${X0 + 56}" y="${HEAD + 50}" width="${X1 - X0 - 112}" height="${FL - 90 - HEAD - 50}" fill="${C.roomD}"/>`;
  s += `<polygon points="${X0},${FL} ${X1},${FL} ${X1 - 56},${FL - 90} ${X0 + 56},${FL - 90}" fill="${C.roomFl}"/>`;
  s += `<polygon points="${X0},${HEAD} ${X1},${HEAD} ${X1 - 56},${HEAD + 50} ${X0 + 56},${HEAD + 50}" fill="${C.roomC}"/>`;
  // a hanging lamp and a safe
  s += `<line x1="566" y1="${HEAD + 44}" x2="566" y2="884" stroke="${C.navy}" stroke-width="4"/><circle cx="566" cy="930" r="96" fill="${C.hint}" opacity=".16"/><circle cx="566" cy="926" r="56" fill="${C.hint}" opacity=".16"/><path d="M534,922 Q566,870 598,922 Z" fill="${C.orange}"/><circle cx="566" cy="925" r="10" fill="#FFF3C4"/>`;
  s += `<rect x="512" y="1150" width="104" height="122" rx="8" fill="${C.slateL}" stroke="${C.navy}" stroke-width="4"/><rect x="524" y="1162" width="80" height="98" rx="5" fill="${C.slate}" stroke="${C.navy}" stroke-width="3"/><circle cx="556" cy="1211" r="17" fill="${C.metalL}" stroke="${C.navy}" stroke-width="3.5"/><line x1="556" y1="1211" x2="556" y2="1199" stroke="${C.navy}" stroke-width="3.5" stroke-linecap="round"/><rect x="584" y="1196" width="8" height="30" rx="4" fill="${C.metalL}" stroke="${C.navy}" stroke-width="2.5"/>`;
  s += `<rect x="520" y="1272" width="12" height="10" fill="${C.navy}"/><rect x="596" y="1272" width="12" height="10" fill="${C.navy}"/>`;
  return s;
})();
/* the wall, with the trim around the opening */
const WALL = (() => {
  let s = `<rect x="-20" y="560" width="${X0 + 20}" height="${FL - 560}" fill="${C.wall}"/><rect x="${X1}" y="560" width="${1100 - X1}" height="${FL - 560}" fill="${C.wall}"/><rect x="${X0 - 2}" y="560" width="${X1 - X0 + 4}" height="${HEAD - 560}" fill="${C.wall}"/>`;
  s += `<rect x="-20" y="${FL - 28}" width="${X0 - 30 + 20}" height="28" fill="#fff" stroke="${C.wallS}" stroke-width="3"/><rect x="${X1 + 30}" y="${FL - 28}" width="${1100 - X1 - 30}" height="28" fill="#fff" stroke="${C.wallS}" stroke-width="3"/>`;
  // a floor lamp
  s += `<rect x="134" y="962" width="8" height="${FL - 28 - 962 - 6}" fill="${C.navy}"/><ellipse cx="138" cy="${FL - 34}" rx="44" ry="9" fill="${C.navy}"/><path d="M92,962 L112,876 H164 L184,962 Z" fill="${C.hint}" stroke="${C.orangeD}" stroke-width="4" stroke-linejoin="round"/>`;
  return s;
})();
/* a picture on the wall */
const PICTURE = `<rect x="764" y="790" width="196" height="226" rx="6" fill="${C.navy}"/><rect x="778" y="804" width="168" height="198" fill="#DDEFFB"/><circle cx="906" cy="856" r="26" fill="${C.orange}"/><path d="M778,1002 V946 q40,-52 84,-10 q38,-40 84,6 V1002 Z" fill="${C.green}"/><path d="M778,1002 V972 q50,-30 96,-4 q36,-16 72,2 V1002 Z" fill="#1E8E57"/>`;
const TRIM = `<path d="M${X0 - 30},${FL} V${HEAD - 30} H${X1 + 30} V${FL} H${X1 - 20} V${HEAD + 8} H${X0 + 10} V${FL} Z" fill="#fff" stroke="${C.wallS}" stroke-width="3" stroke-linejoin="round"/><path d="M${X0 - 14},${FL} V${HEAD - 14} H${X1 + 14} V${FL}" fill="none" stroke="${C.wallD}" stroke-width="3"/>`;
/* three side hinges, for the bookcase hung like a regular door */
function hinges(a) {
  if (a <= 0.01) return '';
  let s = '';
  for (const y of [806, 1040, 1274]) s += `<rect x="${X0 - 5}" y="${y - 26}" width="18" height="52" rx="6" fill="${C.metal}" stroke="${C.navy}" stroke-width="3.5"/><line x1="${X0 - 5}" y1="${y - 9}" x2="${X0 + 13}" y2="${y - 9}" stroke="${C.navy}" stroke-width="2.5"/><line x1="${X0 - 5}" y1="${y + 9}" x2="${X0 + 13}" y2="${y + 9}" stroke="${C.navy}" stroke-width="2.5"/>`;
  return `<g opacity="${a.toFixed(2)}">${s}</g>`;
}
/* o: {th: how far the bookcase has turned; sag: how far it has dropped on side hinges (degrees); hingeA; pull; glowB;
   leak: light shows in the gap at the floor} */
function front(id, t, o) {
  let s = GROUND + ROOM;
  const sagT = o.sag ? ` transform="rotate(${o.sag.toFixed(3)} ${X0 + GH} ${CT})"` : '';
  s += `<g clip-path="url(#open${id})"><g${sagT}>${bookcase(o.th, o)}</g></g>`;
  if (o.leak > 0.01) s += `<rect x="${X0 + 10}" y="${CB - 26}" width="${X1 - X0 - 30}" height="34" fill="${C.glowY}" opacity="${(o.leak * 0.55).toFixed(2)}" filter="url(#blur${id})"/><rect x="${X0 + 10}" y="${CB + 1}" width="${X1 - X0 - 30}" height="${FL - CB - 1}" fill="#FFF1B8" opacity="${o.leak.toFixed(2)}"/>`;
  s += WALL + ((o.picA ?? 1) > 0.01 ? `<g opacity="${(o.picA ?? 1).toFixed(2)}">${PICTURE}</g>` : '') + TRIM + hinges(o.hingeA || 0);
  return s;
}

/* a round window that shows the pivot under the bookcase, drawn larger and cut through */
const IX = 850, IY = 1010, IR = 170;
const INSET = (() => {
  const r = rng(771);
  let g = `<rect x="-180" y="-180" width="360" height="360" fill="${C.room}"/>`;
  g += `<rect x="-180" y="76" width="360" height="110" fill="${C.concrete}"/>` + speckle(r, -170, 84, 340, 90, 46) + `<line x1="-180" y1="76" x2="180" y2="76" stroke="${C.concreteD}" stroke-width="5"/>`;
  // the bottom corner of the bookcase: its side, its lowest shelf, a few books
  g += `<rect x="-112" y="-190" width="310" height="236" fill="${C.caseW}" stroke="${C.caseD}" stroke-width="5"/>`;
  g += `<rect x="-88" y="-190" width="300" height="146" fill="${C.caseIn}"/>`;
  [[-82, 30, 130, 1], [-50, 26, 112, 4], [-22, 34, 136, 0], [14, 24, 104, 2], [40, 30, 124, 7], [72, 28, 138, 3], [102, 34, 116, 5], [138, 30, 132, 8]].forEach(([x, w, h, c]) => { g += `<rect x="${x}" y="${-44 - h}" width="${w}" height="${h}" fill="${BOOKC[c]}" stroke="#0B1026" stroke-opacity=".4" stroke-width="2.5"/>`; });
  g += `<rect x="-88" y="-44" width="300" height="16" fill="${C.caseW}" stroke="${C.caseD}" stroke-width="3.5"/>`;
  g += `<rect x="-84" y="-22" width="290" height="64" fill="${C.caseD}"/>`;
  // the pivot: a bearing set in the bottom of the case, a pin, and a plate fixed to the floor
  g += `<line x1="-50" y1="80" x2="-50" y2="118" stroke="${C.slate}" stroke-width="7" stroke-linecap="round"/><line x1="50" y1="80" x2="50" y2="118" stroke="${C.slate}" stroke-width="7" stroke-linecap="round"/>`;
  g += `<rect x="-72" y="62" width="144" height="16" rx="5" fill="${C.metalL}" stroke="${C.navy}" stroke-width="4"/>`;
  g += `<rect x="-12" y="34" width="24" height="32" rx="4" fill="${C.slate}" stroke="${C.navy}" stroke-width="3.5"/>`;
  g += `<rect x="-48" y="-10" width="96" height="54" rx="8" fill="${C.metal}" stroke="${C.slate}" stroke-width="4.5"/><circle cx="0" cy="17" r="15" fill="${C.slateL}" stroke="${C.navy}" stroke-width="4"/><circle cx="0" cy="17" r="5" fill="#fff"/>`;
  return g;
})();
function pivotInset(id, a, sc, t) {
  if (a <= 0.01) return '';
  // where it is looking, on the picture
  const fx = XA, fy = FL - 12, ang = Math.atan2(IY - fy, IX - fx), ex = IX - Math.cos(ang) * IR * sc, ey = IY - Math.sin(ang) * IR * sc;
  let s = `<g opacity="${a.toFixed(2)}"><line x1="${f1(fx + Math.cos(ang) * 20)}" y1="${f1(fy + Math.sin(ang) * 20)}" x2="${f1(ex)}" y2="${f1(ey)}" stroke="#fff" stroke-width="9" stroke-linecap="round"/><line x1="${f1(fx + Math.cos(ang) * 20)}" y1="${f1(fy + Math.sin(ang) * 20)}" x2="${f1(ex)}" y2="${f1(ey)}" stroke="${C.navy}" stroke-width="4.5" stroke-linecap="round"/><circle cx="${f1(fx)}" cy="${fy}" r="20" fill="none" stroke="#fff" stroke-width="9"/><circle cx="${f1(fx)}" cy="${fy}" r="20" fill="none" stroke="${C.navy}" stroke-width="4.5"/></g>`;
  // the weight goes down through the pin into the floor
  let w = arrow(0, -168, 0, -24, 1);
  for (let k = 0; k < 3; k++) { const u = ((t * 0.9 + k / 3) % 1), y = 92 + u * 54; w += `<path d="M-20,${f1(y)} L0,${f1(y + 15)} L20,${f1(y)}" fill="none" stroke="${C.orange}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" opacity="${(Math.sin(u * Math.PI)).toFixed(2)}"/>`; }
  s += `<g transform="translate(${IX},${IY}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><clipPath id="ins${id}"><circle r="${IR}"/></clipPath><circle r="${IR + 9}" fill="#fff" filter="url(#soft${id})"/><g clip-path="url(#ins${id})">${INSET}${w}</g><circle r="${IR}" fill="none" stroke="${C.navy}" stroke-width="5"/></g>`;
  return s;
}
/* the catch on the far side of the bookcase, shown through the trim */
function catchX(a, sc, pulse) {
  if (a <= 0.01) return '';
  const cx = X1 - 4, cy = 1010;
  return `<g transform="translate(${cx},${cy}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="46" fill="${C.orange}" opacity="${(0.35 * pulse).toFixed(2)}"/><circle r="38" fill="${C.roomD}" stroke="${C.orange}" stroke-width="5" stroke-dasharray="12 8"/><rect x="-26" y="-15" width="26" height="30" rx="4" fill="${C.metal}" stroke="${C.navy}" stroke-width="3"/><circle cx="4" cy="0" r="9" fill="${C.metalL}" stroke="${C.navy}" stroke-width="3"/><rect x="15" y="-18" width="7" height="36" rx="2" fill="${C.metalD}" stroke="${C.navy}" stroke-width="2.5"/></g>`;
}

/* ---------- the view from above ---------- */
const wood = (x, y, w, h, fill = C.stud) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${C.studD}" stroke-width="3"/>`;
const PLAN_BG = (() => {
  let s = '';
  // the secret room: a dark floor
  s += `<rect x="-20" y="540" width="1120" height="${PY - 540}" fill="${C.secFl}"/>`;
  for (let x = 40; x < 1100; x += 104) s += `<line x1="${x}" y1="540" x2="${x}" y2="${PY}" stroke="${C.secFlD}" stroke-width="3"/>`;
  for (let y = PY - WT - 104; y > 540; y -= 104) s += `<line x1="-20" y1="${y}" x2="1100" y2="${y}" stroke="${C.secFlD}" stroke-width="3"/>`;
  s += `<rect x="868" y="740" width="150" height="130" rx="10" fill="${C.slateL}" stroke="${C.navy}" stroke-width="4"/><circle cx="943" cy="805" r="26" fill="${C.metalL}" stroke="${C.navy}" stroke-width="4"/><line x1="943" y1="805" x2="943" y2="787" stroke="${C.navy}" stroke-width="4" stroke-linecap="round"/>`;
  // the room: boards and a rug
  s += `<rect x="-20" y="${PY}" width="1120" height="940" fill="${C.floorIn}"/>`;
  for (let k = 0; k < 14; k++) { const y = PY + WT + 6 + k * 66; s += `<line x1="-20" y1="${y}" x2="1100" y2="${y}" stroke="${C.floorInD}" stroke-width="3"/><line x1="${140 + (k * 310) % 820}" y1="${y}" x2="${140 + (k * 310) % 820}" y2="${y + 66}" stroke="${C.floorInD}" stroke-width="3"/>`; }
  s += `<rect x="600" y="1330" width="400" height="220" rx="14" fill="#E7B98A" stroke="${C.orangeD}" stroke-width="4" opacity=".75"/><rect x="622" y="1352" width="356" height="176" rx="8" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="14 10" opacity=".8"/>`;
  // the wall, cut through, on each side of the opening
  const xm = (x) => `<path d="M${x - 7},${PY - WT + 14} L${x + 7},${PY + WT - 14} M${x + 7},${PY - WT + 14} L${x - 7},${PY + WT - 14}" stroke="${C.studD}" stroke-width="2.5" opacity=".6"/>`;
  for (const [a, b, studs] of [[-20, PL, [60, PL - 40, PL - 20]], [PR, 1100, [PR, PR + 20, 1010]]]) {
    s += `<rect x="${a}" y="${PY - WT}" width="${b - a}" height="${2 * WT}" fill="${C.hollow}"/>`;
    for (const x of studs) s += wood(x, PY - WT + 8, 20, 2 * WT - 16) + xm(x + 10);
    s += `<rect x="${a}" y="${PY - WT}" width="${b - a}" height="8" fill="${C.dry}" stroke="${C.dryD}" stroke-width="2.5"/><rect x="${a}" y="${PY + WT - 8}" width="${b - a}" height="8" fill="${C.dry}" stroke="${C.dryD}" stroke-width="2.5"/>`;
  }
  return s;
})();
/* the bookcase seen from above, drawn about its pivot */
const PLAN_CASE = (() => {
  const r = rng(2399);
  let s = `<rect x="${-PA}" y="${-PB}" width="${PW}" height="${PD}" fill="${C.caseW}" stroke="${C.caseD}" stroke-width="4"/>`;
  s += `<rect x="${-PA + 10}" y="${-PB + 10}" width="${PW - 20}" height="${PD - 13}" fill="${C.caseIn}"/>`;
  let x = -PA + 14;
  while (x < PW - PA - 34) {
    const w = 18 + r() * 18, d = 70 + r() * 30;
    if (r() < 0.08) { x += 24; continue; }
    s += `<rect x="${f1(x)}" y="${f1(PD - PB - 6 - d)}" width="${f1(w)}" height="${f1(d)}" fill="${BOOKC[Math.floor(r() * BOOKC.length)]}" stroke="#0B1026" stroke-opacity=".4" stroke-width="2"/>`;
    x += w + 2;
  }
  return s;
})();
const PT0 = [PL - 36, PL + 12], PT1 = [PR - 28, PR + 36];   // the trim on each side of the opening, on the room side
/* o: {th: how far it has turned; arc: how much of the corner's path is drawn; gapG: the gap glows; trimG: the trim glows} */
function plan(id, t, o) {
  let s = PLAN_BG;
  if (o.gapG > 0.01) s += `<rect x="${PR - PGS - 3}" y="${PY - WT - 6}" width="${PGS + 3}" height="${2 * WT + 6}" fill="${C.orange}" opacity="${(o.gapG * 0.95).toFixed(2)}"/>`;
  s += `<g transform="translate(${PPX},${PPY}) rotate(${(-o.th / RAD).toFixed(2)})">${PLAN_CASE}</g>`;
  // the path of the front corner on the far side
  if (o.arc > 0.002) {
    const p = []; for (let k = 0; k <= 24; k++) { const an = PANG0 - o.arc * k / 24; p.push([PPX + Math.cos(an) * PRAD, PPY + Math.sin(an) * PRAD]); }
    s += `<polyline points="${pts(p)}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><polyline points="${pts(p)}" fill="none" stroke="${C.orange}" stroke-width="5" stroke-linecap="round" stroke-dasharray="14 10"/>`;
    const e = p[p.length - 1]; s += `<circle cx="${f1(e[0])}" cy="${f1(e[1])}" r="9" fill="${C.orange}" stroke="#fff" stroke-width="3.5"/>`;
  }
  for (const [a, b, g] of [[PT0[0], PT0[1], 0], [PT1[0], PT1[1], o.trimG || 0]]) {
    if (g > 0.01) s += `<rect x="${a - 9}" y="${PY + WT - 9}" width="${b - a + 18}" height="32" rx="9" fill="${C.green}" opacity="${(g * 0.9).toFixed(2)}"/>`;
    s += `<rect x="${a}" y="${PY + WT}" width="${b - a}" height="14" rx="3" fill="#fff" stroke="${C.wallS}" stroke-width="3"/>`;
  }
  s += `<circle cx="${PPX}" cy="${PPY}" r="13" fill="${C.navy}" stroke="#fff" stroke-width="4"/><circle cx="${PPX}" cy="${PPY}" r="4" fill="#fff"/>`;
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
  { n: '1', title: 'The weight', reel: ["Full of books, it's heavy.", 'Regular side hinges would sag.'] },
  { n: '2', title: 'The pivot', reel: ['So many turn on a pivot in the floor.', 'The floor carries the weight.'] },
  { n: '3', title: 'The gap', reel: ['A deep bookcase swings wide, so it', 'needs a gap. The trim hides it.'] },
  { n: '4', title: 'The latch', reel: ['A hidden catch holds it shut. On some,', 'you pull a book to open it.'] }
];
const HOOK = [{ t: 'How does a bookcase', size: 62 }, { t: 'hide a secret door?', size: 74, gap: 8 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> look at the floor.`, size: 40, w: 500, gap: 24 }];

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

window.REEL_LEN = 27.2;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.878, s1: 4.178, s2: 7.867, s3: 11.84, s4: 15.844, fin: 20.11, cta: 23.545, len: 27.2 };
  const pre_ = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  const pulse = 0.75 + 0.25 * Math.sin(t * 9);
  const OPEN = 72 * RAD;
  let a, sc, p;

  /* ----- the state of the picture ----- */
  const o = { th: 0, sag: 0, hingeA: 0, pull: 0, glowB: 0, leak: 0 };
  const po = { th: 0, arc: 0, gapG: 0, trimG: 0 };
  let planA = 0;
  if (pre_) {
    // the hook: the bookcase swings in, and there is a room behind it
    o.th = OPEN * easeInOut(seg(t, 0.1, 1.5));
  } else if (t < T.s2) {
    // step 1: it swings shut. Hung on side hinges like a regular door, it sags and drags on the floor
    o.th = OPEN * (1 - easeInOut(seg(d1, 0, 0.6)));
    o.hingeA = seg(d1, 1.3, 1.5);
    o.sag = 2.3 * Math.pow(seg(d1, 1.8, 2.5), 1.6) + (d1 > 2.5 ? 0.12 * Math.sin((d1 - 2.5) * 30) * Math.max(0, 1 - (d1 - 2.5) / 0.4) : 0);
  } else if (t < T.s3) {
    // step 2: the pivot under it. It swings in and shut again
    o.sag = 2.3 * (1 - easeOut(seg(d2, 0, 0.3))); o.hingeA = 1 - seg(d2, 0, 0.25);
    o.th = 56 * RAD * (easeInOut(seg(d2, 1.0, 2.0)) - easeInOut(seg(d2, 2.7, 3.6)));
    o.picA = 1 - seg(d2, 0.25, 0.45) * (1 - seg(t, T.s3 - 0.2, T.s3));
  } else if (t < T.s4) {
    // step 3: seen from above. The corner swings wide, so there is a gap, and the trim covers it
    planA = seg(d3, 0, 0.35);
    const out = easeInOut(seg(d3, 0.5, 1.6));
    po.th = 30 * RAD * (out - easeInOut(seg(d3, 1.8, 2.6))); po.arc = 30 * RAD * out;
    po.gapG = seg(d3, 1.9, 2.1) * pulse;
    po.trimG = seg(d3, 2.9, 3.1) * pulse;
  } else if (!post) {
    // step 4: back to the front. The catch, and the book that works it; then it swings in
    planA = 1 - seg(d4, 0, 0.35);
    o.glowB = seg(d4, 1.5, 1.7) * (1 - seg(d4, 2.9, 3.2)) * pulse;
    o.pull = easeOut(seg(d4, 2.2, 2.6));
    o.th = 62 * RAD * easeInOut(seg(d4, 2.7, 3.9));
  } else {
    // the payoff: it swings shut, and light from the room shows in the gap at the floor
    o.th = 62 * RAD * (1 - easeInOut(seg(df, 0, 0.6))); o.pull = 1 - seg(df, 0.2, 0.6);
    o.leak = seg(df, 0.6, 0.9) * (0.86 + 0.14 * Math.sin(t * 13) * Math.sin(t * 5.3));
  }
  let pic = '';
  if (planA < 0.99) pic += front(id, t, o);
  if (planA > 0.01) pic += `<g opacity="${planA.toFixed(2)}">${plan(id, t, po)}</g>`;
  pic = `<g mask="url(#topMask${id})">${pic}</g>`;

  /* ----- marks on the picture ----- */
  let ov = '';
  if (pre_) {
    const out = 1 - seg(t, T.tear0, T.s1);
    [a, sc] = pop(0.25); ov += label(id, 862, 1096, 'just a bookcase?', a * out, sc, { size: 30, w: 300, fill: C.navy, c: '#fff' });
    { const q = easeBack(seg(t, 0.9, 1.25)); ov += badge(566, 1060, '?', 40, clamp(q * 2) * out, Math.max(0.001, q) * (1 + 0.06 * Math.sin(t * 6))); }
    [a, sc] = pop(1.5); ov += leader(744, 1180, 610, 1150, a * out) + label(id, 862, 1184, 'a secret room', a * out, sc, { size: 30, w: 256 });
    // the hint: look at the floor
    const hq = seg(t, 2.4, 2.7) * out;
    if (hq > 0.01) ov += `<rect x="${X0 - 34}" y="${FL - 46}" width="${X1 - X0 + 68}" height="52" rx="16" fill="${C.orange}" opacity="${(hq * 0.2 * pulse).toFixed(2)}"/><rect x="${X0 - 34}" y="${FL - 46}" width="${X1 - X0 + 68}" height="52" rx="16" fill="none" stroke="${C.orange}" stroke-width="6" stroke-dasharray="20 14" stroke-dashoffset="${f1(-t * 40)}" opacity="${hq.toFixed(2)}"/>`;
    [a, sc] = pop(2.6); ov += label(id, 480, 1270, 'look down here', a * out, sc, { size: 30, w: 280, fill: C.orangeD, c: '#fff' });
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.2, T.s2), o2 = 1 - seg(t, T.s3 - 0.2, T.s3), o3 = 1 - seg(t, T.s4 - 0.2, T.s4), o4 = 1 - seg(t, T.fin - 0.2, T.fin);
    if (t < T.s2) {
      // step 1
      [a, sc, p] = pop(T.s1 + 0.6); if (p > 0) ov += badge(300, 850, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 0.6); ov += label(id, 496, 850, '250 lb or more', a * o1, sc, { size: 32, w: 300, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s1 + 0.8); ov += arrow(480, 900, 480, 1130, a * o1);
      [a, sc] = pop(T.s1 + 1.4); ov += leader(196, 1150, X0 - 8, 1048, a * o1) + label(id, 150, 1176, 'side hinges', a * o1, sc, { size: 28, w: 216 });
      if (d1 >= 2.5) {
        const q = seg(d1, 2.5, 2.8), u = (d1 - 2.5) % 0.9;
        ov += burst(X1 - 36, FL - 6, (1 - seg(u, 0.25, 0.7)) * o1, 0.75 + 0.35 * (1 - seg(u, 0, 0.5)));
        ov += cross(770, 1250, clamp(q * 2) * o1, Math.max(0.001, easeBack(q))) + label(id, 906, 1250, 'it sags', clamp(q * 2) * o1, Math.max(0.001, easeBack(q)), { size: 30, w: 170, fill: C.hot, c: '#fff' });
      }
    } else if (t < T.s3) {
      // step 2: a round window on the pivot
      const ax = seg(d2, 0.3, 0.5) * o2;
      if (ax > 0.01) ov += `<g opacity="${ax.toFixed(2)}"><line x1="${XA}" y1="${HEAD + 14}" x2="${XA}" y2="${FL - 34}" stroke="#fff" stroke-width="9" stroke-linecap="round"/><line x1="${XA}" y1="${HEAD + 14}" x2="${XA}" y2="${FL - 34}" stroke="${C.orange}" stroke-width="5" stroke-dasharray="16 12" stroke-linecap="round"/><circle cx="${XA}" cy="${HEAD - 10}" r="9" fill="${C.slate}" stroke="#fff" stroke-width="3.5"/></g>`;
      [a, sc] = pop(T.s2 + 0.3); ov += pivotInset(id, a * o2, sc, t);
      [a, sc, p] = pop(T.s2 + 0.55); if (p > 0) ov += badge(748, 792, '2', 30, a * o2, sc);
      [a, sc] = pop(T.s2 + 0.55); ov += leader(930, 812, IX + 36, IY + 6, a * o2) + label(id, 862, 792, 'pivot', a * o2, sc, { size: 32, w: 150, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s2 + 1.1); ov += leader(880, 1218, IX + 56, IY + 72, a * o2) + label(id, 880, 1244, 'plate fixed to the floor', a * o2, sc, { size: 26, w: 350 });
      [a, sc] = pop(T.s2 + 1.7); ov += leader(196, 676, XA - 6, HEAD - 12, a * o2) + label(id, 150, 664, 'top pivot', a * o2, sc, { size: 28, w: 190 });
    } else if (t < T.s4) {
      // step 3 (seen from above)
      [a, sc] = pop(T.s3 + 0.25); ov += label(id, 206, 700, 'seen from above', a * o3, sc, { size: 30, w: 310, fill: C.navy, c: '#fff' });
      [a, sc] = pop(T.s3 + 0.4); ov += label(id, 900, 690, 'secret room', a * o3, sc, { size: 28, w: 230 });
      [a, sc] = pop(T.s3 + 0.5); ov += leader(196, 868, PPX - 12, PPY - 4, a * o3) + label(id, 140, 852, 'pivot', a * o3, sc, { size: 28, w: 130 });
      [a, sc] = pop(T.s3 + 0.9); ov += label(id, 480, 1180, 'the room', a * o3, sc, { size: 28, w: 180 });
      [a, sc, p] = pop(T.s3 + 2.0); if (p > 0) ov += badge(852, 916, '3', 30, a * o3, sc);
      [a, sc] = pop(T.s3 + 2.0); ov += leader(880, 942, PR - 8, PY - 6, a * o3) + label(id, 956, 916, 'the gap', a * o3, sc, { size: 30, w: 160, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s3 + 3.0); ov += leader(850, 1152, PR + 4, PY + WT + 16, a * o3) + label(id, 870, 1178, 'trim hides it', a * o3, sc, { size: 30, w: 250, fill: C.green, c: '#fff' });
    } else {
      // step 4
      const cOut = 1 - seg(d4, 2.6, 2.8);
      [a, sc] = pop(T.s4 + 0.4); ov += catchX(a * o4 * cOut, sc, pulse);
      [a, sc, p] = pop(T.s4 + 0.5); if (p > 0) ov += badge(772, 1084, '4', 30, a * o4 * cOut, sc);
      [a, sc] = pop(T.s4 + 0.5); ov += leader(800, 1066, X1 + 30, 1022, a * o4 * cOut) + label(id, 912, 1084, 'hidden catch', a * o4 * cOut, sc, { size: 28, w: 226, fill: C.orangeD, c: '#fff' });
      const bOut = 1 - seg(d4, 2.9, 3.2), bp = Pt((SPECIAL.d0 + SPECIAL.d1) / 2, (SPECIAL.y0 + SPECIAL.y1) / 2, 0);
      [a, sc] = pop(T.s4 + 1.6); ov += leader(760, 1196, bp[0] + 16, bp[1] + 14, a * o4 * bOut) + label(id, 880, 1210, 'pull this book', a * o4 * bOut, sc, { size: 28, w: 250 });
      [a, sc] = pop(T.s4 + 3.3); ov += label(id, 880, 1210, 'open', a * o4, sc, { size: 30, w: 130, fill: C.green, c: '#fff' });
    }
  } else {
    // the payoff
    const hq = seg(df, 0.8, 1.1);
    if (hq > 0.01) ov += `<rect x="${X0 - 34}" y="${FL - 30}" width="${X1 - X0 + 68}" height="38" rx="14" fill="none" stroke="${C.orange}" stroke-width="6" stroke-dasharray="20 14" stroke-dashoffset="${f1(-t * 40)}" opacity="${hq.toFixed(2)}"/>`;
    [a, sc] = pop(T.fin + 1.0); ov += leader(840, 1250, X1 + 36, FL - 12, a) + label(id, 880, 1224, 'gap at the floor', a, sc, { size: 30, w: 296, fill: C.orangeD, c: '#fff' });
    // a magnifying glass passes along the gap
    const mq = seg(df, 1.5, 1.8) * (1 - seg(df, 3.3, 3.5));
    if (mq > 0.01) { const mx = lerp(350, 612, easeInOut(seg(df, 1.6, 3.2))), my = FL - 30; ov += `<g opacity="${mq.toFixed(2)}" transform="translate(${f1(mx)},${my})"><line x1="20" y1="-20" x2="56" y2="-56" stroke="#fff" stroke-width="20" stroke-linecap="round"/><line x1="20" y1="-20" x2="56" y2="-56" stroke="${C.navy}" stroke-width="12" stroke-linecap="round"/><circle r="27" fill="#fff" fill-opacity=".3" stroke="#fff" stroke-width="14"/><circle r="27" fill="none" stroke="${C.navy}" stroke-width="7"/></g>`; }
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 21 ? 58 : s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: Math.max(...s.reel.map(x => x.length)) > 37 ? 42 : 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `But it needs a gap at the floor`, size: 46 }, { raw: `<tspan fill="${C.hint}">to swing.</tspan>`, size: 56, gap: 18 }, { raw: `<tspan fill="${C.hint}">That's where to look.</tspan>`, size: 56, gap: 8 }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const s2 = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-75" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-75" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${s2})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-120" width="820" height="200" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-52" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a friend</text>
      <text x="-244" y="0" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow ${HANDLE}</text>
      <text x="-244" y="46" font-family="${FONT}" font-weight="500" font-size="32" fill="${C.hint}">on ${PAGES}</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pic + ov + cards + (t < T.cta ? pagesPill() : '') + cta;
  stage(W, H, inner, id);
};
