/* The Section Cut — Day 23 PM scene: How a building rides out an earthquake on base isolation. The ground shakes
   sideways, and a regular building shakes with it; this one sits on bearings, above its foundation; each is layers of
   rubber and steel, stiff up and down and soft sideways; so the ground slides below, and the building moves much less;
   a gap around it, the moat, gives it room to move; that is how a Los Angeles hospital stayed open after the 1994 quake
   (runs in the browser page, reel only).
   UI pieces (card, badge, stage, pill, CTA) are the same as scene-day23am.js; the illustration is new.
   Drawn in screen coordinates, 1080x1920. One picture: the ground cut through, with a regular building at the left and a
   hospital at the right that stands in a shallow pit, on five bearings over its foundation. The camera does not shake:
   everything fixed to the ground moves by g, the hospital by b, and each bearing is drawn leaning between the two.
   Not to scale; the shaking is drawn much larger than it is. Everything that matters stays above y = 1620, and nothing
   that is labelled sits under the pill (x 48 to 532, y 1378 to 1470): the foundation stops at 1366, and the soil under the
   pill is drawn plain, so its movement does not show there. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA',
  slate: '#3A4462', slateL: '#5B6688', metal: '#C9CFDA', metalD: '#8792A8', metalL: '#E3E7EE',
  hot: '#FF4B2B', green: '#2FB673', cold: '#2E7FD9',
  grass: '#6DBE6B', grassD: '#4E9E52', pave: '#D5D9E0', trunk: '#8A5A2B',
  rubber: '#2B2F3A', rubberL: '#4A5163',
  fac: '#EEF2F7', facD: '#D3DBE6', facS: '#AEB9C8', win: '#BFE3F7', winLit: '#FFE08A',
  brick: '#C8684A', brickD: '#9E4A31', brickL: '#DD8669', hosp: '#2E7FD9', pit: '#4E5A85', pitL: '#DCE3EE', glowY: '#FFE08A'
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

/* ---------- geometry (screen coordinates, at rest) ---------- */
const GY = 1180;                        // the ground
const MAT_T = 1320, MAT_B = 1366;       // the foundation under the hospital
const PED_T = 1290;                     // the blocks the bearings sit on
const BRG_T = 1220, BRG_B = 1290;       // a bearing, with a plate 8 px thick at each end
const BX0 = 440, BX1 = 940, BT = 668;   // the hospital
const NF = 5, FH = (GY - BT) / NF;      // its floors
const PX0 = 398, PX1 = 982;             // the pit it stands in: a gap on each side
const BRX = [478, 584, 690, 796, 902];  // the bearings
const RX0 = 56, RX1 = 276, RT = 770, RNF = 4, RFH = (GY - RT) / RNF;   // the regular building
const AMP = 30, W0 = 2 * Math.PI * 1.5; // the shaking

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
/* an arrow from (x0,y0) to (x1,y1), the head at (x1,y1) */
function arrow(x0, y0, x1, y1, a, col = C.orange) {
  if (a <= 0.01) return '';
  const L = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI, hx = L - 30;
  if (L < 34) return '';
  return `<g opacity="${a.toFixed(2)}" transform="translate(${f1(x0)},${f1(y0)}) rotate(${ang.toFixed(2)})"><line x1="0" y1="0" x2="${f1(hx)}" y2="0" stroke="#fff" stroke-width="18" stroke-linecap="round"/><polygon points="${f1(L + 5)},0 ${f1(hx - 4)},-25 ${f1(hx - 4)},25" fill="#fff" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><line x1="0" y1="0" x2="${f1(hx)}" y2="0" stroke="${col}" stroke-width="10" stroke-linecap="round"/><polygon points="${f1(L + 3)},0 ${f1(hx - 2)},-21 ${f1(hx - 2)},21" fill="${col}"/></g>`;
}
/* a level arrow with a head at each end, from x0 to x1 */
function dblArrow(x0, x1, y, a, col = C.orange) {
  if (a <= 0.01) return '';
  const h = (x, d, k) => `${f1(x - d * k)},${y} ${f1(x + d * 30)},${y - 21 - k} ${f1(x + d * 30)},${y + 21 + k}`;
  return `<g opacity="${a.toFixed(2)}"><line x1="${f1(x0 + 28)}" y1="${y}" x2="${f1(x1 - 28)}" y2="${y}" stroke="#fff" stroke-width="18" stroke-linecap="round"/><polygon points="${h(x0, 1, 4)}" fill="#fff" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><polygon points="${h(x1, -1, 4)}" fill="#fff" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><line x1="${f1(x0 + 28)}" y1="${y}" x2="${f1(x1 - 28)}" y2="${y}" stroke="${col}" stroke-width="10" stroke-linecap="round"/><polygon points="${h(x0, 1, 0)}" fill="${col}"/><polygon points="${h(x1, -1, 0)}" fill="${col}"/></g>`;
}
function burst(x, y, a, sc) {
  if (a <= 0.01) return '';
  const p = []; for (let i = 0; i < 16; i++) { const r = i % 2 ? 20 : 44, an = i * Math.PI / 8; p.push([Math.cos(an) * r, Math.sin(an) * r]); }
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><polygon points="${pts(p)}" fill="${C.hot}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></g>`;
}

