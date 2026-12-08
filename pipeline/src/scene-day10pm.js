/* The Section Cut — Day 10 PM scene: How stairs are laid out (rise and run). Measure the total rise, divide by the tallest riser
   allowed and round up to get the number of risers, divide again to get the exact riser; one tread fewer than risers
   (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. One picture: a short flight of stairs cut open from the side, between a lower floor
   (a slab) and an upper floor (framed). The example: total rise 45 in, 6 risers of 7 1/2 in, 5 treads of 10 in.
   The steps are drawn to that proportion (88 px rise, 118 px run). Everything that matters stays above y = 1620;
   below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA', steel: '#2B3147',
  wood: '#CB9257', woodD: '#A8733D', woodL: '#DDAA72',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993', osb: '#D3A862',
  room: '#F6EFE4', roomD: '#E9DFD0', board: '#E3E7EC', boardD: '#BFC6D0', riser: '#F7F4EE',
  grass: '#6CBF4B', grassD: '#4E9E33', slate: '#4A546B',
  hot: '#FF4B2B', green: '#2FB673', greenL: '#5FE0A0',
  gravelBg: '#56617A', stoneE: '#7C8799'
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

/* ---------- geometry: 45 in of total rise, 6 risers of 7 1/2 in, 5 treads of 10 in ---------- */
const LF = 1490;                 // the top of the lower floor
const RISE = 88, RUN = 118, N = 6;
const UF = LF - RISE * N;        // the top of the upper floor (962)
const X0 = 250;                  // the face of the first riser
const X1 = X0 + RUN * (N - 1);   // the face of the last riser: the edge of the upper floor (840)
const TT = 20, RT = 10, NOSE = 16;   // tread thickness, riser board, nosing
const ty = k => LF - RISE * k;   // the top of tread k (0 = the lower floor, 6 = the upper floor)
const rx = k => X0 + RUN * (k - 1);  // the face of riser k (1..6)
const nose = k => rx(k) - RT - NOSE; // the front edge of tread k
const BX = 110;                  // the measuring bar
const SF = 22, JD = 146;         // the upper floor: subfloor and joist

