/* The Section Cut — Day 8 AM scene: What a French drain does. Water takes the easy path into the gravel, filter fabric keeps
   the soil out, a pipe with holes collects the water, and the slope carries it away from the house (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. Two pictures:
   - the side view (hook, step 4, payoff): a house, the yard, the gravel trench under the lawn, the pipe running downhill to an outlet;
   - the cut across the trench (steps 1 to 3): soil, filter fabric, gravel, and the pipe seen end-on with its holes facing down.
   Everything that matters stays above y = 1620; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA', steel: '#2B3147', steelL: '#5B6688',
  pine: '#DDAA6C', pineD: '#A9743C', pineL: '#EFC993',
  grass: '#6CBF4B', grassD: '#4E9E33', hill: '#93D276', hillD: '#7FC463',
  teal: '#3BA7A0', tealD: '#2C8580', board: '#E3E7EC', boardD: '#BFC6D0',
  metal: '#C9CFDA', metalD: '#8792A8', slate: '#3A4462', slateL: '#5B6688',
  hot: '#FF4B2B', green: '#2FB673', greenL: '#5FE0A0',
  water: '#3FA9EC', waterD: '#1E88E5', waterL: '#C9EBFD',
  cream: '#FFF6E2', creamD: '#EBDCB8', sun: '#FFC93C',
  gravelBg: '#56617A', stoneE: '#7C8799', fabric: '#1F2740', pvc: '#F6F8FB', pvcD: '#A9B3C2', cloud: '#EDF2F8', cloudD: '#C3CEDD'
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
/* the first part (0..1 of its length) of a line through pts */
function cutPath(pts, p) {
  if (p >= 1) return pts;
  let L = 0; const d = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); d.push(l); L += l; }
  let rest = L * clamp(p); const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) { if (rest >= d[i - 1]) { out.push(pts[i]); rest -= d[i - 1]; } else { const k = rest / d[i - 1]; out.push([lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)]); break; } }
  return out;
}
/* stones packed into an area: inside(x, y, r) says whether a stone fits there */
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
const stones = list => list.map(q => `<circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="${f1(q.r)}" fill="${STONE[q.c]}" stroke="${C.stoneE}" stroke-width="${q.r > 11 ? 2.5 : 1.8}"/>`).join('');

/* ---------- geometry: the side view ---------- */
const G0 = 1040;                                                    // the lawn beside the house
const GROUND = [[-20, G0], [300, G0], [840, 1080], [960, 1350], [1100, 1350]];
const gY = x => x <= 300 ? G0 : x <= 840 ? G0 + (x - 300) / 540 * 40 : x <= 960 ? 1080 + (x - 840) / 120 * 270 : 1350;
const pY = x => 1180 + (x - 350) * (65 / 470);                      // the middle of the pipe
const TR0 = 330, TR1 = 835, P0 = 350, P_END = 919;                  // the trench; the pipe, up to where it leaves the bank
const trTop = x => gY(x) + 36, trBot = x => pY(x) + 40;
/* ---------- geometry: the cut across the trench ---------- */
const XG = 826;                                                     // the lawn
const X0 = 350, X1 = 730, YT = 884, YB = 1420;                      // the trench
const PC = { x: 540, y: 1310, r: 62, ri: 49 };                      // the pipe, end-on
const HOLES = [118, 62].map(a => a * Math.PI / 180);                // two rows of holes, facing down

const S_STONES = pack(23, 2600, 5, 7.5, [TR0, 1060, TR1, 1300], (x, y, r) => x > TR0 + 5 + r && x < TR1 - 5 - r && y > trTop(x) + 5 + r && y < trBot(x) - 5 - r,
  pack(21, 2600, 7.5, 11, [TR0, 1060, TR1, 1300], (x, y, r) => x > TR0 + 5 + r && x < TR1 - 5 - r && y > trTop(x) + 5 + r && y < trBot(x) - 5 - r));
