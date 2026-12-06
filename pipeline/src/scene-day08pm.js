/* The Section Cut — Day 8 PM scene: How a breaker panel is organized. The main breaker, the two hot bars, single and double
   breakers, and the neutral bar (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. A panel on a wall, seen from the front. In the hook and the payoff its cover is on;
   in steps 1 to 4 the cover is off: service wires in at the top, the main breaker, two hot bars with fingers that alternate
   down the middle, breakers clipped onto them on both sides, the neutral bars at the sides and the ground bar at the bottom.
   Everything that matters stays above y = 1620; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  room: '#F6EFE4', roomD: '#E9DFD0',
  panel: '#B9C1CE', panelD: '#7C879C', panelL: '#D5DBE5', inside: '#8C96AE', insideD: '#727D97',
  brk: '#1A2140', brkE: '#0B1026', brkL: '#2D3966', handle: '#EEF1F6', handleD: '#B7C0CF',
  hot: '#FF4B2B', flow: '#FFD95A', green: '#2FB673', greenD: '#1F8F58',
  brass: '#EBC65C', brassD: '#B9922E', copper: '#E2924A', copperD: '#B86A24',
  legA: '#F7941D', legAD: '#C4680A', legB: '#E5402B', legBD: '#A9291A', dead: '#A9B2C3', deadD: '#7E889C',
  wireK: '#141B34', wireW: '#FBFCFE', wireWE: '#6E7B93', wireR: '#D7342A',
  nbar: '#F1F3F7', nbarE: '#75809A', gbar: '#8FD3A0', gbarE: '#3F9A5A',
  metal: '#C9CFDA', metalD: '#8792A8', waterD: '#1E88E5', tealD: '#2C8580'
};
const FONT = "Poppins, 'Inter', sans-serif";

/* ---------- helpers ---------- */
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const f1 = v => v.toFixed(1);
const ptsStr = a => a.map(p => `${f1(p[0])},${f1(p[1])}`).join(' ');
function cutPath(pts, p) {
  if (p >= 1) return pts;
  let L = 0; const d = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); d.push(l); L += l; }
  let rest = L * clamp(p); const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) { if (rest >= d[i - 1]) { out.push(pts[i]); rest -= d[i - 1]; } else { const k = rest / d[i - 1]; out.push([lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)]); break; } }
  return out;
}

/* ---------- geometry ---------- */
const FADE = [590, 680];                                   // where the top of the wall fades into the sky
const BX0 = 270, BX1 = 810, BY0 = 640, BY1 = 1440;         // the box
const IX0 = 284, IX1 = 796, IY0 = 654, IY1 = 1426;         // inside it
const RY0 = 846, RP = 52;                                  // nine rows of breaker slots
const rowY = i => RY0 + i * RP;
const MAIN = { x: 478, y: 716, w: 124, h: 90 };
const SA = 524, SB = 556;                                  // the two hot bars (their middles)
const FX0 = 486, FX1 = 594;                                // the fingers the breakers clip onto
const BW = 140, LB0 = 352, RB0 = 588;                      // breaker bodies: left column, right column
const BAR_T = 832, BAR_B = 1294;                           // the neutral bars at the sides
const legOf = row => (row % 2 === 0 ? 'A' : 'B');
const BRK = [];
[[15, 'KITCHEN'], [20, 'FRIDGE'], [20, 'BATH'], [15, 'LIGHTS'], [15, 'BEDROOMS'], [20, 'LIVING'], [15, 'GARAGE']].forEach(([amp, name], i) => BRK.push({ side: -1, row: i, span: 1, amp, name }));
BRK.push({ side: -1, row: 7, span: 2, amp: 30, name: 'DRYER' });
BRK.push({ side: 1, row: 0, span: 2, amp: 50, name: 'RANGE' });
[[20, 'WASHER'], [15, 'OFFICE'], [20, 'DISHES'], [15, 'LIGHTS'], [15, 'HALL'], [20, 'MICRO'], [15, 'OUTSIDE']].forEach(([amp, name], i) => BRK.push({ side: 1, row: i + 2, span: 1, amp, name }));
const SINGLE = BRK[2], DOUBLE = BRK[8];                    // the two that step 3 points at
const termX = b => (b.side < 0 ? LB0 + 14 : RB0 + BW - 14);
const trunkX = (b, k) => { const red = b.span === 2 && k === 1; return b.side < 0 ? (red ? 346 : 331 + ((b.row + k) % 3) * 5) : (red ? 734 : 749 - ((b.row + k) % 3) * 5); };

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="roomMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2200"><rect x="-100" y="-100" width="1300" height="${FADE[0] + 100}" fill="#000"/><rect x="-100" y="${FADE[0]}" width="1300" height="${FADE[1] - FADE[0]}" fill="url(#fade${id})"/><rect x="-100" y="${FADE[1]}" width="1300" height="1500" fill="#fff"/></mask>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}
function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

