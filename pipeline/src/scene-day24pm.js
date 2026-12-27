/* The Section Cut — Day 24 PM scene: How a stone arch stands with no mortar. Each stone is a wedge, wider at the top;
   they are laid over a wooden frame, from both sides; the last stone, the keystone, locks them, then the frame comes
   out; weight presses the wedges together, not apart; but the arch pushes outward, so it needs heavy supports; that is
   how a Roman aqueduct in Spain still stands: 167 arches, no mortar (runs in the browser page, reel only).
   UI pieces (card, badge, stage, pill, CTA) are the same as scene-day24am.js; the illustration is new.
   Drawn in screen coordinates, 1080x1920. One picture, seen from the front: a round stone arch of eleven wedge-shaped
   stones on two stone piers, and the wooden frame it is built over. Not to scale. Everything that matters stays above
   y = 1620, and nothing that moves or is labelled sits under the pill (x 48 to 532, y 1378 to 1470): the ground is at
   1366 and the soil under the pill is drawn plain. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA',
  slate: '#3A4462', slateL: '#5B6688',
  hot: '#FF4B2B', green: '#2FB673', cold: '#2E7FD9',
  grass: '#6DBE6B', grassD: '#4E9E52', hill: '#A9DBA0', hillD: '#93CF8C',
  stoneS: '#8E8068', key: '#F3C283', far: '#EFE6D4', farS: '#D5C8AE',
  wood: '#D9A05B', woodD: '#8A5A2B', woodL: '#EBC088',
  coat: '#E0703E', coat2: '#7B5EA7', skin: '#F2C9A0'
};
const STONE = ['#DDD1BC', '#D2C5AD', '#E6DBC8', '#CBBDA4'];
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
const GY = 1366;                              // the ground
const CX = 540, SY = 1120;                    // the centre of the arch, at the height where it springs from the piers
const RI = 230, RO = 330, RM = 280;           // the ring of stones: inside, outside, middle
const N = 11, DA = 180 / N, KEY = 5;          // eleven stones; the keystone is the sixth
const PL = [150, 310], PR = [770, 930];       // the two piers
/* a point on a circle about the centre. a: degrees, from the right, up and over to the left */
const P = (r, a) => [CX + r * Math.cos(a * RAD), SY - r * Math.sin(a * RAD)];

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

/* a line with a tick at each end, to mark a width */
function dim(x0, x1, y, a, col = C.orange) {
  if (a <= 0.01) return '';
  const d = `M${f1(x0)},${y - 14} V${y + 14} M${f1(x1)},${y - 14} V${y + 14} M${f1(x0)},${y} H${f1(x1)}`;
  return `<g opacity="${a.toFixed(2)}"><path d="${d}" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round"/></g>`;
}

