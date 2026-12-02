/* The Section Cut — Day 4 PM scene: Why doesn't your house sink? How a footing spreads the load (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. A cut through the edge of a house over a crawl space:
   outdoors | wall, floor framing, foundation wall | crawl space, with the soil cut open below. Scale: 13 px = 1 inch.
   Everything that matters stays above y = 1620; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450', clay: '#7A6455', clayD: '#5C4A3E',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA', steel: '#2B3147',
  wood: '#CB9257', woodD: '#A8733D', woodL: '#DDAA72',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993', osb: '#D3A862', batt: '#F6D77A', battD: '#E2B94F',
  room: '#F6EFE4', roomD: '#E9DFD0', crawl: '#39436A', grass: '#6CBF4B', grassD: '#4E9E33',
  siding: '#52B3AC', sidingD: '#2C8580', sidingL: '#8AD2CC', board: '#E3E7EC', boardD: '#BFC6D0',
  hot: '#FF4B2B', hotL: '#FF6A4D', green: '#2FB673', greenL: '#5FE0A0'
};
const FONT = "Poppins, 'Inter', sans-serif";

/* ---------- helpers ---------- */
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeIn = t => t * t * t;
const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const f1 = v => v.toFixed(1);
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hex(a), B = hex(b); t = clamp(t); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join(''); };

/* ---------- geometry ---------- */
const IN = 13;                                              // pixels per inch
const G = { cx: 470, w0: 418, w1: 522, floor: 780, top: 934, grade: 1010, crawl: 1070, foot: 1330, base: 1450 };   // foundation wall 8 in. wide; it stands on the footing at y = foot
const WALL_IN = 8, FOOT_IN = 24, WIDE_IN = 40;              // widths shown, in inches
const LOAD = 2000;                                          // example load: pounds on each foot of wall
const LIMIT = 1500, SOFT_LIMIT = 800;                       // what the soil can carry, pounds per square foot (clay in the code table; a softer soil for step 5)
const FADE = [600, 690];
const BP = { 1: [470, 1130], 2: [470, 1266], 3: [0, 1390], 4: [0, 1390], 5: [196, 1270] };

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="topMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="${FADE[0] + 100}" fill="#000"/><rect x="-100" y="${FADE[0]}" width="1300" height="${FADE[1] - FADE[0]}" fill="url(#fade${id})"/><rect x="-100" y="${FADE[1]}" width="1300" height="1500" fill="#fff"/></mask>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}

function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

/* ---------- the ground ---------- */
const PEBBLES = (() => { const r = rng(7), out = []; for (let i = 0; i < 190; i++) { const x = r() * 1080, y = G.grade + 15 + r() * 900; if (x > G.cx && y < G.crawl + 12) continue; out.push({ x, y, r: 2.5 + r() * 6.5, l: r() > 0.5 }); } return out; })();
const WAVES = (() => { const r = rng(23), out = []; for (let i = 0; i < 46; i++) { const x = r() * 1040, y = G.crawl + 40 + r() * 820; out.push({ x, y, w: 26 + r() * 30 }); } return out; })();
/* soft 0..1 turns the soil into a softer, wetter one */
function drawSoil(soft) {
  const col = mix(C.soil, C.clay, soft);
  let s = `<rect x="-20" y="${G.grade}" width="${G.cx + 20}" height="1000" fill="${col}"/><rect x="${G.cx}" y="${G.crawl}" width="700" height="1000" fill="${col}"/>`;
  for (const p of PEBBLES) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? mix(C.soilL, '#94806F', soft) : mix(C.soilD, C.clayD, soft)}" opacity="0.75"/>`;
  if (soft > 0.01) for (const w of WAVES) s += `<path d="M${f1(w.x)},${f1(w.y)} q${f1(w.w / 4)},-9 ${f1(w.w / 2)},0 t${f1(w.w / 2)},0" fill="none" stroke="${C.clayD}" stroke-width="4" stroke-linecap="round" opacity="${(0.7 * soft).toFixed(2)}"/>`;
  let blades = ''; const r = rng(5);
  for (let i = 0; i < 34; i++) { const x = 6 + i * 11.6 + r() * 5, h = 12 + r() * 16; blades += `<path d="M${f1(x)},${G.grade + 4} q${f1(-3 + r() * 6)},${f1(-h * 0.6)} ${f1(-4 + r() * 8)},${f1(-h)}" stroke="${r() > 0.5 ? C.grass : C.grassD}" stroke-width="4" fill="none" stroke-linecap="round"/>`; }
  s += `<g><circle cx="92" cy="${G.grade - 52}" r="50" fill="${C.grassD}"/><circle cx="150" cy="${G.grade - 64}" r="58" fill="${C.grass}"/><circle cx="206" cy="${G.grade - 44}" r="44" fill="${C.grassD}"/><circle cx="132" cy="${G.grade - 84}" r="10" fill="#8ED36B"/><circle cx="176" cy="${G.grade - 50}" r="8" fill="#8ED36B"/></g>`;
  s += `<rect x="-20" y="${G.grade}" width="${G.w0 + 20}" height="24" fill="${C.grass}"/><rect x="-20" y="${G.grade + 18}" width="${G.w0 + 20}" height="8" fill="${C.grassD}"/>${blades}`;
  return s;
}