const C_IN = (x, y, r) => x > X0 + 7 + r && x < X1 - 7 - r && y > YT + 7 + r && y < YB - 7 - r && Math.hypot(x - PC.x, y - PC.y) > PC.r + r + 1;
const C_STONES = pack(43, 5000, 6, 10, [X0, YT, X1, YB], C_IN, pack(41, 4000, 13, 23, [X0, YT, X1, YB], C_IN));
const S_PEB = (() => { const r = rng(19), out = []; for (let i = 0; i < 230; i++) { const x = r() * 1080, y = 1060 + r() * 860; if (y < gY(x) + 34) continue; if (x > TR0 - 16 && x < P_END + 10 && y > trTop(Math.min(x, TR1)) - 14 && y < trBot(x) + 16) continue; out.push({ x, y, r: 2.5 + r() * 6.5, l: r() > 0.5 }); } return out; })();
const C_PEB = (() => { const r = rng(29), out = []; for (let i = 0; i < 260; i++) { const x = r() * 1080, y = XG + 30 + r() * 1140; if (x > X0 - 16 && x < X1 + 16 && y < YB + 18) continue; out.push({ x, y, r: 2.5 + r() * 7, l: r() > 0.5 }); } return out; })();
const pebbles = list => list.map(p => `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`).join('');

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <linearGradient id="wet${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${G0}" x2="0" y2="1560"><stop offset="0" stop-color="${C.waterD}" stop-opacity="0.5"/><stop offset="0.55" stop-color="${C.waterD}" stop-opacity="0.3"/><stop offset="1" stop-color="${C.waterD}" stop-opacity="0"/></linearGradient>
  <clipPath id="bore${id}"><circle cx="${PC.x}" cy="${PC.y}" r="${PC.ri}"/></clipPath>
  <clipPath id="tr${id}"><rect x="${X0}" y="${YT}" width="${X1 - X0}" height="${YB - YT}" rx="24"/></clipPath>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}

function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}
function rainCloud(x, y, s, a) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${f1(x)},${y}) scale(${s})" opacity="${a.toFixed(2)}"><g fill="${C.cloudD}"><ellipse cx="0" cy="10" rx="78" ry="34"/><ellipse cx="-60" cy="20" rx="52" ry="26"/><ellipse cx="64" cy="22" rx="58" ry="26"/></g><g fill="${C.cloud}"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g></g>`;
}
/* rain between x0 and x1, from y0 down to the ground */
function rain(t, x0, x1, y0, ground, a, n) {
  if (a <= 0.01) return '';
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i * 97) % 100) / 100 * (x1 - x0), u = (t * 1.5 + i * 0.619) % 1, y = lerp(y0, ground(x) - 30, u);
    s += `<line x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x - 5)}" y2="${f1(y + 26)}" stroke="${C.water}" stroke-width="5.5" stroke-linecap="round" opacity="${(a * (0.55 + 0.45 * Math.sin(Math.PI * u))).toFixed(2)}"/>`;
  }
  return s;
}
function puddle(x, y, w, a, rot = 0) {
  if (a <= 0.03) return '';
  const k = 0.3 + 0.7 * a;
  return `<g transform="translate(${x},${f1(y)}) rotate(${rot}) scale(${k.toFixed(3)},1)" opacity="${clamp(a * 3).toFixed(2)}"><ellipse rx="${w + 5}" ry="12" fill="#fff"/><ellipse rx="${w}" ry="8.5" fill="${C.water}"/><ellipse cx="${-w * 0.3}" cy="-2.5" rx="${w * 0.3}" ry="2.4" fill="${C.waterL}"/></g>`;
}
function sun(x, y, p, t) {
  if (p <= 0.01) return '';
  const sc = Math.max(0.001, easeBack(p)); let rays = '';
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + t * 0.5; rays += `<line x1="${f1(Math.cos(a) * 60)}" y1="${f1(Math.sin(a) * 60)}" x2="${f1(Math.cos(a) * 80)}" y2="${f1(Math.sin(a) * 80)}" stroke="${C.sun}" stroke-width="9" stroke-linecap="round"/>`; }
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${clamp(p * 2).toFixed(2)}">${rays}<circle r="48" fill="${C.sun}"/><circle r="48" fill="none" stroke="${C.orange}" stroke-width="5"/></g>`;
}

/* ---------- water: beads that move along a line ---------- */
function beads(pts, t, p, a, stroke, w = 13, gap = 30, speed = 90) {
  if (p <= 0.005 || a <= 0.01) return '';
  const line = ptsStr(cutPath(pts, p)), off = -((t * speed) % gap);
  const ln = (sw, col) => `<polyline points="${line}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.1 ${gap}" stroke-dashoffset="${f1(off)}"/>`;
  return `<g opacity="${a.toFixed(2)}">${ln(w + 7, '#fff')}${ln(w, stroke)}</g>`;
}
/* a fat arrow along a curve: from p0, bending by p1, to p2 */
function carrow(p0, p1, p2, col, a = 1) {
  if (a <= 0.01) return '';
  const ang = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]), ux = Math.cos(ang), uy = Math.sin(ang);
  const bx = p2[0] - ux * 26, by = p2[1] - uy * 26;
  const d = `M${f1(p0[0])},${f1(p0[1])} Q${f1(p1[0])},${f1(p1[1])} ${f1(bx)},${f1(by)}`;
  const head = (w, tip) => `${f1(bx - uy * w)},${f1(by + ux * w)} ${f1(bx + uy * w)},${f1(by - ux * w)} ${f1(p2[0] + ux * tip)},${f1(p2[1] + uy * tip)}`;
  return `<g opacity="${a.toFixed(2)}"><path d="${d}" fill="none" stroke="#fff" stroke-width="26" stroke-linecap="round"/><polygon points="${head(28, 6)}" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="16" stroke-linecap="round"/><polygon points="${head(23, 0)}" fill="${col}"/></g>`;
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
function check(x, y, a, sc) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${x},${y}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="33" fill="#fff"/><circle r="28" fill="${C.green}"/><path d="M-13,1 L-4,10 L13,-9" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

