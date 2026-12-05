/* The Section Cut — bonus scene: How does a fire damper work? (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920, ceiling at y = 1400. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  wood: '#CB9257', woodD: '#A8733D', woodL: '#DDAA72',
  room: '#F6EFE4', roomD: '#E9DFD0',
  teal: '#3BA7A0', tealD: '#2C8580', tealL: '#63C2BB',
  board: '#E3E7EC', boardD: '#BFC6D0',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993', bay: '#EBD8B8', bayD: '#DCC49D',
  metal: '#C9CFDA', metalD: '#8792A8', panel: '#B9C1CE', panelD: '#7C879C', recess: '#39436A', brk: '#1A2140', handle: '#EEF1F6',
  cable: '#FBFCFE', cableE: '#8492A8', hot: '#FF4B2B', flow: '#FFD95A',
  box: '#3F8FE4', boxD: '#2A6BB8',
  copper: '#E2924A', copperD: '#B86A24', brass: '#EBC65C', brassD: '#B9922E',
  body: '#222C52', bodyIn: '#2D3966', green: '#2FB673', slate: '#3A4462', slateL: '#5B6688'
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
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hex(a), B = hex(b); t = clamp(t); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join(''); };


/* ---------- geometry ----------
   A section cut through the space above a ceiling: concrete slab on top, a fire-rated wall in the middle,
   a duct crossing through the wall. A curtain fire damper sits in a sleeve inside the wall.
   Left room: a return grille (where the fire starts). Right room: a supply grille. */
Object.assign(C, {
  plenum: '#DCE4EC', plenumD: '#C9D3DE', concrete: '#B7BDC6', concreteD: '#9AA2AE',
  gyp: '#F7F7F4', gypE: '#C5CAD2', wool: '#F2D98B', woolD: '#D9BC62', stud: '#A6B0BF',
  galv: '#C9D2DD', galvD: '#9BA7B7', galvL: '#E3E9F0', ductIn: '#EEF5FB', sleeve: '#7C879C',
  blade: '#E8ECF2', bladeE: '#6F7A91', air: '#3F8FE4', smoke: '#7D8596', fire: '#FF5A1F', fireY: '#FFC233',
  tile: '#F3F1EA', tileD: '#D8D4C8'
});
const FADE = [560, 650];
const SLAB = [610, 690];
const WALL = { x0: 480, x1: 600 };
const DT = 900, DB = 1140;                 // duct top and bottom
const CEIL = 1400;
const DROPS = [[160, 280], [820, 940]];      // left return drop, right supply drop
const DMP = { x0: 512, x1: 568, cx: 540 };   // curtain inside the sleeve
const NB = 10;                               // blade folds
const INS = { x: 470, y: 1462, w: 570, h: 372 };

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="fade${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>
  <mask id="roomMask${id}" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1300" height="2100"><rect x="-100" y="-100" width="1300" height="${FADE[0] + 100}" fill="#000"/><rect x="-100" y="${FADE[0]}" width="1300" height="${FADE[1] - FADE[0]}" fill="url(#fade${id})"/><rect x="-100" y="${FADE[1]}" width="1300" height="1400" fill="#fff"/></mask>
  <clipPath id="inClip${id}"><rect x="3" y="3" width="${INS.w - 6}" height="${INS.h - 6}" rx="33"/></clipPath>
  <linearGradient id="fireG${id}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${C.fire}"/><stop offset="1" stop-color="${C.fireY}"/></linearGradient>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  <filter id="blur${id}"><feGaussianBlur stdDeviation="6"/></filter>
  </defs>`;
}
function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

/* the building around the duct */
function drawBack(fireA) {
  let s = `<rect x="-50" y="${SLAB[1]}" width="1180" height="${CEIL - SLAB[1]}" fill="${C.plenum}"/>`;
  s += `<rect x="-50" y="${CEIL}" width="1180" height="${1920 - CEIL}" fill="${C.room}"/>`;
  if (fireA > 0.01) s += `<rect x="-50" y="${CEIL}" width="${WALL.x0 + 50}" height="${1920 - CEIL}" fill="#FFB27A" opacity="${(0.35 * fireA).toFixed(2)}"/>`;
  // slab with a few aggregate dots
  s += `<rect x="-50" y="${SLAB[0] - 120}" width="1180" height="${SLAB[1] - SLAB[0] + 120}" fill="${C.concrete}"/><rect x="-50" y="${SLAB[1] - 6}" width="1180" height="6" fill="${C.concreteD}"/>`;
  const r = rng(7);
  for (let i = 0; i < 46; i++) s += `<circle cx="${f1(r() * 1100)}" cy="${f1(SLAB[0] - 40 + r() * 110)}" r="${f1(3 + r() * 5)}" fill="${C.concreteD}" opacity="0.6"/>`;
  return s;
}
function drawWall(rated) {
  const { x0, x1 } = WALL, y0 = SLAB[1], y1 = 1920;
  let s = `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="${C.wool}"/>`;
  const r = rng(3);
  for (let y = y0 + 10; y < y1; y += 26) s += `<path d="M${x0 + 22},${y} q12,-10 24,0 t24,0 t24,0" fill="none" stroke="${C.woolD}" stroke-width="3" opacity="${f1(0.5 + r() * 0.3)}"/>`;
  s += `<rect x="${x0 + 18}" y="${y0}" width="6" height="${y1 - y0}" fill="${C.stud}"/><rect x="${x1 - 24}" y="${y0}" width="6" height="${y1 - y0}" fill="${C.stud}"/>`;
  // two layers of gypsum board each side
  [x0, x0 + 9, x1 - 18, x1 - 9].forEach(x => { s += `<rect x="${x}" y="${y0}" width="9" height="${y1 - y0}" fill="${C.gyp}" stroke="${C.gypE}" stroke-width="2"/>`; });
  if (rated > 0.01) {
    let h = '';
    for (let y = y0 - 40; y < y1; y += 34) h += `<line x1="${x0}" y1="${y + 40}" x2="${x1}" y2="${y}" stroke="${C.fire}" stroke-width="5"/>`;
    s += `<g opacity="${(0.5 * rated).toFixed(2)}"><clipPath id="wc"><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"/></clipPath><g clip-path="url(#wc)">${h}</g></g>`;
    s += `<rect x="${x0 - 4}" y="${y0}" width="${x1 - x0 + 8}" height="${y1 - y0}" fill="none" stroke="${C.fire}" stroke-width="7" opacity="${rated.toFixed(2)}"/>`;
  }
  return s;
}