/* ---------- the house: everything that rides on the foundation wall ---------- */
const SPECK = (() => { const r = rng(61), out = []; for (let i = 0; i < 70; i++) out.push({ x: G.w0 + 12 + r() * 80, y: G.top + 8 + r() * (G.foot - G.top - 16), r: 1.6 + r() * 2.6, l: r() > 0.5 }); return out; })();
function drawHouse() {
  const F = G.floor, x0 = G.w0, inX = x0 + 84;       // inX: the room side of the drywall
  let s = '';
  // room, baseboard, a plant
  s += `<rect x="${inX}" y="480" width="640" height="${F - 480}" fill="${C.room}"/><rect x="${inX}" y="${F - 32}" width="640" height="32" fill="#fff"/><rect x="${inX}" y="${F - 36}" width="640" height="5" fill="${C.roomD}"/>`;
  s += `<g transform="translate(0,${F - 772})"><path d="M900,720 q-34,-50 -12,-108 q26,52 12,108 M900,720 q-4,-70 34,-112 q4,62 -34,112 M900,720 q-52,-22 -66,-74 q46,16 66,74" fill="${C.grass}"/><path d="M872,716 h56 l-8,56 h-40 z" fill="${C.orange}"/><rect x="868" y="708" width="64" height="14" rx="4" fill="${C.orangeD}"/></g>`;
  // floor: subfloor on joists, rim joist, sill plate
  s += `<rect x="${x0 + 20}" y="${F + 14}" width="720" height="120" fill="${C.pine}"/><rect x="${x0 + 20}" y="${F + 14}" width="720" height="7" fill="${C.pineL}"/>`;
  for (const [x, y, w] of [[530, 44, 200], [770, 66, 240], [610, 96, 160], [900, 36, 130], [560, 112, 110]]) s += `<rect x="${x}" y="${F + y}" width="${w}" height="4" rx="2" fill="${C.pineD}" opacity=".45"/>`;
  s += `<rect x="${x0}" y="${F + 14}" width="20" height="120" fill="${C.pineD}"/><rect x="${x0}" y="${F}" width="720" height="14" fill="${C.wood}"/><rect x="${x0}" y="${F}" width="720" height="4" fill="${C.woodL}"/><rect x="${inX}" y="${F - 7}" width="640" height="8" fill="${C.woodD}"/>`;
  s += `<rect x="${x0}" y="${F + 134}" width="104" height="20" fill="${C.pineD}"/><rect x="${x0}" y="${F + 134}" width="104" height="5" fill="${C.pine}"/>`;
  // the wall above: insulation between plates, drywall inside, sheathing and lap siding outside
  s += `<rect x="${x0}" y="480" width="72" height="${F - 20 - 480}" fill="${C.batt}"/>`;
  for (let y = 520; y < F - 34; y += 34) s += `<path d="M${x0 + 4},${y} q16,-13 32,0 t32,0" fill="none" stroke="${C.battD}" stroke-width="4" stroke-linecap="round"/>`;
  s += `<rect x="${x0}" y="${F - 20}" width="72" height="20" fill="${C.pine}"/><rect x="${x0}" y="${F - 20}" width="72" height="5" fill="${C.pineL}"/><rect x="${x0 + 72}" y="480" width="12" height="${F - 480}" fill="${C.board}"/><rect x="${x0 + 81}" y="480" width="3" height="${F - 480}" fill="${C.boardD}"/>`;
  s += `<rect x="${x0 - 10}" y="480" width="10" height="${G.top - 480}" fill="${C.osb}"/>`;
  for (let y = G.top + 2 - 46 * 11; y < G.top; y += 46) s += `<polygon points="${x0 - 10},${y} ${x0 - 10},${y + 52} ${x0 - 32},${y + 52} ${x0 - 23},${y}" fill="${C.siding}"/><rect x="${x0 - 32}" y="${y + 45}" width="22" height="7" fill="${C.sidingD}"/>`;
  // the foundation wall
  s += `<rect x="${x0}" y="${G.top}" width="104" height="${G.foot - G.top}" fill="${C.concrete}"/><rect x="${x0}" y="${G.top}" width="8" height="${G.foot - G.top}" fill="${C.concreteL}"/><rect x="${G.w1 - 8}" y="${G.top}" width="8" height="${G.foot - G.top}" fill="${C.concreteD}"/>`;
  for (const p of SPECK) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.concreteL : C.concreteD}"/>`;
  return s;
}
/* the footing: hw = half its width in px, a = how much of it is there */
function drawFooting(hw, a) {
  if (a <= 0.01) return '';
  const x = G.cx - hw, w = 2 * hw, r = rng(88);
  let sp = '';
  for (let i = 0; i < Math.round(w / 9); i++) sp += `<circle cx="${f1(x + 10 + r() * (w - 20))}" cy="${f1(G.foot + 12 + r() * (G.base - G.foot - 24))}" r="${f1(1.6 + r() * 2.6)}" fill="${r() > 0.5 ? C.concreteL : C.concreteD}"/>`;
  const bx = Math.min(hw - 40, 62);
  return `<g opacity="${a.toFixed(2)}"><rect x="${f1(x)}" y="${G.foot}" width="${f1(w)}" height="${G.base - G.foot}" rx="6" fill="${C.concrete}"/>${sp}<rect x="${f1(x)}" y="${G.foot}" width="${f1(w)}" height="7" rx="3" fill="${C.concreteL}"/><rect x="${f1(x + 2.5)}" y="${G.foot + 2.5}" width="${f1(w - 5)}" height="${G.base - G.foot - 5}" rx="5" fill="none" stroke="${C.concreteD}" stroke-width="5"/>
    ${bx > 16 ? `<circle cx="${f1(G.cx - bx)}" cy="${G.base - 34}" r="9" fill="${C.steel}"/><circle cx="${f1(G.cx + bx)}" cy="${G.base - 34}" r="9" fill="${C.steel}"/>` : ''}</g>`;
}