const SPECKS = (() => { const r = rng(61), out = []; for (let i = 0; i < 420; i++) out.push({ x: r() * 1080, y: LF + 12 + r() * 40, r: 1.6 + r() * 2.8, l: r() > 0.5 }); return out; })();
const GRAVEL = pack(33, 2200, 5, 9, [-10, LF + 60, 1090, LF + 104], (x, y, r) => y > LF + 62 + r && y < LF + 102 - r);
const PEBBLES = (() => { const r = rng(7), out = []; for (let i = 0; i < 150; i++) out.push({ x: r() * 1080, y: LF + 130 + r() * 300, r: 2.5 + r() * 6.5, l: r() > 0.5 }); return out; })();

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="720" fill="#000"/><rect x="-100" y="620" width="1300" height="80" fill="url(#fade${id})"/><rect x="-100" y="700" width="1300" height="1500" fill="#fff"/></mask>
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
function check(x, y, a, sc, r = 28) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${(sc * r / 28).toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="33" fill="#fff"/><circle r="28" fill="${C.green}"/><path d="M-13,1 L-4,10 L13,-9" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}
/* a small numbered dot */
function num(x, y, n, a, sc, fill) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="21" fill="${fill ?? '#fff'}" stroke="${fill ? '#fff' : C.navy}" stroke-width="3.5"/><text x="0" y="9" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="25" fill="${fill ? '#fff' : C.navy}">${n}</text></g>`;
}
/* a measuring bar with a tick at each end: vertical (x, y0..y1) or horizontal (y, x0..x1) */
function vbar(x, y0, y1, a, w = 7) {
  if (a <= 0.01) return '';
  const d = `M${f1(x)},${f1(y0)} L${f1(x)},${f1(y1)} M${f1(x - 15)},${f1(y0)} L${f1(x + 15)},${f1(y0)} M${f1(x - 15)},${f1(y1)} L${f1(x + 15)},${f1(y1)}`;
  return `<g opacity="${a.toFixed(2)}" fill="none" stroke-linecap="round"><path d="${d}" stroke="#fff" stroke-width="${w + 6}"/><path d="${d}" stroke="${C.orange}" stroke-width="${w}"/></g>`;
}
function hbar(y, x0, x1, a) {
  if (a <= 0.01) return '';
  const d = `M${f1(x0)},${y} L${f1(x1)},${y} M${f1(x0)},${y - 17} L${f1(x0)},${y + 17} M${f1(x1)},${y - 17} L${f1(x1)},${y + 17}`;
  return `<g opacity="${a.toFixed(2)}" fill="none" stroke-linecap="round"><path d="${d}" stroke="#fff" stroke-width="13"/><path d="${d}" stroke="${C.orange}" stroke-width="7"/></g>`;
}
/* a dashed level line */
function dash(x0, x1, y, a, strong) {
  if (a <= 0.01 || Math.abs(x1 - x0) < 2) return '';
  return `<g opacity="${a.toFixed(2)}"><line x1="${f1(x0)}" y1="${y}" x2="${f1(x1)}" y2="${y}" stroke="#fff" stroke-width="${strong ? 9 : 7}" stroke-linecap="round"/><line x1="${f1(x0)}" y1="${y}" x2="${f1(x1)}" y2="${y}" stroke="${strong ? C.navy : C.slate}" stroke-width="${strong ? 5 : 3.5}" stroke-dasharray="${strong ? '16 12' : '10 10'}"/></g>`;
}
/* the sum, on a white panel. cap: small line; big and sub: SVG text content (tspans allowed) */
function mathPanel(id, a, sc, cap, big, sub) {
  if (a <= 0.01) return '';
  const x = 50, y = 676, w = 540, h = 200;
  return `<g transform="translate(${x + w / 2},${y + h / 2}) scale(${sc.toFixed(3)}) translate(${-w / 2},${-h / 2})" opacity="${a.toFixed(2)}"><rect width="${w}" height="${h}" rx="32" fill="#fff" filter="url(#shadow${id})"/><rect x="26" y="30" width="10" height="${h - 60}" rx="5" fill="${C.orange}"/>
    <text x="56" y="52" font-family="${FONT}" font-weight="500" font-size="28" fill="${C.slate}">${cap}</text>
    <text x="56" y="122" font-family="${FONT}" font-weight="700" font-size="66" fill="${C.navy}" letter-spacing="-1">${big}</text>
    <text x="56" y="172" font-family="${FONT}" font-weight="700" font-size="34" fill="${C.orangeD}">${sub}</text></g>`;
}

/* ---------- the picture ---------- */
const ROOM = (() => {
  let s = `<rect x="-20" y="480" width="1120" height="${LF - 480}" fill="${C.room}"/>`;
  // the room under the upper floor
  s += `<rect x="${X1 + 40}" y="${UF + SF + JD + 12}" width="300" height="${LF - UF - SF - JD - 12}" fill="${C.roomD}"/>`;
  // baseboards
  s += `<rect x="-20" y="${LF - 38}" width="1120" height="32" fill="#fff"/><rect x="-20" y="${LF - 42}" width="1120" height="5" fill="${C.roomD}"/><rect x="-20" y="${LF - 7}" width="1120" height="8" fill="${C.woodD}" opacity="0.5"/>`;
  s += `<rect x="${X1 + 20}" y="${UF - 38}" width="300" height="32" fill="#fff"/><rect x="${X1 + 20}" y="${UF - 42}" width="300" height="5" fill="${C.roomD}"/>`;
  // a plant on the upper floor
  s += `<g transform="translate(128,${UF - 772})"><path d="M900,720 q-34,-50 -12,-108 q26,52 12,108 M900,720 q-4,-70 34,-112 q4,62 -34,112 M900,720 q-52,-22 -66,-74 q46,16 66,74" fill="${C.grass}"/><path d="M872,716 h56 l-8,56 h-40 z" fill="${C.orange}"/><rect x="868" y="708" width="64" height="14" rx="4" fill="${C.orangeD}"/></g>`;
  return s;
})();
const FLOORS = (() => {
  // the lower floor: a slab on gravel on soil
  let s = `<rect x="-20" y="${LF + 60}" width="1120" height="600" fill="${C.soil}"/>`;
  for (const p of PEBBLES) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`;
  s += `<rect x="-20" y="${LF + 60}" width="1120" height="44" fill="${C.gravelBg}"/>` + stones(GRAVEL);
  s += `<rect x="-20" y="${LF}" width="1120" height="60" fill="${C.concrete}"/>` + SPECKS.map(p => `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.concreteL : C.concreteD}"/>`).join('') + `<rect x="-20" y="${LF}" width="1120" height="7" fill="${C.concreteL}"/><rect x="-20" y="${LF + 57}" width="1120" height="4" fill="${C.concreteD}"/>`;
  // the upper floor: a joist, the header at the stair opening, the subfloor, the ceiling below, the wall under the header
  const jy = UF + SF;
  s += `<rect x="${X1 + 40}" y="${jy}" width="300" height="${JD}" fill="${C.pine}"/>`;
  for (let i = 0; i < 4; i++) s += `<path d="M${X1 + 46},${jy + 26 + i * 34} q70,${i % 2 ? 10 : -10} 140,0 t140,0" fill="none" stroke="${C.pineD}" stroke-width="3" opacity="0.45"/>`;
  s += `<rect x="${X1 + 40}" y="${jy + JD}" width="300" height="12" fill="${C.board}"/><rect x="${X1 + 40}" y="${jy + JD + 9}" width="300" height="3" fill="${C.boardD}"/>`;
  s += `<rect x="${X1}" y="${jy + JD}" width="40" height="${LF - jy - JD}" fill="${C.pine}"/><rect x="${X1}" y="${jy + JD}" width="40" height="18" fill="${C.pineL}" stroke="${C.pineD}" stroke-width="3"/><rect x="${X1}" y="${LF - 18}" width="40" height="18" fill="${C.pineL}" stroke="${C.pineD}" stroke-width="3"/><rect x="${X1 + 40}" y="${jy + JD + 12}" width="11" height="${LF - jy - JD - 12}" fill="${C.board}"/><rect x="${X1 + 48}" y="${jy + JD + 12}" width="3" height="${LF - jy - JD - 12}" fill="${C.boardD}"/>`;
  s += `<rect x="${X1}" y="${jy}" width="40" height="${JD}" fill="${C.pineL}" stroke="${C.pineD}" stroke-width="4"/><path d="M${X1 + 3},${jy + 3} L${X1 + 37},${jy + JD - 3} M${X1 + 37},${jy + 3} L${X1 + 3},${jy + JD - 3}" stroke="${C.pineD}" stroke-width="3" opacity="0.7"/>`;
  s += `<rect x="${X1}" y="${UF}" width="340" height="${SF}" fill="${C.osb}"/><rect x="${X1}" y="${UF}" width="340" height="5" fill="${C.pineL}"/><rect x="${X1}" y="${UF + SF - 3}" width="340" height="3" fill="${C.pineD}" opacity="0.6"/>`;
  return s;
})();
const STRINGER = (() => {
  const D = 96, pts = [[X0, LF]];
  for (let k = 1; k <= 5; k++) pts.push([rx(k), ty(k) + TT], [rx(k + 1), ty(k) + TT]);
  pts.push([X1, ty(5) + TT + D], [rx(2) + (ty(1) + TT + D - LF) * RUN / RISE, LF]);
  return `<polygon points="${ptsStr(pts)}" fill="${C.pine}" stroke="${C.pineD}" stroke-width="4" stroke-linejoin="round"/>`;
})();
const GHOST = (() => {
  const pts = [[rx(1) - RT, LF]];
  for (let k = 1; k <= 5; k++) pts.push([rx(k) - RT, ty(k)], [rx(k + 1) - RT, ty(k)]);
  pts.push([rx(6) - RT, UF]);
  return `<polyline points="${ptsStr(pts)}" fill="none" stroke="${C.navy}" stroke-width="5" stroke-dasharray="14 12" stroke-linejoin="round"/>`;
})();
/* riser k (1..6) and tread k (1..5; 6 is the nosing of the upper floor) */
function riserSvg(k) { const y0 = ty(k) + (k === 6 ? SF : TT), y1 = ty(k - 1); return `<rect x="${rx(k) - RT}" y="${y0}" width="${RT}" height="${y1 - y0}" fill="${C.riser}" stroke="${C.boardD}" stroke-width="3"/>`; }
function treadSvg(k, hi = 0) {
  const x = nose(k), w = (k === 6 ? X1 + 6 : rx(k + 1) - RT) - x, h = k === 6 ? SF : TT;
  let s = `<rect x="${x}" y="${ty(k)}" width="${w}" height="${h}" rx="7" fill="${k === 6 ? C.osb : C.wood}" stroke="${C.woodD}" stroke-width="3"/><rect x="${x + 6}" y="${ty(k) + 3}" width="${w - 12}" height="4" rx="2" fill="${k === 6 ? C.pineL : C.woodL}"/>`;
  if (hi > 0.01) s += `<rect x="${x - 3}" y="${ty(k) - 3}" width="${w + 6}" height="${h + 6}" rx="9" fill="none" stroke="${C.orange}" stroke-width="9" opacity="${(0.95 * hi).toFixed(2)}"/>`;
  return s;
}
/* o: {str: the stringer 0..1, st:[..6] each step 0..1 (its riser and tread), hi:[..6] tread highlight, ghost} */
function stairs(o) {
  let s = '';
  if (o.ghost > 0.01) s += `<g opacity="${o.ghost.toFixed(2)}">${GHOST}</g>`;
  if (o.str > 0.01) s += `<g opacity="${o.str.toFixed(2)}">${STRINGER}</g>`;
  for (let k = 1; k <= 6; k++) {
    const p = o.st[k - 1]; if (p <= 0.01) continue;
    s += `<g opacity="${clamp(p * 1.6).toFixed(2)}">${riserSvg(k)}<g transform="translate(0,${f1(-18 * (1 - easeOut(p)))})">${treadSvg(k, o.hi[k - 1])}</g></g>`;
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
  { n: '1', title: 'Total rise', reel: ['Measure floor to floor.', 'Here: 45 inches.'] },
  { n: '2', title: 'Divide by 7¾ in', reel: ['The tallest riser allowed.', 'Round up: 6 risers.'] },
  { n: '3', title: 'Divide again', reel: ['45 ÷ 6: each riser is', 'exactly 7½ inches.'] },
  { n: '4', title: 'One fewer tread', reel: ['5 treads, each at least', '10 inches deep.'] }
];
const HOOK = [{ t: 'Why is every step', size: 62 }, { t: 'the same height?', size: 80, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it's one division.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29.73;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.857, s1: 4.207, s2: 8.453, s3: 13.678, s4: 18.583, fin: 22.835, cta: 26.697, len: 29.73 };
  const pre = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  const fa = v => v.toFixed(2);
  let a, sc, p;

  /* ----- the stairs ----- */
  const B0 = 2.3, BS = 0.24;                              // step 3: when the steps start to appear, and the beat between them
  const o = { str: 1, st: [1, 1, 1, 1, 1, 1], hi: [0, 0, 0, 0, 0, 0], ghost: 0 };
  if (pre) {
    const out = 1 - seg(t, T.tear0, T.s1 - 0.02);
    o.str = out; o.st = o.st.map(() => out); o.ghost = 0.3 * (1 - out);
  } else if (t < T.s3 + B0 - 0.3) { o.str = 0; o.st = o.st.map(() => 0); o.ghost = 0.3; }
  else if (t < T.s4) {
    o.str = seg(d3, B0 - 0.3, B0 + 0.1); o.ghost = 0.3 * (1 - seg(d3, B0 + BS * 5, B0 + BS * 5 + 0.4));
    o.st = o.st.map((_, i) => seg(d3, B0 + BS * i, B0 + BS * i + 0.3));
  } else if (!post) {
    o.hi = o.hi.map((_, i) => (i < 5 ? seg(d4, 0.3 + i * 0.2, 0.45 + i * 0.2) * (1 - seg(d4, 1.9, 2.3)) : 0));
  } else {
    o.hi = o.hi.map((_, i) => seg(df, 0.5 + i * 0.14, 0.6 + i * 0.14) * (1 - seg(df, 0.9 + i * 0.14, 1.3 + i * 0.14)));
  }
  const pic = `<g mask="url(#topMask${id})">${ROOM}${FLOORS}${stairs(o)}</g>`;

  /* ----- marks ----- */
  let ov = '';
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.25);
    for (let k = 1; k <= 6; k++) { const q = seg(t, 0.3 + k * 0.16, 0.5 + k * 0.16), pu = 0.8 + 0.2 * Math.sin((t - k * 0.16) * 7); ov += vbar(nose(k) - 36, ty(k) + 7, ty(k - 1) - 7, qa * q * pu); }
    [a, sc] = pop(1.7); ov += label(id, 300, 800, 'same, same, same...', a * qa, sc, { size: 34, w: 420 });
    { const q = easeBack(seg(t, 2.4, 2.75)), pulse = 1 + 0.07 * Math.sin(t * 6); ov += badge(566, 800, '?', 34, fa(qa * clamp(q * 2)), (Math.max(0.001, q) * pulse).toFixed(3)); }
  } else {
    /* the total rise: a bar from floor to floor, and the level of the upper floor */
    const g = easeInOut(seg(d1, 0.5, 1.6));
    ov += dash(nose(6), lerp(nose(6), BX - 26, easeInOut(seg(d1, 1.2, 1.8))), UF, seg(d1, 1.2, 1.35), true);
    if (g > 0.01) ov += vbar(BX, lerp(LF, UF, g), LF, 1, 9);
    [a, sc] = pop(T.s1 + 2.5); ov += label(id, 140, 920, '45 in', a, sc, { size: 32, w: 136, fill: C.orangeD, c: '#fff' });
    // the step badge
    { const n = t < T.s2 ? '1' : t < T.s3 ? '2' : t < T.s4 ? '3' : '4', b0 = [T.s1 + 0.3, T.s2, T.s3, T.s4][+n - 1], q = seg(t, b0, b0 + 0.3);
      if (!post && q > 0) ov += badge(262, 920, n, 30, fa(clamp(q * 2) * (1 - seg(t, T.fin - 0.2, T.fin))), Math.max(0.6, easeBack(q)).toFixed(3)); }
    if (t < T.s2 + 0.2) {
      const o1 = 1 - seg(t, T.s2 - 0.2, T.s2);
      [a, sc] = pop(T.s1 + 0.3); ov += label(id, 590, LF + 31, 'lower floor', a * o1, sc, { size: 28, w: 220 });
      [a, sc] = pop(T.s1 + 0.7); ov += label(id, 966, UF + SF + JD / 2, 'upper floor', a * o1, sc, { size: 28, w: 216 });
      [a, sc] = pop(T.s1 + 1.7); ov += label(id, 410, 1060, 'total rise: floor to floor', a * o1, sc, { size: 28, w: 420 });
    }
    /* step 2: the bar is divided into six */
    if (t >= T.s2) {
      for (let k = 1; k <= 5; k++) { const q = seg(d2, 3.7 + k * 0.1, 3.85 + k * 0.1); if (q > 0) ov += `<g opacity="${fa(q)}" fill="none" stroke-linecap="round"><path d="M${BX - 17},${ty(k)} L${BX + 17},${ty(k)}" stroke="#fff" stroke-width="15"/><path d="M${BX - 17},${ty(k)} L${BX + 17},${ty(k)}" stroke="${C.orange}" stroke-width="9"/></g>`; }
      for (let k = 1; k <= 6; k++) { [a, sc] = pop(T.s2 + 3.75 + k * 0.1); ov += num(54, ty(k) + RISE / 2, k, a, sc); }
    }
    /* step 3: a level line at every division, then the steps and their height */
    if (t >= T.s3) {
      const og = 1 - seg(d4, 0, 0.3);
      for (let k = 1; k <= 5; k++) ov += dash(BX + 24, lerp(BX + 24, nose(k), easeOut(seg(d3, 1.1 + k * 0.1, 1.6 + k * 0.1))), ty(k), seg(d3, 1.1 + k * 0.1, 1.2 + k * 0.1) * og, false);
      for (let k = 1; k <= 6; k++) { [a, sc] = pop(T.s3 + B0 + BS * (k - 1) + 0.15); ov += label(id, rx(k) - 70, ty(k) + RISE / 2 + (k === 1 ? 0 : 4), '7½', a * og, sc, { size: 26, w: 72, fill: C.orangeD, c: '#fff' }); }
    }
    /* step 4: the treads */
    if (t >= T.s4 && !post) {
      for (let k = 1; k <= 5; k++) { [a, sc] = pop(T.s4 + 0.3 + (k - 1) * 0.2); ov += num(rx(k) + RUN / 2 - RT - 8, ty(k) - 34, k, a, sc, C.navy); }
      [a, sc] = pop(T.s4 + 1.3); ov += leader(846, 926, 892, UF - 2, a) + label(id, 690, 916, 'top step = the floor', a, sc, { size: 26, w: 318 });
      [a, sc] = pop(T.s4 + 2.4); ov += hbar(ty(3) - 86, nose(3), nose(4), a) + label(id, (nose(3) + nose(4)) / 2, ty(3) - 136, '10 in. min', a, sc, { size: 28, w: 196, fill: C.orangeD, c: '#fff' });
    }
    if (post) {
      for (let k = 1; k <= 6; k++) { [a, sc] = pop(T.fin + 0.55 + (k - 1) * 0.14); ov += check(k === 6 ? X1 + 70 : rx(k) + RUN / 2 - RT - 8, ty(k) - 38, a, sc, 24); }
      [a, sc] = pop(T.fin + 1.6); ov += label(id, 320, 800, 'every riser: 7½ in', a, sc, { size: 34, w: 400, fill: C.green, c: '#fff' });
    }
    /* the sum */
    const P = (a0, b0, cap, big, sub) => { const i = seg(t, a0, a0 + 0.3), q = seg(t, b0 - 0.2, b0); ov += mathPanel(id, clamp(i * 2) * (1 - q), lerp(0.94, 1, easeOut(i)), cap, big, sub); };
    if (t >= T.s2 && t < T.s3) P(T.s2 + 0.25, T.s3, 'tallest riser allowed: 7¾ in', `45 ÷ 7¾<tspan fill-opacity="${fa(seg(d2, 2.5, 2.8))}"> = 5.8</tspan>`, `<tspan fill-opacity="${fa(seg(d2, 3.6, 3.9))}">round up: 6 risers</tspan>`);
    if (t >= T.s3 && t < T.s4) P(T.s3, T.s4, 'total rise ÷ number of risers', `<tspan fill-opacity="${fa(seg(d3, 0.5, 0.8))}">45 ÷ 6</tspan><tspan fill-opacity="${fa(seg(d3, 2.4, 2.7))}"> = 7½ in</tspan>`, `<tspan fill-opacity="${fa(seg(d3, 3.0, 3.3))}">every riser, exactly</tspan>`);
    if (t >= T.s4 && !post) P(T.s4, T.fin + 0.2, 'the upper floor is the top step', `6 − 1 = <tspan fill-opacity="${fa(seg(d4, 1.5, 1.8))}">5 treads</tspan>`, `<tspan fill-opacity="${fa(seg(d4, 2.4, 2.7))}">each at least 10 in deep</tspan>`);
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `Divide first, then cut.`, size: 56 }, { raw: `<tspan fill="${C.hint}">Every step comes out the same.</tspan>`, size: 50, gap: 18 }], { center: true, pad: 50 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const s2 = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1590) scale(${s2})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a builder</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pic + ov + cards + cta;
  stage(W, H, inner, id);
};
