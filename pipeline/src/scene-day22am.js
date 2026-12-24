/* The Section Cut — Day 22 AM scene: How a pocket door works. It does not swing: it slides into a pocket inside the wall;
   it hangs from wheels on a track above, with no track on the floor; thin split studs, one on each side of the door, frame
   the pocket; so that part of the wall stays empty (no pipes, no wires, no outlets); a screw that is too long, in that
   wall, can hit the door (runs in the browser page, reel only).
   UI pieces (card, badge, stage, pill, CTA) are the same as scene-day21am.js; the illustration is new.
   Drawn in screen coordinates, 1080x1920. Two pictures. The front view: an inside wall seen from a room, with a doorway at
   the left; the wall board is cut away to the right of the doorway and over it, so the framing, the track and the pocket
   show. The view from above (step 3 and the payoff): the wall cut through, the door sliding between the split studs.
   Not to scale; in the view from above the wall is drawn much thicker than it is. Everything that matters stays above
   y = 1620, and nothing that moves or is labelled sits under the pill (x 48 to 532, y 1378 to 1470): the floor is at 1366. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA',
  slate: '#3A4462', slateL: '#5B6688', metal: '#C9CFDA', metalD: '#8792A8', metalL: '#E3E7EE',
  hot: '#FF4B2B', green: '#2FB673', cold: '#2E7FD9',
  wall: '#FBF3E2', wallD: '#EADDC2', wallS: '#D6C6A4', cav: '#CBC3B4', cavD: '#B5AC9B',
  stud: '#E6BE85', studD: '#B88848', split: '#F3D9AE',
  door: '#2FA39B', doorD: '#27908A', doorDD: '#17615C', doorL: '#58BDB6',
  room: '#4A557C', roomD: '#39436A', roomFl: '#8590B0',
  pipeH: '#E0703E', pipeHD: '#A8502A', pipeC: '#3F8FE0', pipeCD: '#2A64A6', cable: '#F2C230', cableD: '#A87F0C', box: '#5B6688',
  floorIn: '#F3E3C6', floorInD: '#E0CAA2', tile: '#E9EFF5', tileD: '#CCD6E1', dry: '#F8F3E9', dryD: '#B5AC9B', hollow: '#2B3558'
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
// the front view
const FL = 1366;                  // the floor
const DW = 264, DTOP = 718, DBOT = FL - 10;   // the door
const DX0 = 124;                  // the doorway: from here to PX0
const PX0 = 388, PX1 = 652;       // the pocket: from the doorway to the stud at its back
const TRAVEL = 260;               // how far the door slides
const TRK0 = 690, TRK1 = 708;     // the track, under the header
const SPLIT_X = [402, 520];       // the split studs on the near side (the ones behind them are hidden)
const CUT = [[112, 652], [1052, 652], [1052, FL], [404, FL], [404, 714], [112, 714]];   // where the wall board is cut away
// the view from above
const PY = 1010;                  // the middle of the wall
const HT = 84, GW = 24;           // half the depth of the framing, and the wall board
const DT = 32, ST = 36;           // half the thickness of the door, and a split stud
const PL0 = 102, PM = 474, PE = 850, PDL = 370;   // the doorway, the mouth and the back of the pocket, the length of the door
const SPLIT_PX = [474, 640], SL = 90;   // where the split studs start, along the wall, and how long each is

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
/* a measured length from x0 to x1 at height y, with a tick at each end */
function span(x0, x1, y, a) {
  if (a <= 0.01) return '';
  const d = `M${x0},${y} L${x1},${y} M${x0},${y - 15} L${x0},${y + 15} M${x1},${y - 15} L${x1},${y + 15}`;
  return `<g opacity="${a.toFixed(2)}"><path d="${d}" stroke="#fff" stroke-width="12" stroke-linecap="round" fill="none"/><path d="${d}" stroke="${C.navy}" stroke-width="5" stroke-linecap="round" fill="none"/></g>`;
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
const wood = (x, y, w, h, fill = C.stud) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${C.studD}" stroke-width="3"/>`;
/* what is behind the door: the ground, the room through the doorway, the hollow of the wall and its framing */
const FRONT_UNDER = (() => {
  const r = rng(2201); let s = '';
  // the ground and the floor slab, cut through
  s += `<rect x="-20" y="${FL + 160}" width="1120" height="420" fill="${C.soil}"/>`;
  for (let i = 0; i < 100; i++) s += `<circle cx="${f1(-10 + r() * 1100)}" cy="${f1(FL + 176 + r() * 380)}" r="${f1(2.5 + r() * 6)}" fill="${r() > 0.5 ? C.soilL : C.soilD}" opacity=".75"/>`;
  s += `<rect x="-20" y="${FL + 96}" width="1120" height="64" fill="#B9B2A6"/>`;
  for (let i = 0; i < 150; i++) s += `<ellipse cx="${f1(-10 + r() * 1100)}" cy="${f1(FL + 104 + r() * 48)}" rx="${f1(6 + r() * 7)}" ry="${f1(5 + r() * 5)}" fill="${['#8F8A80', '#A39C90', '#D2CCC1', '#7C776E'][Math.floor(r() * 4)]}"/>`;
  s += `<rect x="-20" y="${FL}" width="1120" height="96" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>` + speckle(r, -10, FL + 8, 1100, 80, 110);
  // the hollow of the wall: the back of the wall board on the far side
  s += `<rect x="-20" y="560" width="1120" height="${FL - 560}" fill="${C.cav}"/>`;
  for (const x of [300, 590, 880]) s += `<line x1="${x}" y1="560" x2="${x}" y2="${FL}" stroke="${C.cavD}" stroke-width="3" opacity=".6"/>`;
  // the room seen through the doorway
  s += `<rect x="${DX0}" y="714" width="${PX0 - DX0}" height="${FL - 714}" fill="${C.room}"/>`;
  s += `<rect x="${DX0 + 44}" y="750" width="${PX0 - DX0 - 88}" height="${FL - 80 - 750}" fill="${C.roomD}"/>`;
  s += `<polygon points="${DX0},${FL} ${PX0},${FL} ${PX0 - 44},${FL - 80} ${DX0 + 44},${FL - 80}" fill="${C.roomFl}"/>`;
  s += `<polygon points="${DX0},714 ${PX0},714 ${PX0 - 44},750 ${DX0 + 44},750" fill="#5A668F"/>`;
  s += `<line x1="256" y1="742" x2="256" y2="872" stroke="${C.navy}" stroke-width="4"/><circle cx="256" cy="908" r="74" fill="${C.hint}" opacity=".18"/><path d="M226,904 Q256,856 286,904 Z" fill="${C.orange}"/><circle cx="256" cy="907" r="9" fill="#FFF3C4"/>`;
  s += `<rect x="208" y="1186" width="98" height="10" rx="4" fill="${C.navy}"/><rect x="216" y="1196" width="7" height="66" fill="${C.navy}"/><rect x="291" y="1196" width="7" height="66" fill="${C.navy}"/>`;
  s += `<path d="M242,1186 l5,-28 h22 l5,28 z" fill="${C.orangeD}"/><path d="M258,1158 q-28,-24 -24,-56 q20,18 24,56 z M258,1158 q28,-24 24,-60 q-20,20 -24,60 z M258,1158 q-3,-42 3,-74 q11,36 -3,74 z" fill="${C.green}"/>`;
  // the framing: plates, the studs beside the doorway, the header over the doorway and the pocket, regular studs
  s += wood(-20, 592, 1120, 12) + wood(-20, 604, 1120, 12);
  for (const x of [250, 388, 526]) s += wood(x, 616, 14, 24);
  s += wood(96, 616, 14, FL - 616) + wood(110, 690, 14, FL - 690);
  s += wood(PX1, 690, 14, FL - 12 - 690) + wood(PX1 + 14, 616, 14, FL - 12 - 616);
  for (const x of [800, 930]) s += wood(x, 616, 14, FL - 12 - 616);
  s += wood(PX1, FL - 12, 460, 12);
  s += wood(110, 640, PX1 + 14 - 110, 50) + `<line x1="116" y1="672" x2="${PX1 + 8}" y2="672" stroke="${C.studD}" stroke-width="2.5" opacity=".7"/>`;
  // what a regular wall can hold: pipes, a cable and an outlet box
  s += `<rect x="722" y="616" width="13" height="${FL - 12 - 616}" rx="6" fill="${C.pipeH}" stroke="${C.pipeHD}" stroke-width="3"/><rect x="750" y="616" width="13" height="${FL - 12 - 616}" rx="6" fill="${C.pipeC}" stroke="${C.pipeCD}" stroke-width="3"/>`;
  s += `<path d="M774,1120 H1052 M872,1120 V1164" fill="none" stroke="${C.cableD}" stroke-width="11" stroke-linecap="round"/><path d="M774,1120 H1052 M872,1120 V1164" fill="none" stroke="${C.cable}" stroke-width="6" stroke-linecap="round"/>`;
  s += `<rect x="848" y="1160" width="48" height="70" rx="6" fill="${C.box}" stroke="${C.navy}" stroke-width="3.5"/><rect x="856" y="1168" width="32" height="54" rx="5" fill="#fff"/><rect x="866" y="1178" width="4" height="12" rx="2" fill="${C.navy}"/><rect x="874" y="1178" width="4" height="12" rx="2" fill="${C.navy}"/><rect x="866" y="1200" width="4" height="12" rx="2" fill="${C.navy}"/><rect x="874" y="1200" width="4" height="12" rx="2" fill="${C.navy}"/>`;
  // the bumper at the back of the pocket
  s += `<rect x="${PX1 - 7}" y="1030" width="8" height="24" rx="3" fill="${C.navy}"/>`;
  return s;
})();
const TRACK = `<rect x="${DX0}" y="${TRK0}" width="${PX1 - DX0}" height="${TRK1 - TRK0}" fill="${C.metalL}" stroke="${C.slate}" stroke-width="3"/><line x1="${DX0 + 2}" y1="${TRK1 - 4}" x2="${PX1 - 2}" y2="${TRK1 - 4}" stroke="${C.metalD}" stroke-width="2"/>` + [0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => `<circle cx="${DX0 + 24 + k * 60}" cy="${TRK0 + 3.5}" r="1.8" fill="${C.slate}"/>`).join('');
/* the door, with its two hangers. x0: its left edge */
function door(x0) {
  let s = '';
  for (const hx of [x0 + 46, x0 + DW - 46]) {
    s += `<line x1="${f1(hx)}" y1="${DTOP - 2}" x2="${f1(hx)}" y2="${TRK0 + 9}" stroke="${C.slate}" stroke-width="6"/>`;
    s += `<rect x="${f1(hx - 25)}" y="${TRK0 + 5}" width="50" height="8" rx="3" fill="${C.slate}"/>`;
    for (const wx of [hx - 15, hx + 15]) {
      const an = x0 / 8, cx = Math.cos(an) * 5, sy = Math.sin(an) * 5;
      s += `<circle cx="${f1(wx)}" cy="${TRK0 + 9}" r="8" fill="#fff" stroke="${C.navy}" stroke-width="3"/><line x1="${f1(wx - cx)}" y1="${f1(TRK0 + 9 - sy)}" x2="${f1(wx + cx)}" y2="${f1(TRK0 + 9 + sy)}" stroke="${C.navy}" stroke-width="2.5"/><circle cx="${f1(wx)}" cy="${TRK0 + 9}" r="2" fill="${C.navy}"/>`;
    }
    s += `<rect x="${f1(hx - 22)}" y="${DTOP - 6}" width="44" height="9" rx="3" fill="${C.metal}" stroke="${C.slate}" stroke-width="2.5"/>`;
  }
  s += `<rect x="${f1(x0)}" y="${DTOP}" width="${DW}" height="${DBOT - DTOP}" rx="3" fill="${C.door}" stroke="${C.doorDD}" stroke-width="4"/>`;
  s += `<rect x="${f1(x0 + 34)}" y="${DTOP + 36}" width="${DW - 68}" height="250" rx="6" fill="${C.doorD}" stroke="${C.doorDD}" stroke-width="3"/><rect x="${f1(x0 + 34)}" y="${DTOP + 322}" width="${DW - 68}" height="${DBOT - DTOP - 322 - 36}" rx="6" fill="${C.doorD}" stroke="${C.doorDD}" stroke-width="3"/>`;
  s += `<line x1="${f1(x0 + 9)}" y1="${DTOP + 12}" x2="${f1(x0 + 9)}" y2="${DBOT - 12}" stroke="${C.doorL}" stroke-width="4" stroke-linecap="round" opacity=".8"/>`;
  s += `<rect x="${f1(x0 + 13)}" y="1004" width="14" height="62" rx="7" fill="${C.metalL}" stroke="${C.navy}" stroke-width="3"/>`;
  return s;
}
/* a split stud on the near side, with the bracket that holds it to the floor. g: it glows */
function splitStud(x, g) {
  let s = '';
  if (g > 0.01) s += `<rect x="${x - 9}" y="${TRK1 - 6}" width="42" height="${FL - TRK1 + 10}" rx="10" fill="${C.orange}" opacity="${(g * 0.8).toFixed(2)}"/>`;
  s += `<rect x="${x}" y="${TRK1}" width="24" height="${FL - TRK1}" fill="${C.split}" stroke="${C.studD}" stroke-width="3"/>`;
  s += `<line x1="${x + 3.5}" y1="${TRK1 + 2}" x2="${x + 3.5}" y2="${FL - 2}" stroke="${C.metalD}" stroke-width="3"/><line x1="${x + 20.5}" y1="${TRK1 + 2}" x2="${x + 20.5}" y2="${FL - 2}" stroke="${C.metalD}" stroke-width="3"/>`;
  s += `<rect x="${x - 6}" y="${FL - 11}" width="36" height="11" rx="2" fill="${C.metal}" stroke="${C.slate}" stroke-width="2.5"/>`;
  return s;
}
/* the wall board and trim that stay in place */
const WALL_FIXED = (() => {
  let s = `<rect x="-20" y="560" width="1120" height="92" fill="${C.wall}"/><rect x="-20" y="650" width="132" height="${FL - 650}" fill="${C.wall}"/><rect x="112" y="714" width="12" height="${FL - 714}" fill="${C.wall}"/><rect x="1052" y="650" width="48" height="${FL - 650}" fill="${C.wall}"/>`;
  s += `<rect x="-20" y="${FL - 28}" width="124" height="28" fill="#fff" stroke="${C.wallS}" stroke-width="3"/><rect x="1052" y="${FL - 28}" width="48" height="28" fill="#fff" stroke="${C.wallS}" stroke-width="3"/>`;
  s += `<rect x="104" y="714" width="20" height="${FL - 714}" fill="#fff" stroke="${C.wallS}" stroke-width="3"/><rect x="${PX0}" y="714" width="16" height="${FL - 714}" fill="#fff" stroke="${C.wallS}" stroke-width="3"/>`;
  s += `<rect x="38" y="1000" width="34" height="52" rx="6" fill="#fff" stroke="${C.wallS}" stroke-width="3"/><rect x="50" y="1014" width="10" height="24" rx="3" fill="${C.wallD}" stroke="${C.wallS}" stroke-width="2"/>`;
  return s;
})();
/* the wall board that is cut away, with the trim over the doorway */
const COVER = `<polygon points="${pts(CUT)}" fill="${C.wall}"/><rect x="404" y="${FL - 28}" width="648" height="28" fill="#fff" stroke="${C.wallS}" stroke-width="3"/><rect x="104" y="694" width="300" height="20" fill="#fff" stroke="${C.wallS}" stroke-width="3"/>`
  + `<rect x="764" y="800" width="196" height="236" rx="6" fill="${C.navy}"/><rect x="778" y="814" width="168" height="208" fill="#DDEFFB"/><circle cx="906" cy="866" r="26" fill="${C.orange}"/><path d="M778,1022 V960 q40,-52 84,-10 q38,-40 84,6 V1022 Z" fill="${C.green}"/><path d="M778,1022 V990 q50,-30 96,-4 q36,-16 72,2 V1022 Z" fill="#1E8E57"/>`;
/* o: {x0: the left edge of the door; rev: how much of the wall board is cut away; glowT: the track glows; glowS: the split studs glow} */
function front(id, t, o) {
  let s = FRONT_UNDER;
  if (o.glowT > 0.01) s += `<rect x="${DX0 - 8}" y="${TRK0 - 8}" width="${PX1 - DX0 + 16}" height="${TRK1 - TRK0 + 16}" rx="12" fill="${C.orange}" opacity="${(o.glowT * 0.85).toFixed(2)}"/>`;
  s += TRACK + door(o.x0);
  for (const x of SPLIT_X) s += splitStud(x, o.glowS || 0);
  s += WALL_FIXED;
  const wx = lerp(96, 1064, o.rev);
  if (o.rev < 0.999) s += `<clipPath id="wipe${id}"><rect x="${f1(wx)}" y="500" width="1300" height="1000"/></clipPath><g clip-path="url(#wipe${id})">${COVER}</g>`;
  if (o.rev > 0.01) s += `<clipPath id="wipo${id}"><rect x="-100" y="500" width="${f1(wx + 100)}" height="1000"/></clipPath><polygon clip-path="url(#wipo${id})" points="${pts(CUT)}" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>`;
  return s;
}

/* a round window that shows the track and one hanger several times larger. It follows the hanger as the door rolls */
const LX = 866, LY = 1062, LR = 172, LK = 3.2;
function lens(id, o, a, sc) {
  if (a <= 0.01) return '';
  const fx = o.x0 + DW - 46, fy = TRK0 + 18;
  const inner = FRONT_UNDER + TRACK + door(o.x0);   // without the split studs, which would pass in front of the hanger
  // where it is looking, on the picture
  const ang = Math.atan2(LY - (TRK0 + 9), LX - fx), ex = LX - Math.cos(ang) * LR * sc, ey = LY - Math.sin(ang) * LR * sc;
  let s = `<g opacity="${a.toFixed(2)}"><line x1="${f1(fx + Math.cos(ang) * 30)}" y1="${f1(TRK0 + 9 + Math.sin(ang) * 30)}" x2="${f1(ex)}" y2="${f1(ey)}" stroke="#fff" stroke-width="9" stroke-linecap="round"/><line x1="${f1(fx + Math.cos(ang) * 30)}" y1="${f1(TRK0 + 9 + Math.sin(ang) * 30)}" x2="${f1(ex)}" y2="${f1(ey)}" stroke="${C.navy}" stroke-width="4.5" stroke-linecap="round"/><circle cx="${f1(fx)}" cy="${TRK0 + 9}" r="30" fill="none" stroke="#fff" stroke-width="9"/><circle cx="${f1(fx)}" cy="${TRK0 + 9}" r="30" fill="none" stroke="${C.navy}" stroke-width="4.5"/></g>`;
  s += `<g transform="translate(${LX},${LY}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><clipPath id="lens${id}"><circle r="${LR}"/></clipPath><circle r="${LR + 9}" fill="#fff" filter="url(#soft${id})"/><g clip-path="url(#lens${id})"><rect x="${-LR}" y="${-LR}" width="${2 * LR}" height="${2 * LR}" fill="${C.cav}"/><g transform="scale(${LK}) translate(${f1(-fx)},${-fy})">${inner}</g></g><circle r="${LR}" fill="none" stroke="${C.navy}" stroke-width="5"/></g>`;
  return s;
}

/* ---------- the view from above ---------- */
const PLAN_BG = (() => {
  let s = '';
  // the far room: tiles
  s += `<rect x="-20" y="540" width="1120" height="${PY - 540}" fill="${C.tile}"/>`;
  for (let x = 30; x < 1100; x += 92) s += `<line x1="${x}" y1="540" x2="${x}" y2="${PY}" stroke="${C.tileD}" stroke-width="3"/>`;
  for (let y = PY - HT - GW - 92; y > 540; y -= 92) s += `<line x1="-20" y1="${y}" x2="1100" y2="${y}" stroke="${C.tileD}" stroke-width="3"/>`;
  // the near room: boards
  s += `<rect x="-20" y="${PY}" width="1120" height="940" fill="${C.floorIn}"/>`;
  for (let k = 0; k < 14; k++) { const y = PY + HT + GW + 6 + k * 66; s += `<line x1="-20" y1="${y}" x2="1100" y2="${y}" stroke="${C.floorInD}" stroke-width="3"/><line x1="${140 + (k * 310) % 820}" y1="${y}" x2="${140 + (k * 310) % 820}" y2="${y + 66}" stroke="${C.floorInD}" stroke-width="3"/>`; }
  // a counter with a basin in the far room, a rug in the near room
  s += `<rect x="690" y="650" width="340" height="150" rx="14" fill="#fff" stroke="${C.metalD}" stroke-width="4"/><ellipse cx="860" cy="728" rx="92" ry="48" fill="${C.tile}" stroke="${C.metalD}" stroke-width="4"/><circle cx="860" cy="728" r="8" fill="${C.metalD}"/><rect x="852" y="664" width="16" height="34" rx="6" fill="${C.metal}" stroke="${C.slate}" stroke-width="3"/>`;
  s += `<rect x="610" y="1350" width="400" height="220" rx="14" fill="#E7B98A" stroke="${C.orangeD}" stroke-width="4" opacity=".75"/><rect x="632" y="1372" width="356" height="176" rx="8" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="14 10" opacity=".8"/>`;
  const xm = (x) => `<path d="M${x - 22},${PY - HT + 14} L${x + 22},${PY + HT - 14} M${x + 22},${PY - HT + 14} L${x - 22},${PY + HT - 14}" stroke="${C.studD}" stroke-width="3" opacity=".55"/>`;
  // the wall, cut through. Left of the doorway: a stud
  s += `<rect x="-20" y="${PY - HT}" width="${PL0 + 20 - 2}" height="${2 * HT}" fill="${C.hollow}"/>` + wood(36, PY - HT, 64, 2 * HT) + xm(68);
  s += `<rect x="-20" y="${PY - HT - GW}" width="${PL0 + 20 - 2}" height="${GW}" fill="${C.dry}" stroke="${C.dryD}" stroke-width="3"/><rect x="-20" y="${PY + HT}" width="${PL0 + 20 - 2}" height="${GW}" fill="${C.dry}" stroke="${C.dryD}" stroke-width="3"/>`;
  s += `<rect x="${PL0 - 10}" y="${PY - HT - GW - 6}" width="12" height="${2 * (HT + GW) + 12}" rx="2" fill="#fff" stroke="${C.wallS}" stroke-width="3"/>`;
  // right of the doorway: the pocket, then the regular wall with its full studs
  s += `<rect x="${PM}" y="${PY - HT}" width="${1100 - PM}" height="${2 * HT}" fill="${C.hollow}"/>`;
  s += wood(PE, PY - HT, 64, 2 * HT) + wood(PE + 64, PY - HT, 64, 2 * HT) + wood(1040, PY - HT, 64, 2 * HT) + xm(PE + 32) + xm(PE + 96) + xm(1072);
  s += `<rect x="${PM}" y="${PY - HT - GW}" width="${1100 - PM}" height="${GW}" fill="${C.dry}" stroke="${C.dryD}" stroke-width="3"/><rect x="${PM}" y="${PY + HT}" width="${1100 - PM}" height="${GW}" fill="${C.dry}" stroke="${C.dryD}" stroke-width="3"/>`;
  s += `<rect x="${PE - 10}" y="${PY - 13}" width="10" height="26" rx="4" fill="#fff" stroke="${C.navy}" stroke-width="2.5"/>`;
  return s;
})();
/* a split stud seen from above. side: -1 the far side, 1 the near side; g: it glows */
function splitP(x, side, g) {
  const y0 = side < 0 ? PY - HT : PY + HT - ST, yi = side < 0 ? PY - HT + ST - 3.5 : PY + HT - ST + 3.5;
  let s = '';
  if (g > 0.01) s += `<rect x="${x - 11}" y="${y0 - 11}" width="${SL + 22}" height="${ST + 22}" rx="12" fill="${C.orange}" opacity="${(g * 0.9).toFixed(2)}"/>`;
  s += `<rect x="${x}" y="${y0}" width="${SL}" height="${ST}" fill="${C.split}" stroke="${C.studD}" stroke-width="3.5"/><line x1="${x + 3}" y1="${yi}" x2="${x + SL - 3}" y2="${yi}" stroke="${C.metalD}" stroke-width="7"/>`;
  return s;
}
/* a screw seen from above, driven up the screen: its head at (x, yh), its point at (x, yt) */
function screw(x, yh, yt, col) {
  let s = `<rect x="${x - 6}" y="${f1(yt + 12)}" width="12" height="${f1(Math.max(0, yh - yt - 12))}" fill="${C.metal}" stroke="${C.navy}" stroke-width="3"/><polygon points="${x - 6},${f1(yt + 13)} ${x + 6},${f1(yt + 13)} ${x},${f1(yt)}" fill="${C.metal}" stroke="${C.navy}" stroke-width="3" stroke-linejoin="round"/>`;
  for (let y = yt + 18; y < yh - 4; y += 10) s += `<line x1="${x - 9}" y1="${f1(y + 3)}" x2="${x + 9}" y2="${f1(y - 3)}" stroke="${C.navy}" stroke-width="2.5"/>`;
  s += `<rect x="${x - 17}" y="${f1(yh - 2)}" width="34" height="13" rx="4" fill="${col}" stroke="${C.navy}" stroke-width="3"/>`;
  return s;
}
const SCREW_X = 602, SCREW_L = 24 + GW + ST + 20;   // the long screw: through the shelf's cleat, the wall board and across the gap to the door
/* o: {x0: the left end of the door; gN, gF: the split studs on the near and the far side glow; shelf, drive, shortA, shake} */
function plan(id, t, o) {
  let s = PLAN_BG;
  // the door, between the split studs
  const dx = o.x0 + (o.shake || 0);
  s += `<rect x="${f1(dx)}" y="${PY - DT}" width="${PDL}" height="${2 * DT}" rx="4" fill="${C.door}" stroke="${C.doorDD}" stroke-width="4"/><rect x="${f1(dx + 18)}" y="${PY - DT + 5}" width="40" height="8" rx="4" fill="${C.doorDD}"/><rect x="${f1(dx + 18)}" y="${PY + DT - 13}" width="40" height="8" rx="4" fill="${C.doorDD}"/><line x1="${f1(dx + 70)}" y1="${PY}" x2="${f1(dx + PDL - 14)}" y2="${PY}" stroke="${C.doorL}" stroke-width="3" opacity=".6"/>`;
  for (const x of SPLIT_PX) s += splitP(x, -1, o.gF || 0) + splitP(x, 1, o.gN || 0);
  s += `<rect x="${PM - 8}" y="${PY - HT - GW - 6}" width="12" height="${GW + ST + 9}" rx="2" fill="#fff" stroke="${C.wallS}" stroke-width="3"/><rect x="${PM - 8}" y="${PY + HT - ST - 3}" width="12" height="${GW + ST + 9}" rx="2" fill="#fff" stroke="${C.wallS}" stroke-width="3"/>`;
  // the payoff: a shelf on the near side, hung with a screw that is too long; and a short screw into a split stud
  const yw = PY + HT + GW;
  if (o.shortA > 0.01) s += `<g opacity="${o.shortA.toFixed(2)}">${screw(SPLIT_PX[0] + 45, yw, yw - GW - ST + 10, C.green)}</g>`;
  if (o.shelf > 0.01) {
    let g = `<rect x="540" y="${yw + 24}" width="290" height="100" rx="6" fill="${C.stud}" stroke="${C.studD}" stroke-width="4"/><line x1="554" y1="${yw + 74}" x2="816" y2="${yw + 74}" stroke="${C.studD}" stroke-width="2.5" opacity=".6"/><rect x="540" y="${yw}" width="290" height="24" rx="3" fill="${C.split}" stroke="${C.studD}" stroke-width="4"/>`;
    const yh = lerp(yw + 24 + SCREW_L + 6, yw + 24, o.drive);
    g += screw(SCREW_X, yh, yh - SCREW_L, C.hot);
    s += `<g opacity="${o.shelf.toFixed(2)}">${g}</g>`;
  }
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
  { n: '1', title: 'The pocket', reel: ["A pocket door doesn't swing. It slides", 'into a pocket inside the wall.'] },
  { n: '2', title: 'The track', reel: ['It hangs from wheels on a track above.', "There's no track on the floor."] },
  { n: '3', title: 'Split studs', reel: ['Thin split studs, one on each side', 'of the door, frame the pocket.'] },
  { n: '4', title: 'Keep it empty', reel: ['So that part of the wall stays empty:', 'no pipes, no wires, no outlets.'] }
];
const HOOK = [{ t: 'Where does this door', size: 62 }, { t: 'disappear to?', size: 78, gap: 8 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> look inside the wall.`, size: 40, w: 500, gap: 24 }];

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

window.REEL_LEN = 27.66;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.647, s1: 3.947, s2: 8.239, s3: 12.127, s4: 16.013, fin: 20.853, cta: 24.499, len: 27.66 };
  const pre_ = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  const pulse = 0.75 + 0.25 * Math.sin(t * 9);
  const OPEN = DX0 + TRAVEL, POPEN = PE - 2 - PDL;
  let a, sc, p;

  /* ----- the state of the picture ----- */
  const o = { x0: DX0, rev: 0, glowT: 0, glowS: 0 };
  const po = { x0: POPEN, gN: 0, gF: 0, shelf: 0, drive: 0, shortA: 0, shake: 0 };
  let planA = 0, hitA = 0;
  if (pre_) {
    // the hook: the door slides into the wall and is gone
    o.x0 = lerp(DX0, OPEN, easeInOut(seg(t, 0.1, 1.5)));
  } else if (t < T.s2) {
    // step 1: the wall board comes off, and there is the door, in its pocket. It slides out, and back in
    o.rev = easeInOut(seg(d1, 0, 0.8));
    o.x0 = lerp(OPEN, DX0, easeInOut(seg(d1, 1.0, 2.0)) - easeInOut(seg(d1, 2.3, 3.3)));
  } else if (t < T.s3) {
    // step 2: the track and the hangers. The door rolls shut and open again
    o.rev = 1;
    o.glowT = seg(d2, 0.2, 0.4) * (1 - seg(d2, 1.5, 1.8)) * pulse;
    o.x0 = lerp(OPEN, DX0, easeInOut(seg(d2, 0.5, 1.6)) - easeInOut(seg(d2, 2.2, 3.3)));
  } else if (t < T.s4) {
    // step 3: seen from above. The split studs, one on each side of the door
    o.rev = 1; o.x0 = OPEN; planA = seg(d3, 0, 0.35);
    po.gN = seg(d3, 0.4, 0.6) * (1 - seg(d3, 2.3, 2.6)) * pulse;
    po.gF = seg(d3, 1.4, 1.6) * (1 - seg(d3, 2.3, 2.6)) * pulse;
    po.x0 = lerp(POPEN, PL0, easeInOut(seg(d3, 0.5, 1.4)) - easeInOut(seg(d3, 2.6, 3.6)));
  } else if (!post) {
    // step 4: back to the front. The door fills the pocket, so nothing else can be in it
    o.rev = 1; o.x0 = OPEN; planA = 1 - seg(d4, 0, 0.35);
  } else {
    // the payoff: seen from above again. A shelf goes up on that wall with a screw that is too long; the door hits it
    o.rev = 1; o.x0 = OPEN; planA = seg(df, 0, 0.35);
    po.shelf = seg(df, 0.3, 0.6); po.drive = easeInOut(seg(df, 0.9, 1.6)); po.shortA = seg(df, 1.9, 2.1);
    const HIT = SCREW_X - 7 - PDL;
    const u = df < 3.15 ? -1 : (df - 3.15) % 1.5;
    // it slides until its back edge meets the screw, then is pulled back a little and pushed again
    po.x0 = df < 3.15 ? lerp(PL0, HIT, Math.pow(seg(df, 2.35, 3.15), 1.6)) : HIT - 46 * Math.sin(Math.PI * clamp(u / 1.5)) ** 0.7;
    hitA = df < 3.15 ? 0 : (1 - seg(u, 0.0, 0.5)) + seg(u, 1.42, 1.5);
    po.shake = df >= 3.15 && u < 0.25 ? Math.sin(u * 60) * 3 * (1 - u / 0.25) : 0;
  }
  let pic = '';
  if (planA < 0.99) pic += front(id, t, o);
  if (planA > 0.01) pic += `<g opacity="${planA.toFixed(2)}">${plan(id, t, po)}</g>`;
  pic = `<g mask="url(#topMask${id})">${pic}</g>`;

  /* ----- marks on the picture ----- */
  let ov = '';
  if (pre_) {
    const out = 1 - seg(t, T.tear0, T.s1);
    // the way it went
    ov += arrow(300, 1034, 470, 1034, seg(t, 0.05, 0.3) * out);
    { const q = easeBack(seg(t, 0.45, 0.8)); ov += badge(560, 1034, '?', 40, clamp(q * 2) * out, Math.max(0.001, q) * (1 + 0.06 * Math.sin(t * 6))); }
    [a, sc] = pop(1.0); ov += leader(196, 838, DX0 + 4, 900, a * out) + label(id, 256, 812, 'no hinges', a * out, sc, { size: 30, w: 210 });
    [a, sc] = pop(1.6); ov += label(id, 862, 1100, 'just a wall?', a * out, sc, { size: 32, w: 250, fill: C.navy, c: '#fff' });
    // the hint: look inside the wall
    const hq = seg(t, 2.3, 2.6) * out;
    if (hq > 0.01) ov += `<rect x="412" y="730" width="232" height="${FL - 730 - 40}" rx="14" fill="${C.orange}" opacity="${(hq * 0.16 * pulse).toFixed(2)}"/><rect x="412" y="730" width="232" height="${FL - 730 - 40}" rx="14" fill="none" stroke="${C.orange}" stroke-width="6" stroke-dasharray="20 14" stroke-dashoffset="${f1(-t * 40)}" opacity="${hq.toFixed(2)}"/>`;
    [a, sc] = pop(2.5); ov += label(id, 528, 1240, 'look in here', a * out, sc, { size: 30, w: 236, fill: C.orangeD, c: '#fff' });
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.2, T.s2), o2 = 1 - seg(t, T.s3 - 0.2, T.s3), o3 = 1 - seg(t, T.s4 - 0.2, T.s4), o4 = 1 - seg(t, T.fin - 0.2, T.fin);
    if (t < T.s2) {
      // step 1
      [a, sc, p] = pop(T.s1 + 0.9); if (p > 0) ov += badge(450, 800, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 0.9); ov += label(id, 572, 800, 'the pocket', a * o1, sc, { size: 30, w: 200, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s1 + 1.2); ov += arrow(600, 1034, 440, 1034, a * (1 - seg(d1, 2.0, 2.2)) * o1);
      [a, sc] = pop(T.s1 + 2.3); ov += arrow(300, 1034, 470, 1034, a * (1 - seg(d1, 3.2, 3.4)) * o1);
      [a, sc] = pop(T.s1 + 3.3); ov += span(DX0, PX1, 672, a * o1) + label(id, 388, 672, 'about 2\u00d7 the door\u2019s width', a * o1, sc, { size: 27, w: 420 });
    } else if (t < T.s3) {
      // step 2: a round window on the track and a hanger
      [a, sc] = pop(T.s2 + 0.2); ov += lens(id, o, a * o2, sc);
      const ty = LY + (TRK0 + 9 - (TRK0 + 18)) * LK;   // the middle of the track, in the window
      [a, sc, p] = pop(T.s2 + 0.5); if (p > 0) ov += badge(716, 782, '2', 30, a * o2, sc);
      [a, sc] = pop(T.s2 + 0.5); ov += leader(800, 808, LX - 92, ty - 14, a * o2) + label(id, 824, 782, 'track', a * o2, sc, { size: 32, w: 150, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s2 + 1.1); ov += leader(880, 1268, LX + 15 * LK, ty + 22, a * o2) + label(id, 866, 1294, 'wheeled hanger', a * o2, sc, { size: 28, w: 280 });
      [a, sc] = pop(T.s2 + 2.5); ov += leader(256, 1326, 256, FL - 3, a * o2) + label(id, 268, 1300, 'no floor track', a * o2, sc, { size: 28, w: 250, fill: C.green, c: '#fff' });
    } else if (t < T.s4) {
      // step 3 (seen from above)
      const sy = PY + HT - ST / 2, fy = PY - HT + ST / 2, m = SL / 2;
      [a, sc] = pop(T.s3 + 0.25); ov += label(id, 206, 700, 'seen from above', a * o3, sc, { size: 30, w: 310, fill: C.navy, c: '#fff' });
      [a, sc, p] = pop(T.s3 + 0.45); if (p > 0) ov += badge(390, 1250, '3', 30, a * o3, sc);
      [a, sc] = pop(T.s3 + 0.45); ov += leader(548, 1224, SPLIT_PX[0] + m, sy + 6, a * o3) + leader(640, 1224, SPLIT_PX[1] + m, sy + 6, a * o3) + label(id, 588, 1250, 'thin split studs', a * o3, sc, { size: 30, w: 300, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s3 + 1.45); ov += leader(548, 846, SPLIT_PX[0] + m, fy - 6, a * o3) + leader(640, 846, SPLIT_PX[1] + m, fy - 6, a * o3) + label(id, 588, 820, 'one on each side', a * o3, sc, { size: 28, w: 290 });
      [a, sc] = pop(T.s3 + 2.0); ov += leader(940, 1224, PE + 64, PY + 40, a * o3) + label(id, 930, 1250, 'regular studs', a * o3, sc, { size: 26, w: 240 });
      [a, sc] = pop(T.s3 + 1.0); ov += label(id, 280, 1100, 'the door', a * (1 - seg(d3, 2.5, 2.8)) * o3, sc, { size: 28, w: 180, fill: C.doorDD, c: '#fff' });
      [a, sc] = pop(T.s3 + 2.7); ov += arrow(300, 900, 440, 900, a * (1 - seg(d3, 3.3, 3.6)) * o3);
    } else {
      // step 4
      const zq = seg(d4, 0.4, 0.7) * o4;
      if (zq > 0.01) ov += `<rect x="420" y="730" width="226" height="${FL - 730 - 14}" rx="12" fill="none" stroke="${C.orange}" stroke-width="6" stroke-dasharray="20 14" stroke-dashoffset="${f1(-t * 30)}" opacity="${zq.toFixed(2)}"/>`;
      [a, sc, p] = pop(T.s4 + 0.5); if (p > 0) ov += badge(436, 790, '4', 30, a * o4, sc);
      [a, sc] = pop(T.s4 + 0.5); ov += label(id, 598, 790, 'keep it empty', a * o4, sc, { size: 28, w: 236, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s4 + 1.2); ov += check(742, 900, a * o4, sc) + label(id, 900, 900, 'they go here', a * o4, sc, { size: 28, w: 228, fill: C.green, c: '#fff' });
      // what cannot be there: a pipe, a cable, an outlet
      const g1 = seg(d4, 2.1, 2.3) * o4, g2 = seg(d4, 2.9, 3.1) * o4, g3 = seg(d4, 3.6, 3.8) * o4;
      if (g1 > 0.01) ov += `<rect x="470" y="${TRK1 + 4}" width="15" height="${FL - TRK1 - 8}" rx="7" fill="${C.pipeH}" stroke="#fff" stroke-width="4" opacity="${(g1 * 0.9).toFixed(2)}"/>`;
      if (g2 > 0.01) ov += `<g opacity="${(g2 * 0.95).toFixed(2)}"><path d="M424,1120 H644" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"/><path d="M424,1120 H644" fill="none" stroke="${C.cable}" stroke-width="8" stroke-linecap="round"/></g>`;
      if (g3 > 0.01) ov += `<g opacity="${(g3 * 0.95).toFixed(2)}"><rect x="566" y="1196" width="52" height="74" rx="7" fill="${C.box}" stroke="#fff" stroke-width="4"/><rect x="575" y="1205" width="34" height="56" rx="5" fill="#fff"/><rect x="585" y="1215" width="4" height="12" rx="2" fill="${C.navy}"/><rect x="594" y="1215" width="4" height="12" rx="2" fill="${C.navy}"/><rect x="585" y="1238" width="4" height="12" rx="2" fill="${C.navy}"/><rect x="594" y="1238" width="4" height="12" rx="2" fill="${C.navy}"/></g>`;
      [a, sc] = pop(T.s4 + 2.25); ov += cross(478, 930, a * o4, sc) + label(id, 300, 930, 'no pipes', a * o4, sc, { size: 28, w: 170, fill: C.hot, c: '#fff' });
      [a, sc] = pop(T.s4 + 3.05); ov += cross(534, 1120, a * o4, sc) + label(id, 300, 1066, 'no wires', a * o4, sc, { size: 28, w: 170, fill: C.hot, c: '#fff' });
      [a, sc] = pop(T.s4 + 3.75); ov += cross(592, 1233, a * o4, sc) + label(id, 300, 1202, 'no outlets', a * o4, sc, { size: 28, w: 190, fill: C.hot, c: '#fff' });
    }
  } else {
    // the payoff (seen from above)
    const yw = PY + HT + GW;
    [a, sc] = pop(T.fin + 0.25); ov += label(id, 206, 700, 'seen from above', a, sc, { size: 30, w: 310, fill: C.navy, c: '#fff' });
    [a, sc] = pop(T.fin + 0.6); ov += label(id, 940, yw + 74, 'a shelf', a, sc, { size: 26, w: 150 });
    [a, sc] = pop(T.fin + 1.6); ov += leader(SCREW_X, 1290, SCREW_X, yw + 44, a) + label(id, SCREW_X, 1316, 'screw: too long', a, sc, { size: 28, w: 280, fill: C.hot, c: '#fff' });
    [a, sc] = pop(T.fin + 2.0); ov += leader(360, 1226, SPLIT_PX[0] + 45 - 14, yw + 14, a) + label(id, 280, 1250, 'short screw', a, sc, { size: 26, w: 210, fill: C.green, c: '#fff' });
    if (df >= 3.15) {
      const q = seg(df, 3.15, 3.4);
      ov += burst(SCREW_X, PY + DT + 2, hitA, 0.7 + 0.5 * hitA);
      ov += cross(628, 836, clamp(q * 2), Math.max(0.001, easeBack(q))) + label(id, 794, 836, 'hits the door', clamp(q * 2), Math.max(0.001, easeBack(q)), { size: 28, w: 240, fill: C.hot, c: '#fff' });
    }
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 21 ? 58 : s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: Math.max(...s.reel.map(x => x.length)) > 37 ? 42 : 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `That's why a screw that's too long,`, size: 46 }, { raw: `<tspan fill="${C.hint}">in that wall,</tspan>`, size: 56, gap: 18 }, { raw: `<tspan fill="${C.hint}">can hit the door.</tspan>`, size: 56, gap: 8 }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const s2 = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-75" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-75" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${s2})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-120" width="820" height="200" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-52" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a remodeler</text>
      <text x="-244" y="0" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow ${HANDLE}</text>
      <text x="-244" y="46" font-family="${FONT}" font-weight="500" font-size="32" fill="${C.hint}">on ${PAGES}</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pic + ov + cards + (t < T.cta ? pagesPill() : '') + cta;
  stage(W, H, inner, id);
};