/* the duct system. cut: draws it cut open (interior visible) */
function ductShapes(cut) {
  const wall = 12;
  const segs = [{ x: -30, y: DT, w: 1160, h: DB - DT, horiz: true }].concat(DROPS.map(([a, b]) => ({ x: a, y: DB - 20, w: b - a, h: CEIL - DB + 20, horiz: false })));
  let s = '';
  for (const g of segs) {
    if (!cut) {
      s += `<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" fill="${C.galv}"/>`;
      if (g.horiz) { for (let x = 40; x < 1100; x += 190) s += `<rect x="${x}" y="${g.y}" width="8" height="${g.h}" fill="${C.galvD}"/>`; s += `<rect x="${g.x}" y="${g.y}" width="${g.w}" height="10" fill="${C.galvL}"/>`; }
      else s += `<rect x="${g.x}" y="${g.y + 30}" width="10" height="${g.h - 30}" fill="${C.galvL}"/>`;
    } else s += `<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" fill="${C.ductIn}"/>`;
  }
  if (cut) {
    const ln = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${C.galvD}" stroke-width="${wall}"/>`;
    s += ln(-30, DT + 6, 1130, DT + 6);
    s += ln(-30, DB - 6, DROPS[0][0], DB - 6) + ln(DROPS[0][1], DB - 6, DROPS[1][0], DB - 6) + ln(DROPS[1][1], DB - 6, 1130, DB - 6);
    for (const [a, b] of DROPS) s += ln(a + 6, DB - 6, a + 6, CEIL) + ln(b - 6, DB - 6, b - 6, CEIL);
  }
  return s;
}
/* sleeve and retaining angles where the duct passes the wall */
function drawSleeve(cut) {
  const a = 450, b = 630;
  let s = '';
  if (cut) s += `<rect x="${a}" y="${DT}" width="${b - a}" height="12" fill="${C.sleeve}"/><rect x="${a}" y="${DB - 12}" width="${b - a}" height="12" fill="${C.sleeve}"/>`;
  else s += `<rect x="${a}" y="${DT}" width="${b - a}" height="${DB - DT}" fill="${C.galv}"/><rect x="${a}" y="${DT}" width="${b - a}" height="${DB - DT}" fill="none" stroke="${C.sleeve}" stroke-width="5"/>`;
  [WALL.x0 - 10, WALL.x1 + 2].forEach(x => { s += `<rect x="${x}" y="${DT - 44}" width="8" height="${DB - DT + 88}" fill="${C.sleeve}"/>`; });
  return s;
}