/* ---------- the picture ---------- */
function speckle(r, x0, y0, w, h, n) {
  let s = '';
  for (let i = 0; i < n; i++) s += `<circle cx="${f1(x0 + r() * w)}" cy="${f1(y0 + r() * h)}" r="${f1(1.5 + r() * 3)}" fill="${r() > 0.5 ? C.concreteD : C.concreteL}"/>`;
  return s;
}
/* everything that is fixed to the ground: the soil, the pit and its walls, the foundation, the blocks under the bearings,
   the regular building's footing */
const GROUND = (() => {
  const r = rng(2302); let s = '';
  s += `<rect x="-140" y="${GY}" width="1360" height="800" fill="${C.soil}"/>`;
  s += `<path d="M-140,1640 Q200,1600 540,1640 T1220,1630 V1990 H-140 Z" fill="${C.soilD}" opacity=".5"/>`;
  for (let i = 0; i < 230; i++) {
    const x = -120 + r() * 1320, y = GY + 26 + r() * 720, rr = 2.5 + r() * 6, lt = r() > 0.5;
    if ((x < 640 && y > 1340 && y < 1510) || (x > PX0 - 44 && x < PX1 + 44 && y < MAT_B + 18) || (x > RX0 - 30 && x < RX1 + 30 && y < GY + 62)) continue;
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="${lt ? C.soilL : C.soilD}" opacity=".75"/>`;
  }
  for (const [x, y, a, b] of [[160, 1700, 46, 24], [820, 1760, 60, 30], [960, 1560, 34, 18], [420, 1820, 52, 26], [700, 1640, 30, 16]]) s += `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="#7C776E" opacity=".55"/>`;
  // grass, and paving around the pit
  s += `<rect x="-140" y="${GY - 10}" width="1360" height="14" fill="${C.grass}"/><rect x="-140" y="${GY + 2}" width="1360" height="4" fill="${C.grassD}"/>`;
  s += `<rect x="${PX0 - 80}" y="${GY - 10}" width="${PX1 - PX0 + 160}" height="12" fill="${C.pave}" stroke="${C.concreteD}" stroke-width="2"/>`;
  // the pit, its walls and the foundation
  s += `<rect x="${PX0}" y="${GY - 12}" width="${PX1 - PX0}" height="${MAT_T - GY + 12}" fill="${C.pit}"/>`;
  s += `<path d="M${PX0 - 18},${GY - 10} H${PX0} V${MAT_T} H${PX1} V${GY - 10} H${PX1 + 18} V${MAT_B} H${PX0 - 18} Z" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4" stroke-linejoin="round"/>` + speckle(r, PX0 - 10, MAT_T + 6, PX1 - PX0 + 20, MAT_B - MAT_T - 12, 60);
  for (const x of BRX) s += `<rect x="${x - 44}" y="${PED_T}" width="88" height="${MAT_T - PED_T + 2}" fill="${C.concreteL}" stroke="${C.concreteD}" stroke-width="3.5"/>`;
  // the regular building's footing
  s += `<rect x="${RX0 - 14}" y="${GY - 2}" width="${RX1 - RX0 + 28}" height="50" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>` + speckle(r, RX0 - 8, GY + 4, RX1 - RX0 + 16, 38, 22);
  return s;
})();
/* a tree. g: the ground under it; lean: its top lags */
function tree(x, g, lean) {
  const tx = x + g, cx = tx + lean;
  return `<polygon points="${f1(tx - 7)},${GY - 8} ${f1(tx + 7)},${GY - 8} ${f1(cx + 5)},${GY - 74} ${f1(cx - 5)},${GY - 74}" fill="${C.trunk}"/><circle cx="${f1(cx)}" cy="${GY - 104}" r="40" fill="${C.grassD}"/><circle cx="${f1(cx - 22)}" cy="${GY - 84}" r="26" fill="${C.grassD}"/><circle cx="${f1(cx + 24)}" cy="${GY - 86}" r="24" fill="${C.grassD}"/><circle cx="${f1(cx - 8)}" cy="${GY - 114}" r="24" fill="${C.grass}"/>`;
}
/* the regular building. g: the ground under it; sw: how far its top leans against its base; crack: how much of its cracks show */
const CRACKS = [[[250, 1010], [228, 1030], [240, 1052], [210, 1070], [220, 1098]], [[62, 880], [92, 898], [80, 920], [112, 940]], [[150, 1106], [168, 1124], [152, 1146], [172, 1170]]];
function regular(g, sw, crack) {
  const off = y => g + sw * Math.pow(clamp((GY - y) / (GY - RT)), 1.3);
  let s = '';
  for (let k = 0; k < RNF; k++) {
    const y1 = GY - k * RFH, y0 = y1 - RFH, o = off(y0 + RFH / 2);
    s += `<polygon points="${pts([[RX0 + off(y0), y0], [RX1 + off(y0), y0], [RX1 + off(y1), y1], [RX0 + off(y1), y1]])}" fill="${C.brick}" stroke="${C.brickD}" stroke-width="3.5" stroke-linejoin="round"/>`;
    for (let j = 0; j < 3; j++) {
      const wx = RX0 + 26 + j * 64 + o;
      if (k === 0 && j === 1) s += `<rect x="${f1(wx - 2)}" y="${f1(y1 - 76)}" width="48" height="76" rx="3" fill="${C.navy2}" stroke="${C.navy}" stroke-width="3"/><circle cx="${f1(wx + 36)}" cy="${f1(y1 - 36)}" r="3.5" fill="${C.hint}"/>`;
      else s += `<rect x="${f1(wx)}" y="${f1(y0 + 24)}" width="44" height="54" rx="3" fill="${C.win}" stroke="${C.navy}" stroke-width="3"/><line x1="${f1(wx + 22)}" y1="${f1(y0 + 24)}" x2="${f1(wx + 22)}" y2="${f1(y0 + 78)}" stroke="${C.navy}" stroke-width="2.5"/>`;
    }
  }
  s += `<rect x="${f1(RX0 - 8 + off(RT))}" y="${RT - 14}" width="${RX1 - RX0 + 16}" height="16" rx="3" fill="${C.brickD}" stroke="${C.navy}" stroke-width="3"/>`;
  if (crack > 0.01) CRACKS.forEach((c, i) => {
    const q = clamp(crack * CRACKS.length - i); if (q <= 0) return;
    const n = Math.max(2, Math.round(1 + q * (c.length - 1))), p = c.slice(0, n).map(([x, y]) => [x + off(y), y]);
    s += `<polyline points="${pts(p)}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/><polyline points="${pts(p)}" fill="none" stroke="#2A1208" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
  });
  return s;
}
/* a bearing: layers of rubber with steel plates between them, leaning from the block under it (moved by g) to the
   building over it (moved by b) */
function bearing(x, g, b, glow) {
  const w = 60, yt = BRG_T + 8, yb = BRG_B - 8, n = 5, sh = 3, lr = (yb - yt - (n - 1) * sh) / n;
  const off = y => lerp(b, g, (y - yt) / (yb - yt));
  let s = '';
  if (glow > 0.01) s += `<rect x="${f1(x - 48 + (g + b) / 2)}" y="${BRG_T - 9}" width="96" height="${BRG_B - BRG_T + 18}" rx="14" fill="${C.orange}" opacity="${(glow * 0.9).toFixed(2)}"/>`;
  let y = yt;
  for (let i = 0; i < n; i++) {
    const y1 = y + lr;
    s += `<polygon points="${pts([[x - w / 2 + off(y), y], [x + w / 2 + off(y), y], [x + w / 2 + off(y1), y1], [x - w / 2 + off(y1), y1]])}" fill="${C.rubber}"/>`;
    y = y1;
    if (i < n - 1) { s += `<polygon points="${pts([[x - w / 2 - 2 + off(y), y], [x + w / 2 + 2 + off(y), y], [x + w / 2 + 2 + off(y + sh), y + sh], [x - w / 2 - 2 + off(y + sh), y + sh]])}" fill="${C.metalL}"/>`; y += sh; }
  }
  s += `<rect x="${f1(x - 38 + b)}" y="${BRG_T}" width="76" height="8" rx="2" fill="${C.metal}" stroke="${C.slate}" stroke-width="2.5"/><rect x="${f1(x - 38 + g)}" y="${BRG_B - 8}" width="76" height="8" rx="2" fill="${C.metal}" stroke="${C.slate}" stroke-width="2.5"/>`;
  return s;
}
/* the hospital, with the slab it stands on and the plates that cover the gaps beside it */
const WINS = (() => {
  const a = [];
  for (let r = 0; r < NF; r++) for (let k = 0; k < 6; k++) { if ((r === 0 || r === NF - 1) && (k === 2 || k === 3)) continue; a.push([BX0 + 19 + k * 83.3, BT + 26 + r * FH]); }
  return a;
})();
const winsSvg = (fill) => WINS.map(([x, y]) => `<rect x="${f1(x)}" y="${f1(y)}" width="46" height="52" rx="3" fill="${fill}" stroke="${C.navy}" stroke-width="3"/><line x1="${f1(x + 23)}" y1="${f1(y)}" x2="${f1(x + 23)}" y2="${f1(y + 52)}" stroke="${C.navy}" stroke-width="2.5"/>`).join('');
const ISO = (() => {
  const r = rng(2303), W = BX1 - BX0; let s = '';
  s += `<rect x="${BX0 - 88}" y="${GY - 10}" width="92" height="8" rx="2" fill="${C.metal}" stroke="${C.slate}" stroke-width="2.5"/><rect x="${BX1 - 4}" y="${GY - 10}" width="92" height="8" rx="2" fill="${C.metal}" stroke="${C.slate}" stroke-width="2.5"/>`;
  s += `<rect x="${BX0 - 4}" y="${GY}" width="${W + 8}" height="${BRG_T - GY}" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="4"/>` + speckle(r, BX0, GY + 5, W, BRG_T - GY - 10, 46);
  s += `<rect x="${BX0}" y="${BT}" width="${W}" height="${GY - BT}" fill="${C.fac}" stroke="${C.facS}" stroke-width="4"/>`;
  for (let k = 1; k < NF; k++) s += `<line x1="${BX0 + 2}" y1="${f1(BT + k * FH)}" x2="${BX1 - 2}" y2="${f1(BT + k * FH)}" stroke="${C.facD}" stroke-width="5"/>`;
  s += winsSvg(C.win);
  s += `<rect x="${BX0 - 10}" y="${BT - 16}" width="${W + 20}" height="20" rx="4" fill="${C.facS}" stroke="${C.slate}" stroke-width="3"/>`;
  // the sign, and the way in
  s += `<rect x="640" y="${BT + 20}" width="100" height="64" rx="10" fill="${C.hosp}" stroke="#fff" stroke-width="4"/><text x="690" y="${BT + 71}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="54" fill="#fff">H</text>`;
  s += `<rect x="640" y="${GY - 78}" width="100" height="78" fill="${C.navy2}" stroke="${C.navy}" stroke-width="3"/><rect x="648" y="${GY - 70}" width="38" height="70" fill="${C.win}"/><rect x="694" y="${GY - 70}" width="38" height="70" fill="${C.win}"/>`;
  s += `<rect x="596" y="${GY - 108}" width="188" height="28" rx="6" fill="${C.hosp}" stroke="#fff" stroke-width="3"/><text x="690" y="${GY - 87}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="20" letter-spacing="3" fill="#fff">HOSPITAL</text>`;
  return s;
})();
const ISO_LIT = winsSvg(C.winLit) + `<rect x="648" y="${GY - 70}" width="38" height="70" fill="${C.winLit}"/><rect x="694" y="${GY - 70}" width="38" height="70" fill="${C.winLit}"/>`;
/* o: {g, b, sw: the ground, the hospital and the lean of the regular building; crack; glow: the bearings glow; lit: the
   hospital's windows are lit} */
function scene(id, t, o) {
  let s = `<g transform="translate(${f1(o.g)},0)">${GROUND}</g>`;
  s += tree(338, o.g, o.sw * 0.35) + tree(1036, o.g, o.sw * 0.3);
  s += regular(o.g, o.sw, o.crack || 0);
  for (const x of BRX) s += bearing(x, o.g, o.b, o.glow || 0);
  s += `<g transform="translate(${f1(o.b)},0)">${ISO}${o.lit > 0.01 ? `<g opacity="${o.lit.toFixed(2)}">${ISO_LIT}</g>` : ''}</g>`;
  return s;
}

/* a round window that shows one bearing larger, cut through. sh: how far the block under it has moved */
const IX = 640, IY = 930, IR = 190;
const INS_TOP = (() => { const r = rng(881); return speckle(r, -190, -196, 380, 96, 40); })();
const INS_BOT = (() => { const r = rng(882); return speckle(r, -140, 104, 280, 90, 34); })();
function bearingInset(id, a, sc, sh, o) {
  if (a <= 0.01) return '';
  const N = 6, LR = 20, SH = 7, yt = -76, yb = yt + N * LR + (N - 1) * SH, hw = 100;
  const off = y => sh * (y - yt) / (yb - yt);
  // where it is looking, on the picture
  const fx = BRX[2], fy = (BRG_T + BRG_B) / 2, ang = Math.atan2(IY - fy, IX - fx), ex = IX - Math.cos(ang) * IR * sc, ey = IY - Math.sin(ang) * IR * sc;
  let s = `<g opacity="${a.toFixed(2)}"><line x1="${f1(fx + Math.cos(ang) * 50)}" y1="${f1(fy + Math.sin(ang) * 50)}" x2="${f1(ex)}" y2="${f1(ey)}" stroke="#fff" stroke-width="9" stroke-linecap="round"/><line x1="${f1(fx + Math.cos(ang) * 50)}" y1="${f1(fy + Math.sin(ang) * 50)}" x2="${f1(ex)}" y2="${f1(ey)}" stroke="${C.navy}" stroke-width="4.5" stroke-linecap="round"/><circle cx="${fx}" cy="${fy}" r="50" fill="none" stroke="#fff" stroke-width="9"/><circle cx="${fx}" cy="${fy}" r="50" fill="none" stroke="${C.navy}" stroke-width="4.5"/></g>`;
  let g = `<rect x="-200" y="-200" width="400" height="400" fill="${C.pitL}"/>`;
  g += `<rect x="-210" y="-210" width="420" height="${210 + yt - 16}" fill="${C.concrete}"/>${INS_TOP}<line x1="-200" y1="${yt - 16}" x2="200" y2="${yt - 16}" stroke="${C.concreteD}" stroke-width="5"/>`;
  g += `<g transform="translate(${f1(sh)},0)"><rect x="-150" y="${yb + 16}" width="300" height="200" fill="${C.concreteL}" stroke="${C.concreteD}" stroke-width="5"/>${INS_BOT}</g>`;
  let y = yt;
  for (let i = 0; i < N; i++) {
    const y1 = y + LR;
    g += `<polygon points="${pts([[-hw + off(y), y], [hw + off(y), y], [hw + off(y1), y1], [-hw + off(y1), y1]])}" fill="${C.rubber}"/><line x1="${f1(-hw + 8 + off(y + 6))}" y1="${y + 6}" x2="${f1(hw - 8 + off(y + 6))}" y2="${y + 6}" stroke="${C.rubberL}" stroke-width="3" stroke-linecap="round"/>`;
    y = y1;
    if (i < N - 1) { g += `<polygon points="${pts([[-hw - 5 + off(y), y], [hw + 5 + off(y), y], [hw + 5 + off(y + SH), y + SH], [-hw - 5 + off(y + SH), y + SH]])}" fill="${C.metalL}" stroke="${C.slate}" stroke-width="1.5"/>`; y += SH; }
  }
  const plate = (x, yy) => `<rect x="${f1(x - 126)}" y="${yy}" width="252" height="16" rx="3" fill="${C.metal}" stroke="${C.slate}" stroke-width="4"/><rect x="${f1(x - 114)}" y="${yy - 5}" width="14" height="26" rx="3" fill="${C.slate}"/><rect x="${f1(x + 100)}" y="${yy - 5}" width="14" height="26" rx="3" fill="${C.slate}"/>`;
  g += plate(0, yt - 16) + plate(sh, yb);
  if (o.va > 0.01) g += arrow(0, -184, 0, yt - 22, o.va, C.green);
  if (o.ha > 0.01) g += dblArrow(-104 + sh, 104 + sh, yb + 62, o.ha);
  s += `<g transform="translate(${IX},${IY}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><clipPath id="ins${id}"><circle r="${IR}"/></clipPath><circle r="${IR + 9}" fill="#fff" filter="url(#soft${id})"/><g clip-path="url(#ins${id})">${g}</g><circle r="${IR}" fill="none" stroke="${C.navy}" stroke-width="5"/></g>`;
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
  { n: '1', title: 'The shaking', reel: ['The ground shakes sideways, and a', 'regular building shakes with it.'] },
  { n: '2', title: 'The bearings', reel: ['This one sits on bearings,', 'above its foundation.'] },
  { n: '3', title: 'Rubber and steel', reel: ['Each is layers of rubber and steel:', 'stiff up and down, soft sideways.'] },
  { n: '4', title: 'The slide', reel: ['So the ground slides below, and', 'the building moves much less.'] },
  { n: '5', title: 'The moat', reel: ['A gap around it, the moat,', 'gives it room to move.'] }
];
const HOOK = [{ t: 'How does a building slide', size: 58 }, { t: 'through an earthquake?', size: 68, gap: 8 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it sits on rubber.`, size: 40, w: 500, gap: 24 }];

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

window.REEL_LEN = 29.57;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 4.315, s1: 4.565, s2: 8.083, s3: 10.942, s4: 15.357, s5: 18.988, fin: 21.82, cta: 26.836, len: 29.57 };
  const pre_ = t < T.s1, post = t >= T.fin;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const d1 = t - T.s1, d2 = t - T.s2, d3 = t - T.s3, d4 = t - T.s4, d5 = t - T.s5, df = t - T.fin;
  const pulse = 0.75 + 0.25 * Math.sin(t * 9);
  let a, sc, p;

  /* ----- the state of the picture ----- */
  // how hard the ground is shaking
  let env;
  if (pre_) env = seg(t, 0.03, 0.3);
  else if (t < T.s2) env = 1;
  else if (t < T.s3) env = 1 - easeOut(seg(d2, 0, 0.6));
  else if (t < T.s4) env = 0;
  else if (t < T.s5) env = seg(d4, 0.1, 0.6);
  else if (!post) env = lerp(1, 0.8, seg(d5, 0, 0.3));
  else env = 0.8 * (1 - easeOut(seg(df, 0, 1.4)));
  const o = {
    g: AMP * env * (0.82 * Math.sin(W0 * t) + 0.24 * Math.sin(W0 * 0.57 * t + 1)),          // the ground
    b: AMP * env * 0.17 * Math.sin(W0 * 0.42 * t - 1),                                      // the hospital: slow and small
    sw: AMP * env * (0.6 * Math.sin(W0 * t - 0.9) + 0.2 * Math.sin(W0 * 2.1 * t)),         // the regular building's lean
    crack: 0, glow: 0, lit: 0
  };
  if (!pre_) o.crack = t < T.s2 ? seg(d1, 0.5, 2.6) : 1;
  if (t >= T.s2 && t < T.s3) o.glow = seg(d2, 0.4, 0.6) * (1 - seg(t, T.s3 - 0.2, T.s3)) * pulse;
  if (post) o.lit = seg(df, 1.4, 1.9);
  const pic = `<g mask="url(#topMask${id})">${scene(id, t, o)}</g>`;

  /* ----- marks on the picture ----- */
  let ov = '';
  if (pre_) {
    const out = 1 - seg(t, T.tear0, T.s1);
    [a, sc] = pop(0.15); ov += dblArrow(606, 894, 1428, a * out, C.hot) + label(id, 750, 1492, 'earthquake!', a * out, sc, { size: 32, w: 250, fill: C.hot, c: '#fff' });
    [a, sc] = pop(0.9); ov += label(id, 176, 716, 'shaking hard', a * out, sc, { size: 30, w: 250 });
    { const q = easeBack(seg(t, 1.5, 1.85)); ov += badge(600, 940, '?', 40, clamp(q * 2) * out, Math.max(0.001, q) * (1 + 0.06 * Math.sin(t * 6))); }
    [a, sc] = pop(1.7); ov += label(id, 766, 940, 'barely moving', a * out, sc, { size: 30, w: 260, fill: C.navy, c: '#fff' });
    // the hint: what it sits on
    const hq = seg(t, 2.9, 3.2) * out;
    if (hq > 0.01) ov += `<rect x="${PX0 + 16}" y="${BRG_T - 16}" width="${PX1 - PX0 - 32}" height="${BRG_B - BRG_T + 32}" rx="18" fill="${C.orange}" opacity="${(hq * 0.2 * pulse).toFixed(2)}"/><rect x="${PX0 + 16}" y="${BRG_T - 16}" width="${PX1 - PX0 - 32}" height="${BRG_B - BRG_T + 32}" rx="18" fill="none" stroke="${C.orange}" stroke-width="6" stroke-dasharray="20 14" stroke-dashoffset="${f1(-t * 40)}" opacity="${hq.toFixed(2)}"/>`;
    [a, sc] = pop(3.1); ov += leader(300, 1286, PX0 + 22, 1262, a * out) + label(id, 210, 1300, 'look under it', a * out, sc, { size: 30, w: 250, fill: C.orangeD, c: '#fff' });
  } else if (!post) {
    const fo = (b0) => 1 - seg(t, b0 - 0.2, b0);
    if (t < T.s2) {
      // step 1: the regular building
      const o1 = fo(T.s2);
      [a, sc, p] = pop(T.s1 + 0.3); if (p > 0) ov += badge(46, 716, '1', 30, a * o1, sc);
      [a, sc] = pop(T.s1 + 0.3); ov += label(id, 222, 716, 'regular building', a * o1, sc, { size: 30, w: 290, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s1 + 1.3); ov += leader(190, 1276, 166, 1208, a * o1) + label(id, 200, 1300, 'fixed to the ground', a * o1, sc, { size: 28, w: 320 });
      if (d1 > 0.8) { const u = (d1 - 0.8) % 0.9; ov += burst(250 + o.g + o.sw * 0.3, 1010, (1 - seg(u, 0.2, 0.6)) * o1, 0.6 + 0.3 * (1 - seg(u, 0, 0.4))); }
      [a, sc] = pop(T.s1 + 2.0); ov += label(id, 338, 900, 'cracks', a * o1, sc, { size: 28, w: 140, fill: C.hot, c: '#fff' });
    } else if (t < T.s3) {
      // step 2: the bearings and the foundation
      const o2 = fo(T.s3);
      [a, sc, p] = pop(T.s2 + 0.5); if (p > 0) ov += badge(636, 1436, '2', 30, a * o2, sc);
      [a, sc] = pop(T.s2 + 0.5); ov += leader(770, 1410, 796, 1268, a * o2) + label(id, 762, 1436, 'bearings', a * o2, sc, { size: 32, w: 190, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s2 + 1.3); ov += leader(930, 1500, 956, 1346, a * o2) + label(id, 896, 1526, 'foundation', a * o2, sc, { size: 28, w: 214 });
    } else if (t < T.s4) {
      // step 3: a round window on one bearing
      const o3 = fo(T.s4), shOn = seg(d3, 2.9, 3.3), sh = 62 * shOn * Math.sin((d3 - 2.9) * 4.6);
      const nOut = 1 - seg(d3, 1.9, 2.1);
      [a, sc] = pop(T.s3 + 0.3); ov += bearingInset(id, a * o3, sc, sh, { va: seg(d3, 2.0, 2.3), ha: seg(d3, 3.0, 3.3) });
      [a, sc] = pop(T.s3 + 0.6); ov += leader(880, 846, IX + 92, IY - 64, a * o3 * nOut) + label(id, 950, 832, 'rubber', a * o3 * nOut, sc, { size: 30, w: 160, fill: C.navy, c: '#fff' });
      [a, sc] = pop(T.s3 + 1.1); ov += leader(292, 944, IX - 106, IY + 8, a * o3 * nOut) + label(id, 180, 944, 'steel plates', a * o3 * nOut, sc, { size: 28, w: 228 });
      [a, sc] = pop(T.s3 + 2.1); ov += check(86, 1092, a * o3, sc) + label(id, 276, 1092, 'stiff up and down', a * o3, sc, { size: 28, w: 296, fill: C.green, c: '#fff' });
      [a, sc] = pop(T.s3 + 3.1); ov += label(id, 916, 1092, 'soft sideways', a * o3, sc, { size: 28, w: 250, fill: C.orangeD, c: '#fff' });
    } else if (t < T.s5) {
      // step 4: the ground slides, the building moves much less. Two lines mark where the building stood
      const o4 = fo(T.s5), la = seg(d4, 0.1, 0.3) * o4;
      if (la > 0.01) for (const x of [BX0, BX1]) ov += `<g opacity="${la.toFixed(2)}"><line x1="${x}" y1="${BT - 26}" x2="${x}" y2="${GY - 14}" stroke="#fff" stroke-width="8" stroke-linecap="round"/><line x1="${x}" y1="${BT - 26}" x2="${x}" y2="${GY - 14}" stroke="${C.navy}" stroke-width="4" stroke-dasharray="14 11" stroke-linecap="round"/></g>`;
      [a, sc] = pop(T.s4 + 0.4); ov += dblArrow(606, 894, 1428, a * o4);
      [a, sc, p] = pop(T.s4 + 0.4); if (p > 0) ov += badge(596, 1496, '4', 30, a * o4, sc);
      [a, sc] = pop(T.s4 + 0.4); ov += label(id, 786, 1496, 'the ground slides', a * o4, sc, { size: 30, w: 310, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s4 + 1.7); ov += dblArrow(648, 732, 872, a * o4, C.green) + label(id, 690, 944, 'moves much less', a * o4, sc, { size: 30, w: 296, fill: C.green, c: '#fff' });
    } else {
      // step 5: the gap on each side
      const o5 = fo(T.fin), zq = seg(d5, 0.2, 0.5) * o5;
      if (zq > 0.01) for (const x of [PX0 - 20, BX1 - 18]) ov += `<rect x="${x}" y="${GY - 26}" width="80" height="${MAT_T - GY + 34}" rx="16" fill="${C.orange}" opacity="${(zq * 0.18 * pulse).toFixed(2)}"/><rect x="${x}" y="${GY - 26}" width="80" height="${MAT_T - GY + 34}" rx="16" fill="none" stroke="${C.orange}" stroke-width="6" stroke-dasharray="20 14" stroke-dashoffset="${f1(-t * 40)}" opacity="${zq.toFixed(2)}"/>`;
      [a, sc, p] = pop(T.s5 + 0.4); if (p > 0) ov += badge(150, 1296, '5', 30, a * o5, sc);
      [a, sc] = pop(T.s5 + 0.4); ov += leader(316, 1290, PX0 + 16, 1262, a * o5) + label(id, 250, 1296, 'moat', a * o5, sc, { size: 32, w: 140, fill: C.orangeD, c: '#fff' });
      [a, sc] = pop(T.s5 + 1.3); ov += leader(900, 1420, 962, 1306, a * o5) + label(id, 850, 1446, 'room to move', a * o5, sc, { size: 28, w: 250 });
    }
  } else {
    // the payoff
    [a, sc] = pop(T.fin + 0.5); ov += label(id, 222, 716, 'Los Angeles, 1994', a, sc, { size: 30, w: 320, fill: C.navy, c: '#fff' });
    [a, sc] = pop(T.fin + 1.6); ov += check(540, 944, a, sc) + label(id, 712, 944, 'stayed open', a, sc, { size: 32, w: 250, fill: C.green, c: '#fff' });
    [a, sc] = pop(T.fin + 3.0); ov += leader(770, 1394, 796, 1268, a) + label(id, 790, 1418, 'on 149 bearings', a, sc, { size: 30, w: 290 });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.s5, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 21 ? 58 : s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: Math.max(...s.reel.map(x => x.length)) > 37 ? 42 : 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ raw: `That's how a Los Angeles hospital`, size: 46 }, { raw: `<tspan fill="${C.hint}">stayed open after the</tspan>`, size: 56, gap: 18 }, { raw: `<tspan fill="${C.hint}">1994 quake.</tspan>`, size: 56, gap: 8 }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const s2 = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-75" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-75" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${s2})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-120" width="820" height="200" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-52" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to an engineer</text>
      <text x="-244" y="0" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow ${HANDLE}</text>
      <text x="-244" y="46" font-family="${FONT}" font-weight="500" font-size="32" fill="${C.hint}">on ${PAGES}</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + pic + ov + cards + (t < T.cta ? pagesPill() : '') + cta;
  stage(W, H, inner, id);
};
