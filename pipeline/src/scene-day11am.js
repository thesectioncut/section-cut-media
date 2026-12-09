/* The Section Cut — Day 11 AM scene: How a retaining wall holds back soil. Soil pushes sideways, harder the deeper it goes;
   a wall can tip over or slide out; a concrete wall's footing runs back under the soil, so the soil's own weight helps hold it down;
   trapped water pushes harder, so gravel and a drain pipe let it out (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. One picture: a yard on two levels, cut open across the wall between them. The high
   ground is on the right, the low ground on the left; the wall, its footing, the gravel and the drain pipe are seen in section.
   Not to scale. Everything that matters stays above y = 1620; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA', steel: '#2B3147',
  groove: '#4A546B',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993',
  grass: '#6CBF4B', grassD: '#4E9E33', grassL: '#8ED36B',
  board: '#E3E7EC', boardD: '#BFC6D0',
  hot: '#FF4B2B', green: '#2FB673', greenL: '#5FE0A0', sun: '#FFC93C',
  water: '#2E9BE6', waterD: '#1A73C0', waterL: '#8FD0FA',
  gravelBg: '#56617A', stoneE: '#7C8799', pot: '#D9713C', potD: '#B4552A'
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

/* ---------- geometry ---------- */
const YU = 850;                  // the high ground (the soil the wall holds back)
const YL = 1290;                 // the low ground
const WX0 = 400, WX1 = 464;      // the wall: its front face and its back face
const WT = 824;                  // the top of the wall
const WB = 1340;                 // the bottom of the wall = the top of the footing
const FB = 1414;                 // the bottom of the footing
const TOE = 318, HEEL = 726;     // the footing: a short toe in front, a long heel under the soil
const GX1 = 572, GY0 = 900;      // the gravel behind the wall
const PIPE = { x: 518, y: 1266, r: 25 };   // the drain pipe, seen end-on (it runs along the wall)
const PY = [905, 1004, 1103, 1202, 1300];   // the push arrows of step 1
const PL = [42, 86, 130, 174, 216];        // and how long each one is: longer with depth