/* ---------- the wall, the conduits and the box ---------- */
const wire = (pts, col, w = 6.5, edge = null) => (edge ? `<polyline points="${ptsStr(pts)}" fill="none" stroke="${edge}" stroke-width="${w + 3.5}" stroke-linejoin="round" stroke-linecap="round"/>` : '') + `<polyline points="${ptsStr(pts)}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
function conduit(x, y0, y1, w) {
  return `<rect x="${x - w / 2}" y="${y0}" width="${w}" height="${y1 - y0}" fill="${C.metal}" stroke="${C.metalD}" stroke-width="4"/><rect x="${x - w / 2 + 9}" y="${y0}" width="9" height="${y1 - y0}" fill="#fff" opacity="0.55"/>`;
}
function drawSetting(id) {
  let s = `<g mask="url(#roomMask${id})"><rect x="-50" y="-100" width="1180" height="2100" fill="${C.room}"/></g>`;
  s += conduit(532, 500, BY0 + 4, 104) + conduit(328, BY1 - 4, 1980, 64) + conduit(752, BY1 - 4, 1980, 64);
  s += `<rect x="470" y="${BY0 - 16}" width="124" height="20" rx="5" fill="${C.metalD}"/><rect x="288" y="${BY1 - 4}" width="80" height="20" rx="5" fill="${C.metalD}"/><rect x="712" y="${BY1 - 4}" width="80" height="20" rx="5" fill="${C.metalD}"/>`;
  s += `<rect x="${BX0}" y="${BY0}" width="${BX1 - BX0}" height="${BY1 - BY0}" rx="10" fill="${C.panel}" stroke="${C.panelD}" stroke-width="5" filter="url(#shadow${id})"/>`;
  s += `<rect x="${IX0}" y="${IY0}" width="${IX1 - IX0}" height="${IY1 - IY0}" rx="6" fill="${C.inside}"/><rect x="${IX0}" y="${IY0}" width="${IX1 - IX0}" height="12" rx="6" fill="${C.insideD}" opacity="0.7"/>`;
  return s;
}

/* ---------- inside the panel. st: {live 0..1 (main on), hiMain, hiBars, hiN (white wires glow), hiG, bk: per-breaker {a, dx, hi}} ---------- */
function breaker(b, o = {}) {
  const x0 = (b.side < 0 ? LB0 : RB0) + (o.dx || 0), x1 = x0 + BW, y = rowY(b.row) - 22, h = 44 + (b.span - 1) * RP;
  const hx = b.side < 0 ? x1 - 48 : x0 + 18, ax = b.side < 0 ? x1 - 72 : x0 + 72, tx = b.side < 0 ? x0 + 14 : x1 - 14, cx = b.side < 0 ? x1 - 9 : x0 + 1;
  let s = '';
  if (o.hi > 0.01) s += `<rect x="${x0 - 9}" y="${y - 9}" width="${BW + 18}" height="${h + 18}" rx="14" fill="none" stroke="${C.orange}" stroke-width="9" opacity="${(0.85 * o.hi).toFixed(2)}"/>`;
  s += `<rect x="${x0}" y="${y}" width="${BW}" height="${h}" rx="7" fill="${C.brk}" stroke="${C.brkE}" stroke-width="2.5"/><rect x="${x0 + 3}" y="${y + 3}" width="${BW - 6}" height="5" rx="2.5" fill="${C.brkL}"/>`;
  for (let k = 0; k < b.span; k++) s += `<rect x="${cx}" y="${rowY(b.row + k) - 11}" width="8" height="22" rx="2" fill="${C.brass}"/><circle cx="${tx}" cy="${rowY(b.row + k)}" r="7.5" fill="${C.brass}" stroke="${C.brassD}" stroke-width="2"/><line x1="${tx - 4}" y1="${rowY(b.row + k)}" x2="${tx + 4}" y2="${rowY(b.row + k)}" stroke="${C.brassD}" stroke-width="2"/>`;
  s += `<rect x="${hx}" y="${y + 8}" width="30" height="${h - 16}" rx="6" fill="${C.handle}" stroke="${C.handleD}" stroke-width="2"/><rect x="${hx + 6}" y="${y + 13}" width="18" height="4" rx="2" fill="${C.handleD}"/>`;
  s += `<text x="${ax}" y="${y + h / 2 + 7}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="20" fill="#fff">${b.amp}</text>`;
  return o.a !== undefined && o.a < 0.99 ? `<g opacity="${o.a.toFixed(2)}">${s}</g>` : s;
}
function drawInside(st) {
  let s = '';
  // the neutral bars, joined by a strap, and the ground bar
  const glowN = st.hiN > 0.01 ? `stroke="${C.orange}" stroke-width="${f1(2.5 + 5 * st.hiN)}"` : `stroke="${C.nbarE}" stroke-width="2.5"`;
  s += `<rect x="300" y="811" width="480" height="10" rx="4" fill="${C.nbar}" stroke="${C.nbarE}" stroke-width="2.5"/>`;
  [292, 772].forEach(x => {
    s += `<rect x="${x}" y="${BAR_T}" width="16" height="${BAR_B - BAR_T}" rx="4" fill="${C.nbar}" ${glowN}/>`;
    for (let y = BAR_T + 14; y < BAR_B - 6; y += 26) s += `<circle cx="${x + 8}" cy="${y}" r="3.6" fill="${C.nbarE}"/>`;
    s += `<rect x="${x - 4}" y="${BAR_T - 14}" width="24" height="24" rx="4" fill="${C.brass}" stroke="${C.brassD}" stroke-width="2.5"/>`;
  });
  s += `<rect x="440" y="1366" width="200" height="16" rx="4" fill="${C.gbar}" stroke="${st.hiG > 0.01 ? C.orange : C.gbarE}" stroke-width="${f1(2.5 + 5 * (st.hiG || 0))}"/>`;
  for (let x = 456; x < 636; x += 26) s += `<circle cx="${x}" cy="1374" r="3.6" fill="${C.gbarE}"/>`;
  // bare ground wires, up from both conduits
  s += wire([[354, IY1 + 12], [354, 1408], [514, 1408]], C.copper, 5) + wire([[726, IY1 + 12], [726, 1408], [566, 1408]], C.copper, 5);
  [456, 482, 508, 572, 598, 624].forEach(x => { s += wire([[x, 1408], [x, 1380]], C.copper, 5); });
  // white wires: up from the conduits and into the neutral bars
  for (const b of BRK) {
    const y = rowY(b.row) + 13 + (b.span - 1) * 20, tx = b.side < 0 ? 316 + (b.row % 2) * 5 : 764 - (b.row % 2) * 5, bx = b.side < 0 ? 302 : 778;
    s += wire([[bx, y], [tx, y], [tx, IY1 + 12]], C.wireW, 5.5, C.wireWE);
  }
  // hot wires: from each breaker out to the side and down (black; the second wire of a double is red)
  for (const b of BRK) for (let k = 0; k < b.span; k++) {
    const y = rowY(b.row + k), tr = trunkX(b, k);
    s += wire([[termX(b), y], [tr, y], [tr, IY1 + 12]], b.span === 2 && k === 1 ? C.wireR : C.wireK, 6);
  }
  // the service wires: two hots to the main breaker, the neutral to the neutral bar
  s += wire([[SA, BY0], [SA, MAIN.y - 4]], C.wireK, 13) + wire([[SB, BY0], [SB, MAIN.y - 4]], C.wireK, 13);
  s += wire([[498, BY0], [498, 676], [300, 676], [300, BAR_T - 8]], C.wireW, 11, C.wireWE);
  // the two hot bars and their fingers
  const colA = st.live > 0.5 ? C.legA : C.dead, colB = st.live > 0.5 ? C.legB : C.dead, edA = st.live > 0.5 ? C.legAD : C.deadD, edB = st.live > 0.5 ? C.legBD : C.deadD;
  if (st.hiBars > 0.01) s += `<rect x="${SA - 20}" y="${MAIN.y + MAIN.h - 6}" width="${SB - SA + 40}" height="${1300 - MAIN.y - MAIN.h}" rx="14" fill="${C.flow}" opacity="${(0.5 * st.hiBars).toFixed(2)}"/>`;
  s += `<rect x="${SA - 8}" y="${MAIN.y + MAIN.h - 8}" width="16" height="${1296 - MAIN.y - MAIN.h}" rx="3" fill="${colA}" stroke="${edA}" stroke-width="2.5"/><rect x="${SB - 8}" y="${MAIN.y + MAIN.h - 8}" width="16" height="${1296 - MAIN.y - MAIN.h}" rx="3" fill="${colB}" stroke="${edB}" stroke-width="2.5"/>`;
  for (let i = 0; i < 9; i++) {
    const A = legOf(i) === 'A', y = rowY(i);
    s += `<rect x="${FX0}" y="${y - 10}" width="${FX1 - FX0}" height="20" rx="4" fill="${A ? colA : colB}" stroke="${A ? edA : edB}" stroke-width="2.5"/><circle cx="${A ? SA : SB}" cy="${y}" r="4.5" fill="${A ? edA : edB}"/>`;
  }
  [['A', SA, colA, edA], ['B', SB, colB, edB]].forEach(([l, x, col, ed]) => { s += `<circle cx="${x + (l === 'A' ? -4 : 4)}" cy="1312" r="14" fill="${col}" stroke="${ed}" stroke-width="2.5"/><text x="${x + (l === 'A' ? -4 : 4)}" y="1318" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="17" fill="#fff">${l}</text>`; });
  // the breakers
  BRK.forEach((b, j) => { s += breaker(b, st.bk ? st.bk[j] : {}); });
  // the main breaker
  if (st.hiMain > 0.01) s += `<rect x="${MAIN.x - 11}" y="${MAIN.y - 21}" width="${MAIN.w + 22}" height="${MAIN.h + 32}" rx="16" fill="none" stroke="${C.orange}" stroke-width="9" opacity="${(0.85 * st.hiMain).toFixed(2)}"/>`;
  s += `<rect x="${SA - 14}" y="${MAIN.y - 12}" width="28" height="20" rx="4" fill="${C.brass}" stroke="${C.brassD}" stroke-width="2.5"/><rect x="${SB - 14}" y="${MAIN.y - 12}" width="28" height="20" rx="4" fill="${C.brass}" stroke="${C.brassD}" stroke-width="2.5"/>`;
  s += mainBreaker(st.live);
  return s;
}
function mainBreaker(live) {
  const off = 1 - live, hy = MAIN.y + 20 + 18 * off;
  let s = `<rect x="${MAIN.x}" y="${MAIN.y}" width="${MAIN.w}" height="${MAIN.h}" rx="8" fill="${C.brk}" stroke="${C.brkE}" stroke-width="2.5"/><rect x="${MAIN.x + 3}" y="${MAIN.y + 3}" width="${MAIN.w - 6}" height="5" rx="2.5" fill="${C.brkL}"/>`;
  s += `<rect x="${MAIN.x + 28}" y="${MAIN.y + 16}" width="${MAIN.w - 56}" height="62" rx="7" fill="${C.brkE}"/>`;
  s += `<rect x="${MAIN.x + 32}" y="${f1(hy)}" width="${MAIN.w - 64}" height="36" rx="6" fill="${off > 0.5 ? C.hot : C.handle}" stroke="${off > 0.5 ? '#B02A1A' : C.handleD}" stroke-width="2"/>`;
  s += `<text x="${MAIN.x + MAIN.w / 2}" y="${f1(hy + 25)}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="20" fill="${off > 0.5 ? '#fff' : C.navy}">200</text>`;
  return s;
}