/* ---------- the load ---------- */
/* weight running down the wall */
function chevrons(a, t, y0, y1) {
  if (a <= 0.01) return '';
  let s = '';
  const span = y1 - y0;
  for (let i = 0; i < 9; i++) { const u = ((t * 0.34 + i / 9) % 1), y = y0 + u * span; s += `<path d="M${G.cx - 24},${f1(y - 13)} L${G.cx},${f1(y + 13)} L${G.cx + 24},${f1(y - 13)}" fill="none" stroke="${C.orange}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" opacity="${(clamp(u * 8) * clamp((1 - u) * 8)).toFixed(2)}"/>`; }
  return `<g opacity="${a.toFixed(2)}">${s}</g>`;
}
/* what the soil feels under a base w px wide at height y: arrows that get longer and turn red as the pressure rises */
function pressure(w, y, p, limit, t, a) {
  if (a <= 0.01) return '';
  const over = p > limit + 1, col = over ? C.hot : C.green, L = lerp(52, 156, clamp((p - 600) / 2400));
  const n = Math.max(3, Math.floor(w / 42));
  let s = `<ellipse cx="${G.cx}" cy="${f1(y + L * 0.5)}" rx="${f1(w / 2 + 36)}" ry="${f1(L * 0.72 + 26)}" fill="${col}" opacity="0.24"/>`;
  for (let i = 0; i < n; i++) {
    const x = G.cx - w / 2 + (i + 0.5) * w / n, e = y + L + 5 * Math.sin(t * 8 + i * 1.3);
    const shaft = sw => `<line x1="${f1(x)}" y1="${f1(y + 10)}" x2="${f1(x)}" y2="${f1(e - 16)}" stroke-width="${sw}" stroke-linecap="round"/>`;
    s += `<g stroke="#fff" fill="#fff">${shaft(15)}<polygon points="${f1(x - 17)},${f1(e - 22)} ${f1(x + 17)},${f1(e - 22)} ${f1(x)},${f1(e + 5)}" stroke-width="6" stroke-linejoin="round"/></g><g stroke="${col}" fill="${col}">${shaft(8)}<polygon points="${f1(x - 13)},${f1(e - 20)} ${f1(x + 13)},${f1(e - 20)} ${f1(x)},${f1(e)}" stroke="none"/></g>`;
  }
  return `<g opacity="${a.toFixed(2)}">${s}</g>`;
}
/* the reading: pressure on the soil against what the soil can carry */
function gauge(id, a, sc, p, limit, t) {
  if (a <= 0.01) return '';
  const X = 612, Y = 1094, W = 440, H = 214, bx = 24, bw = W - 48, max = 3300;
  const over = p > limit + 1, col = over ? C.hotL : C.greenL;
  const lx = bx + bw * limit / max, px = bx + bw * clamp(p / max, 0.03, 0.97);
  const num = (Math.round(p / 10) * 10).toLocaleString('en-US');
  const pulse = over ? 1 + 0.03 * Math.sin(t * 12) : 1;
  return `<g transform="translate(${X + W / 2},${Y + H / 2}) scale(${(sc * pulse).toFixed(3)}) translate(${-W / 2},${-H / 2})" opacity="${a.toFixed(2)}">
    <rect width="${W}" height="${H}" rx="32" fill="${C.navy}" filter="url(#shadow${id})"/>
    <text x="${bx}" y="46" font-family="${FONT}" font-weight="700" font-size="23" fill="${C.hint}" letter-spacing="1.5">PRESSURE ON THE SOIL</text>
    <text x="${bx}" y="112" font-family="${FONT}" font-weight="700" font-size="64" fill="${col}">${num}<tspan font-size="30" font-weight="500" fill="#fff" dx="12">lb / sq ft</tspan></text>
    <rect x="${bx}" y="136" width="${bw}" height="22" rx="11" fill="${C.hotL}"/><rect x="${bx}" y="136" width="${f1(lx - bx)}" height="22" rx="11" fill="${C.green}"/><rect x="${f1(lx - 12)}" y="136" width="12" height="22" fill="${C.green}"/>
    <rect x="${f1(lx - 2.5)}" y="128" width="5" height="38" rx="2" fill="#fff"/>
    <text x="${f1(Math.max(lx, bx + 62))}" y="196" text-anchor="middle" font-family="${FONT}" font-weight="500" font-size="25" fill="#fff">soil limit</text>
    <circle cx="${f1(px)}" cy="147" r="17" fill="#fff"/><circle cx="${f1(px)}" cy="147" r="10.5" fill="${over ? C.hot : C.green}"/></g>`;
}
/* a width, marked with a bracket and a label */
function dim(id, x0, x1, y, text, lx, a) {
  if (a <= 0.01) return '';
  const w = text.length * 17.5 + 44;
  return `<g opacity="${a.toFixed(2)}"><g stroke="#fff" stroke-width="6" stroke-linecap="round"><line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}"/><line x1="${x0}" y1="${y - 14}" x2="${x0}" y2="${y + 14}"/><line x1="${x1}" y1="${y - 14}" x2="${x1}" y2="${y + 14}"/></g>
    <g transform="translate(${lx},${y})"><rect x="${-w / 2}" y="-27" width="${w}" height="54" rx="27" fill="#fff" filter="url(#soft${id})"/><text x="0" y="11" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="31" fill="${C.navy}">${esc(text)}</text></g></g>`;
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
  { n: '1', title: 'The weight', reel: ['A house is heavy. Its weight', 'runs down the walls.'] },
  { n: '2', title: 'Too narrow', reel: ['A narrow wall would press', 'too hard, and sink.'] },
  { n: '3', title: 'The footing', reel: ['A wider strip of concrete', 'under the wall.'] },
  { n: '4', title: 'Spread out', reel: ['3x the width,', '1/3 the pressure.'] },
  { n: '5', title: 'Softer soil?', reel: ['The footing gets wider.'] }
];
const HOOK = [{ t: 'Why doesn’t', size: 66 }, { t: 'your house sink?', size: 92, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it has wide feet.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 27.1;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.283, s1: 3.683, s2: 6.958, s3: 10.554, s4: 14.332, s5: 17.038, fin: 19.699, cta: 23.869, len: 27.12 };
  const pre = t < T.tear0 + 0.4;            // the opening: the finished footing, then it is taken away
  const HW0 = WALL_IN * IN / 2, HW1 = FOOT_IN * IN / 2, HW2 = WIDE_IN * IN / 2;

  // the footing: how much of it is there, and how wide
  const grow = easeInOut(seg(t, T.s3 + 0.45, T.s3 + 1.6)), wide = easeInOut(seg(t, T.s5 + 0.95, T.s5 + 1.9));
  const footA = pre ? 1 - seg(t, T.tear0, T.tear0 + 0.35) : seg(t, T.s3 + 0.3, T.s3 + 0.6);
  const hw = pre ? HW1 : lerp(lerp(HW0, HW1, grow), HW2, wide);
  const hasFoot = footA > 0.5;
  // the house sinking on the bare wall in step 2, lifted back out as the footing goes in
  const sink = pre ? 0 : 44 * easeIn(seg(t, T.s2 + 0.55, T.s2 + 1.7)) * (1 - easeInOut(seg(t, T.s3 + 0.05, T.s3 + 0.5)));
  const shake = sink > 0.5 && t < T.s3 ? 2.2 * Math.sin(t * 46) * seg(t, T.s2 + 0.55, T.s2 + 0.9) * (1 - seg(t, T.s2 + 1.6, T.s2 + 1.9)) : 0;
  // the soil
  const soft = pre ? 0 : easeInOut(seg(t, T.s5 + 0.15, T.s5 + 0.7));
  const limit = lerp(LIMIT, SOFT_LIMIT, soft);
  // pressure under whatever is carrying the wall
  const bearW = hasFoot ? 2 * hw : 2 * HW0, bearY = (hasFoot ? G.base : G.foot) + sink;
  const p = LOAD / (bearW / IN / 12);

  let scene = `<rect x="${G.w1}" y="${G.floor}" width="600" height="${G.crawl - G.floor}" fill="${C.crawl}"/>` + drawSoil(soft);
  // crushed soil under the bare wall
  if (sink > 1) scene += `<g stroke="${C.soilD}" stroke-width="5" stroke-linecap="round" opacity="${clamp(sink / 20).toFixed(2)}"><path d="M${G.w0 - 6},${G.foot + 6} l-30,-16 M${G.w0 - 8},${G.foot + 26} l-36,4 M${G.w1 + 6},${G.foot + 6} l30,-16 M${G.w1 + 8},${G.foot + 26} l36,4" fill="none"/></g>`;
  scene += pressure(bearW, bearY, p, limit, t, pre ? 1 - seg(t, T.tear0, T.tear0 + 0.3) : seg(t, T.s2 + 0.35, T.s2 + 0.7));
  scene += drawFooting(hw, footA);
  scene += `<g mask="url(#topMask${id})"><g transform="translate(${f1(shake)},${f1(sink)})">${drawHouse()}</g></g>`;
  scene += chevrons(pre ? 1 : (t < T.s1 ? 0.0 : lerp(seg(t, T.s1 + 0.1, T.s1 + 0.4), 0.55, seg(t, T.fin, T.fin + 0.4))), t, 700 + sink, G.foot - 16 + sink);

  // the crack in the payoff
  const cr = seg(t, T.fin + 0.5, T.fin + 1.3);
  if (cr > 0) scene += `<path d="M492,938 L462,990 L484,1036 L450,1092 L476,1140 L446,1192 L470,1236" fill="none" stroke="${C.steel}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${f1(340 * cr)} 440"/>`;

  // markers
  let ov = '';
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.3);
    [[470, 1130], [470, 1390], [214, 1270]].forEach(([x, y], i) => { const q = easeBack(seg(t, 0.5 + i * 0.14, 0.85 + i * 0.14)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(x, y, '?', 30, qa * clamp(q * 2), Math.max(0.001, q) * pulse); });
  } else {
    const at = [T.s1 + 0.9, T.s2 + 0.9, T.s3 + 1.3, T.s4 + 0.6, T.s5 + 0.5];
    at.forEach((a0, i) => {
      const q = seg(t, a0, a0 + 0.35); if (q <= 0) return;
      const out = i === 1 ? 1 - seg(t, T.s3, T.s3 + 0.3) : (i === 0 ? 1 - seg(t, T.fin + 0.3, T.fin + 0.6) : 1);
      const x = i === 2 ? G.cx - hw + 36 : (i === 3 ? G.cx + hw - 36 : BP[i + 1][0]);
      ov += badge(x, BP[i + 1][1] + (i < 2 ? sink : 0), String(i + 1), 30, clamp(q * 2) * out, Math.max(0.001, easeBack(q)));
    });
    // step 1: the example load
    const lp = seg(t, T.s1 + 1.4, T.s1 + 1.75), lo = 1 - seg(t, T.s3 - 0.1, T.s3 + 0.2);
    if (lp > 0 && lo > 0) ov += `<g transform="translate(196,800) scale(${Math.max(0.001, easeBack(lp)).toFixed(3)})" opacity="${(clamp(lp * 2) * lo).toFixed(2)}"><rect x="-166" y="-56" width="332" height="112" rx="30" fill="#fff" filter="url(#soft${id})"/><text x="0" y="-6" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="36" fill="${C.navy}">e.g. 2,000 lb</text><text x="0" y="32" text-anchor="middle" font-family="${FONT}" font-weight="500" font-size="27" fill="${C.navy}">on each foot of wall</text></g>`;
    // step 4: the two widths
    const da = seg(t, T.s4 + 0.25, T.s4 + 0.55) * (1 - seg(t, T.s5 - 0.1, T.s5 + 0.15));
    ov += dim(id, G.w0, G.w1, 1226, '8 in.', 296, da) + dim(id, G.cx - HW1, G.cx + HW1, 1568, '24 in. = 3x wider', G.cx, da * seg(t, T.s4 + 0.7, T.s4 + 1.0));
    // the reading
    const gp = seg(t, T.s2 + 0.8, T.s2 + 1.15);
    ov += gauge(id, clamp(gp * 2), Math.max(0.001, easeBack(gp)), p, limit, t);
    // payoff: a ring around the crack
    const rp = seg(t, T.fin + 0.9, T.fin + 1.3);
    if (rp > 0.01) ov += `<ellipse cx="468" cy="1088" rx="${f1(92 + 5 * Math.sin(t * 7))}" ry="${f1(182 + 6 * Math.sin(t * 7))}" fill="none" stroke="${C.orange}" stroke-width="8" opacity="${rp.toFixed(2)}"/>`;
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.45, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.s5, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: 'Cracked walls or', size: 58 }, { t: 'sloping floors?', size: 58, gap: 4 }, { t: 'Get the foundation checked.', size: 54, gap: 26, c: C.hint }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const sc = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${sc})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a builder</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + scene + ov + cards + cta;
  stage(W, H, inner, id);
};