const PEBBLES = (() => { const r = rng(7), out = []; for (let i = 0; i < 430; i++) { const x = -20 + r() * 1120, y = YU + 36 + r() * 1040; if (x < WX1 + 12 && y < YL + 36) continue; out.push({ x, y, r: 2.5 + r() * 6.5, l: r() > 0.5 }); } return out; })();
const SPECK = (seed, n, x0, y0, x1, y1) => { const r = rng(seed); let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${f1(x0 + r() * (x1 - x0))}" cy="${f1(y0 + r() * (y1 - y0))}" r="${f1(1.6 + r() * 2.6)}" fill="${r() > 0.5 ? C.concreteL : C.concreteD}"/>`; return s; };
const GRAVEL = pack(33, 2600, 5, 9, [WX1 + 2, GY0, GX1, WB], (x, y, r) => x > WX1 + 3 + r && x < GX1 - 1 - r && y > GY0 + 2 + r && y < WB - 2 - r && Math.hypot(x - PIPE.x, y - PIPE.y) > PIPE.r + r + 3);

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="690" fill="#000"/><rect x="-100" y="590" width="1300" height="50" fill="url(#fade${id})"/><rect x="-100" y="640" width="1300" height="1500" fill="#fff"/></mask>
  <clipPath id="foot${id}"><rect x="${TOE}" y="${WB}" width="${HEEL - TOE}" height="${FB - WB}"/></clipPath>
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

/* ---------- the picture ---------- */
const BACKDROP = (() => {
  // a tree and a fence on the high ground
  let s = `<rect x="914" y="730" width="26" height="124" rx="8" fill="${C.pineD}"/><circle cx="927" cy="712" r="72" fill="${C.grassD}"/><circle cx="876" cy="742" r="50" fill="${C.grass}"/><circle cx="980" cy="738" r="54" fill="${C.grass}"/><circle cx="940" cy="682" r="44" fill="${C.grassL}" opacity="0.6"/>`;
  s += `<rect x="520" y="776" width="600" height="14" fill="${C.boardD}"/><rect x="520" y="820" width="600" height="14" fill="${C.boardD}"/>`;
  for (let x = 532; x < 1100; x += 58) s += `<path d="M${x},852 L${x},770 L${x + 19},752 L${x + 38},770 L${x + 38},852 Z" fill="${C.board}" stroke="${C.boardD}" stroke-width="3"/>`;
  return s;
})();
const GROUND = (() => {
  let s = `<rect x="-20" y="${YL}" width="1120" height="800" fill="${C.soil}"/><rect x="${WX1}" y="${YU}" width="700" height="${YL - YU + 4}" fill="${C.soil}"/>`;
  for (const p of PEBBLES) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`;
  return s;
})();
const DECOR = (() => {
  // on the low ground: a flower pot and a ball
  let s = `<path d="M96,${YL - 62} q-26,-44 -6,-78 q22,30 14,78 Z M112,${YL - 62} q6,-62 44,-78 q4,44 -30,80 Z M104,${YL - 62} q-4,-70 6,-104 q20,48 6,104 Z" fill="${C.grassD}"/>`;
  s += `<path d="M70,${YL - 64} L150,${YL - 64} L138,${YL + 2} L82,${YL + 2} Z" fill="${C.pot}" stroke="${C.potD}" stroke-width="4" stroke-linejoin="round"/><rect x="62" y="${YL - 76}" width="96" height="18" rx="6" fill="${C.pot}" stroke="${C.potD}" stroke-width="4"/>`;
  s += `<circle cx="204" cy="${YL - 22}" r="24" fill="${C.sun}" stroke="${C.orangeD}" stroke-width="4"/><path d="M182,${YL - 30} q22,14 44,2" fill="none" stroke="${C.orangeD}" stroke-width="4"/>`;
  return s;
})();
const STEM = (() => {
  let s = `<rect x="${WX0}" y="${WT}" width="${WX1 - WX0}" height="${WB - WT}" fill="${C.concrete}"/>` + SPECK(61, 150, WX0 + 7, WT + 16, WX1 - 7, WB - 6);
  s += `<rect x="${WX0}" y="${WT}" width="${WX1 - WX0}" height="${WB - WT}" fill="none" stroke="${C.concreteD}" stroke-width="5"/>`;
  s += `<rect x="${WX0 - 7}" y="${WT - 10}" width="${WX1 - WX0 + 14}" height="18" rx="5" fill="${C.concreteL}" stroke="${C.concreteD}" stroke-width="4"/>`;
  return s;
})();
const FOOT = `<rect x="${TOE}" y="${WB}" width="${HEEL - TOE}" height="${FB - WB}" fill="${C.concrete}"/>` + SPECK(62, 150, TOE + 7, WB + 7, HEEL - 7, FB - 7);
const GRAVELS = `<rect x="${WX1}" y="${GY0}" width="${GX1 - WX1}" height="${WB - GY0}" rx="10" fill="${C.gravelBg}"/>` + stones(GRAVEL);
const PIPES = (() => {
  let s = `<circle cx="${PIPE.x}" cy="${PIPE.y}" r="${PIPE.r + 4}" fill="#fff"/><circle cx="${PIPE.x}" cy="${PIPE.y}" r="${PIPE.r}" fill="#EEF1F5" stroke="${C.steel}" stroke-width="4"/><circle cx="${PIPE.x}" cy="${PIPE.y}" r="${PIPE.r - 10}" fill="${C.navy2}"/>`;
  for (let i = 0; i < 6; i++) { const an = (i / 6) * Math.PI * 2 + 0.52; s += `<circle cx="${f1(PIPE.x + Math.cos(an) * (PIPE.r - 5))}" cy="${f1(PIPE.y + Math.sin(an) * (PIPE.r - 5))}" r="3.6" fill="${C.steel}"/>`; }
  return s;
})();

/* o: {rot: the wall tips (degrees, negative = toward the low side), dx: the wall slides, foot: the footing 0..1, heel: how far it has grown,
       hiFoot, block: highlights, grav, pipe, water: level 0..1, rain, flow} */
function picture(id, t, o) {
  const th = o.rot * Math.PI / 180, cs = Math.cos(th), sn = Math.sin(th);
  const wp = (x, y) => [WX0 + o.dx + (x - WX0) * cs - (y - WB) * sn, WB + (x - WX0) * sn + (y - WB) * cs];
  const moved = Math.abs(o.rot) > 0.01 || Math.abs(o.dx) > 0.1;
  let s = BACKDROP + GROUND;
  // the soil follows the wall when it moves
  if (moved) s += `<polygon points="${ptsStr([wp(WX1 - 2, WB), wp(WX1 - 2, YU), [WX1 + 3, YU], [WX1 + 3, WB + 16]])}" fill="${C.soil}"/>`;
  // grass on both levels
  const g0 = wp(WX1 - 2, YU), g1 = wp(WX1 - 2, YU + 22), g2 = wp(WX1 - 2, YU + 16);
  s += `<polygon points="${ptsStr([g0, [1100, YU], [1100, YU + 22], g1])}" fill="${C.grass}"/><polygon points="${ptsStr([g2, [1100, YU + 16], [1100, YU + 22], g1])}" fill="${C.grassD}"/>`;
  const lx = wp(WX0, YL)[0] + 8;
  s += `<rect x="-20" y="${YL}" width="${f1(lx + 20)}" height="22" fill="${C.grass}"/><rect x="-20" y="${YL + 16}" width="${f1(lx + 20)}" height="6" fill="${C.grassD}"/>`;
  if (o.dx < -1) { const k = clamp(-o.dx / 80); s += `<ellipse cx="${f1(WX0 + o.dx - 20)}" cy="${YL + 6}" rx="${f1(46 * k)}" ry="${f1(24 * k)}" fill="${C.grass}"/>`; }
  s += DECOR;
  // the soil whose weight sits on the footing
  if (o.block > 0.01) s += `<rect x="${WX1 + 6}" y="${YU + 28}" width="${HEEL - WX1 - 12}" height="${WB - YU - 34}" rx="10" fill="#fff" opacity="${(0.2 * o.block).toFixed(2)}"/><rect x="${WX1 + 6}" y="${YU + 28}" width="${HEEL - WX1 - 12}" height="${WB - YU - 34}" rx="10" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="16 12" opacity="${(0.9 * o.block).toFixed(2)}"/>`;
  // gravel, water, drain pipe
  if (o.grav > 0.01) s += `<g opacity="${clamp(o.grav * 1.6).toFixed(2)}" transform="translate(${(WX1 + GX1) / 2},${WB}) scale(${lerp(0.9, 1, easeOut(o.grav)).toFixed(3)}) translate(${-(WX1 + GX1) / 2},${-WB})">${GRAVELS}</g>`;
  if (o.water > 0.005) {
    const y = lerp(WB, 968, o.water); let wave = `M${WX1},${f1(y)}`;
    for (let x = WX1; x < 1100; x += 40) wave += ` q10,${f1(-5 + 2 * Math.sin(t * 5 + x))} 20,0 t20,0`;
    s += `<path d="${wave} L1100,${WB} L${WX1},${WB} Z" fill="#3FA9F5" opacity="0.66"/><path d="${wave}" fill="none" stroke="${C.waterL}" stroke-width="5" opacity="0.9"/>`;
  }
  if (o.flow > 0.01) {
    // water going down through the gravel to the pipe
    for (let i = 0; i < 6; i++) { const u = (t * 0.9 + i / 6) % 1, x = WX1 + 30 + (i % 3) * 26, y = lerp(GY0 + 14, PIPE.y - 44, u); s += `<path d="M${x},${f1(y)} q-9,14 0,22 q9,-8 0,-22 Z" fill="${C.waterL}" stroke="${C.waterD}" stroke-width="2.5" opacity="${(o.flow * clamp(u * 5) * clamp((1 - u) * 5)).toFixed(2)}"/>`; }
  }
  if (o.pipe > 0.01) s += `<g opacity="${clamp(o.pipe * 1.6).toFixed(2)}" transform="translate(${PIPE.x},${PIPE.y}) scale(${Math.max(0.001, easeBack(o.pipe)).toFixed(3)}) translate(${-PIPE.x},${-PIPE.y})">${PIPES}</g>`;
  // the footing
  if (o.foot > 0.01) {
    const x0 = lerp(WX0, TOE, o.heel), x1 = lerp(WX1, HEEL, o.heel), grow = o.heel > 0.005 && o.heel < 0.995;
    s += `<g opacity="${o.foot.toFixed(2)}"><g clip-path="url(#foot${id})"><g clip-path="inset(0)"><rect x="${f1(x0)}" y="${WB}" width="${f1(x1 - x0)}" height="${FB - WB}" fill="${C.concrete}"/></g></g>`;
    s += `<svg x="${f1(x0)}" y="${WB}" width="${f1(x1 - x0)}" height="${FB - WB}" viewBox="${f1(x0)} ${WB} ${f1(x1 - x0)} ${FB - WB}" overflow="hidden">${FOOT}</svg>`;
    s += `<rect x="${f1(x0)}" y="${WB}" width="${f1(x1 - x0)}" height="${FB - WB}" fill="none" stroke="${C.concreteD}" stroke-width="5"/>`;
    if (grow) s += `<rect x="${f1(x1 - 5)}" y="${WB - 3}" width="10" height="${FB - WB + 6}" rx="5" fill="${C.orange}"/><rect x="${f1(x0 - 5)}" y="${WB - 3}" width="10" height="${FB - WB + 6}" rx="5" fill="${C.orange}"/>`;
    if (o.hiFoot > 0.01) s += `<rect x="${TOE - 7}" y="${WB - 7}" width="${HEEL - TOE + 14}" height="${FB - WB + 14}" rx="10" fill="${C.orange}" opacity="${(0.3 * o.hiFoot).toFixed(2)}"/><rect x="${TOE - 7}" y="${WB - 7}" width="${HEEL - TOE + 14}" height="${FB - WB + 14}" rx="10" fill="none" stroke="${C.orange}" stroke-width="9" opacity="${o.hiFoot.toFixed(2)}"/>`;
    s += `</g>`;
  }
  // the wall
  s += `<g transform="translate(${f1(o.dx)},0) rotate(${o.rot.toFixed(3)},${WX0},${WB})">${STEM}`;
  if (o.pipe > 0.01) s += `<g opacity="${clamp(o.pipe * 1.6).toFixed(2)}"><rect x="${WX0 - 12}" y="${PIPE.y - 10}" width="${WX1 - WX0 + 14}" height="20" rx="4" fill="${C.groove}" stroke="#fff" stroke-width="3"/><rect x="${WX0 - 12}" y="${PIPE.y + 1}" width="${WX1 - WX0 + 14}" height="6" fill="${C.water}" opacity="${o.flow.toFixed(2)}"/></g>`;
  s += `</g>`;
  if (o.foot > 0.5 && !moved) s += `<rect x="${WX0 + 2.5}" y="${WB - 6}" width="${WX1 - WX0 - 5}" height="12" fill="${C.concrete}" opacity="${o.foot.toFixed(2)}"/>`;
  // water coming out of the weep hole
  if (o.flow > 0.01) {
    const x = WX0 - 12, y = PIPE.y + 4, k = o.flow;
    s += `<path d="M${x},${y} q-22,2 -26,${YL - y}" fill="none" stroke="${C.waterL}" stroke-width="13" stroke-linecap="round" opacity="${k.toFixed(2)}"/><path d="M${x},${y} q-22,2 -26,${YL - y}" fill="none" stroke="${C.water}" stroke-width="8" stroke-linecap="round" opacity="${k.toFixed(2)}"/>`;
    s += `<rect x="${f1(x - 26 - 130 * k)}" y="${YL - 5}" width="${f1(130 * k + 14)}" height="11" rx="5.5" fill="${C.water}" opacity="${k.toFixed(2)}"/>`;
    for (let i = 0; i < 3; i++) { const u = (t * 1.7 + i / 3) % 1; s += `<circle cx="${f1(x - 30 - u * 34 * (i - 1))}" cy="${f1(YL - 6 - Math.sin(u * Math.PI) * 20)}" r="4.5" fill="${C.waterL}" opacity="${(k * (1 - u)).toFixed(2)}"/>`; }
  }
  // rain on the high ground
  if (o.rain > 0.01) {
    for (let i = 0; i < 26; i++) { const u = (t * 1.5 + i * 0.137) % 1, x = 486 + ((i * 97) % 590), y = 580 + u * 262; s += `<line x1="${x}" y1="${f1(y)}" x2="${x - 7}" y2="${f1(y + 30)}" stroke="${C.water}" stroke-width="6" stroke-linecap="round" opacity="${(o.rain * 0.9 * clamp(u * 6) * clamp((1 - u) * 6)).toFixed(2)}"/>`; }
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
  { n: '1', title: 'Soil pushes sideways', reel: ['The deeper it goes,', 'the harder it pushes.'] },
  { n: '2', title: 'Two ways to fail', reel: ['A wall can tip over,', 'or slide out.'] },
  { n: '3', title: 'The hidden footing', reel: ['It runs back under the soil.', "The soil's weight holds it down."] },
  { n: '4', title: 'Let the water out', reel: ['Trapped water pushes harder.', 'Gravel and a drain pipe fix it.'] }
];
const HOOK = [{ t: "Why doesn't this wall", size: 62 }, { t: 'tip over?', size: 80, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> the soil holds it down.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29.1;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 4.014, s1: 4.364, s2: 8.442, s3: 12.185, s4: 16.995, fin: 22.6, cta: 26.015, len: 29.1 };
  const pre = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, df = t - T.fin;
  const D2 = T.s3 - T.s2;
  let a, sc, p;

  /* ----- the state of the wall ----- */
  const o = { rot: 0, dx: 0, foot: 0, heel: 1, hiFoot: 0, block: 0, grav: 0, pipe: 0, water: 0, rain: 0, flow: 0 };
  const TIP = -13, SLIDE = -84, u2 = d2 / D2;
  if (pre) {
    o.foot = 1 - seg(t, T.tear0, T.s1 - 0.02);
    o.hiFoot = seg(t, 2.3, 2.6) * (1 - seg(t, 3.5, 3.9)) * (0.75 + 0.25 * Math.sin(t * 9));
  } else if (t < T.s2) {
    // step 1: a plain wall, and the soil pushing on it
    o.rot = -1.2 * seg(d1, 2.9, 3.2) * (0.5 + 0.5 * Math.sin((d1 - 2.9) * 9));
  } else if (t < T.s3) {
    // step 2: it tips over, stands back up, then slides out
    o.rot = TIP * (easeInOut(seg(u2, 0.16, 0.38)) - easeInOut(seg(u2, 0.54, 0.62)));
    o.dx = SLIDE * easeInOut(seg(u2, 0.66, 0.84));
  } else if (t < T.s4) {
    // step 3: back in place, and the footing grows under the soil
    o.dx = SLIDE * (1 - easeInOut(seg(d3, 0, 0.4)));
    o.foot = seg(d3, 0.3, 0.45); o.heel = easeInOut(seg(d3, 0.4, 1.4));
    o.block = seg(d3, 2.2, 2.6);
  } else if (!post) {
    // step 4: rain, trapped water, then gravel and a drain pipe
    o.foot = 1;
    o.rain = seg(d4, 0.05, 0.3) * (1 - seg(d4, 2.9, 3.5));
    o.water = easeInOut(seg(d4, 0.2, 1.5)) * (1 - easeInOut(seg(d4, 2.7, 4.2)));
    o.grav = seg(d4, 1.9, 2.3); o.pipe = seg(d4, 2.25, 2.6); o.flow = seg(d4, 2.7, 3.1);
  } else {
    o.foot = 1; o.grav = 1; o.pipe = 1; o.flow = lerp(1, 0.55, seg(df, 0.2, 1.2));
  }
  const th = o.rot * Math.PI / 180;
  const wp = (x, y) => [WX0 + o.dx + (x - WX0) * Math.cos(th) - (y - WB) * Math.sin(th), WB + (x - WX0) * Math.sin(th) + (y - WB) * Math.cos(th)];
  const pic = `<g mask="url(#topMask${id})">${picture(id, t, o)}</g>`;

  /* ----- marks on the picture (screen coordinates) ----- */
  let ov = '';
  const bob = 6 + 6 * Math.sin(t * 8);            // the arrows keep pushing
  const pushArrow = (y, len, al, grow = 1) => { const hx = wp(WX1, y)[0] + 12 + (grow >= 1 ? 6 - bob / 2 : 0); return arrow(hx + len * grow, y, hx, y, al); };
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.25);
    [[940, 80], [1070, 130], [1200, 180]].forEach(([y, len], i) => { const q = seg(t, 0.15 + i * 0.12, 0.45 + i * 0.12); ov += pushArrow(y, len, qa * clamp(q * 2), easeOut(q)); });
    { const q = easeBack(seg(t, 0.4, 0.75)), pulse = 1 + 0.06 * Math.sin(t * 6); ov += badge(WX0 + 32, 756, '?', 30, qa * clamp(q * 2), Math.max(0.001, q) * pulse); }
    [a, sc] = pop(1.2); ov += label(id, 842, 1070, 'soil pushes', a * qa, sc, { size: 30, w: 240 });
    [a, sc] = pop(2.6); ov += leader(250, 1486, 352, WB + 38, a * qa) + label(id, 250, 1512, 'hidden footing', a * qa, sc, { size: 30, w: 286 });
  } else if (!post) {
    const o1 = 1 - seg(t, T.s2 - 0.25, T.s2 - 0.05), o2 = 1 - seg(t, T.s3 - 0.2, T.s3), o3 = 1 - seg(t, T.s4 - 0.2, T.s4);
    if (t < T.s2) {
      // step 1: the push grows with depth
      PY.forEach((y, i) => { const q = seg(d1, 0.2 + i * 0.26, 0.5 + i * 0.26); ov += pushArrow(y, PL[i], clamp(q * 2), easeOut(q)); });
      { const q = seg(d1, 1.5, 1.9); if (q > 0) ov += `<line x1="${WX1 + 12 + PL[0] + 22}" y1="${PY[0] - 30}" x2="${f1(lerp(WX1 + 12 + PL[0] + 22, WX1 + 12 + PL[4] + 26, q))}" y2="${f1(lerp(PY[0] - 30, PY[4] + 30, q))}" stroke="#fff" stroke-width="6" stroke-dasharray="4 16" stroke-linecap="round" opacity="0.95"/>`; }
      [a, sc, p] = pop(T.s1 + 0.3); if (p > 0) ov += badge(880, 1050, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 1.7); ov += label(id, 692, PY[0], 'small push', a * o1, sc, { size: 28, w: 212 });
      [a, sc] = pop(T.s1 + 2.4); ov += label(id, 842, PY[4], 'big push', a * o1, sc, { size: 30, w: 196, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s1 + 0.2); ov += leader(210, 1000, WX0 - 4, 1000, a * o1) + label(id, 150, 1000, 'plain wall', a * o1, sc, { size: 28, w: 200 });
    } else if (t < T.s3) {
      // step 2: tips over, slides out
      [1, 2, 4].forEach(i => { ov += pushArrow(PY[i], PL[i] * 0.8, 0.9 * o2); });
      { const b = wp(WX0 + 32, 756); [a, sc, p] = pop(T.s2 + 0.2); if (p > 0) ov += badge(f1(b[0]), f1(b[1]), '2', 30, a * o2, sc); }
      [a, sc] = pop(T.s2 + 0.36 * D2); ov += cross(66, 716, a * o2, sc) + label(id, 208, 716, 'tips over', a * o2, sc, { size: 30, w: 200, fill: C.hot, c: '#fff' });
      [a, sc] = pop(T.s2 + 0.82 * D2); ov += cross(66, 1040, a * o2, sc) + label(id, 196, 1040, 'slides out', a * o2, sc, { size: 30, w: 200, fill: C.hot, c: '#fff' });
    } else if (t < T.s4) {
      // step 3: the footing, and the weight of the soil on it
      [1, 2, 4].forEach(i => { ov += pushArrow(PY[i], PL[i] * 0.8, 0.9 * (1 - seg(d3, 1.9, 2.3)) * o3); });
      [a, sc, p] = pop(T.s3 + 1.3); if (p > 0) ov += badge(HEEL - 66, WB + 36, '3', 30, a * o3, sc);
      [a, sc] = pop(T.s3 + 1.4); ov += leader(250, 1486, 352, WB + 38, a * o3) + label(id, 250, 1512, 'footing', a * o3, sc, { size: 30, w: 170 });
      [510, 595, 680].forEach((x, i) => { const q = seg(d3, 2.5 + i * 0.14, 2.8 + i * 0.14); ov += arrow(x, 912, x, lerp(950, WB - 12 - bob, easeOut(q)), clamp(q * 2) * o3); });
      [a, sc] = pop(T.s3 + 2.9); ov += label(id, 890, 1040, "soil's weight", a * o3, sc, { size: 30, w: 250, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s3 + 3.7); ov += check(84, 1040, a * o3, sc) + label(id, 232, 1040, 'stays put', a * o3, sc, { size: 30, w: 196, fill: C.green, c: '#fff' });
    } else {
      // step 4: trapped water, then the way out
      [a, sc, p] = pop(T.s4 + 0.3); if (p > 0) ov += badge(924, 1000, '4', 30, a, sc);
      const w1 = 1 - seg(d4, 2.5, 2.9);
      { const q = seg(d4, 1.0, 1.3); ov += arrow(WX1 + 30 + 190 * easeOut(q) - bob, 1160, WX1 + 14 + 6 - bob, 1160, clamp(q * 2) * w1, C.hot); }
      [a, sc] = pop(T.s4 + 1.2); ov += label(id, 838, 1160, 'water pushes too', a * w1, sc, { size: 28, w: 300, fill: C.hot, c: '#fff' });
      [a, sc] = pop(T.s4 + 2.3); ov += leader(700, 960, GX1 - 16, 960, a) + label(id, 786, 960, 'gravel', a, sc, { size: 30, w: 156 });
      [a, sc] = pop(T.s4 + 2.75); ov += leader(660, PIPE.y, PIPE.x + 30, PIPE.y, a) + label(id, 778, PIPE.y, 'drain pipe', a, sc, { size: 30, w: 220 });
      [a, sc] = pop(T.s4 + 3.3); ov += leader(196, 1066, WX0 - 30, PIPE.y - 6, a) + label(id, 170, 1040, 'water out', a, sc, { size: 30, w: 206, fill: C.water, c: '#fff' });
    }
    ov = `<g opacity="${(1 - seg(t, T.fin, T.fin + 0.2)).toFixed(2)}">${ov}</g>`;
  }
  if (post) {
    // the payoff: the same soil pushes the wall and holds it down
    [[970, 90], [1110, 120]].forEach(([y, len], i) => { const q = seg(df, 0.45 + i * 0.12, 0.75 + i * 0.12); ov += pushArrow(y, len, clamp(q * 2), easeOut(q)); });
    [a, sc] = pop(T.fin + 0.75); ov += label(id, 846, 1040, 'pushes', a, sc, { size: 30, w: 166 });
    [652, 708].forEach((x, i) => { const q = seg(df, 1.35 + i * 0.14, 1.65 + i * 0.14); ov += arrow(x, 912, x, lerp(950, WB - 12 - bob, easeOut(q)), clamp(q * 2)); });
    [a, sc] = pop(T.fin + 1.7); ov += label(id, 860, 1210, 'holds', a, sc, { size: 30, w: 150, fill: C.orangeD, c: '#fff' });
    [a, sc] = pop(T.fin + 2.2); ov += check(WX0 - 96, 1040, a, sc);
    [a, sc] = pop(T.fin + 2.4); ov += label(id, 540, 1466, 'the wall stays put', a, sc, { size: 30, w: 350, fill: C.green, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `The soil that pushes the wall`, size: 50 }, { raw: `<tspan fill="${C.hint}">also holds it down.</tspan>`, size: 50, gap: 18 }], { center: true, pad: 50 });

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
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pic + ov + cards + cta;
  stage(W, H, inner, id);
};