/* ---------- the side view. o: {wet, pud, flow (water in the pipe, 0..1), fp (how far it has run), out (water at the outlet)} ---------- */
function house() {
  const yb = x => 804 - 0.42 * (316 - x);                            // the underside of the roof
  let s = `<polygon points="-20,${f1(yb(-20))} 270,${f1(yb(270))} 270,${G0 - 22} -20,${G0 - 22}" fill="${C.cream}"/>`;
  for (let y = 690; y < G0 - 30; y += 28) { const x1 = y >= yb(270) ? 270 : 316 - (804 - y) / 0.42; s += `<line x1="-20" y1="${y}" x2="${f1(x1)}" y2="${y}" stroke="${C.creamD}" stroke-width="3"/>`; }
  s += `<rect x="256" y="${f1(yb(262))}" width="14" height="${f1(G0 - 22 - yb(262))}" fill="#fff" stroke="${C.boardD}" stroke-width="3"/>`;
  // a window
  s += `<rect x="62" y="842" width="136" height="126" rx="6" fill="#fff" stroke="${C.boardD}" stroke-width="3"/><rect x="72" y="852" width="116" height="106" fill="${C.waterL}"/><rect x="127" y="852" width="6" height="106" fill="#fff"/><rect x="72" y="902" width="116" height="6" fill="#fff"/>`;
  // the foundation
  s += `<rect x="-20" y="${G0 - 22}" width="298" height="46" fill="${C.concrete}"/><rect x="-20" y="${G0 - 22}" width="298" height="5" fill="${C.concreteL}"/>`;
  // the roof, the gutter and the downspout
  s += `<polygon points="-20,${f1(yb(-20) - 30)} 324,${f1(yb(324) - 30)} 324,${f1(yb(324) - 2)} -20,${f1(yb(-20))}" fill="${C.slate}"/>`;
  const dp = `288,${f1(yb(324) + 8)} 288,${G0 - 62} 306,${G0 - 34}`;
  s += `<polyline points="${dp}" fill="none" stroke="${C.boardD}" stroke-width="17" stroke-linejoin="round"/><polyline points="${dp}" fill="none" stroke="#fff" stroke-width="11" stroke-linejoin="round"/>`;
  s += `<rect x="282" y="${f1(yb(324) - 6)}" width="52" height="20" rx="6" fill="#fff" stroke="${C.boardD}" stroke-width="3"/>`;
  return s;
}
function sideView(id, t, o) {
  let s = `<polygon points="${ptsStr(GROUND.concat([[1100, 1960], [-20, 1960]]))}" fill="${C.soil}"/>` + pebbles(S_PEB);
  if (o.wet > 0.01) s += `<polygon points="${ptsStr([[-20, G0], [300, G0], [840, 1080], [960, 1350], [1100, 1350], [1100, 1560], [-20, 1560]])}" fill="url(#wet${id})" opacity="${o.wet.toFixed(2)}"/>`;
  // the trench: filter fabric around gravel
  const band = [[TR0, trTop(TR0)], [TR1, trTop(TR1)], [TR1, trBot(TR1)], [TR0, trBot(TR0)]];
  s += `<polygon points="${ptsStr(band)}" fill="${C.gravelBg}" stroke="${C.fabric}" stroke-width="6" stroke-linejoin="round"/>` + stones(S_STONES);
  // the pipe, with its holes along the underside
  const pl = ptsStr([[P0, pY(P0)], [P_END + 16, pY(P_END + 16)]]);
  s += `<polyline points="${pl}" fill="none" stroke="${C.pvcD}" stroke-width="46"/><polyline points="${pl}" fill="none" stroke="${C.pvc}" stroke-width="38"/>`;
  s += `<polyline points="${ptsStr([[P0 + 4, pY(P0 + 4) - 10], [P_END + 12, pY(P_END + 12) - 10]])}" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`;
  s += `<rect x="${P0 - 8}" y="${f1(pY(P0) - 26)}" width="12" height="52" rx="4" fill="${C.pvcD}" transform="rotate(7.9 ${P0} ${f1(pY(P0))})"/>`;
  for (let x = P0 + 24; x < TR1 - 6; x += 34) s += `<circle cx="${x}" cy="${f1(pY(x) + 9)}" r="6.5" fill="${C.slate}"/>`;
  // water in the pipe, and out at the far end
  if (o.flow > 0.01) {
    s += beads([[P0 + 14, pY(P0 + 14)], [P_END + 10, pY(P_END + 10)]], t, o.fp, o.flow, C.water, 14, 32, 190);
    if (o.out > 0.01) {
      const ex = P_END + 16, ey = pY(P_END + 16) + 6, d = `M${ex},${f1(ey)} Q${ex + 34},${f1(ey + 4)} ${ex + 44},1340`, off = -((t * 160) % 30);
      s += `<g opacity="${o.out.toFixed(2)}"><path d="${d}" fill="none" stroke="#fff" stroke-width="22" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${C.water}" stroke-width="15" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${C.waterL}" stroke-width="5" stroke-linecap="round" stroke-dasharray="14 16" stroke-dashoffset="${f1(off)}"/>`;
      s += `<rect x="962" y="1339" width="140" height="13" rx="6" fill="${C.water}" stroke="#fff" stroke-width="3"/>`;
      for (let i = 0; i < 4; i++) { const u = (t * 2.2 + i * 0.25) % 1, dx = (i % 2 ? 1 : -1) * (10 + 26 * u) + (i > 1 ? 8 : 0); s += `<circle cx="${f1(ex + 44 + dx)}" cy="${f1(1332 - 44 * Math.sin(Math.PI * u))}" r="${f1(6 - 2 * u)}" fill="${C.water}" stroke="#fff" stroke-width="2.5" opacity="${(1 - u * 0.6).toFixed(2)}"/>`; }
      s += `</g>`;
    }
  }
  // the lawn
  s += `<polyline points="${ptsStr(GROUND)}" fill="none" stroke="${C.grass}" stroke-width="16" stroke-linejoin="round" transform="translate(0,8)"/><polyline points="${ptsStr(GROUND)}" fill="none" stroke="${C.hill}" stroke-width="5" stroke-linejoin="round" transform="translate(0,2.5)"/>`;
  // rocks under the outlet
  s += `<ellipse cx="968" cy="1356" rx="26" ry="15" fill="${C.concreteD}" stroke="${C.stoneE}" stroke-width="3"/><ellipse cx="1012" cy="1360" rx="30" ry="16" fill="${C.concrete}" stroke="${C.stoneE}" stroke-width="3"/><ellipse cx="1056" cy="1357" rx="24" ry="14" fill="${C.concreteL}" stroke="${C.stoneE}" stroke-width="3"/>`;
  // the end of the pipe sticks out of the bank
  const e0 = [P_END - 12, pY(P_END - 12)], e1 = [P_END + 16, pY(P_END + 16)];
  s += `<polyline points="${ptsStr([e0, e1])}" fill="none" stroke="${C.pvcD}" stroke-width="46"/><polyline points="${ptsStr([e0, e1])}" fill="none" stroke="${C.pvc}" stroke-width="38"/><ellipse cx="${e1[0]}" cy="${f1(e1[1])}" rx="7" ry="19" fill="${C.slate}" transform="rotate(7.9 ${e1[0]} ${f1(e1[1])})"/>`;
  s += house();
  // puddles on the lawn
  s += puddle(476, gY(476) + 3, 46, o.pud, 4.2) + puddle(668, gY(668) + 3, 58, o.pud, 4.2) + puddle(330, G0 + 2, 30, o.pud * 0.9, 2);
  return s;
}