/* the curtain. c: 0 folded at the top, 1 dropped shut. Returns svg and the y of the bottom bar */
function curtainPts(c) {
  const top = DT + 12, open = 78, shut = DB - 12 - top;
  const pts = [];
  for (let i = 0; i <= NB; i++) {
    const x = lerp(i % 2 ? DMP.x1 : DMP.x0, DMP.cx, c);
    const y = top + i * lerp(open, shut, c) / NB;
    pts.push([x, y]);
  }
  return pts;
}
function drawCurtain(c, linkSplit, glow, t) {
  const pts = curtainPts(c), d = 'M' + pts.map(p => f1(p[0]) + ',' + f1(p[1])).join(' L');
  const bot = pts[NB][1];
  let s = '';
  if (glow > 0.01) s += `<path d="${d}" fill="none" stroke="${C.orange}" stroke-width="${f1(34 + 4 * Math.sin(t * 7))}" stroke-linejoin="round" stroke-linecap="round" opacity="${(0.35 * glow).toFixed(2)}"/>`;
  s += `<path d="${d}" fill="none" stroke="${C.bladeE}" stroke-width="15" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${C.blade}" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/>`;
  // frame bar at the top and the bottom bar
  s += `<rect x="${DMP.x0 - 8}" y="${DT + 6}" width="${DMP.x1 - DMP.x0 + 16}" height="10" rx="3" fill="${C.sleeve}"/>`;
  s += `<rect x="${f1(lerp(DMP.x0 - 6, DMP.cx - 16, c))}" y="${f1(bot - 4)}" width="${f1(lerp(DMP.x1 - DMP.x0 + 12, 32, c))}" height="9" rx="3" fill="${C.sleeve}"/>`;
  // the fusible link: strap from the frame down, link, hook under the bottom bar
  const ly = DT + 12 + 78 + 22;
  if (linkSplit < 1) {
    s += `<rect x="${DMP.cx - 3}" y="${DT + 14}" width="6" height="${ly - DT - 22}" fill="${C.brassD}"/>`;
    s += `<rect x="${DMP.cx - 9}" y="${ly - 12}" width="18" height="24" rx="3" fill="${C.brass}" stroke="${C.brassD}" stroke-width="3"/>`;
  } else {
    s += `<rect x="${DMP.cx - 3}" y="${DT + 14}" width="6" height="${ly - DT - 22}" fill="${C.brassD}"/><rect x="${DMP.cx - 9}" y="${ly - 12}" width="18" height="11" rx="3" fill="${C.brass}" stroke="${C.brassD}" stroke-width="3"/>`;
    s += `<rect x="${DMP.cx - 9}" y="${f1(bot - 16)}" width="18" height="11" rx="3" fill="${C.brass}" stroke="${C.brassD}" stroke-width="3"/>`;
  }
  return s;
}