/* ---------- the picture ---------- */
const GROUND = (() => {
  const r = rng(2411); let s = '';
  // far hills
  s += `<ellipse cx="170" cy="${GY + 30}" rx="330" ry="130" fill="${C.hill}"/><ellipse cx="900" cy="${GY + 40}" rx="380" ry="150" fill="${C.hillD}"/>`;
  s += `<rect x="-40" y="${GY}" width="1160" height="700" fill="${C.soil}"/>`;
  s += `<path d="M-40,1700 Q260,1660 560,1700 T1120,1690 V1990 H-40 Z" fill="${C.soilD}" opacity=".5"/>`;
  for (let i = 0; i < 210; i++) {
    const x = -20 + r() * 1120, y = GY + 40 + r() * 600, rr = 2.5 + r() * 6, lt = r() > 0.5;
    if ((x < 580 && y < 1520) || (x > PL[0] - 50 && x < PL[1] + 50 && y < GY + 76) || (x > PR[0] - 50 && x < PR[1] + 50 && y < GY + 76)) continue;
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="${lt ? C.soilL : C.soilD}" opacity=".75"/>`;
  }
  for (const [x, y, a, b] of [[190, 1730, 46, 24], [850, 1770, 60, 30], [990, 1580, 34, 18], [430, 1840, 52, 26], [690, 1650, 30, 16]]) s += `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="#7C776E" opacity=".55"/>`;
  s += `<rect x="-40" y="${GY - 10}" width="1160" height="14" fill="${C.grass}"/><rect x="-40" y="${GY + 2}" width="1160" height="4" fill="${C.grassD}"/>`;
  return s;
})();
/* a row of arches far behind: a simple picture of an aqueduct */
const AQ = (() => {
  let d = `M-40,940 H1120 V${GY - 8} H-40 Z`;
  for (let i = 0; i < 10; i++) { const x0 = -86 + i * 136 + 30, x1 = x0 + 106; d += ` M${x0},${GY - 8} V1150 A53,53 0 0 1 ${x1},1150 V${GY - 8} Z M${x0},1085 V1012 A53,53 0 0 1 ${x1},1012 V1085 Z`; }
  return `<path d="${d}" fill="${C.far}" fill-rule="evenodd" stroke="${C.farS}" stroke-width="3" stroke-linejoin="round"/><rect x="-40" y="932" width="1160" height="10" fill="${C.farS}"/>`;
})();
/* the two piers: stone blocks, each on a base stone at the ground (kept clear of the pill) */
const PIERS = (() => {
  const r = rng(2412); let s = '';
  for (const [x0, x1] of [PL, PR]) {
    s += `<rect x="${x0 - 18}" y="${GY - 12}" width="${x1 - x0 + 36}" height="20" rx="2" fill="${STONE[3]}" stroke="${C.stoneS}" stroke-width="3.5"/>`;
    const y0 = SY + 18, h = (GY - 12 - y0) / 6;
    for (let k = 0; k < 6; k++) {
      const cuts = k % 2 ? [x0, x0 + 52, x0 + 108, x1] : [x0, x0 + 80, x1];
      for (let j = 0; j + 1 < cuts.length; j++) s += `<rect x="${cuts[j]}" y="${f1(y0 + k * h)}" width="${cuts[j + 1] - cuts[j]}" height="${f1(h)}" fill="${STONE[Math.floor(r() * 4)]}" stroke="${C.stoneS}" stroke-width="3.5"/>`;
    }
    s += `<rect x="${x0 - 10}" y="${SY}" width="${x1 - x0 + 20}" height="18" rx="2" fill="${STONE[2]}" stroke="${C.stoneS}" stroke-width="3.5"/>`;
  }
  return s;
})();
/* one stone of the arch. k: which one, counted from the left foot; o: {r: lifted off along its own line, a, fill, glow} */
function vousPts(k) {
  const a0 = 180 - k * DA, a1 = a0 - DA, p = [];
  for (let i = 0; i <= 4; i++) p.push(P(RI, lerp(a0, a1, i / 4)));
  for (let i = 0; i <= 4; i++) p.push(P(RO, lerp(a1, a0, i / 4)));
  return p;
}
const VP = Array.from({ length: N }, (_, k) => pts(vousPts(k)));
const VFILL = (() => { const r = rng(2413); return Array.from({ length: N }, () => STONE[Math.floor(r() * 4)]); })();
function vous(k, o = {}) {
  const a = o.a ?? 1; if (a <= 0.01) return '';
  const am = (180 - (k + 0.5) * DA) * RAD, rr = o.r ?? 0, dx = rr * Math.cos(am), dy = -rr * Math.sin(am);
  return `<g transform="translate(${f1(dx)},${f1(dy)})" opacity="${a.toFixed(2)}">${o.glow > 0.01 ? `<polygon points="${VP[k]}" fill="none" stroke="${C.orange}" stroke-width="20" stroke-linejoin="round" opacity="${(o.glow * 0.7).toFixed(2)}"/>` : ''}<polygon points="${VP[k]}" fill="${o.fill ?? VFILL[k]}" stroke="${C.stoneS}" stroke-width="4" stroke-linejoin="round"/></g>`;
}
/* the wooden frame the arch is built over. dy: how far it has dropped */
const FRAME = (() => {
  const R = RI - 13, w = (x0, y0, x1, y1, sw) => `<line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(x1)}" y2="${f1(y1)}" stroke="${C.woodD}" stroke-width="${sw + 7}" stroke-linecap="round"/><line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(x1)}" y2="${f1(y1)}" stroke="${C.wood}" stroke-width="${sw}" stroke-linecap="round"/>`;
  let s = '';
  // the props under it, with a brace between them
  s += w(CX - 150, SY + 24, CX + 150, GY - 22, 9) + w(CX + 150, SY + 24, CX - 150, GY - 22, 9);
  for (const x of [CX - 160, CX + 160]) s += `<rect x="${x - 11}" y="${SY + 12}" width="22" height="${GY - SY - 22}" fill="${C.wood}" stroke="${C.woodD}" stroke-width="3.5"/><rect x="${x - 26}" y="${GY - 14}" width="52" height="12" rx="2" fill="${C.woodL}" stroke="${C.woodD}" stroke-width="3.5"/>`;
  // the struts and the post
  const [ax, ay] = P(R - 12, 47), [bx, by] = P(R - 12, 133);
  s += w(CX, SY - 6, ax, ay, 12) + w(CX, SY - 6, bx, by, 12) + w(CX, SY - 6, CX, SY - R + 14, 14);
  // the curved rib the stones sit on, and the beam across its foot
  s += `<path d="M${CX - R},${SY} A${R},${R} 0 0 1 ${CX + R},${SY}" fill="none" stroke="${C.woodD}" stroke-width="27"/><path d="M${CX - R},${SY} A${R},${R} 0 0 1 ${CX + R},${SY}" fill="none" stroke="${C.wood}" stroke-width="20"/><path d="M${CX - R + 3},${SY} A${R - 3},${R - 3} 0 0 1 ${CX + R - 3},${SY}" fill="none" stroke="${C.woodL}" stroke-width="4" stroke-dasharray="26 12"/>`;
  s += `<rect x="${CX - R - 12}" y="${SY - 10}" width="${2 * R + 24}" height="24" rx="3" fill="${C.wood}" stroke="${C.woodD}" stroke-width="3.5"/>`;
  return s;
})();
function frame(dy, a) { return a <= 0.01 ? '' : `<g transform="translate(0,${f1(dy)})" opacity="${a.toFixed(2)}">${FRAME}</g>`; }
/* the load: a stream of chevrons down one side of the ring, from the top stone to the foot, then down the pier */
function ringStream(side, t, a, col = C.orange) {
  if (a <= 0.02) return '';
  const L1 = RM * 84 * RAD, L2 = GY - SY - 30, L = L1 + L2, gap = 64, n = Math.ceil(L / gap);
  let s = '';
  for (let i = 0; i < n; i++) {
    const d = mod(t * 150 + i * gap, n * gap); if (d > L) continue;
    const e = Math.min(seg(d, 0, 30), 1 - seg(d, L - 30, L));
    if (d < L1) {
      const ang = 90 + side * (6 + d / RM / RAD), [x, y] = P(RM, ang), dir = Math.atan2(-Math.cos(ang * RAD) * side, -Math.sin(ang * RAD) * side) / RAD;
      s += chev(x, y, dir.toFixed(1), col, a * e, 14);
    } else s += chev(CX - side * RM, SY + (d - L1), 90, col, a * e, 14);
  }
  return s;
}
/* a person seen from the side, standing at (x, y). step: how far the legs are apart */
function walker(x, y, col, step, a = 1) {
  if (a <= 0.02) return '';
  const l = 7 * step;
  return `<g opacity="${a.toFixed(2)}"><line x1="${f1(x - 3)}" y1="${y - 22}" x2="${f1(x - 3 - l)}" y2="${y}" stroke="${C.navy}" stroke-width="6" stroke-linecap="round"/><line x1="${f1(x + 3)}" y1="${y - 22}" x2="${f1(x + 3 + l)}" y2="${y}" stroke="${C.navy}" stroke-width="6" stroke-linecap="round"/><rect x="${f1(x - 11)}" y="${y - 50}" width="22" height="32" rx="9" fill="${col}" stroke="${C.navy}" stroke-width="2.5"/><circle cx="${f1(x)}" cy="${y - 58}" r="9.5" fill="${C.skin}" stroke="${C.navy}" stroke-width="2.5"/><path d="M${f1(x - 9.5)},${y - 60} a9.5,9.5 0 0 1 19,0 Z" fill="${C.coat2}"/></g>`;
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
  { n: '1', title: 'The wedge', reel: ['Each stone is a wedge:', 'wider at the top.'] },
  { n: '2', title: 'The frame', reel: ["They're laid over a wooden", 'frame, from both sides.'] },
  { n: '3', title: 'The keystone', reel: ['The last stone, the keystone, locks', 'them. Then the frame comes out.'] },
  { n: '4', title: 'The squeeze', reel: ['Weight presses the wedges', 'together, not apart.'] },
  { n: '5', title: 'The push', reel: ['But the arch pushes outward,', 'so it needs heavy supports.'] }
];
const HOOK = [{ t: 'How does a stone arch', size: 58 }, { t: 'stand with no glue?', size: 68, gap: 8 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> gravity is the glue.`, size: 40, w: 500, gap: 24 }];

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

