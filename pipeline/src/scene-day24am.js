/* The Section Cut — Day 24 AM scene: Why skyscrapers use revolving doors. In winter, warm air inside rises and leaks out
   near the top; that pulls cold air in at the bottom, through the lobby; so a swing door is hard to pull open, and a cold
   draft rushes in; a revolving door is always closed, and inside and outside never connect directly; a swing door can let
   in up to eight times more air, so take the revolving door (runs in the browser page, reel only).
   UI pieces (card, badge, stage, pill, CTA) are the same as scene-day23pm.js; the illustration is new.
   Drawn in screen coordinates, 1080x1920. Two pictures. At the right, a tall building cut through, in winter: floors, a
   shaft in the middle, a lobby with its door in the left wall, at street level. At the left, a round window that looks
   down on that door from above: a revolving door (the opening, step 4 and the payoff) or a swing door (step 3).
   Not to scale. Everything that matters stays above y = 1620, and nothing that moves or is labelled sits under the pill
   (x 48 to 532, y 1378 to 1470): the street is at 1366 and the ground under the pill is drawn plain. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA',
  slate: '#3A4462', slateL: '#5B6688', metal: '#C9CFDA', metalD: '#8792A8', metalL: '#E3E7EE',
  hot: '#FF4B2B', green: '#2FB673', cold: '#2E7FD9', coldL: '#8CC2F5',
  room: '#FFF4DE', roomD: '#F1DFBD', shaft: '#E7ECF4', glass: '#8FD3F4', glassD: '#4FA9D6',
  snow: '#FFFFFF', snowD: '#DCEBF7', pave: '#C9D2DE', paveL: '#E8F0F7', lobbyFl: '#F6E7C8', lobbyFlD: '#E5D0A6',
  trunk: '#8A5A2B', pine: '#3F8F63', pineD: '#2F7350', coat: '#E0703E', coat2: '#7B5EA7', skin: '#F2C9A0', hair: '#4A2F1B'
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
const mod = (v, m) => ((v % m) + m) % m;
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (c1, c2, t) => { const a = hex(c1), b = hex(c2); return '#' + a.map((v, i) => Math.round(lerp(v, b[i], clamp(t))).toString(16).padStart(2, '0')).join(''); };
const RAD = Math.PI / 180;

/* ---------- geometry (screen coordinates) ---------- */
const GY = 1366;                         // the street
const TX0 = 600, TX1 = 1000, TT = 690;   // the tower: its walls and its roof
const LOB = 1246;                        // the lobby ceiling
const NF = 11, FH = (LOB - TT) / NF;     // the floors above the lobby
const SX0 = 768, SX1 = 832, SXM = 800;   // the shaft
const DT = 1270, DM = 1318;              // the door in the left wall: its top, its middle
const LX = 286, LY = 1010, LR = 215;     // the round window

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <linearGradient id="warm${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8A5B" stop-opacity=".42"/><stop offset=".7" stop-color="#FFB37A" stop-opacity=".12"/><stop offset="1" stop-color="#FFB37A" stop-opacity="0"/></linearGradient>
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
/* an arrow from (x0,y0) to (x1,y1), the head at (x1,y1). k: its size */
function arrow(x0, y0, x1, y1, a, col = C.orange, k = 1) {
  if (a <= 0.01) return '';
  const L = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI, hx = L - 30 * k;
  if (L < 34 * k) return '';
  return `<g opacity="${a.toFixed(2)}" transform="translate(${f1(x0)},${f1(y0)}) rotate(${ang.toFixed(2)})"><line x1="0" y1="0" x2="${f1(hx)}" y2="0" stroke="#fff" stroke-width="${18 * k}" stroke-linecap="round"/><polygon points="${f1(L + 5 * k)},0 ${f1(hx - 4 * k)},${-25 * k} ${f1(hx - 4 * k)},${25 * k}" fill="#fff" stroke="#fff" stroke-width="${7 * k}" stroke-linejoin="round"/><line x1="0" y1="0" x2="${f1(hx)}" y2="0" stroke="${col}" stroke-width="${10 * k}" stroke-linecap="round"/><polygon points="${f1(L + 3 * k)},0 ${f1(hx - 2 * k)},${-21 * k} ${f1(hx - 2 * k)},${21 * k}" fill="${col}"/></g>`;
}
/* one chevron of moving air at (x,y), pointing along ang (degrees) */
function chev(x, y, ang, col, a, s = 13) {
  if (a <= 0.02) return '';
  return `<g transform="translate(${f1(x)},${f1(y)}) rotate(${ang})" opacity="${a.toFixed(2)}"><polyline points="${-s},${-s} 0,0 ${-s},${s}" fill="none" stroke="#fff" stroke-width="${f1(s * 0.95)}" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${-s},${-s} 0,0 ${-s},${s}" fill="none" stroke="${col}" stroke-width="${f1(s * 0.54)}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}
/* a stream of chevrons from (x0,y0) to (x1,y1). col: a colour, or a function of how far along (0 to 1) */
function stream(x0, y0, x1, y1, t, col, a, o = {}) {
  if (a <= 0.02) return '';
  const L = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0) / RAD, gap = o.gap ?? 62, sp = o.sp ?? 110, n = Math.ceil(L / gap);
  let s = '';
  for (let i = 0; i < n; i++) {
    const d = mod(t * sp + i * gap + (o.ph ?? 0), n * gap); if (d > L) continue;
    const u = d / L, e = Math.min(seg(d, 0, 26), 1 - seg(d, L - 26, L));
    s += chev(lerp(x0, x1, u), lerp(y0, y1, u), ang.toFixed(1), typeof col === 'function' ? col(u) : col, a * e, o.s ?? 13);
  }
  return s;
}

/* ---------- the picture ---------- */
function speckle(r, x0, y0, w, h, n) {
  let s = '';
  for (let i = 0; i < n; i++) s += `<circle cx="${f1(x0 + r() * w)}" cy="${f1(y0 + r() * h)}" r="${f1(1.5 + r() * 3)}" fill="${r() > 0.5 ? C.concreteD : C.concreteL}"/>`;
  return s;
}
/* the ground, the street in snow, a lamp and a tree */
const GROUND = (() => {
  const r = rng(2401); let s = '';
  s += `<rect x="-40" y="${GY}" width="1160" height="700" fill="${C.soil}"/>`;
  s += `<path d="M-40,1700 Q260,1660 560,1700 T1120,1690 V1990 H-40 Z" fill="${C.soilD}" opacity=".5"/>`;
  for (let i = 0; i < 200; i++) {
    const x = -20 + r() * 1120, y = GY + 40 + r() * 600, rr = 2.5 + r() * 6, lt = r() > 0.5;
    if ((x < 580 && y < 1520) || (x > TX0 - 50 && x < TX1 + 50 && y < GY + 80)) continue;
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="${lt ? C.soilL : C.soilD}" opacity=".75"/>`;
  }
  for (const [x, y, a, b] of [[180, 1720, 46, 24], [840, 1770, 60, 30], [960, 1570, 34, 18], [430, 1830, 52, 26], [700, 1650, 30, 16]]) s += `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="#7C776E" opacity=".55"/>`;
  // the foundation under the tower
  s += `<rect x="${TX0 - 22}" y="${GY - 2}" width="${TX1 - TX0 + 44}" height="52" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>` + speckle(r, TX0 - 14, GY + 4, TX1 - TX0 + 28, 40, 40);
  // the pavement, and snow on it
  s += `<rect x="-40" y="${GY - 4}" width="${TX0 + 18}" height="16" fill="${C.pave}"/><rect x="${TX1 + 22}" y="${GY - 4}" width="140" height="16" fill="${C.pave}"/>`;
  s += `<path d="M-40,${GY + 2} V${GY - 10} Q40,${GY - 18} 120,${GY - 11} T300,${GY - 12} T470,${GY - 9} L${TX0 - 44},${GY - 6} V${GY + 2} Z" fill="${C.snow}" stroke="${C.snowD}" stroke-width="2"/>`;
  s += `<path d="M${TX1 + 4},${GY + 2} V${GY - 9} Q${TX1 + 40},${GY - 17} 1120,${GY - 10} V${GY + 2} Z" fill="${C.snow}" stroke="${C.snowD}" stroke-width="2"/>`;
  return s;
})();
const STREET = (() => {
  // a street lamp
  const x = 30, h = 186;
  return `<rect x="${x}" y="${GY - h}" width="9" height="${h - 6}" fill="${C.slate}"/><path d="M${x + 4},${GY - h} q0,-26 34,-26 h14" fill="none" stroke="${C.slate}" stroke-width="8" stroke-linecap="round"/><rect x="${x + 42}" y="${GY - h - 32}" width="36" height="14" rx="5" fill="${C.slate}"/><ellipse cx="${x + 60}" cy="${GY - h - 14}" rx="15" ry="7" fill="${C.hint}"/><rect x="${x - 8}" y="${GY - 16}" width="25" height="12" rx="3" fill="${C.slate}"/>`;
})();
/* the tower, cut through */
const TOWER = (() => {
  const r = rng(2402), W = TX1 - TX0; let s = '';
  s += `<rect x="${TX0}" y="${TT}" width="${W}" height="${GY - TT}" fill="${C.room}"/>`;
  // the lobby floor and ceiling
  s += `<rect x="${TX0}" y="${LOB}" width="${W}" height="${GY - LOB}" fill="#FFF8EA"/>`;
  // rooms: a desk or a plant on most floors
  for (let k = 0; k < NF; k++) {
    const y1 = TT + (k + 1) * FH - 4;
    for (const [x0, x1] of [[TX0 + 16, SX0 - 16], [SX1 + 16, TX1 - 16]]) {
      const q = r(), x = x0 + 14 + r() * (x1 - x0 - 70);
      if (q < 0.55) s += `<rect x="${f1(x)}" y="${f1(y1 - 19)}" width="40" height="5" rx="2" fill="${C.slateL}"/><rect x="${f1(x + 3)}" y="${f1(y1 - 14)}" width="4" height="14" fill="${C.slateL}"/><rect x="${f1(x + 33)}" y="${f1(y1 - 14)}" width="4" height="14" fill="${C.slateL}"/><rect x="${f1(x + 12)}" y="${f1(y1 - 32)}" width="17" height="12" rx="2" fill="${C.navy2}"/>`;
      else if (q < 0.8) s += `<rect x="${f1(x + 8)}" y="${f1(y1 - 12)}" width="14" height="12" rx="2" fill="${C.coat}"/><ellipse cx="${f1(x + 15)}" cy="${f1(y1 - 21)}" rx="11" ry="11" fill="${C.pine}"/>`;
      else s += `<rect x="${f1(x)}" y="${f1(y1 - 30)}" width="30" height="30" rx="3" fill="${C.roomD}" stroke="${C.slateL}" stroke-width="2.5"/><line x1="${f1(x)}" y1="${f1(y1 - 15)}" x2="${f1(x + 30)}" y2="${f1(y1 - 15)}" stroke="${C.slateL}" stroke-width="2.5"/>`;
    }
  }
  // the warm air inside: warmer toward the top
  s += `<rect x="${TX0}" y="${TT}" width="${W}" height="${GY - TT}" fill="url(#warmr)"/>`;
  // the shaft, open from the lobby to the roof
  s += `<rect x="${SX0}" y="${TT - 34}" width="${SX1 - SX0}" height="${LOB - TT + 34}" fill="${C.shaft}"/>`;
  for (const x of [SX0 + 14, SX1 - 14]) s += `<line x1="${x}" y1="${TT - 28}" x2="${x}" y2="${LOB - 4}" stroke="${C.metal}" stroke-width="3" stroke-dasharray="3 9"/>`;
  // the floors
  for (let k = 1; k <= NF; k++) { const y = TT + k * FH; s += `<rect x="${TX0}" y="${f1(y - 4)}" width="${SX0 - TX0}" height="8" fill="${C.slate}"/><rect x="${SX1}" y="${f1(y - 4)}" width="${TX1 - SX1}" height="8" fill="${C.slate}"/>`; }
  s += `<line x1="${SX0}" y1="${TT - 34}" x2="${SX0}" y2="${LOB + 4}" stroke="${C.slate}" stroke-width="6"/><line x1="${SX1}" y1="${TT - 34}" x2="${SX1}" y2="${LOB + 4}" stroke="${C.slate}" stroke-width="6"/>`;
  // the room on the roof over the shaft, with a vent in it
  s += `<path d="M${SX0 - 22},${TT} V${TT - 40} H${SX1 + 22} V${TT}" fill="none" stroke="${C.slate}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<rect x="${SX0 - 22}" y="${TT - 43}" width="${SX1 - SX0 + 44}" height="8" rx="2" fill="${C.slate}"/>`;
  // the roof and the outside walls: glass, with a band at each floor
  s += `<rect x="${TX0 - 8}" y="${TT - 6}" width="${SX0 - 14 - TX0}" height="12" rx="2" fill="${C.slate}"/><rect x="${SX1 + 22}" y="${TT - 6}" width="${TX1 + 8 - SX1 - 22}" height="12" rx="2" fill="${C.slate}"/>`;
  s += `<rect x="${TX0 - 5}" y="${TT}" width="10" height="${DT - TT}" fill="${C.glass}" stroke="${C.glassD}" stroke-width="2"/><rect x="${TX1 - 5}" y="${TT}" width="10" height="${GY - TT}" fill="${C.glass}" stroke="${C.glassD}" stroke-width="2"/>`;
  for (let k = 1; k <= NF; k++) { const y = TT + k * FH; s += `<rect x="${TX0 - 7}" y="${f1(y - 7)}" width="14" height="14" fill="${C.slate}"/><rect x="${TX1 - 7}" y="${f1(y - 7)}" width="14" height="14" fill="${C.slate}"/>`; }
  // the lobby: a desk, a plant, a lamp
  s += `<rect x="884" y="${GY - 40}" width="84" height="40" rx="4" fill="${C.navy2}"/><rect x="878" y="${GY - 46}" width="96" height="9" rx="3" fill="${C.slateL}"/>`;
  s += `<rect x="846" y="${GY - 18}" width="18" height="18" rx="3" fill="${C.coat}"/><ellipse cx="855" cy="${GY - 34}" rx="15" ry="19" fill="${C.pine}"/>`;
  s += `<line x1="700" y1="${LOB + 4}" x2="700" y2="${LOB + 26}" stroke="${C.slate}" stroke-width="3"/><path d="M684,${LOB + 38} q16,-22 32,0 Z" fill="${C.hint}" stroke="${C.slate}" stroke-width="2.5"/>`;
  // the canopy over the door
  s += `<rect x="${TX0 - 66}" y="${DT - 14}" width="72" height="10" rx="3" fill="${C.navy2}"/><rect x="${TX0 - 7}" y="${DT - 14}" width="14" height="14" fill="${C.slate}"/>`;
  return s;
})();
/* a person seen from the side, standing at (x, y). step: how far the legs are apart */
function walker(x, y, col, step, a = 1) {
  if (a <= 0.02) return '';
  const l = 7 * step;
  return `<g opacity="${a.toFixed(2)}"><line x1="${f1(x - 3)}" y1="${y - 22}" x2="${f1(x - 3 - l)}" y2="${y}" stroke="${C.navy}" stroke-width="6" stroke-linecap="round"/><line x1="${f1(x + 3)}" y1="${y - 22}" x2="${f1(x + 3 + l)}" y2="${y}" stroke="${C.navy}" stroke-width="6" stroke-linecap="round"/><rect x="${f1(x - 11)}" y="${y - 50}" width="22" height="32" rx="9" fill="${col}" stroke="${C.navy}" stroke-width="2.5"/><circle cx="${f1(x)}" cy="${y - 58}" r="9.5" fill="${C.skin}" stroke="${C.navy}" stroke-width="2.5"/><path d="M${f1(x - 9.5)},${y - 60} a9.5,9.5 0 0 1 19,0 Z" fill="${C.coat2}"/></g>`;
}
/* the door in the tower's left wall, seen from the side.
   rev: 1 = a revolving door, 0 = a swing door; open: how far the swing door is open; th: the turn of the revolving door */