/* ---------- the cover. names: per breaker 0..1 (how far its label has been written in) ---------- */
const hole = (x, y, w, h, r = 6) => `M${x + r},${y} h${w - 2 * r} a${r},${r} 0 0 1 ${r},${r} v${h - 2 * r} a${r},${r} 0 0 1 ${-r},${r} h${-(w - 2 * r)} a${r},${r} 0 0 1 ${-r},${-r} v${-(h - 2 * r)} a${r},${r} 0 0 1 ${r},${-r} Z`;
function cover(id, names, hi) {
  const ox = BX0 - 12, oy = BY0 - 12, ow = BX1 - BX0 + 24, oh = BY1 - BY0 + 24;
  const d = hole(ox, oy, ow, oh, 16) + hole(MAIN.x + 12, MAIN.y + 8, MAIN.w - 24, MAIN.h - 14) + hole(402, rowY(0) - 28, 94, 8 * RP + 56) + hole(584, rowY(0) - 28, 94, 8 * RP + 56);
  let s = '';
  if (hi > 0.01) s += `<rect x="${ox - 9}" y="${oy - 9}" width="${ow + 18}" height="${oh + 18}" rx="24" fill="none" stroke="${C.orange}" stroke-width="10" opacity="${(0.85 * hi).toFixed(2)}"/>`;
  s += `<path d="${d}" fill="${C.panel}" fill-rule="evenodd" stroke="${C.panelD}" stroke-width="5" filter="url(#shadow${id})"/>`;
  s += `<rect x="${ox + 12}" y="${oy + 12}" width="${ow - 24}" height="${oh - 24}" rx="9" fill="none" stroke="${C.panelL}" stroke-width="4"/>`;
  [[ox + 26, oy + 26], [ox + ow - 26, oy + 26], [ox + 26, oy + oh - 26], [ox + ow - 26, oy + oh - 26]].forEach(([x, y]) => { s += `<circle cx="${x}" cy="${y}" r="8" fill="${C.panelL}" stroke="${C.panelD}" stroke-width="2.5"/><line x1="${x - 5}" y1="${y}" x2="${x + 5}" y2="${y}" stroke="${C.panelD}" stroke-width="2.5"/>`; });
  s += `<text x="540" y="${MAIN.y - 12}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="22" fill="${C.panelD}" letter-spacing="3">MAIN</text>`;
  // the directory: one label beside every breaker
  BRK.forEach((b, j) => {
    const x = b.side < 0 ? 280 : 686, y = rowY(b.row) - 18, h = 36 + (b.span - 1) * RP, n = names ? names[j] : 0;
    s += `<rect x="${x}" y="${y}" width="114" height="${h}" rx="5" fill="#fff" stroke="${n > 0.01 && n < 0.99 ? C.orange : C.panelD}" stroke-width="${n > 0.01 && n < 0.99 ? 5 : 2}"/>`;
    if (n > 0.01) s += `<text x="${x + 57}" y="${y + h / 2 + 6.5}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${b.name.length > 7 ? 16.5 : 18.5}" fill="${C.navy}" opacity="${clamp(n * 2).toFixed(2)}">${b.name}</text>`;
    else s += `<line x1="${x + 14}" y1="${y + h / 2}" x2="${x + 100}" y2="${y + h / 2}" stroke="${C.board || '#DDE2EA'}" stroke-width="3" stroke-linecap="round"/>`;
  });
  return s;
}