/* moving air: chevrons along the path up the return drop, along the duct and down the supply drop */
const PATH_L = 380 + 660 + 380, S_WALL = 380 + (DMP.x0 - 22 - 220);
function pathPt(s) {
  if (s < 380) return [220, CEIL - s, -90];
  if (s < 1040) return [220 + (s - 380), 1030, 0];
  return [880, 1030 + (s - 1040), 90];
}
function airArrows(a, t, fromS = 0, toS = PATH_L) {
  if (a <= 0.01) return '';
  let s = '';
  for (let k = 0; k < 16; k++) {
    const sp = (k * 92 + t * 170) % PATH_L;
    if (sp < fromS || sp > toS) continue;
    const [x, y, r] = pathPt(sp);
    const edge = Math.min(sp / 60, (PATH_L - sp) / 60, 1);
    s += `<g transform="translate(${f1(x)},${f1(y)}) rotate(${r})" opacity="${(a * clamp(edge)).toFixed(2)}"><path d="M-14,-17 L8,0 L-14,17" fill="none" stroke="${C.air}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  }
  return s;
}
/* smoke puffs travelling with the air; blocked at the curtain once it is shut */
function smoke(a, t, tFire, tClose) {
  if (a <= 0.01 || t < tFire) return '';
  let s = '';
  const v = 260;
  for (let i = 0; i < 18; i++) {
    const born = tFire + i * 0.32;
    if (t < born) continue;
    let sp = (t - born) * v;
    const spAtClose = (tClose - born) * v;
    const blocked = tClose < 900 && spAtClose < S_WALL + 30;
    if (blocked) sp = Math.min(sp, S_WALL - (i % 5) * 46 - Math.floor(i / 5) * 12);
    if (sp > PATH_L) continue;
    const [x, y] = pathPt(sp);
    const fade = blocked ? 1 : 1 - seg(sp, PATH_L - 120, PATH_L);
    const r0 = 22 + (i % 3) * 6, jx = Math.sin(i * 2.1 + t * 2) * 6, jy = Math.cos(i * 1.7 + t * 2) * 10;
    s += `<g opacity="${(0.7 * a * fade * clamp((t - born) * 3)).toFixed(2)}" fill="${C.smoke}"><circle cx="${f1(x + jx)}" cy="${f1(y + jy)}" r="${r0}"/><circle cx="${f1(x + jx - 16)}" cy="${f1(y + jy + 10)}" r="${r0 * 0.7}"/><circle cx="${f1(x + jx + 14)}" cy="${f1(y + jy - 9)}" r="${r0 * 0.75}"/></g>`;
  }
  return s;
}
function heatShimmer(a, t, x0, x1) {
  if (a <= 0.01) return '';
  let s = '';
  for (let i = 0; i < 6; i++) {
    const x = lerp(x0, x1, (i + 0.5) / 6), u = (t * 0.9 + i * 0.29) % 1;
    s += `<g transform="translate(${f1(x)},${f1(1100 - u * 120)})" opacity="${(a * Math.sin(Math.PI * u)).toFixed(2)}"><path d="M0,18 c-9,-5 -9,-13 0,-18 c9,-5 9,-13 0,-18" fill="none" stroke="${C.fire}" stroke-width="7" stroke-linecap="round"/></g>`;
  }
  return s;
}

/* ceiling with the two grilles */
function drawCeiling() {
  let s = `<rect x="-50" y="${CEIL}" width="1180" height="22" fill="${C.tile}"/><rect x="-50" y="${CEIL + 22}" width="1180" height="4" fill="${C.tileD}"/>`;
  for (const [a, b] of DROPS) {
    s += `<rect x="${a - 14}" y="${CEIL - 2}" width="${b - a + 28}" height="28" rx="4" fill="#fff" stroke="${C.galvD}" stroke-width="3"/>`;
    for (let x = a; x < b; x += 16) s += `<rect x="${x + 2}" y="${CEIL + 4}" width="7" height="16" rx="2" fill="${C.galvD}"/>`;
  }
  return s;
}
function flames(a, t) {
  if (a <= 0.01) return '';
  const cx = 220, base = 1905;
  let s = `<ellipse cx="${cx}" cy="${base - 30}" rx="${f1(170 * a)}" ry="${f1(90 * a)}" fill="${C.fire}" opacity="${(0.25 * a).toFixed(2)}" filter="url(#blurr)"/>`;
  const tongues = [[-110, 0.6], [-60, 0.85], [0, 1], [60, 0.8], [110, 0.55]];
  tongues.forEach(([dx, hh], i) => {
    const h = 260 * hh * a * (0.85 + 0.15 * Math.sin(t * 9 + i * 1.7)), w = 70 * a, sway = 14 * Math.sin(t * 6 + i);
    const x = cx + dx * a;
    s += `<path d="M${f1(x - w / 2)},${base} Q${f1(x - w / 2)},${f1(base - h * 0.5)} ${f1(x + sway)},${f1(base - h)} Q${f1(x + w / 2)},${f1(base - h * 0.5)} ${f1(x + w / 2)},${base} Z" fill="url(#fireGr)"/>`;
    s += `<path d="M${f1(x - w / 4)},${base} Q${f1(x - w / 4)},${f1(base - h * 0.3)} ${f1(x + sway * 0.6)},${f1(base - h * 0.55)} Q${f1(x + w / 4)},${f1(base - h * 0.3)} ${f1(x + w / 4)},${base} Z" fill="#FFE9A3" opacity="0.85"/>`;
  });
  // smoke rising into the return grille
  for (let i = 0; i < 6; i++) {
    const u = (t * 0.55 + i / 6) % 1;
    const x = cx + Math.sin(i * 1.9 + t) * 30 * (1 - u), y = lerp(1660, CEIL + 20, u);
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(26 + 16 * u)}" fill="${C.smoke}" opacity="${(0.55 * a * Math.sin(Math.PI * u)).toFixed(2)}"/>`;
  }
  return s;
}
function check(x, y, a, sc) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="31" fill="#fff"/><circle r="26" fill="${C.green || '#2FB673'}"/><path d="M-12,1 L-3,10 L13,-9" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