/* ---------- the cut across the trench. o: {draw 0..1 (how far the soil has drained), pud, level (water in the gravel, y),
   inPipe (water in the pipe, y), fabHi, pipeHi} ---------- */
const wt = (x, p) => { const d = x < 540 ? X0 - x : x - X1, yF = lerp(850, 934, p), yE = lerp(850, 1326, p); return yE + (yF - yE) * (1 - Math.exp(-d / 150)); };
function crossView(id, t, o) {
  let s = `<rect x="-20" y="${XG}" width="1120" height="1300" fill="${C.soil}"/>` + pebbles(C_PEB);
  // wet soil: its top edge drops toward the drain as the water leaves
  const L = [], R = [];
  for (let x = -20; x <= X0; x += 37) L.push([x, wt(x, o.draw)]);
  for (let x = X1; x <= 1100; x += 37) R.push([x, wt(x, o.draw)]);
  const wetFill = pts => `<polygon points="${ptsStr(pts)}" fill="${C.waterD}" opacity="0.5"/>`;
  s += wetFill(L.concat([[X0, 2120], [-20, 2120]])) + wetFill(R.concat([[1100, 2120], [X1, 2120]])) + `<rect x="${X0}" y="${YB}" width="${X1 - X0}" height="700" fill="${C.waterD}" opacity="0.5"/>`;
  s += `<polyline points="${ptsStr(L)}" fill="none" stroke="${C.waterL}" stroke-width="4" stroke-dasharray="14 10" opacity="0.9"/><polyline points="${ptsStr(R)}" fill="none" stroke="${C.waterL}" stroke-width="4" stroke-dasharray="14 10" opacity="0.9"/>`;
  // the lawn
  s += `<rect x="-20" y="${XG}" width="1120" height="16" fill="${C.grass}"/><rect x="-20" y="${XG}" width="1120" height="5" fill="${C.hill}"/>`;
  for (let i = 0; i < 26; i++) { const x = 18 + i * 42 + ((i * 13) % 9); s += `<path d="M${x},${XG + 2} l-5,-15 M${x + 7},${XG + 2} l1,-19 M${x + 14},${XG + 2} l6,-14" fill="none" stroke="${C.grassD}" stroke-width="4" stroke-linecap="round"/>`; }
  // a shrub and a few flowers
  s += `<circle cx="64" cy="${XG - 30}" r="40" fill="${C.grassD}"/><circle cx="104" cy="${XG - 22}" r="30" fill="${C.grass}"/><circle cx="34" cy="${XG - 18}" r="26" fill="${C.grass}"/>`;
  [[962, C.orange], [1006, C.hot], [1042, C.sun]].forEach(([x, col], i) => { const h = 36 + i * 9; s += `<line x1="${x}" y1="${XG + 2}" x2="${x}" y2="${XG - h}" stroke="${C.grassD}" stroke-width="5" stroke-linecap="round"/><circle cx="${x}" cy="${XG - h}" r="12" fill="${col}" stroke="#fff" stroke-width="3"/><circle cx="${x}" cy="${XG - h}" r="4" fill="#fff"/>`; });
  // the trench: gravel, the water standing in it, and the fabric around it
  s += `<rect x="${X0}" y="${YT}" width="${X1 - X0}" height="${YB - YT}" rx="24" fill="${C.gravelBg}"/>`;
  if (o.level < YB - 1) s += `<g clip-path="url(#tr${id})"><rect x="${X0}" y="${f1(o.level)}" width="${X1 - X0}" height="${f1(YB - o.level)}" fill="${C.water}"/><rect x="${X0}" y="${f1(o.level)}" width="${X1 - X0}" height="5" fill="${C.waterL}"/></g>`;
  s += `<g clip-path="url(#tr${id})">${stones(C_STONES)}</g>`;
  if (o.level < YB - 1) s += `<g clip-path="url(#tr${id})"><rect x="${X0}" y="${f1(o.level)}" width="${X1 - X0}" height="${f1(YB - o.level)}" fill="${C.water}" opacity="0.38"/></g>`;
  const fab = (sw, col, extra = '') => `<rect x="${X0}" y="${YT}" width="${X1 - X0}" height="${YB - YT}" rx="24" fill="none" stroke="${col}" stroke-width="${sw}" ${extra}/>`;
  if (o.fabHi > 0.01) s += fab(26, C.orange, `opacity="${(0.65 * o.fabHi).toFixed(2)}"`);
  s += fab(9, C.fabric) + fab(2.5, '#AEB9D6', 'stroke-dasharray="5 9"');
  // the pipe, end-on
  if (o.pipeHi > 0.01) s += `<circle cx="${PC.x}" cy="${PC.y}" r="${PC.r + 12}" fill="none" stroke="${C.orange}" stroke-width="18" opacity="${(0.65 * o.pipeHi).toFixed(2)}"/>`;
  s += `<circle cx="${PC.x}" cy="${PC.y}" r="${PC.r}" fill="${C.pvc}" stroke="${C.pvcD}" stroke-width="5"/><circle cx="${PC.x}" cy="${PC.y}" r="${PC.ri}" fill="${C.navy2}"/>`;
  const wetHole = o.level < PC.y + PC.r - 6;
  for (const a of HOLES) s += `<line x1="${f1(PC.x + Math.cos(a) * (PC.ri - 3))}" y1="${f1(PC.y + Math.sin(a) * (PC.ri - 3))}" x2="${f1(PC.x + Math.cos(a) * (PC.r + 4))}" y2="${f1(PC.y + Math.sin(a) * (PC.r + 4))}" stroke="${wetHole ? C.water : C.gravelBg}" stroke-width="17"/>`;
  if (o.inPipe < PC.y + PC.ri - 1) s += `<g clip-path="url(#bore${id})"><rect x="${PC.x - 60}" y="${f1(o.inPipe)}" width="120" height="120" fill="${C.water}"/><path d="M${PC.x - 60},${f1(o.inPipe)} q15,${f1(-5 * Math.sin(t * 5))} 30,0 t30,0 t30,0 t30,0" fill="none" stroke="${C.waterL}" stroke-width="5"/></g>`;
  s += `<circle cx="${PC.x}" cy="${PC.y}" r="${PC.ri}" fill="none" stroke="${C.pvcD}" stroke-width="3"/><path d="M${PC.x - 44},${PC.y - 42} A${PC.r - 2},${PC.r - 2} 0 0 1 ${PC.x + 8},${PC.y - 60}" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" transform="translate(0,5)"/>`;
  // puddles on the lawn
  s += puddle(210, XG + 4, 62, o.pud) + puddle(852, XG + 4, 56, o.pud * 0.9);
  return s;
}
/* the way the water goes: slowly through the soil, quickly down through the gravel, into the pipe from below */
const SOIL_L = [[[16, 902], [190, 950], [X0 + 2, 1004]], [[16, 1098], [190, 1138], [X0 + 2, 1186]]];
const GRAV_L = [[[X0 + 2, 1004], [396, 1030], [412, 1180], [430, 1332], [462, 1396], [498, 1388], [509, 1368]], [[X0 + 2, 1186], [394, 1214], [410, 1322], [448, 1400], [498, 1390], [509, 1368]]];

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
  { n: '1', title: 'The easy path', reel: ['Loose gravel is easier', 'than packed soil.'] },
  { n: '2', title: 'Fabric stops soil', reel: ['Filter fabric wraps the gravel.', 'Water gets in. Soil stays out.'] },
  { n: '3', title: 'The pipe collects it', reel: ['At the bottom, a pipe full', 'of holes collects the water.'] },
  { n: '4', title: 'Downhill and away', reel: ['It slopes gently downhill,', 'away from the house.'] }
];
const HOOK = [{ t: 'Why bury a pipe', size: 66 }, { t: 'full of holes?', size: 86, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it dries out a soggy yard.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 28.3;
window.drawReel = function (t) {
  const W = 1080, H = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 4.2, s1: 4.55, s2: 8.8, s3: 13.4, s4: 16.6, fin: 20.9, cta: 25.0, len: 28.3 };
  const pre = t < T.s1;
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  let a, sc, p;

  // which picture: the side view (hook, step 4, payoff) or the cut across the trench (steps 1 to 3)
  const kc = easeInOut(seg(t, T.tear0 + 0.02, T.s1 + 0.14)) * (1 - easeInOut(seg(t, T.s4 - 0.24, T.s4 + 0.2)));
  const sideOp = 1 - seg(kc, 0.25, 0.85), crossOp = seg(kc, 0.15, 0.75);

  /* ----- the side view ----- */
  let side = '';
  if (sideOp > 0.01) {
    const late = t >= T.s4 - 0.3;
    const dry = seg(t, T.fin + 0.25, T.fin + 1.35);
    const o = {
      wet: late ? lerp(0.85, 0.4, seg(t, T.s4, T.fin)) * (1 - dry) : 1,
      pud: late ? lerp(0.8, 0.4, seg(t, T.s4, T.fin)) * (1 - dry) : 1,
      flow: late ? seg(t, T.s4 + 0.3, T.s4 + 0.6) * lerp(1, 0.6, dry) : 0,
      fp: easeOut(seg(t, T.s4 + 0.3, T.s4 + 1.4)),
      out: late ? seg(t, T.s4 + 1.3, T.s4 + 1.6) * lerp(1, 0.6, dry) : 0
    };
    const cl = late ? 1 - seg(t, T.fin + 0.1, T.fin + 0.8) : 1;
    side += sun(912, 700, seg(t, T.fin + 0.5, T.fin + 0.9), t);
    side += rainCloud(640 + (late ? 70 * seg(t, T.s4, T.fin + 0.8) : 0), 690, 1.35, cl);
    side += sideView(id, t, o);
    if (!late) side += rain(t, 440, 850, 742, gY, 1, 20);
    if (pre) {
      const qa = 1 - seg(t, T.tear0, T.tear0 + 0.25);
      [450, 630, 790].forEach((x, i) => { const q = easeBack(seg(t, 0.45 + i * 0.16, 0.8 + i * 0.16)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); side += badge(x, f1(pY(x) - 2), '?', 28, qa * clamp(q * 2), Math.max(0.001, q) * pulse); });
      [a, sc] = pop(1.3); side += label(id, 600, 968, 'soggy yard', a * qa, sc, { size: 30, w: 220, fill: C.waterD, c: '#fff' });
      [a, sc] = pop(1.7); side += leader(540, 1362, 540, f1(pY(540) + 12), a * qa) + label(id, 540, 1386, 'holes on purpose', a * qa, sc, { size: 30, w: 316 });
    } else if (late) {
      const o4 = 1 - seg(t, T.fin - 0.05, T.fin + 0.3);
      [a, sc, p] = pop(T.s4 + 0.3); if (p > 0) side += badge(590, 1150, '4', 30, a * o4, sc);
      // the slope
      const sa = seg(t, T.s4 + 0.55, T.s4 + 0.9) * o4;
      if (sa > 0.01) {
        const x0 = 350, x1 = 822, y0 = pY(x0) + 96, y1 = pY(x1) + 96;
        side += `<g opacity="${sa.toFixed(2)}"><polygon points="${x0},${f1(y0)} ${x1},${f1(y0)} ${x1},${f1(y1)}" fill="${C.orange}" opacity="0.55"/><line x1="${x0}" y1="${f1(y0)}" x2="${x1}" y2="${f1(y0)}" stroke="#fff" stroke-width="5" stroke-dasharray="12 10" stroke-linecap="round"/><line x1="${x0}" y1="${f1(y0)}" x2="${x1}" y2="${f1(y1)}" stroke="#fff" stroke-width="9" stroke-linecap="round"/><line x1="${x0}" y1="${f1(y0)}" x2="${x1}" y2="${f1(y1)}" stroke="${C.orange}" stroke-width="5" stroke-linecap="round"/></g>`;
      }
      [a, sc] = pop(T.s4 + 0.9); side += label(id, 560, 1418, 'about 1 inch every 8 to 10 ft', a * o4, sc, { size: 27, w: 452 });
      // away from the house
      const aa = seg(t, T.s4 + 1.9, T.s4 + 2.2) * o4, pu = 4 * Math.sin(t * 8);
      side += carrow([372, 962], [600, 958], [806 + pu, 1004], C.waterD, aa);
      [a, sc] = pop(T.s4 + 2.05); side += label(id, 588, 908, 'away from the house', a * o4, sc, { size: 28, w: 338 });
      [a, sc] = pop(T.s4 + 1.5); side += label(id, 984, 1196, 'outlet', a, sc, { size: 28, w: 140, fill: C.waterD, c: '#fff' });
      // payoff: a dry yard
      [a, sc] = pop(T.fin + 1.35); side += check(486, 978, a, sc * (1 + 0.04 * Math.sin(t * 7))) + label(id, 616, 978, 'dry yard', a, sc, { size: 30, w: 176, fill: C.green, c: '#fff' });
    }
    const k = lerp(1, 2.3, kc);
    side = `<g opacity="${sideOp.toFixed(2)}" transform="translate(585,1215) scale(${k.toFixed(3)}) translate(-585,-1215)">${side}</g>`;
  }

  /* ----- the cut across the trench ----- */
  let cross = '';
  if (crossOp > 0.01) {
    const o = {
      draw: easeInOut(seg(t, T.s1 + 1.3, T.s4 - 0.2)),
      pud: 1 - 0.8 * seg(t, T.s2, T.s4 - 0.3),
      level: lerp(YB, 1338, easeInOut(seg(t, T.s1 + 1.9, T.s3 + 0.2))),
      inPipe: lerp(PC.y + PC.ri, PC.y + 15, easeInOut(seg(t, T.s3 + 0.4, T.s3 + 1.6))),
      fabHi: seg(t, T.s2 + 0.15, T.s2 + 0.45) * (1 - seg(t, T.s3 - 0.15, T.s3 + 0.15)) * (0.75 + 0.25 * Math.sin(t * 8)),
      pipeHi: seg(t, T.s3 + 0.15, T.s3 + 0.45) * (0.75 + 0.25 * Math.sin(t * 8))
    };
    cross += rain(t, 30, 1050, 600, () => XG, 1 - seg(t, T.s1 + 2.4, T.s1 + 3.2), 22);
    cross += crossView(id, t, o);
    // the water
    const sp = easeOut(seg(t, T.s1 + 0.3, T.s1 + 1.3)), gp = easeOut(seg(t, T.s1 + 1.15, T.s1 + 2.1));
    let wtr = '';
    SOIL_L.forEach(q => { wtr += beads(q, t, sp, 1, C.water, 16, 46, 42); });
    GRAV_L.forEach(q => { wtr += beads(q, t, gp, 1, C.water, 16, 44, 180); });
    cross += wtr + `<g transform="translate(1080,0) scale(-1,1)">${wtr}</g>`;
    // step 1: soil and gravel
    const o1 = 1 - seg(t, T.s2 - 0.12, T.s2 + 0.15), o2 = 1 - seg(t, T.s3 - 0.12, T.s3 + 0.15);
    [a, sc] = pop(T.s1 + 0.2); cross += label(id, 540, 694, 'a cut across the trench', a * (1 - seg(t, T.s1 + 2.3, T.s1 + 2.7)), sc, { size: 26, w: 372 });
    [a, sc, p] = pop(T.s1 + 0.35); const two = t >= T.s2, b2 = seg(t, T.s2, T.s2 + 0.3);
    if (p > 0) cross += badge(X0, 936, two ? '2' : '1', 30, a * o2, sc * (two ? Math.max(0.6, easeBack(b2)) : 1));
    [a, sc] = pop(T.s1 + 0.7); cross += label(id, 174, 1300, 'packed soil: slow', a * o1, sc, { size: 28, w: 312 });
    [a, sc] = pop(T.s1 + 1.5); cross += leader(748, 1000, 688, 1000, a * o1) + label(id, 906, 1000, 'loose gravel: fast', a * o1, sc, { size: 28, w: 322, fill: C.waterD, c: '#fff' });
    // step 2: the fabric. Soil comes up against it and stops; water goes through
    [a, sc] = pop(T.s2 + 0.4); cross += leader(300, 1070, X0 - 2, 1070, a * o2) + label(id, 168, 1070, 'filter fabric', a * o2, sc, { size: 30, w: 252, fill: C.tealD, c: '#fff' });
    const pa = seg(t, T.s2 + 0.9, T.s2 + 1.2) * o2;
    if (pa > 0.01) for (let i = 0; i < 6; i++) { const u = (t * 0.8 + i * 0.37) % 1, y = 1128 + (i % 3) * 62 + (i > 2 ? 26 : 0), x = lerp(852, X1 + 17, easeOut(clamp(u * 1.6))); cross += `<circle cx="${f1(x)}" cy="${y}" r="12" fill="${C.soilD}" stroke="#fff" stroke-width="3.5" opacity="${(pa * clamp((1 - u) * 5) * clamp(u * 8)).toFixed(2)}"/>`; }
    [a, sc] = pop(T.s2 + 1.2); cross += label(id, 906, 1336, 'soil stays out', a * o2, sc, { size: 28, w: 262 });
    [a, sc] = pop(T.s2 + 2.0); cross += label(id, 168, 1240, 'water gets in', a * o2, sc, { size: 28, w: 252, fill: C.waterD, c: '#fff' });
    // step 3: the pipe
    const o3 = 1 - seg(t, T.s4 - 0.3, T.s4 - 0.1);
    [a, sc, p] = pop(T.s3 + 0.2); if (p > 0) cross += badge(PC.x, PC.y - PC.r - 44, '3', 30, a * o3, sc);
    [a, sc] = pop(T.s3 + 0.7); cross += leader(758, 1410, f1(PC.x + Math.cos(HOLES[1]) * (PC.r + 2)), f1(PC.y + Math.sin(HOLES[1]) * (PC.r + 2)), a * o3) + label(id, 900, 1410, 'holes face down', a * o3, sc, { size: 28, w: 288 });
    [a, sc] = pop(T.s3 + 1.4); cross += label(id, 174, 1410, 'water rises in', a * o3, sc, { size: 28, w: 256, fill: C.waterD, c: '#fff' });
    const k = lerp(0.5, 1, kc);
    cross = `<g opacity="${crossOp.toFixed(2)}" transform="translate(540,1090) scale(${k.toFixed(3)}) translate(-540,-1150)">${cross}</g>`;
  }

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: s.title.length > 18 ? 66 : 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: "A French drain doesn't block water.", size: 42, w: 500, c: '#E8ECF7' }, { t: 'It gives it a better', size: 74, gap: 18 }, { t: 'place to go.', size: 74, gap: 4, c: C.hint }], { center: true, pad: 46 });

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
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + side + cross + cards + cta;
  stage(W, H, inner, id);
};