/* ---------- current: beads that move along a line ---------- */
function beads(pts, t, p, a, stroke, w = 12, gap = 30, speed = 120, edge = '#fff') {
  if (p <= 0.005 || a <= 0.01) return '';
  const line = ptsStr(cutPath(pts, p)), off = -((t * speed) % gap);
  const ln = (sw, col) => `<polyline points="${line}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.1 ${gap}" stroke-dashoffset="${f1(off)}"/>`;
  return `<g opacity="${a.toFixed(2)}">${ln(w + 6, edge)}${ln(w, stroke)}</g>`;
}

/* ---------- labels ---------- */
function label(id, x, y, text, a, sc, opt = {}) {
  if (a <= 0.01) return '';
  const size = opt.size ?? 26, w = opt.w ?? (text.length * size * 0.56 + 44), h = size * 1.7;
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${opt.fill ?? '#fff'}" ${opt.fill ? 'stroke="#fff" stroke-width="3"' : `stroke="${C.navy}" stroke-width="3"`} filter="url(#soft${id})"/><text x="0" y="${size * 0.35}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${opt.c ?? C.navy}">${esc(text)}</text></g>`;
}
function leader(x0, y0, x1, y1, a) {
  if (a <= 0.01) return '';
  return `<g opacity="${a.toFixed(2)}"><line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="#fff" stroke-width="9" stroke-linecap="round"/><line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${C.navy}" stroke-width="4.5" stroke-linecap="round"/><circle cx="${x1}" cy="${y1}" r="7" fill="${C.navy}" stroke="#fff" stroke-width="3"/></g>`;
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
  { n: '1', title: 'The main breaker', reel: ['Power comes in through it.', 'It shuts off the whole house.'] },
  { n: '2', title: 'Two hot bars', reel: ['The main feeds two metal bars.', 'Every breaker snaps onto them.'] },
  { n: '3', title: 'Single or double', reel: ['Single: 120 volts.', 'Double: 240, for big appliances.'] },
  { n: '4', title: 'The way back', reel: ['Current comes back on the white', 'wires, to the neutral bar.'] }
];
const HOOK = [{ t: 'What do all these', size: 66 }, { t: 'switches do?', size: 98, gap: 4 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> each one guards one circuit.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 28.34;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 4.037, s1: 4.387, s2: 8.362, s3: 12.136, s4: 17.925, fin: 21.483, cta: 24.812, len: 28.34 };
  const pre = t < T.s1;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  let a, sc, p;
  // moments inside the narration (from the pauses in each line)
  const OFF0 = T.s1 + 2.62, OFF1 = T.s2 - 0.3;           // "It shuts off the whole house"
  const SNAP = T.s2 + 2.25;                              // "every breaker snaps onto them"
  const DBL = T.s3 + 2.68;                               // "A double gives two forty"
  const BARN = T.s4 + 2.3;                               // "to the neutral bar"
  const COVER = T.fin + 0.2, LIVE = T.fin + 2.1;         // the cover goes back on; "leave the cover on"

  const off = seg(t, OFF0, OFF0 + 0.12) * (1 - seg(t, OFF1, OFF1 + 0.12));
  const live = 1 - off;
  const coverOff = easeInOut(seg(t, T.tear0 + 0.02, T.s1 + 0.2)) * (1 - easeInOut(seg(t, COVER, COVER + 0.45)));
  const pulse = 0.75 + 0.25 * Math.sin(t * 8);

  // breakers: ghosted in step 2 so the bars show, then snapped back on; one single and one double picked out in step 3
  const ghost = seg(t, T.s2 + 0.2, T.s2 + 0.5);
  const hiS = seg(t, T.s3 + 0.15, T.s3 + 0.4) * (1 - seg(t, DBL - 0.15, DBL + 0.1)), hiD = seg(t, DBL, DBL + 0.25) * (1 - seg(t, T.s4 - 0.15, T.s4 + 0.1));
  const bk = BRK.map((b, j) => {
    const q = seg(t, SNAP + j * 0.045, SNAP + j * 0.045 + 0.3), g = ghost * (1 - q);
    const dx = b.side * 34 * ghost * (1 - easeBack(q)) * (t < T.s3 ? 1 : 0);
    return { a: lerp(1, 0.16, g), dx, hi: (b === SINGLE ? hiS : b === DOUBLE ? hiD : 0) * pulse };
  });
  const st = {
    live,
    hiMain: seg(t, T.s1 + 0.2, T.s1 + 0.5) * (1 - seg(t, T.s2 - 0.1, T.s2 + 0.15)) * pulse,
    hiBars: seg(t, T.s2 + 0.25, T.s2 + 0.6) * (1 - seg(t, T.s3 - 0.1, T.s3 + 0.15)) * pulse,
    hiN: seg(t, T.s4 + 0.2, T.s4 + 0.5) * (1 - seg(t, T.fin - 0.05, T.fin + 0.2)) * pulse,
    hiG: seg(t, T.s4 + 2.85, T.s4 + 3.1) * (1 - seg(t, T.fin - 0.05, T.fin + 0.2)) * pulse,
    bk
  };
  let scene = drawSetting(id) + drawInside(st);

  // current
  let cur = '';
  if (!pre || coverOff > 0.01) {
    // in on the two service wires: always live
    cur += beads([[SA, BY0 + 4], [SA, MAIN.y - 6]], t, 1, 1, C.flow, 12, 26, 120) + beads([[SB, BY0 + 4], [SB, MAIN.y - 6]], t, 1, 1, C.flow, 12, 26, 120);
    // down the two bars, when the main is on
    const bp = t < T.s2 ? easeOut(seg(t, T.s1 + 0.9, T.s1 + 1.7)) : 1, ba = live * (1 - seg(t, T.s2 + 0.1, T.s2 + 0.4));
    cur += beads([[SA, MAIN.y + MAIN.h], [SA, 1290]], t, bp, ba, C.flow, 11, 44, 150) + beads([[SB, MAIN.y + MAIN.h + 22], [SB, 1290]], t, bp, ba, C.flow, 11, 44, 150);
    // step 3: out through one single breaker, then out through one double
    const path = (b, k) => { const y = rowY(b.row + k), sx = legOf(b.row + k) === 'A' ? SA : SB, tr = trunkX(b, k); return [[sx, MAIN.y + MAIN.h], [sx, y], [termX(b), y], [tr, y], [tr, IY1 + 8]]; };
    const ps = easeOut(seg(t, T.s3 + 0.3, T.s3 + 1.3)), pd = easeOut(seg(t, DBL + 0.1, DBL + 1.0));
    cur += beads(path(SINGLE, 0), t, ps, hiS > 0 ? clamp(hiS * 2) : 0, C.flow, 13, 30, 170);
    cur += beads(path(DOUBLE, 0), t, pd, hiD > 0 ? clamp(hiD * 2) : 0, C.flow, 13, 30, 170) + beads(path(DOUBLE, 1), t, pd, hiD > 0 ? clamp(hiD * 2) : 0, C.flow, 13, 30, 170);
    // step 4: back on the white wires, up the neutral bars and out on the service neutral
    const na = seg(t, T.s4 + 0.25, T.s4 + 0.5) * (1 - seg(t, T.fin - 0.05, T.fin + 0.2)), np = easeOut(seg(t, T.s4 + 0.3, T.s4 + 1.5));
    cur += beads([[318, IY1 + 8], [318, 900]], t, np, na, '#fff', 12, 30, 150, C.navy) + beads([[762, IY1 + 8], [762, 900]], t, np, na, '#fff', 12, 30, 150, C.navy);
    const nb = easeOut(seg(t, T.s4 + 1.2, T.s4 + 2.6));
    cur += beads([[300, 1284], [300, 676], [498, 676], [498, BY0 + 4]], t, nb, na, '#fff', 12, 30, 170, C.navy) + beads([[780, 1284], [780, 816], [310, 816]], t, nb, na, '#fff', 12, 30, 170, C.navy);
  }

  // the cover, with its directory
  let cov = '';
  if (coverOff < 0.99) {
    const names = BRK.map((b, j) => seg(t, T.fin + 0.75 + j * 0.06, T.fin + 0.75 + j * 0.06 + 0.3));
    const back = t >= COVER;
    const dx = back ? 0 : 420 * coverOff, dy = back ? -260 * coverOff : 120 * coverOff, rot = back ? 0 : 14 * coverOff;
    cov = `<g opacity="${(1 - coverOff).toFixed(2)}" transform="translate(${f1(dx)},${f1(dy)}) rotate(${f1(rot)} 540 1040)">${cover(id, t >= T.fin ? names : null, seg(t, LIVE, LIVE + 0.25) * pulse)}</g>`;
  }

  // markers
  let ov = '';
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.25);
    [[540, MAIN.y + 40], [449, rowY(3)], [631, rowY(6)]].forEach(([x, y], i) => { const q = easeBack(seg(t, 0.45 + i * 0.16, 0.8 + i * 0.16)); const pu = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(x, y, '?', 30, qa * clamp(q * 2), Math.max(0.001, q) * pu); });
    [a, sc] = pop(1.3); ov += leader(244, MAIN.y + 40, 486, MAIN.y + 40, a * qa) + label(id, 132, MAIN.y + 40, 'one big one', a * qa, sc, { size: 30, w: 232 });
    [a, sc] = pop(1.7); ov += leader(828, rowY(4), 684, rowY(4), a * qa) + label(id, 936, rowY(4), 'lots of small ones', a * qa, sc, { size: 26, w: 280 });
  } else {
    // step 1: the main breaker
    const o1 = 1 - seg(t, T.s2 - 0.12, T.s2 + 0.12);
    [a, sc, p] = pop(T.s1 + 0.3); if (p > 0) ov += badge(MAIN.x - 44, MAIN.y + 45, '1', 30, a * o1, sc);
    const stillLive = t >= OFF0 + 0.55 && off > 0.5, bump = 1 + 0.1 * seg(t, OFF0 + 0.55, OFF0 + 0.65) * (1 - seg(t, OFF0 + 0.65, OFF0 + 0.85));
    [a, sc] = pop(T.s1 + 0.55); ov += leader(840, 690, SB + 10, 690, a * o1) + label(id, 944, 690, stillLive ? 'still live' : 'power in', a * o1, sc * bump, { size: 30, w: 200, fill: stillLive ? C.navy : C.orange, c: stillLive ? C.flow : '#fff' });
    [a, sc] = pop(T.s1 + 1.25); ov += leader(252, MAIN.y + 45, MAIN.x - 82, MAIN.y + 45, a * o1) + label(id, 132, MAIN.y + 45, 'main breaker', a * o1, sc, { size: 30, w: 244 });
    [a, sc] = pop(OFF0 - 0.25);
    const offNow = off > 0.5;
    ov += label(id, 944, 790, offNow ? 'house: OFF' : 'house: ON', a * o1, sc * (1 + 0.08 * seg(t, OFF0, OFF0 + 0.1) * (1 - seg(t, OFF0 + 0.1, OFF0 + 0.3))), { size: 30, w: 232, fill: offNow ? C.hot : C.green, c: '#fff' });
    [a, sc] = pop(OFF0 + 0.25); ov += label(id, 946, 1060, 'no power below', a * o1 * off, sc, { size: 26, w: 246 });
    // step 2: the two hot bars
    const o2 = 1 - seg(t, T.s3 - 0.12, T.s3 + 0.12);
    [a, sc, p] = pop(T.s2 + 0.3); if (p > 0) ov += badge(540, MAIN.y + MAIN.h + 4, '2', 28, a * o2, sc);
    [a, sc] = pop(T.s2 + 0.7); ov += leader(240, rowY(2), FX0 + 8, rowY(2), a * o2) + label(id, 132, rowY(2), 'hot bar A', a * o2, sc, { size: 30, w: 216, fill: C.legA, c: '#fff' });
    [a, sc] = pop(T.s2 + 1.1); ov += leader(840, rowY(3), FX1 - 8, rowY(3), a * o2) + label(id, 944, rowY(3), 'hot bar B', a * o2, sc, { size: 30, w: 216, fill: C.legB, c: '#fff' });
    [a, sc] = pop(SNAP + 0.35); ov += label(id, 946, rowY(6), 'they clip on', a * o2, sc, { size: 28, w: 226 });
    [a, sc] = pop(SNAP + 0.75); ov += label(id, 132, rowY(6), 'A, B, A, B...', a * o2, sc, { size: 28, w: 232 });
    // step 3: single, then double
    const oS = 1 - seg(t, T.s4 - 0.12, T.s4 + 0.12);
    [a, sc, p] = pop(T.s3 + 0.25); if (p > 0 && t < DBL) ov += badge(LB0 + 2, rowY(SINGLE.row) - 26, '3', 26, a, sc);
    [a, sc] = pop(T.s3 + 0.5); ov += leader(258, rowY(2), LB0 - 12, rowY(2), a * oS) + label(id, 132, rowY(2), 'single: 120 V', a * oS, sc, { size: 30, w: 252 });
    [a, sc] = pop(T.s3 + 1.3); ov += label(id, 132, rowY(2) + 62, 'on one bar', a * oS, sc, { size: 27, w: 200, fill: C.legA, c: '#fff' });
    [a, sc, p] = pop(DBL + 0.05); if (p > 0) ov += badge(RB0 + BW - 2, rowY(0) - 26, '3', 26, a * oS, sc);
    [a, sc] = pop(DBL + 0.25); ov += leader(822, rowY(0) + RP / 2, RB0 + BW + 12, rowY(0) + RP / 2, a * oS) + label(id, 946, rowY(0) + RP / 2, 'double: 240 V', a * oS, sc, { size: 30, w: 252 });
    [a, sc] = pop(DBL + 0.9); ov += label(id, 946, rowY(0) + RP / 2 + 62, 'on both bars', a * oS, sc, { size: 27, w: 220, fill: C.legB, c: '#fff' });
    [a, sc] = pop(DBL + 1.75); ov += label(id, 946, rowY(0) + RP / 2 + 122, 'range, dryer, AC', a * oS, sc, { size: 25, w: 250 });
    // step 4: the neutral bar, and the ground bar
    const o4 = 1 - seg(t, T.fin - 0.1, T.fin + 0.15);
    [a, sc, p] = pop(T.s4 + 0.3); if (p > 0) ov += badge(BX0 - 2, BAR_T + 40, '4', 28, a * o4, sc);
    [a, sc] = pop(T.s4 + 0.6); ov += leader(262, 1128, 316, 1128, a * o4) + label(id, 136, 1128, 'white wires', a * o4, sc, { size: 30, w: 232 });
    [a, sc] = pop(BARN); ov += leader(250, 1010, 292, 1010, a * o4) + label(id, 132, 1010, 'neutral bar', a * o4, sc, { size: 30, w: 228, fill: C.waterD, c: '#fff' });
    [a, sc] = pop(BARN + 0.25); ov += leader(856, 700, 506, 700, a * o4) + label(id, 946, 700, 'back out', a * o4, sc, { size: 27, w: 180 });
    [a, sc] = pop(T.s4 + 2.85); ov += leader(742, 1478, 632, 1386, a * o4) + label(id, 800, 1484, 'ground bar: bare wires', a * o4, sc, { size: 25, w: 340, fill: C.greenD, c: '#fff' });
    // payoff
    [[132, rowY(0), 'kitchen', 252, 284, 0], [132, rowY(7) + RP / 2, 'dryer', 232, 284, 0.42], [948, rowY(0) + RP / 2, 'range', 846, 796, 0.21], [948, rowY(4), 'dishes', 842, 796, 0.63]].forEach(([x, y, txt, lx, tx, d]) => {
      [a, sc] = pop(T.fin + 0.95 + d); ov += leader(lx, y, tx, y, a) + label(id, x, y, txt, a, sc, { size: 30, w: txt.length * 17 + 76 });
    });
    [a, sc] = pop(LIVE + 0.1); ov += label(id, 540, 580, 'live inside, even with the main off', a, sc * (1 + 0.02 * Math.sin(t * 7)), { size: 27, w: 566, fill: C.hot, c: '#fff' });
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: 'So label every breaker,', size: 62 }, { t: 'and leave the cover on.', size: 62, gap: 14, c: C.hint }], { center: true, pad: 52 });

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
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + scene + cur + cov + ov + cards + cta;
  stage(W, H, inner, id);
};