/* ---------- inset: the fusible link up close ----------
   s: a, sc, temp (deg F), split 0..1, glow 0..1, t */
function inset(id, s) {
  if (s.a <= 0.01) return '';
  const sp = easeOut(clamp(s.split)), hot = clamp(s.glow), t = s.t ?? 0;
  const cx = 190, cy = 210;
  let g = '';
  g += `<text x="34" y="54" font-family="${FONT}" font-weight="700" font-size="30" fill="${C.navy}">The fusible link</text>`;
  // top strap from the frame
  g += `<rect x="${cx - 70}" y="72" width="140" height="18" rx="5" fill="${C.sleeve}"/>`;
  g += `<rect x="${cx - 9}" y="88" width="18" height="${cy - 50 - 88}" fill="${C.brassD}"/>`;
  // upper half of the link
  if (hot > 0.01) g += `<rect x="${cx - 62}" y="${cy - 72}" width="124" height="150" rx="26" fill="${C.orange}" opacity="${(0.3 * hot * (1 - sp) * (0.8 + 0.2 * Math.sin(t * 10))).toFixed(2)}"/>`;
  g += `<rect x="${cx - 40}" y="${cy - 52}" width="80" height="58" rx="10" fill="${mix(C.brass, '#FF9C4A', hot)}" stroke="${C.brassD}" stroke-width="5"/><circle cx="${cx}" cy="${cy - 30}" r="9" fill="${C.bodyIn || '#2D3966'}"/>`;
  // lower half drops away when the solder lets go
  const dy = 90 * sp * sp, la = 1 - seg(sp, 0.6, 1);
  g += `<g transform="translate(0,${f1(dy)})" opacity="${la.toFixed(2)}"><rect x="${cx - 40}" y="${cy - 6}" width="80" height="58" rx="10" fill="${mix(C.brass, '#FF9C4A', hot)}" stroke="${C.brassD}" stroke-width="5"/><circle cx="${cx}" cy="${cy + 30}" r="9" fill="${C.bodyIn || '#2D3966'}"/>
    <rect x="${cx - 9}" y="${cy + 52}" width="18" height="40" fill="${C.brassD}"/><path d="M${cx},${cy + 90} L${cx},${cy + 112} Q${cx},${cy + 128} ${cx + 18},${cy + 128} L${cx + 60},${cy + 128}" fill="none" stroke="${C.brassD}" stroke-width="12" stroke-linecap="round"/></g>`;
  // the solder seam
  if (sp < 0.05) g += `<rect x="${cx - 40}" y="${cy - 2}" width="80" height="12" fill="${mix('#9AA2AE', C.hot || '#FF4B2B', hot)}"/>`;
  // drips
  if (sp > 0) for (let i = 0; i < 3; i++) { const u = clamp(sp * 1.4 - i * 0.15); g += `<circle cx="${cx - 24 + i * 24}" cy="${f1(cy + 8 + u * 120)}" r="6" fill="#9AA2AE" opacity="${(1 - u).toFixed(2)}"/>`; }
  // solder label
  const lab = 1 - seg(sp, 0, 0.3);
  if (lab > 0.01) g += `<g opacity="${lab.toFixed(2)}"><line x1="${cx - 44}" y1="${cy + 4}" x2="${cx - 74}" y2="${cy + 4}" stroke="${C.navy}" stroke-width="4"/><text x="${cx - 82}" y="${cy + 14}" text-anchor="end" font-family="${FONT}" font-weight="700" font-size="28" fill="${C.navy}">solder</text></g>`;
  // temperature readout
  const temp = Math.round(s.temp), at = temp >= 165;
  g += `<g transform="translate(436,128)"><rect x="-104" y="-40" width="208" height="80" rx="40" fill="${at ? C.fire : '#fff'}" stroke="${C.navy}" stroke-width="5"/>
    <text x="0" y="16" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="44" fill="${at ? '#fff' : C.navy}">${temp}°F</text></g>`;
  g += `<text x="436" y="206" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="25" fill="${C.navy}">melts at ~165°F</text>`;
  if (sp > 0.2) g += `<g transform="translate(436,290)" opacity="${clamp((sp - 0.2) * 3).toFixed(2)}"><rect x="-96" y="-28" width="192" height="56" rx="28" fill="${C.orange}"/><text x="0" y="10" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="28" fill="#fff">RELEASED</text></g>`;
  if (s.b3 > 0) g += badge(cx + 76, cy - 40, '3', 25, clamp(s.b3 * 2), Math.max(0.001, easeBack(s.b3)));
  return `<g transform="translate(${INS.x + INS.w / 2},${INS.y + INS.h / 2}) scale(${s.sc.toFixed(3)}) translate(${-INS.w / 2},${-INS.h / 2})" opacity="${s.a.toFixed(2)}">
    <rect width="${INS.w}" height="${INS.h}" rx="36" fill="#F3F8FC" stroke="${C.navy}" stroke-width="6" filter="url(#shadow${id})"/><g clip-path="url(#inClip${id})">${g}</g></g>`;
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
function pill(id, cx0, cy, text, opt = {}) {
  const size = opt.size ?? 34; const w = opt.w ?? (text.length * size * 0.6 + 70); const h = size * 2.1;
  return `<g opacity="${opt.a ?? 1}" transform="translate(${cx0},${cy}) scale(${opt.sc ?? 1})"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${opt.fill ?? C.orange}" filter="url(#soft${id})"/><text x="0" y="${size * 0.35}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${opt.c ?? '#fff'}">${opt.raw ?? esc(text)}</text></g>`;
}
function stage(W, H, inner, id) {
  const el = document.getElementById('stage');
  el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('width', W); el.setAttribute('height', H);
  el.innerHTML = defs(id) + `<rect width="${W}" height="${H}" fill="url(#sky${id})"/>` + inner;
}


const STEPS = [
  { n: '1', title: 'The weak spot', reel: ['A duct has to pass through', 'a wall built to stop fire.'] },
  { n: '2', title: 'The curtain', reel: ['Steel blades sit folded', 'up, out of the airflow.'] },
  { n: '3', title: 'The link', reel: ['Holds them open. At about', '165°F it melts and snaps.'] },
  { n: '4', title: 'Shut', reel: ['The curtain drops shut.', 'Fire stays on its side.'] }
];
const HOOK = [{ t: 'How does a', size: 66 }, { t: 'fire damper work?', size: 88, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> one tiny part has to melt.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29.97;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 4.174, s1: 4.524, s2: 8.041, s3: 12.46, s4: 18.825, fin: 22.666, cta: 26.573, len: 29.97 };
  const D3 = T.s4 - T.s3;
  const tFire = T.s3 + 0.5;
  const tMelt = T.s3 + D3 * 0.86;           // on "snaps apart"
  const tClose = tMelt + 0.06;
  const close = easeOut(seg(t, tClose, tClose + 0.32));
  const fireA = easeOut(seg(t, tFire, tFire + 0.8));
  const reveal = easeInOut(seg(t, T.tear0, T.tear0 + 0.5));
  const temp = t < tFire ? 72 : lerp(72, 165, easeInOut(seg(t, tFire + 0.3, tMelt)));
  const hot = seg(t, tFire + 0.6, tMelt);

  // building + duct
  const rated = seg(t, T.s1 + 0.3, T.s1 + 0.7) * (1 - seg(t, T.s2 - 0.2, T.s2 + 0.2)) * (0.8 + 0.2 * Math.sin((t - T.s1) * 6));
  let scene = drawBack(fireA) + drawWall(rated);
  const rx = lerp(-40, 1140, reveal);
  scene += `<clipPath id="rvA"><rect x="${f1(rx)}" y="0" width="1300" height="1920"/></clipPath><clipPath id="rvB"><rect x="-60" y="0" width="${f1(rx + 60)}" height="1920"/></clipPath>`;
  scene += `<g clip-path="url(#rvA)">${ductShapes(false)}${drawSleeve(false)}</g>`;
  let inside = ductShapes(true) + drawSleeve(true);
  // air flows until the curtain shuts; after that the smoke piles up on the fire side
  const airA = seg(t, T.tear0 + 0.3, T.tear0 + 0.8) * (1 - seg(t, tClose, tClose + 0.4));
  inside += airArrows(airA, t);
  inside += heatShimmer(hot * (1 - 0.0), t, 40, 470);
  inside += smoke(1, t, tFire + 0.4, t >= tClose ? tClose : 999);
  inside += drawCurtain(close, t >= tMelt ? 1 : 0, Math.max(seg(t, T.s2 + 0.3, T.s2 + 0.6) * (1 - seg(t, T.s3 - 0.2, T.s3 + 0.1)), seg(t, tClose, tClose + 0.2) * (1 - seg(t, tClose + 0.8, tClose + 1.4))), t);
  if (reveal > 0 && reveal < 1) inside += `<rect x="${f1(rx - 5)}" y="${DT - 50}" width="10" height="${CEIL - DT + 50}" fill="${C.orange}"/>`;
  scene += `<g clip-path="url(#rvB)">${inside}</g>`;
  scene += drawCeiling();
  scene = `<g mask="url(#roomMask${id})">${scene}</g>`;
  scene += flames(fireA, t);
  // impact ring when the curtain lands
  const ring = seg(t, tClose + 0.3, tClose + 0.8);
  if (ring > 0 && ring < 1) scene += `<circle cx="${DMP.cx}" cy="${DB - 14}" r="${f1(20 + 80 * easeOut(ring))}" fill="none" stroke="${C.orange}" stroke-width="${f1(9 * (1 - ring) + 1)}" opacity="${(1 - ring).toFixed(2)}"/>`;

  // markers
  let ov = '';
  if (t < T.s1) {
    const a = 1 - seg(t, T.tear0, T.tear0 + 0.3);
    [[540, 790], [540, 1020], [880, 1290]].forEach(([x, y], i) => { const p = easeBack(seg(t, 0.5 + i * 0.14, 0.85 + i * 0.14)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(x, y, '?', 30, a * clamp(p * 2), Math.max(0.001, p) * pulse); });
  } else {
    const BPOS = [[540, 1290], [660, 950]];
    [T.s1 + 0.7, T.s2 + 0.4].forEach((a0, i) => { const p = seg(t, a0, a0 + 0.35); if (p > 0) ov += badge(BPOS[i][0], BPOS[i][1], String(i + 1), 30, clamp(p * 2), Math.max(0.001, easeBack(p))); });
    const p4 = seg(t, T.s4 + 0.3, T.s4 + 0.65);
    if (p4 > 0) ov += badge(608, 1200, '4', 30, clamp(p4 * 2), Math.max(0.001, easeBack(p4)));
    // "Fire-rated wall" label
    const lp = seg(t, T.s1 + 1.2, T.s1 + 1.55), lo = 1 - seg(t, T.s2 - 0.25, T.s2);
    if (lp > 0 && lo > 0) ov += pill(id, 540, 790, 'Fire-rated wall', { size: 36, w: 330, fill: C.fire, a: clamp(lp * 2) * lo, sc: Math.max(0.001, easeBack(lp)) });
    // "Air flows through" label during the curtain step
    const ap = seg(t, T.s2 + 1.3, T.s2 + 1.65), ao = 1 - seg(t, T.s3 - 0.2, T.s3 + 0.1);
    if (ap > 0 && ao > 0) ov += pill(id, 300, 790, 'Air flows under', { size: 32, w: 300, fill: '#fff', c: C.air, a: clamp(ap * 2) * ao, sc: Math.max(0.001, easeBack(ap)) });
    // fire side / safe side
    const fp = seg(t, T.s4 + 1.0, T.s4 + 1.35), sp2 = seg(t, T.s4 + 1.5, T.s4 + 1.85);
    if (fp > 0) ov += pill(id, 250, 790, 'Fire side', { size: 34, w: 240, fill: C.fire, a: clamp(fp * 2), sc: Math.max(0.001, easeBack(fp)) });
    if (sp2 > 0) ov += pill(id, 830, 790, 'Safe side', { size: 34, w: 240, fill: C.green, a: clamp(sp2 * 2), sc: Math.max(0.001, easeBack(sp2)) });
    ov += check(880, 1030, clamp(sp2 * 2), Math.max(0.001, easeBack(sp2)));
  }

  // fusible link up close
  const zin = seg(t, T.s3 + 0.15, T.s3 + 0.5), zout = seg(t, T.s4 + 2.2, T.s4 + 2.6);
  const zoomSvg = inset(id, { a: clamp(zin * 2) * (1 - zout), sc: Math.max(0.001, easeBack(zin)) * (1 - 0.12 * zout), temp, split: seg(t, tMelt, tMelt + 0.45), glow: hot, t, b3: seg(t, T.s3 + 0.6, T.s3 + 0.95) });
  if (zin > 0.01 && zout < 1) ov += `<polygon points="${DMP.cx - 10},${DT + 112} ${DMP.cx + 10},${DT + 112} ${INS.x + 300},${INS.y + 10} ${INS.x + 80},${INS.y + 10}" fill="${C.orange}" opacity="${(0.25 * clamp(zin * 2) * (1 - zout)).toFixed(2)}"/>`;

  // cards
  const cardIn = (a, b) => { const i = seg(t, a, a + 0.35), o = seg(t, b - 0.25, b); return { a: clamp(i * 1.6) * (1 - o), dy: (1 - easeOut(i)) * -40 + o * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a, b, lines, opt = {}) => { if (t >= a && t < b) { const k = cardIn(a, b); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.45, HOOK, { center: true, pad: 50 });
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: 72 }, { t: s.reel[0], size: 44, w: 500, gap: 30, c: '#E8ECF7', indent: false }, { t: s.reel[1], size: 44, w: 500, gap: 10, c: '#E8ECF7', indent: false }], { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: 'That metal box in the duct?', size: 52 }, { t: 'It’s a fire door', size: 82, gap: 22, c: C.hint }, { t: 'for your air.', size: 82, gap: 4, c: C.hint }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const sc = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1640) scale(${sc})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="39" fill="${C.orange}">Save + send to an HVAC tech</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + scene + ov + zoomSvg + cards + cta;
  stage(W, H, inner, id);
};