window.REEL_LEN = 28.9;
const ORDER = [10, 1, 9, 2, 8, 3, 7, 4, 6];       // after the first stone: the rest, from both sides up
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 4.371, s1: 4.621, s2: 7.234, s3: 10.199, s4: 14.132, s5: 16.911, fin: 20.219, cta: 26.312, len: 28.9 };
  const pre_ = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, d5 = t - T.s5, df = t - T.fin;
  const pulse = 0.75 + 0.25 * Math.sin(t * 9);
  let a, sc, p;

  /* ----- the state of the picture ----- */
  const st = Array.from({ length: N }, () => ({ r: 0, a: 1 }));     // the stones
  let frA = 0, frDy = 0, big = 0, bigU = 0, aq = 0, keyTint = 0, flow = 0, piersGlow = 0, walk = 0;
  if (pre_) {
    // the frame drops out and the arch stays
    frDy = 120 * Math.pow(seg(t, 0.5, 1.2), 2); frA = 1 - seg(t, 0.85, 1.2);
    const out = seg(t, T.tear0, T.s1); st.forEach(s => { s.a = 1 - out; s.r = 70 * out; });
  } else if (t < T.s2) {
    st.forEach(s => { s.a = 0; });
    big = 1;
  } else if (t < T.s3) {
    frA = seg(d2, 0, 0.3); frDy = 90 * (1 - easeOut(seg(d2, 0, 0.45)));
    bigU = easeInOut(seg(d2, 0.05, 0.6)); big = bigU < 1 ? 1 : 0;
    st.forEach(s => { s.a = 0; });
    if (bigU >= 1) st[0].a = 1;
    ORDER.forEach((k, i) => { const q = seg(d2, 0.5 + i * 0.235, 0.8 + i * 0.235); st[k].a = clamp(q * 2.5); st[k].r = 210 * (1 - easeOut(q)); });
  } else if (t < T.s4) {
    const q = easeInOut(seg(d3, 0.15, 0.95));
    st[KEY].a = seg(d3, 0.1, 0.3); st[KEY].r = 250 * (1 - q); st[KEY].glow = seg(d3, 0.1, 0.3) * (1 - seg(d3, 1.5, 1.9)) * (q < 1 ? 1 : pulse);
    keyTint = 1;
    frA = 1 - seg(d3, 2.65, 3.05); frDy = 120 * Math.pow(seg(d3, 2.3, 3.05), 2);
  } else {
    keyTint = 1;
    flow = post ? 1 - seg(df, 0, 0.5) : seg(d4, 0.5, 0.9);
    if (t >= T.s5) piersGlow = post ? 1 - seg(df, 0, 0.3) : seg(d5, 1.5, 1.8);
    if (post) { aq = easeOut(seg(df, 0.15, 0.9)); walk = seg(df, 0.6, 1); }
  }
  let pic = GROUND;
  if (aq > 0.01) pic += `<g opacity="${(aq * 0.8).toFixed(2)}">${AQ}</g>`;
  if (walk > 0.01) { const u = mod((t - T.fin) * 0.16 + 0.1, 1), x = lerp(330, 760, u); pic += walker(x, GY - 6, C.coat, Math.sin(t * 9), walk * Math.min(seg(u, 0, 0.08), 1 - seg(u, 0.9, 1))); }
  pic += PIERS;
  if (piersGlow > 0.01) for (const [x0, x1] of [PL, PR]) pic += `<rect x="${x0 - 10}" y="${SY}" width="${x1 - x0 + 20}" height="${GY - SY}" rx="6" fill="none" stroke="${C.green}" stroke-width="9" opacity="${(piersGlow * pulse).toFixed(2)}"/>`;
  pic += frame(frDy, frA);
  for (let k = 0; k < N; k++) pic += vous(k, Object.assign({ fill: k === KEY && keyTint ? C.key : undefined }, st[k]));
  if (big > 0.01) {
    // one stone shown large; in step 2 it shrinks into place as the first stone of the left side
    const [ex, ey] = P(RM, 180 - DA / 2), bp = pre_ ? 0 : easeBack(seg(d1, 0.05, 0.4));
    const x = lerp(CX, ex, bigU), y = lerp(900, ey, bigU), k = lerp(2.4 * Math.max(0.001, bp), 1, bigU), rot = -(90 - DA / 2) * bigU;
    pic += `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(rot)}) scale(${k.toFixed(3)}) translate(${-CX},${-(SY - RM)})" opacity="${clamp(seg(d1, 0.05, 0.2)).toFixed(2)}"><polygon points="${VP[KEY]}" fill="${VFILL[0]}" stroke="${C.stoneS}" stroke-width="${f1(4 / Math.max(0.4, k) + 1.4)}" stroke-linejoin="round"/></g>`;
  }
  if (flow > 0.02) pic += ringStream(1, t, flow) + ringStream(-1, t, flow);
  pic = `<g mask="url(#topMask${id})">${pic}</g>`;

  /* ----- marks on the picture ----- */
  let ov = '';
  const weight = (q) => { let s = ''; for (const [x, ph] of [[440, 0], [540, 0.8], [640, 1.6]]) { const k = 7 * Math.sin(t * 6 + ph); s += arrow(x, 664 + k, x, 778 + k * 0.5 + (x === 540 ? 0 : 14), q, C.orange, 0.8); } return s; };
  if (pre_) {
    const out = 1 - seg(t, T.tear0, T.s1);
    [a, sc] = pop(1.25); ov += leader(790, 742, 706, 838, a * out) + label(id, 866, 716, 'no mortar', a * out, sc, { size: 32, w: 230, fill: C.navy, c: '#fff' });
    { const q = easeBack(seg(t, 1.5, 1.85)); ov += badge(540, 1010, '?', 46, clamp(q * 2) * out, Math.max(0.001, q) * (1 + 0.06 * Math.sin(t * 6))); }
    [a, sc] = pop(1.85); ov += label(id, 540, 1110, 'what holds it up?', a * out, sc, { size: 30, w: 320 });
    // the hint: weight on the top of the arch
    const hq = seg(t, 2.9, 3.2) * out;
    ov += weight(hq);
    [a, sc] = pop(3.1); ov += label(id, 250, 716, 'gravity?', a * out, sc, { size: 32, w: 190, fill: C.orangeD, c: '#fff' });
  } else if (!post) {
    const fo = (b0) => 1 - seg(t, b0 - 0.2, b0);
    if (t < T.s2) {
      // step 1: one stone, shown large
      const o1 = fo(T.s2);
      [a, sc, p] = pop(T.s1 + 0.3); if (p > 0) ov += badge(122, 900, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 0.3); ov += leader(318, 900, 440, 900, a * o1) + label(id, 240, 900, 'a wedge', a * o1, sc, { size: 32, w: 180, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s1 + 1.0); ov += dim(428, 652, 760, a * o1) + label(id, 540, 706, 'wider at the top', a * o1, sc, { size: 30, w: 310 });
      [a, sc] = pop(T.s1 + 1.7); ov += dim(462, 618, 1040, a * o1, C.slateL) + label(id, 540, 1092, 'narrower at the bottom', a * o1, sc, { size: 26, w: 350 });
    } else if (t < T.s3) {
      // step 2: the frame, and the stones laid from both sides
      const o2 = fo(T.s3);
      [a, sc, p] = pop(T.s2 + 0.45); if (p > 0) ov += badge(396, 1040, '2', 30, a * o2, sc);
      [a, sc] = pop(T.s2 + 0.45); ov += label(id, 576, 1040, 'wooden frame', a * o2, sc, { size: 30, w: 260, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s2 + 1.3); ov += label(id, 160, 760, 'from this side', a * o2, sc, { size: 26, w: 230 }) + arrow(160, 800, 236, 930, a * o2, C.orange, 0.7);
      [a, sc] = pop(T.s2 + 1.6); ov += label(id, 920, 760, 'and this side', a * o2, sc, { size: 26, w: 220 }) + arrow(920, 800, 844, 930, a * o2, C.orange, 0.7);
    } else if (t < T.s4) {
      // step 3: the keystone goes in, then the frame comes out
      const o3 = fo(T.s4);
      [a, sc, p] = pop(T.s3 + 0.5); if (p > 0) ov += badge(742, 716, '3', 30, a * o3, sc);
      [a, sc] = pop(T.s3 + 0.5); ov += leader(790, 742, 596, 820, a * o3 * seg(d3, 0.95, 1.1)) + label(id, 890, 716, 'keystone', a * o3, sc, { size: 32, w: 210, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s3 + 1.25); ov += check(170, 716, a * o3, sc) + label(id, 300, 716, 'locked', a * o3, sc, { size: 30, w: 170, fill: C.green, c: '#fff' });
      [a, sc] = pop(T.s3 + 2.4); ov += label(id, 540, 1010, 'the frame comes out', a * o3, sc, { size: 28, w: 340 }) + arrow(540, 1050, 540, 1150, a * o3, C.orange, 0.8);
    } else if (t < T.s5) {
      // step 4: weight presses the stones together
      const o4 = fo(T.s5);
      ov += weight(seg(d4, 0.15, 0.4) * o4);
      [a, sc] = pop(T.s4 + 0.2); ov += label(id, 250, 716, 'weight', a * o4, sc, { size: 32, w: 170, fill: C.orangeD, c: '#fff' });
      [a, sc, p] = pop(T.s4 + 1.0); if (p > 0) ov += badge(404, 1010, '4', 30, a * o4, sc);
      [a, sc] = pop(T.s4 + 1.0); ov += label(id, 588, 1010, 'pressed together', a * o4, sc, { size: 30, w: 300, fill: C.navy, c: '#fff' });
    } else {
      // step 5: the push at the feet, and the piers that hold it
      const o5 = fo(T.fin), k = 5 * Math.sin(t * 7);
      [a, sc] = pop(T.s5 + 0.3); ov += arrow(296 - k, 1092 + k * 0.5, 176 - k, 1164 + k * 0.5, a * o5, C.hot) + arrow(784 + k, 1092 + k * 0.5, 904 + k, 1164 + k * 0.5, a * o5, C.hot);
      [a, sc, p] = pop(T.s5 + 0.5); if (p > 0) ov += badge(384, 1010, '5', 30, a * o5, sc);
      [a, sc] = pop(T.s5 + 0.5); ov += label(id, 568, 1010, 'pushes outward', a * o5, sc, { size: 30, w: 290, fill: C.hot, c: '#fff' });
      [a, sc] = pop(T.s5 + 1.6); ov += arrow(26, 1262, 138, 1262, a * o5, C.green, 0.9) + arrow(1054, 1262, 942, 1262, a * o5, C.green, 0.9);
      [a, sc] = pop(T.s5 + 1.6); ov += leader(396, 1262, 316, 1262, a * o5) + leader(684, 1262, 764, 1262, a * o5) + label(id, 540, 1262, 'heavy supports', a * o5, sc, { size: 30, w: 290, fill: C.green, c: '#fff' });
    }
  } else {
    // the payoff
    [a, sc] = pop(T.fin + 0.9); ov += label(id, 232, 716, 'Segovia, Spain', a, sc, { size: 30, w: 290, fill: C.navy, c: '#fff' });
    [a, sc] = pop(T.fin + 3.0); ov += label(id, 856, 716, '167 arches', a, sc, { size: 32, w: 240 });
    [a, sc] = pop(T.fin + 4.4); ov += check(424, 1010, a, sc) + label(id, 588, 1010, 'no mortar', a, sc, { size: 32, w: 230, fill: C.green, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.s5, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 21 ? 58 : s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: Math.max(...s.reel.map(x => x.length)) > 37 ? 42 : 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `That's how a Roman aqueduct in Spain`, size: 44 }, { raw: `<tspan fill="${C.hint}">still stands: 167 arches,</tspan>`, size: 58, gap: 18 }, { raw: `<tspan fill="${C.hint}">no mortar.</tspan>`, size: 58, gap: 8 }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const s2 = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-75" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-75" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${s2})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-120" width="820" height="200" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-52" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a history fan</text>
      <text x="-244" y="0" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow ${HANDLE}</text>
      <text x="-244" y="46" font-family="${FONT}" font-weight="500" font-size="32" fill="${C.hint}">on ${PAGES}</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pic + ov + cards + (t < T.cta ? pagesPill() : '') + cta;
  stage(W, H, inner, id);
};