function towerDoor(rev, open, th) {
  let s = '';
  const sw = 1 - rev;
  if (sw > 0.01) {
    // a swing door: its frame, and the leaf swung out toward the street
    const d = 46 * open;
    s += `<g opacity="${sw.toFixed(2)}"><rect x="${f1(TX0 - 4 - d)}" y="${DT}" width="${f1(8 + d)}" height="${GY - DT - 2}" rx="2" fill="${C.glass}" fill-opacity=".8" stroke="${C.navy}" stroke-width="3"/><rect x="${f1(TX0 - d)}" y="${DM}" width="4" height="16" rx="2" fill="${C.navy}"/></g>`;
  }
  if (rev > 0.01) {
    const R = 34; let w = '';
    for (let k = 0; k < 4; k++) { const cx = Math.cos(th + k * Math.PI / 2), x = TX0 + R * cx; w += `<rect x="${f1(Math.min(TX0, x))}" y="${DT + 6}" width="${f1(Math.abs(x - TX0))}" height="${GY - DT - 8}" fill="${C.glass}" opacity=".45"/><line x1="${f1(x)}" y1="${DT + 6}" x2="${f1(x)}" y2="${GY - 2}" stroke="${C.navy}" stroke-width="3"/>`; }
    s += `<g opacity="${rev.toFixed(2)}"><rect x="${TX0 - R - 4}" y="${DT}" width="${2 * R + 8}" height="${GY - DT - 2}" rx="4" fill="#fff" opacity=".7"/>${w}<line x1="${TX0}" y1="${DT + 2}" x2="${TX0}" y2="${GY - 2}" stroke="${C.navy}" stroke-width="5"/><rect x="${TX0 - R - 6}" y="${DT - 4}" width="${2 * R + 12}" height="9" rx="3" fill="${C.navy2}"/><rect x="${TX0 - R - 4}" y="${DT}" width="${2 * R + 8}" height="${GY - DT - 2}" rx="4" fill="none" stroke="${C.navy}" stroke-width="3"/></g>`;
  }
  return s;
}
const FLAKES = (() => { const r = rng(2403), a = []; for (let i = 0; i < 70; i++) a.push([r() * 1080, r() * 760, 55 + r() * 70, 2.6 + r() * 2.6, r() * 6]); return a; })();
function snow(t) {
  let s = '';
  for (const [x0, y0, v, rr, ph] of FLAKES) {
    const y = 610 + mod(y0 + v * t, 760), x = x0 + 14 * Math.sin(t * 1.1 + ph);
    if (y > GY - 8 || (x > TX0 - 14 && x < TX1 + 14 && y > TT - 54)) continue;
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="#fff" opacity=".92"/>`;
  }
  return s;
}
/* o: {up: air rising in the shaft; leak: air leaking out near the top; inflow: air coming in at the door; block: the door
   stops it; coldIn: the air at the foot of the shaft is cold; rev, open, th: the door; walk: someone walks in} */
function scene(id, t, o) {
  let s = GROUND + STREET + snow(t) + TOWER;
  // air: in at the door and across the lobby, up the shaft, out near the top
  const yIn = DM - 22;
  if (o.inflow > 0.02) {
    const xe = lerp(SXM - 6, TX0 - 46, o.block);
    s += stream(322, yIn, xe, yIn, t, C.cold, o.inflow, { sp: lerp(170, 60, o.block), gap: 58 });
    s += stream(350, yIn + 44, Math.min(xe, TX0 + 120), yIn + 44, t, C.cold, o.inflow * 0.8 * (1 - o.block), { sp: 150, gap: 64, ph: 30, s: 10 });
  }
  if (o.up > 0.02) s += stream(SXM, LOB + 60, SXM, TT - 24, t, u => mix(mix(C.hot, C.cold, o.coldIn), C.hot, u * 2.6), o.up, { sp: 120, gap: 60 });
  if (o.leak > 0.02) {
    for (const [k, ph] of [[0, 0], [1, 34]]) { const y = TT + (k + 0.5) * FH + 2; s += stream(SX0 - 8, y, TX0 - 78, y, t, C.hot, o.leak * (k ? 0.7 : 1), { sp: 80, gap: 56, ph, s: 11 }) + stream(SX1 + 8, y, TX1 + 70, y, t, C.hot, o.leak * (k ? 0.7 : 1), { sp: 80, gap: 56, ph: ph + 20, s: 11 }); }
  }
  s += towerDoor(o.rev, o.open, o.th);
  if (o.walk > 0.02) { const u = mod(t * 0.2 + 0.12, 1), x = lerp(150, TX0 - 30, u); s += walker(x, GY - 6, C.coat, Math.sin(t * 9), o.walk * Math.min(seg(u, 0, 0.08), 1 - seg(u, 0.9, 1))); }
  return s;
}

/* ---------- the round window: the door seen from above ---------- */
/* a person seen from above at (x,y), facing along ang (degrees) */
function topPerson(x, y, ang, col, a = 1) {
  if (a <= 0.02) return '';
  return `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(ang)})" opacity="${a.toFixed(2)}"><ellipse rx="13" ry="23" fill="${col}" stroke="${C.navy}" stroke-width="3"/><circle r="11.5" fill="${C.hair}" stroke="${C.navy}" stroke-width="2.5"/></g>`;
}
const LFLOOR = (() => {
  let s = `<rect x="-230" y="-230" width="230" height="460" fill="${C.paveL}"/><rect x="0" y="-230" width="230" height="460" fill="${C.lobbyFl}"/>`;
  for (let y = -180; y <= 180; y += 60) s += `<line x1="-230" y1="${y}" x2="0" y2="${y}" stroke="${C.snowD}" stroke-width="3"/><line x1="0" y1="${y}" x2="230" y2="${y}" stroke="${C.lobbyFlD}" stroke-width="3"/>`;
  for (let x = 60; x <= 180; x += 60) s += `<line x1="${x}" y1="-230" x2="${x}" y2="230" stroke="${C.lobbyFlD}" stroke-width="3"/><line x1="${-x}" y1="-230" x2="${-x}" y2="230" stroke="${C.snowD}" stroke-width="3"/>`;
  return s;
})();
const sides = `<text x="-78" y="-150" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="20" letter-spacing="1" fill="${C.cold}">OUTSIDE</text><text x="76" y="-150" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="20" letter-spacing="1" fill="${C.orangeD}">INSIDE</text>`;
/* a swing door seen from above. al: how far it is open, in degrees; push: the air pressing on it; draft: the air rushing in */
function planSwing(t, al, push, draft) {
  let g = LFLOOR;
  g += `<rect x="-9" y="-230" width="18" height="152" fill="${C.navy2}"/><rect x="-9" y="78" width="18" height="152" fill="${C.navy2}"/>`;
  g += `<path d="M0,75 A150,150 0 0 1 -150,-75" fill="none" stroke="${C.slateL}" stroke-width="3" stroke-dasharray="7 9" opacity=".7"/>`;
  g += sides;
  // the air pressing on the shut door
  if (push > 0.02) for (const [y, ph] of [[-38, 0], [8, 1.1], [52, 2.2]]) { const k = 6 * Math.sin(t * 7 + ph); g += arrow(-150 + k, y, -24 + k * 0.4, y, push * (0.75 + 0.25 * Math.sin(t * 7 + ph)), C.cold, 0.62); }
  // the draft through the open doorway
  if (draft > 0.02) for (const [y, ph] of [[-30, 0], [12, 22], [52, 40]]) g += stream(-118, y, 200, y - (y - 10) * 0.3 + (y - 10) * 0.9, t, C.cold, draft, { sp: 230, gap: 54, ph, s: 14 });
  // the leaf, hinged at the top jamb, swinging out to the street
  g += `<g transform="translate(0,-75) rotate(${f1(al)})"><rect x="-6" y="0" width="12" height="150" rx="3" fill="${C.glass}" stroke="${C.navy}" stroke-width="3.5"/></g><circle cx="0" cy="-75" r="7" fill="${C.navy}"/>`;
  const hx = -135 * Math.sin(al * RAD), hy = -75 + 135 * Math.cos(al * RAD), px = hx - 36, py = hy + 56;
  g += `<line x1="${f1(px + 9)}" y1="${f1(py - 17)}" x2="${f1(hx - 6)}" y2="${f1(hy)}" stroke="${C.navy}" stroke-width="11" stroke-linecap="round"/><line x1="${f1(px + 9)}" y1="${f1(py - 17)}" x2="${f1(hx - 6)}" y2="${f1(hy)}" stroke="${C.coat}" stroke-width="6" stroke-linecap="round"/>`;
  g += topPerson(px, py, -18, C.coat);
  return g;
}
/* a revolving door seen from above. th: its turn, in degrees (it turns the way the hands of a clock do not) */
const RW = 122;
function planRev(t, th, push) {
  let g = LFLOOR;
  g += `<rect x="-9" y="-230" width="18" height="${230 - RW + 6}" fill="${C.navy2}"/><rect x="-9" y="${RW - 6}" width="18" height="${230 - RW + 6}" fill="${C.navy2}"/>`;
  g += `<circle r="${RW - 5}" fill="#DCE5EF"/><circle r="${RW - 5}" fill="none" stroke="#C4D0DD" stroke-width="3" stroke-dasharray="4 10"/>`;
  g += sides;
  const arc = (a0, a1) => `<path d="M${f1(RW * Math.cos(a0 * RAD))},${f1(RW * Math.sin(a0 * RAD))} A${RW},${RW} 0 0 1 ${f1(RW * Math.cos(a1 * RAD))},${f1(RW * Math.sin(a1 * RAD))}" fill="none" stroke="${C.navy}" stroke-width="15" stroke-linecap="round"/><path d="M${f1(RW * Math.cos(a0 * RAD))},${f1(RW * Math.sin(a0 * RAD))} A${RW},${RW} 0 0 1 ${f1(RW * Math.cos(a1 * RAD))},${f1(RW * Math.sin(a1 * RAD))}" fill="none" stroke="${C.glass}" stroke-width="7" stroke-linecap="round"/>`;
  g += arc(-141, -39) + arc(39, 141);
  // the air pressing on it from the street
  if (push > 0.02) for (const [y, ph] of [[-52, 0], [-10, 1.3]]) { const k = 5 * Math.sin(t * 7 + ph); g += arrow(-198 + k, y, -128 + k * 0.4, y, push * (0.75 + 0.25 * Math.sin(t * 7 + ph)), C.cold, 0.62); }
  // someone walking in: through the lower half, a quarter of a turn ahead of a wing
  const om = 62;                               // degrees a second; one person every half turn
  for (let k = -1; k <= 1; k++) {
    const base = Math.floor((t * om - 60) / 180) + k, tau = t - (base * 180 + 60) / om;    // tau = 0: the middle of a bay is at 165 degrees
    let x, y, ang, a = 1;
    const span = 150 / om;
    if (tau < -1.2 || tau > span + 1.3) continue;
    if (tau < 0) { const u = (tau + 1.2) / 1.2; x = lerp(-236, 72 * Math.cos(165 * RAD), u); y = lerp(62, 72 * Math.sin(165 * RAD), u); ang = 0; a = seg(u, 0, 0.25); }
    else if (tau <= span) { const ph = (165 - om * tau) * RAD; x = 72 * Math.cos(ph); y = 72 * Math.sin(ph); ang = (165 - om * tau) - 90; }
    else { const u = (tau - span) / 1.3; x = lerp(72 * Math.cos(15 * RAD), 240, u); y = lerp(72 * Math.sin(15 * RAD), 70, u); ang = 0; a = 1 - seg(u, 0.75, 1); }
    g += topPerson(x, y, ang + 0, (base % 2 === 0) ? C.coat : C.coat2, a);
  }
  // the four wings
  let w = '';
  for (let k = 0; k < 4; k++) w += `<line x1="0" y1="0" x2="${RW - 6}" y2="0" transform="rotate(${f1(th + k * 90)})" stroke="${C.navy}" stroke-width="13" stroke-linecap="round"/>`;
  for (let k = 0; k < 4; k++) w += `<line x1="0" y1="0" x2="${RW - 7}" y2="0" transform="rotate(${f1(th + k * 90)})" stroke="${C.glass}" stroke-width="6" stroke-linecap="round"/>`;
  g += w + `<circle r="14" fill="${C.slate}" stroke="${C.navy}" stroke-width="3"/>`;
  return g;
}
/* the round window. o: {rv: 1 = the revolving door, 0 = the swing door; th, al, push, draft} */
function lens(id, t, a, sc, o) {
  if (a <= 0.01) return '';
  const fx = TX0 - 2, fy = DM, ang = Math.atan2(fy - LY, fx - LX), ex = LX + Math.cos(ang) * (LR + 6) * sc, ey = LY + Math.sin(ang) * (LR + 6) * sc;
  let s = `<g opacity="${a.toFixed(2)}"><line x1="${f1(ex)}" y1="${f1(ey)}" x2="${f1(fx - Math.cos(ang) * 56)}" y2="${f1(fy - Math.sin(ang) * 56)}" stroke="#fff" stroke-width="9" stroke-linecap="round"/><line x1="${f1(ex)}" y1="${f1(ey)}" x2="${f1(fx - Math.cos(ang) * 56)}" y2="${f1(fy - Math.sin(ang) * 56)}" stroke="${C.navy}" stroke-width="4.5" stroke-linecap="round"/><circle cx="${fx}" cy="${fy}" r="56" fill="none" stroke="#fff" stroke-width="9"/><circle cx="${fx}" cy="${fy}" r="56" fill="none" stroke="${C.navy}" stroke-width="4.5"/></g>`;
  let g = '';
  if (o.rv < 0.99) g += `<g opacity="${(1 - o.rv).toFixed(2)}">${planSwing(t, o.al, o.push, o.draft)}</g>`;
  if (o.rv > 0.01) g += `<g opacity="${o.rv.toFixed(2)}">${planRev(t, o.th, o.push)}</g>`;
  s += `<g transform="translate(${LX},${LY}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><clipPath id="lens${id}"><circle r="${LR}"/></clipPath><circle r="${LR + 9}" fill="#fff" filter="url(#soft${id})"/><g clip-path="url(#lens${id})">${g}</g><circle r="${LR}" fill="none" stroke="${C.navy}" stroke-width="5"/></g>`;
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
  { n: '1', title: 'The chimney', reel: ['In winter, warm air inside rises', 'and leaks out near the top.'] },
  { n: '2', title: 'The pull', reel: ['That pulls cold air in at the', 'bottom, through the lobby.'] },
  { n: '3', title: 'A swing door', reel: ['So a swing door is hard to pull', 'open, and a cold draft rushes in.'] },
  { n: '4', title: 'A revolving door', reel: ['is always closed. Inside and', 'outside never connect directly.'] }
];
const HOOK = [{ t: 'Why do skyscrapers use', size: 58 }, { t: 'revolving doors?', size: 68, gap: 8 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> a tall building is a chimney.`, size: 40, w: 500, gap: 24 }];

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

window.REEL_LEN = 29.74;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 5.209, s1: 5.459, s2: 9.339, s3: 12.448, s4: 16.726, fin: 22.008, cta: 26.845, len: 29.74 };
  const pre_ = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  const pulse = 0.75 + 0.25 * Math.sin(t * 9);
  let a, sc, p;

  /* ----- the state of the picture ----- */
  const OM = 62;                                   // the revolving door: degrees a second
  const thDeg = -OM * t;                           // seen from above it turns against the clock
  const o = { up: 0, leak: 0, inflow: 0, block: 0, coldIn: 0, rev: 1, open: 0, th: -thDeg * RAD, walk: 0 };
  // the swing door in step 3: it sticks, then comes open
  const stick = d3 < 1.75 ? 5 * Math.abs(Math.sin(d3 * 6.5)) * seg(d3, 0.25, 0.5) : 0;
  const swing = easeOut(seg(d3, 1.75, 2.25));
  const al = lerp(stick, 86, swing);
  if (pre_) { o.up = 0.85 * seg(t, 2.9, 3.4); o.leak = 0.7 * seg(t, 3.5, 4.1); o.walk = 1; }
  else if (t < T.s2) { o.up = lerp(0.85, 1, seg(d1, 0, 0.3)); o.leak = lerp(0.7, 1, seg(d1, 0.6, 1.2)); o.walk = 1 - seg(d1, 0, 0.4); }
  else if (t < T.s3) { o.up = 1; o.leak = 1; o.rev = 1 - seg(d2, 0, 0.3); o.open = easeOut(seg(d2, 0.15, 0.55)); o.inflow = seg(d2, 0.25, 0.6); o.coldIn = seg(d2, 0.8, 1.8); }
  else if (t < T.s4) { o.up = 1; o.leak = 1; o.rev = 0; o.open = d3 < 1.75 ? (1 - seg(d3, 0, 0.25)) + stick / 86 : swing; o.inflow = lerp(1 - seg(d3, 0, 0.3) * 0.8, 1, swing); o.coldIn = 1; }
  else { const b = seg(t - T.s4, 0.15, 0.7); o.rev = seg(t - T.s4, 0, 0.35); o.open = 1 - o.rev; o.block = b; o.inflow = lerp(1, 0.8, b); o.up = lerp(1, 0.4, b); o.leak = lerp(1, 0.4, b); o.coldIn = 1 - seg(t - T.s4, 0.8, 2.2);  }
  const pic = `<g mask="url(#topMask${id})">${scene(id, t, o)}</g>`;

  /* ----- marks on the picture ----- */
  let ov = '';
  const ABV = 752, BLW = 1268;                      // label rows over and under the round window
  if (pre_) {
    const out = 1 - seg(t, T.tear0, T.s1);
    ov += lens(id, t, out, 1, { rv: 1, th: thDeg, al: 0, push: 0, draft: 0 });
    [a, sc] = pop(0.35); ov += label(id, LX, ABV, 'revolving door', a * out, sc, { size: 32, w: 300, fill: C.navy, c: '#fff' });
    { const q = easeBack(seg(t, 1.3, 1.65)); ov += badge(LX + 178, LY - 168, '?', 40, clamp(q * 2) * out, Math.max(0.001, q) * (1 + 0.06 * Math.sin(t * 6))); }
    [a, sc] = pop(1.7); ov += label(id, LX, BLW, 'why not a regular door?', a * out, sc, { size: 28, w: 400 });
    // the hint: the shaft, from the lobby to the roof
    const hq = seg(t, 2.9, 3.2) * out;
    if (hq > 0.01) ov += `<rect x="${SX0 - 16}" y="${TT - 50}" width="${SX1 - SX0 + 32}" height="${GY - TT + 44}" rx="18" fill="${C.orange}" opacity="${(hq * 0.16 * pulse).toFixed(2)}"/><rect x="${SX0 - 16}" y="${TT - 50}" width="${SX1 - SX0 + 32}" height="${GY - TT + 44}" rx="18" fill="none" stroke="${C.orange}" stroke-width="6" stroke-dasharray="20 14" stroke-dashoffset="${f1(-t * 40)}" opacity="${hq.toFixed(2)}"/>`;
    [a, sc] = pop(3.2); ov += leader(940, 860, SX1 + 14, 900, a * out) + label(id, 936, 836, 'a chimney?', a * out, sc, { size: 30, w: 220, fill: C.orangeD, c: '#fff' });
  } else if (!post) {
    const fo = (b0) => 1 - seg(t, b0 - 0.2, b0);
    if (t < T.s2) {
      // step 1: warm air rises and leaks out near the top
      const o1 = fo(T.s2);
      [a, sc] = pop(T.s1 + 0.15); ov += label(id, 210, 1150, 'winter', a * o1, sc, { size: 30, w: 170, fill: C.cold, c: '#fff' });
      [a, sc, p] = pop(T.s1 + 0.5); if (p > 0) ov += badge(150, 960, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 0.5); ov += leader(470, 960, SX0 + 6, 960, a * o1) + label(id, 330, 960, 'warm air rises', a * o1, sc, { size: 30, w: 280, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s1 + 2.0); ov += leader(452, 716, TX0 - 52, 716, a * o1) + label(id, 282, 716, 'leaks out near the top', a * o1, sc, { size: 28, w: 350 });
    } else if (t < T.s3) {
      // step 2: cold air is pulled in at the bottom
      const o2 = fo(T.s3);
      [a, sc, p] = pop(T.s2 + 0.4); if (p > 0) ov += badge(92, 1200, '2', 30, a * o2, sc);
      [a, sc] = pop(T.s2 + 0.4); ov += label(id, 290, 1200, 'cold air pulled in', a * o2, sc, { size: 30, w: 320, fill: C.cold, c: '#fff' });
      [a, sc] = pop(T.s2 + 1.4); ov += label(id, 916, 1286, 'lobby', a * o2, sc, { size: 28, w: 130 });
      [a, sc] = pop(T.s2 + 1.9); ov += leader(470, 930, SX0 + 6, 930, a * o2) + label(id, 330, 930, 'and up it goes', a * o2, sc, { size: 28, w: 270, fill: C.orangeD, c: '#fff' });
    } else if (t < T.s4) {
      // step 3: a swing door, seen from above
      const o3 = fo(T.s4);
      [a, sc] = pop(T.s3 + 0.1); ov += lens(id, t, a * o3, sc, { rv: 0, th: thDeg, al, push: (1 - swing) * seg(d3, 0.3, 0.6), draft: seg(d3, 1.95, 2.3) });
      [a, sc, p] = pop(T.s3 + 0.3); if (p > 0) ov += badge(136, ABV, '3', 30, a * o3, sc);
      [a, sc] = pop(T.s3 + 0.3); ov += label(id, LX + 30, ABV, 'swing door', a * o3, sc, { size: 32, w: 230, fill: C.navy, c: '#fff' });
      { const q = 1 - seg(d3, 1.9, 2.1); [a, sc] = pop(T.s3 + 0.8); ov += label(id, LX, BLW, 'hard to pull open', a * o3 * q, sc, { size: 30, w: 320, fill: C.hot, c: '#fff' }); }
      [a, sc] = pop(T.s3 + 2.15); ov += label(id, LX, BLW, 'a cold draft rushes in', a * o3, sc, { size: 30, w: 380, fill: C.cold, c: '#fff' });
    } else {
      // step 4: a revolving door, seen from above
      const o4 = 1;
      ov += lens(id, t, seg(d4, 0, 0.3), 1, { rv: 1, th: thDeg, al: 86, push: seg(d4, 0.4, 0.8), draft: 0 });
      [a, sc, p] = pop(T.s4 + 0.3); if (p > 0) ov += badge(104, ABV, '4', 30, a * o4, sc);
      [a, sc] = pop(T.s4 + 0.3); ov += label(id, LX + 26, ABV, 'revolving door', a * o4, sc, { size: 32, w: 296, fill: C.navy, c: '#fff' });
      { const q = 1 - seg(d4, 2.5, 2.7); [a, sc] = pop(T.s4 + 1.0); ov += check(122, BLW, a * q, sc) + label(id, 308, BLW, 'always closed', a * q, sc, { size: 30, w: 270, fill: C.green, c: '#fff' }); }
      { const q = 1 - seg(t, T.fin - 0.2, T.fin); [a, sc] = pop(T.s4 + 2.8); ov += label(id, LX, BLW, 'never directly connected', a * q, sc, { size: 28, w: 410, fill: C.green, c: '#fff' }); }
    }
  } else {
    // the payoff
    ov += lens(id, t, 1, 1, { rv: 1, th: thDeg, al: 86, push: 1, draft: 0 });
    ov += label(id, LX + 26, ABV, 'revolving door', 1, 1, { size: 32, w: 296, fill: C.navy, c: '#fff' }) + badge(104, ABV, '4', 30, 1 - seg(df, 0, 0.2), 1);
    [a, sc] = pop(T.fin + 0.5); ov += label(id, LX, BLW, 'swing door: up to 8\u00d7 more air', a, sc, { size: 28, w: 450, fill: C.hot, c: '#fff' });
    [a, sc] = pop(T.fin + 1.7); ov += label(id, 800, 1500, 'source: MIT study, 2006', a * (1 - seg(t, T.cta - 0.25, T.cta)), sc, { size: 24, w: 340 });
    [a, sc] = pop(T.fin + 3.0); ov += check(LX + 168, LY - 160, a, sc * 1.15);
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 21 ? 58 : s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: Math.max(...s.reel.map(x => x.length)) > 37 ? 42 : 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `A swing door can let in`, size: 46 }, { raw: `<tspan fill="${C.hint}">up to 8\u00d7 more air.</tspan>`, size: 62, gap: 16 }, { raw: `So take the revolving door.`, size: 48, gap: 16 }], { center: true, pad: 46 });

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
