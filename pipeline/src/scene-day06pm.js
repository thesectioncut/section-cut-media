/* The Section Cut — Day 6 PM scene: How does a tower crane get taller? The mast sections, the climbing frame, a new section,
   the hydraulic jack, slide in and bolt (runs in the browser page, reel only).
   UI pieces (card, badge, stage, CTA) are the same as scene.js (Day 1); the illustration is new.
   Drawn in screen coordinates, 1080x1920. A building site seen from the side: the crane's mast at x = 400 on a concrete pad,
   the building going up on the right. The climbing frame is cut open after the hook to show the mast and the jack inside it.
   Ground is at y = 1480; one mast section is 110 px tall. The site is scaled about the foot of the mast: 1.1 for the steps,
   then 0.66 in the payoff so the crane can grow.
   Everything that matters stays above y = 1620; below that the Instagram caption covers the picture. */
const C = {
  navy: '#141B34', navy2: '#222C52', orange: '#F7941D', orangeD: '#D97706', hint: '#FFC56B', white: '#FFFFFF',
  skyTop: '#9FD8FA', skyBot: '#E4F4FE', city: '#BFE0F4', cityD: '#ADD5EE',
  soil: '#8E5F3D', soilD: '#74492B', soilL: '#A47450',
  concrete: '#C6CCD3', concreteD: '#9FA8B3', concreteL: '#E1E5EA', steel: '#2B3147',
  yel: '#FFC933', yelD: '#D8961A', yelL: '#FFE28A',
  teal: '#3BA7A0', tealD: '#2C8580', board: '#E3E7EC', boardD: '#BFC6D0',
  metal: '#C9CFDA', metalD: '#8792A8', slate: '#3A4462', slateL: '#5B6688',
  hot: '#FF4B2B', hotD: '#D93A1E', green: '#2FB673'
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

/* ---------- geometry ---------- */
const G = 1480;                    // ground
const H = 110;                     // one mast section
const MX = 400, MW = 90;           // the mast: centre and width
const N0 = 4;                      // sections at the start
const SX0 = 560;                   // where the new section waits, and where it hangs on the frame
const FR = { x0: 306, x1: 494, h: 190 };   // the climbing frame, hanging under the top of the crane
const LIFT = H + 6;                // how far the jack pushes: one section and a little room
const BLD = 700;                   // left edge of the building
const Z0 = 1.1, Z1 = 0.66;         // the site is drawn a little larger than its coordinates, then smaller in the payoff
const OX0 = 410, OX1 = 448;        // where the mast is on screen, before and after

function defs(id) {
  return `<defs>
  <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyBot}"/></linearGradient>
  <filter id="shadow${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0B1026" flood-opacity="0.28"/></filter>
  <filter id="soft${id}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1026" flood-opacity="0.3"/></filter>
  </defs>`;
}

function clouds(W, yBase, t = 0) {
  const c = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})" fill="#fff" opacity="0.9"><ellipse cx="0" cy="0" rx="70" ry="34"/><ellipse cx="-55" cy="12" rx="48" ry="26"/><ellipse cx="60" cy="14" rx="54" ry="26"/><ellipse cx="10" cy="-22" rx="44" ry="30"/></g>`;
  return c(150 + t * 5, yBase, 1.05);
}

/* ---------- the setting ---------- */
/* the skyline far away: it does not move */
const CITY = (() => { const r = rng(12), out = []; let x = -20; while (x < 1100) { const w = 46 + r() * 70, h = 90 + r() * 250; out.push({ x, w, h, d: r() > 0.5 }); x += w + 4 + r() * 16; } return out; })();
function drawCity() {
  let s = '';
  for (const b of CITY) s += `<rect x="${f1(b.x)}" y="${f1(G - b.h)}" width="${f1(b.w)}" height="${f1(b.h + 4)}" fill="${b.d ? C.cityD : C.city}"/>`;
  return s;
}
const PEBBLES = (() => { const r = rng(7), out = []; for (let i = 0; i < 420; i++) { const x = -700 + r() * 2500, y = G + 22 + r() * 800; if (x > 280 && x < 520 && y < G + 96) continue; out.push({ x, y, r: 2.5 + r() * 6.5, l: r() > 0.5 }); } return out; })();
const PADSPECK = (() => { const r = rng(61), out = []; for (let i = 0; i < 46; i++) out.push({ x: 296 + r() * 208, y: G + 8 + r() * 66, r: 1.6 + r() * 2.6, l: r() > 0.5 }); return out; })();
function drawGround() {
  let s = `<rect x="-700" y="${G}" width="2500" height="1200" fill="${C.soil}"/>`;
  for (const p of PEBBLES) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.soilL : C.soilD}" opacity="0.75"/>`;
  s += `<rect x="-700" y="${G}" width="2500" height="10" fill="${C.soilL}"/>`;
  // the crane's concrete pad, with the anchor bolts
  s += `<rect x="288" y="${G}" width="224" height="82" rx="6" fill="${C.concrete}"/>`;
  for (const p of PADSPECK) s += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(p.r)}" fill="${p.l ? C.concreteL : C.concreteD}"/>`;
  s += `<rect x="288" y="${G}" width="224" height="7" rx="3" fill="${C.concreteL}"/><rect x="290.5" y="${G + 2.5}" width="219" height="77" rx="5" fill="none" stroke="${C.concreteD}" stroke-width="5"/>`;
  s += `<rect x="356" y="${G - 2}" width="8" height="54" fill="${C.steel}"/><rect x="436" y="${G - 2}" width="8" height="54" fill="${C.steel}"/>`;
  return s;
}
/* the building going up: floors is how many are finished (it can be a fraction) */
function drawBuilding(floors) {
  const full = Math.floor(floors + 1e-6), part = floors - full, cols = [712, 884, 1056, 1228, 1400];
  let s = '';
  for (let k = 0; k < full; k++) {
    const y = G - (k + 1) * H;
    s += `<rect x="${BLD}" y="${y + 14}" width="820" height="${H - 14}" fill="#fff" opacity="0.38"/>`;
    for (const x of cols) s += `<rect x="${x}" y="${y + 14}" width="22" height="${H - 14}" fill="${C.concreteD}"/>`;
    s += `<rect x="${BLD}" y="${y}" width="820" height="14" fill="${C.concrete}"/><rect x="${BLD}" y="${y}" width="820" height="4" fill="${C.concreteL}"/>`;
  }
  // the next floor: columns on the way up, with their bars showing
  const yb = G - full * H, ch = Math.max(26, (H - 14) * clamp(part * 1.25));
  for (const x of cols) s += `<rect x="${x}" y="${f1(yb - ch)}" width="22" height="${f1(ch)}" fill="${C.concreteD}"/><g stroke="${C.steel}" stroke-width="3" stroke-linecap="round"><line x1="${x + 5}" y1="${f1(yb - ch)}" x2="${x + 5}" y2="${f1(yb - ch - 20)}"/><line x1="${x + 17}" y1="${f1(yb - ch)}" x2="${x + 17}" y2="${f1(yb - ch - 20)}"/></g>`;
  return s;
}

/* ---------- the crane ---------- */
/* one mast section, top at y. hl 0..1 lights it up */
function section(cx, y, hl = 0, a = 1) {
  const x0 = cx - MW / 2, x1 = cx + MW / 2;
  let s = '';
  if (hl > 0.01) s += `<rect x="${f1(x0 - 9)}" y="${f1(y - 5)}" width="${MW + 18}" height="${H + 10}" rx="10" fill="#fff" opacity="${(0.85 * hl).toFixed(2)}"/><rect x="${f1(x0 - 9)}" y="${f1(y - 5)}" width="${MW + 18}" height="${H + 10}" rx="10" fill="none" stroke="${C.orange}" stroke-width="6" opacity="${hl.toFixed(2)}"/>`;
  s += `<g stroke="${C.yelD}" stroke-width="7" stroke-linecap="round"><line x1="${f1(x0 + 8)}" y1="${f1(y + 8)}" x2="${f1(x1 - 8)}" y2="${f1(y + H - 8)}"/><line x1="${f1(x1 - 8)}" y1="${f1(y + 8)}" x2="${f1(x0 + 8)}" y2="${f1(y + H - 8)}"/></g>`;
  s += `<rect x="${f1(x0)}" y="${f1(y)}" width="${MW}" height="9" fill="${C.yel}"/><rect x="${f1(x0)}" y="${f1(y + H - 9)}" width="${MW}" height="9" fill="${C.yel}"/>`;
  s += `<rect x="${f1(x0)}" y="${f1(y)}" width="11" height="${H}" fill="${C.yel}"/><rect x="${f1(x1 - 11)}" y="${f1(y)}" width="11" height="${H}" fill="${C.yel}"/><rect x="${f1(x0)}" y="${f1(y)}" width="4" height="${H}" fill="${C.yelL}"/><rect x="${f1(x1 - 4)}" y="${f1(y)}" width="4" height="${H}" fill="${C.yelD}"/>`;
  s += `<rect x="${f1(x0 - 13)}" y="${f1(y + 22)}" width="14" height="11" rx="2" fill="${C.slate}"/>`;     // the lug the jack pushes on
  return a < 0.995 ? `<g opacity="${a.toFixed(2)}">${s}</g>` : s;
}
/* the plates and bolts where two sections meet, at height y. p 0..1 lights the bolts */
function joint(y, p = 0) {
  let s = '';
  for (const x of [MX - MW / 2 + 5.5, MX + MW / 2 - 5.5]) {
    s += `<rect x="${f1(x - 10)}" y="${f1(y - 7)}" width="20" height="14" rx="3" fill="${C.navy2}"/>`;
    if (p > 0.01) s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(11 * Math.max(0.001, easeBack(clamp(p))))}" fill="${C.orange}" stroke="#fff" stroke-width="3"/>`;
  }
  return s;
}
function truss(x0, x1, yt, yb, step, col, colD) {
  let d = '', up = true;
  for (let x = x0; x < x1 - 1; x += step) { const xn = Math.min(x1, x + step); d += `M${f1(x)},${up ? yb : yt} L${f1(xn)},${up ? yt : yb} `; up = !up; }
  return `<path d="${d}" stroke="${colD}" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="${x0}" y="${yt - 4}" width="${x1 - x0}" height="8" rx="3" fill="${col}"/><rect x="${x0}" y="${yb - 4}" width="${x1 - x0}" height="9" rx="3" fill="${col}"/>`;
}
/* the top of the crane, sitting at height y: turntable, cab, tower head, jib and counter-jib. tr: where the trolley is */
function drawTop(y, tr) {
  let s = `<g transform="translate(0,${f1(y)})">`;
  // the lines that hold the two arms up
  s += `<g stroke="${C.steel}" stroke-width="5" stroke-linecap="round"><line x1="${MX}" y1="-228" x2="780" y2="-132"/><line x1="${MX}" y1="-228" x2="178" y2="-112"/></g>`;
  // counter-jib, its machinery and the counterweights
  s += `<rect x="140" y="-112" width="236" height="16" rx="4" fill="${C.yel}"/><rect x="140" y="-100" width="236" height="4" fill="${C.yelD}"/>`;
  s += `<g stroke="${C.yelD}" stroke-width="4" stroke-linecap="round"><line x1="146" y1="-112" x2="146" y2="-138"/><line x1="240" y1="-112" x2="240" y2="-138"/><line x1="146" y1="-138" x2="240" y2="-138"/></g>`;
  s += `<rect x="262" y="-148" width="86" height="36" rx="6" fill="${C.slate}"/><circle cx="286" cy="-130" r="9" fill="${C.metalD}"/>`;
  for (let i = 0; i < 3; i++) s += `<rect x="${152 + i * 30}" y="-96" width="26" height="78" rx="3" fill="${C.concrete}" stroke="${C.concreteD}" stroke-width="3"/>`;
  // jib
  s += truss(432, 976, -132, -98, 34, C.yel, C.yelD);
  // tower head
  s += `<polygon points="364,-34 436,-34 409,-232 391,-232" fill="none" stroke="${C.yel}" stroke-width="11" stroke-linejoin="round"/><g stroke="${C.yelD}" stroke-width="5" stroke-linecap="round"><line x1="370" y1="-40" x2="423" y2="-98"/><line x1="430" y1="-40" x2="377" y2="-98"/><line x1="379" y1="-104" x2="415" y2="-160"/><line x1="421" y1="-104" x2="385" y2="-160"/></g>`;
  // cab
  s += `<rect x="446" y="-94" width="84" height="84" rx="12" fill="#F4F7FA" stroke="${C.boardD}" stroke-width="4"/><path d="M470,-82 L518,-82 L518,-44 L462,-44 Z" fill="#BFE6FA" stroke="${C.slateL}" stroke-width="3" stroke-linejoin="round"/><rect x="446" y="-30" width="84" height="8" fill="${C.teal}"/>`;
  // turntable
  s += `<rect x="330" y="-36" width="140" height="36" rx="6" fill="${C.navy2}"/><rect x="330" y="-36" width="140" height="7" rx="3" fill="${C.slateL}"/><g fill="${C.metalD}"><circle cx="352" cy="-13" r="5"/><circle cx="384" cy="-13" r="5"/><circle cx="416" cy="-13" r="5"/><circle cx="448" cy="-13" r="5"/></g>`;
  // trolley
  s += `<rect x="${f1(tr - 20)}" y="-96" width="40" height="13" rx="4" fill="${C.slate}"/><circle cx="${f1(tr - 12)}" cy="-97" r="5" fill="${C.navy}"/><circle cx="${f1(tr + 12)}" cy="-97" r="5" fill="${C.navy}"/>`;
  return s + '</g>';
}
/* the hoist rope and the hook block: its bottom is at yb. yj: the underside of the trolley */
function drawHook(tr, yj, yb) {
  return `<line x1="${f1(tr)}" y1="${f1(yj)}" x2="${f1(tr)}" y2="${f1(yb - 40)}" stroke="${C.steel}" stroke-width="4"/><rect x="${f1(tr - 14)}" y="${f1(yb - 42)}" width="28" height="24" rx="6" fill="${C.navy2}"/><circle cx="${f1(tr)}" cy="${f1(yb - 30)}" r="5" fill="${C.metal}"/><path d="M${f1(tr)},${f1(yb - 18)} v6 a8,8 0 1 1 -9,5" fill="none" stroke="${C.navy2}" stroke-width="6" stroke-linecap="round"/>`;
}
/* the climbing frame, hanging from the top of the crane at height y.
   back: what is behind the mast. front: what is in front. cover 0..1: its front face, before the cut */
function frameBack(y) {
  const F = FR;
  let s = `<g transform="translate(0,${f1(y)})">`;
  s += `<g stroke="${C.slateL}" stroke-width="6" stroke-linecap="round" opacity="0.4"><line x1="${F.x0 + 8}" y1="8" x2="${F.x1 - 8}" y2="96"/><line x1="${F.x1 - 8}" y1="8" x2="${F.x0 + 8}" y2="96"/><line x1="${F.x0 + 8}" y1="106" x2="${F.x1 - 8}" y2="${F.h - 16}"/><line x1="${F.x1 - 8}" y1="106" x2="${F.x0 + 8}" y2="${F.h - 16}"/><line x1="${F.x1 - 6}" y1="4" x2="${F.x1 - 6}" y2="${F.h}"/></g>`;
  s += `<rect x="${F.x0}" y="${F.h - 16}" width="${F.x1 - F.x0}" height="16" rx="4" fill="${C.slate}"/><rect x="${F.x0}" y="96" width="${F.x1 - F.x0}" height="10" rx="4" fill="${C.slateL}"/>`;
  // walkways with a rail
  for (const [xa, xb] of [[F.x0 - 44, F.x0], [F.x1, F.x1 + 44]]) s += `<rect x="${xa}" y="${F.h - 8}" width="${xb - xa}" height="8" rx="3" fill="${C.slate}"/><g stroke="${C.slateL}" stroke-width="4" stroke-linecap="round"><line x1="${xa === F.x1 ? xb - 3 : xa + 3}" y1="${F.h - 8}" x2="${xa === F.x1 ? xb - 3 : xa + 3}" y2="${F.h - 46}"/><line x1="${xa + 3}" y1="${F.h - 46}" x2="${xb - 3}" y2="${F.h - 46}"/></g>`;
  return s + '</g>';
}
/* ext: how far the jack has pushed, in px */
function frameFront(y, ext, cover, glow) {
  const F = FR;
  let s = `<g transform="translate(0,${f1(y)})">`;
  if (glow > 0.01) s += `<rect x="${F.x0 - 12}" y="-12" width="${F.x1 - F.x0 + 24}" height="${F.h + 24}" rx="16" fill="none" stroke="${C.orange}" stroke-width="8" stroke-dasharray="20 14" opacity="${glow.toFixed(2)}"/>`;
  // posts: the side toward the jib is open at the top, so a section can come in
  s += `<rect x="${F.x0}" y="0" width="13" height="${F.h}" rx="4" fill="${C.slate}"/><rect x="${F.x1 - 13}" y="${H + 8}" width="13" height="${F.h - H - 8}" rx="4" fill="${C.slate}"/>`;
  s += `<circle cx="${MX - MW / 2 - 9}" cy="${F.h - 8}" r="9" fill="${C.navy}"/><circle cx="${MX + MW / 2 + 9}" cy="${F.h - 8}" r="9" fill="${C.navy}"/>`;
  // the rail the new section hangs from
  s += `<rect x="${MX - 20}" y="-9" width="${SX0 + 78 - MX}" height="9" rx="3" fill="${C.navy2}"/><rect x="${SX0 + 52}" y="-13" width="8" height="17" rx="3" fill="${C.navy2}"/>`;
  // the jack: cylinder fixed to the frame, rod down to a shoe on the mast
  const rod = 30 + ext;
  s += `<rect x="330" y="96" width="12" height="${f1(rod - 4)}" fill="${C.metal}" stroke="${C.metalD}" stroke-width="2"/><rect x="325" y="${f1(96 + rod - 8)}" width="30" height="12" rx="4" fill="${C.navy2}"/>`;
  s += `<rect x="322" y="12" width="28" height="90" rx="7" fill="${C.hot}" stroke="${C.hotD}" stroke-width="3"/><rect x="327" y="18" width="6" height="76" rx="3" fill="#FF8A6E"/><rect x="318" y="6" width="36" height="12" rx="4" fill="${C.navy2}"/>`;
  // the front face, before it is cut away
  if (cover > 0.01) {
    const w = F.x1 - F.x0;
    s += `<g opacity="${cover.toFixed(2)}"><rect x="${F.x0}" y="0" width="${w}" height="${F.h}" rx="6" fill="${C.slate}"/><g stroke="${C.slateL}" stroke-width="6" stroke-linecap="round"><line x1="${F.x0 + 8}" y1="8" x2="${F.x1 - 8}" y2="${F.h / 2}"/><line x1="${F.x1 - 8}" y1="8" x2="${F.x0 + 8}" y2="${F.h / 2}"/><line x1="${F.x0 + 8}" y1="${F.h / 2}" x2="${F.x1 - 8}" y2="${F.h - 8}"/><line x1="${F.x1 - 8}" y1="${F.h / 2}" x2="${F.x0 + 8}" y2="${F.h - 8}"/></g><rect x="${F.x0 + 3}" y="3" width="${w - 6}" height="${F.h - 6}" rx="5" fill="none" stroke="${C.navy2}" stroke-width="6"/><rect x="${F.x0}" y="${F.h / 2 - 5}" width="${w}" height="10" fill="${C.navy2}"/></g>`;
  }
  return s + '</g>';
}

/* ---------- labels ---------- */
function label(id, x, y, text, a, sc, opt = {}) {
  if (a <= 0.01) return '';
  const size = opt.size ?? 29, w = opt.w ?? (text.length * size * 0.56 + 44), h = size * 1.7;
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${opt.fill ?? '#fff'}" ${opt.fill ? 'stroke="#fff" stroke-width="3"' : `stroke="${C.navy}" stroke-width="3"`} filter="url(#soft${id})"/><text x="0" y="${size * 0.35}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="${opt.c ?? C.navy}">${esc(text)}</text></g>`;
}
/* a line from a label to the thing it names, ending in a dot */
function lead(x0, y0, x1, y1, a) {
  if (a <= 0.01) return '';
  return `<g opacity="${a.toFixed(2)}"><line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(x1)}" y2="${f1(y1)}" stroke="#fff" stroke-width="9" stroke-linecap="round"/><line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(x1)}" y2="${f1(y1)}" stroke="${C.navy}" stroke-width="4.5" stroke-linecap="round"/><circle cx="${f1(x1)}" cy="${f1(y1)}" r="8" fill="${C.navy}" stroke="#fff" stroke-width="3"/></g>`;
}
function check(x, y, a, sc) {
  if (a <= 0.01) return '';
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc.toFixed(3)})" opacity="${a.toFixed(2)}"><circle r="31" fill="#fff"/><circle r="26" fill="${C.green}"/><path d="M-12,1 L-3,10 L13,-9" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}
/* a fat arrow pointing up, tip at (x, y1) */
function upArrow(x, y0, y1, col, a = 1) {
  if (a <= 0.01) return '';
  const yh = y1 + 26;
  const shaft = sw => `<line x1="${x}" y1="${f1(y0)}" x2="${x}" y2="${f1(yh)}" stroke-width="${sw}" stroke-linecap="round"/>`;
  return `<g opacity="${a.toFixed(2)}"><g stroke="#fff" fill="#fff">${shaft(26)}<polygon points="${x - 28},${f1(yh + 4)} ${x + 28},${f1(yh + 4)} ${x},${f1(y1 - 5)}" stroke-width="6" stroke-linejoin="round"/></g><g stroke="${col}" fill="${col}">${shaft(16)}<polygon points="${x - 23},${f1(yh)} ${x + 23},${f1(yh)} ${x},${f1(y1)}" stroke="none"/></g></g>`;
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
function stage(W, H_, inner, id) {
  const el = document.getElementById('stage');
  el.setAttribute('viewBox', `0 0 ${W} ${H_}`); el.setAttribute('width', W); el.setAttribute('height', H_);
  el.innerHTML = defs(id) + `<rect width="${W}" height="${H_}" fill="url(#sky${id})"/>` + inner;
}

const STEPS = [
  { n: '1', title: 'The tower', reel: ['A stack of steel sections,', 'bolted together.'] },
  { n: '2', title: 'Climbing frame', reel: ['It wraps around the top', 'of the tower.'] },
  { n: '3', title: 'New section', reel: ['The crane lifts it, and', 'hangs it on the frame.'] },
  { n: '4', title: 'Hydraulic jack', reel: ['It pushes the top of the', 'crane up, opening a gap.'] },
  { n: '5', title: 'Slide and bolt', reel: ['The section slides in and', 'gets bolted. Then, repeat.'] }
];
const HOOK = [{ t: 'How does a tower crane', size: 60 }, { t: 'get taller?', size: 98, gap: 6 }, { raw: `<tspan fill="${C.hint}">Hint:</tspan> it builds itself.`, size: 40, w: 500, gap: 24 }];

/* ---------- reel 1080x1920, t in seconds ---------- */
window.REEL_LEN = 29.39;
window.drawReel = function (t) {
  const W = 1080, HH = 1920, id = 'r';
  const T = window.REEL_T || { tear0: 3.824, s1: 4.174, s2: 7.595, s3: 10.562, s4: 13.827, s5: 17.761, fin: 21.524, cta: 25.841, len: 29.39 };
  const pre = t < T.s1;

  // ---- the climb ----
  const up = LIFT * easeInOut(seg(t, T.s4 + 0.95, T.s4 + 2.75));                 // the jack pushes the top up
  const land = 6 * easeInOut(seg(t, T.s5 + 1.25, T.s5 + 1.5));                    // then lets it down onto the new section
  const retract = easeInOut(seg(t, T.s5 + 1.75, T.s5 + 2.45));                    // and pulls its shoe up to the next lug
  // the payoff: three more climbs, fast
  const FT = [T.fin + 1.15, T.fin + 1.85, T.fin + 2.55];
  let extra = 0; FT.forEach(a0 => { extra += easeInOut(seg(t, a0, a0 + 0.42)); });
  const base0 = G - N0 * H;                                                       // where the top sits at the start
  const base = base0 - (up - land) - extra * H;                                   // where it sits now
  const ext = (up - land) - H * retract + (extra % 1) * H;                        // how far the jack is out
  const shake = up > 1 && up < LIFT - 1 ? 1.2 * Math.sin(t * 44) : 0;

  // the new section
  const liftP = easeInOut(seg(t, T.s3 + 0.65, T.s3 + 1.95));
  const hung = t >= T.s3 + 1.95;
  const slide = easeInOut(seg(t, T.s5 + 0.2, T.s5 + 1.15));
  const secX = lerp(SX0, MX, slide), secY = hung ? base : lerp(G - H, base0, liftP);
  const inPlace = slide >= 1;

  // trolley and hook
  const tr = lerp(840, SX0, easeInOut(seg(t, 0.15, 2.7)));
  const yJib = base - 83;
  let hookB;
  if (t < T.s3) hookB = lerp(base0 + 96, base0 + 150, easeInOut(seg(t, 0.15, 2.7))) + 5 * Math.sin(t * 2.2);
  else if (t < T.s3 + 0.65) hookB = lerp(base0 + 150 + 5 * Math.sin(T.s3 * 2.2), G - H - 26, easeInOut(seg(t, T.s3 + 0.05, T.s3 + 0.6)));
  else if (t < T.s3 + 2.2) hookB = secY - 26;
  else hookB = lerp(base0 - 26, base - 34, easeInOut(seg(t, T.s3 + 2.2, T.s3 + 2.9)));
  const slings = t >= T.s3 + 0.55 && t < T.s3 + 2.2;

  // the frame: its front face is cut away at the end of the hook; step 2 puts a ring round it
  const cover = 1 - easeInOut(seg(t, T.tear0, T.tear0 + 0.4));
  const cutGlow = seg(t, T.s2 + 0.15, T.s2 + 0.4) * (1 - seg(t, T.s2 + 1.5, T.s2 + 1.9));

  // payoff zoom
  const zp = easeInOut(seg(t, T.fin + 0.2, T.fin + 0.95)), zoom = lerp(Z0, Z1, zp), ox = lerp(OX0, OX1, zp);
  const floors = 2.35 + 4.1 * seg(t, T.fin + 1.1, T.fin + 3.3);

  // ---- draw the site ----
  let site = drawGround() + drawBuilding(floors);
  // a tie from the mast to the building, once both are tall enough
  const tie = seg(t, T.fin + 2.0, T.fin + 2.3);
  if (tie > 0.01) site += `<g opacity="${tie.toFixed(2)}"><rect x="${MX + MW / 2}" y="${G - 4 * H - 5}" width="${BLD - MX - MW / 2}" height="10" rx="4" fill="${C.slate}"/><rect x="${MX + MW / 2 - 6}" y="${G - 4 * H - 12}" width="14" height="24" rx="4" fill="${C.navy2}"/><rect x="${BLD - 8}" y="${G - 4 * H - 12}" width="14" height="24" rx="4" fill="${C.navy2}"/></g>`;
  site += frameBack(base + shake);
  // the mast: the sections that are bolted in
  const nExtra = FT.filter(a0 => t >= a0 + 0.3).length;
  const nMast = N0 + (inPlace ? 1 : 0) + nExtra;
  const ripple = i => (t >= T.s1 && t < T.s2 ? Math.sin(Math.PI * seg(t, T.s1 + 0.25 + i * 0.22, T.s1 + 0.85 + i * 0.22)) : 0);
  for (let i = 0; i < nMast; i++) {
    const y = G - (i + 1) * H;
    const fresh = i >= N0 + 1 ? seg(t, FT[i - N0 - 1] + 0.3, FT[i - N0 - 1] + 0.45) : 1;
    const isNew = i === N0 && t < T.fin ? 0.9 * (1 - seg(t, T.s5 + 2.2, T.s5 + 2.8)) : 0;
    site += section(MX, i === N0 && !(t >= T.s5 + 1.5) ? secY : y, Math.max(ripple(i), isNew), fresh);
  }
  const boltP = seg(t, T.s1 + 1.95, T.s1 + 2.3) * (1 - seg(t, T.s2 - 0.2, T.s2 + 0.1));
  for (let i = 1; i < nMast; i++) site += joint(G - i * H, i <= N0 - 1 ? boltP : 0);
  if (inPlace) { const bp = seg(t, T.s5 + 1.5, T.s5 + 1.85) * (1 - seg(t, T.s5 + 2.9, T.s5 + 3.3)); site += joint(G - N0 * H, bp) + joint(secY, bp); }
  site += joint(G, 0);
  // the new section on its way: on the ground, on the hook, on the rail
  if (!inPlace) {
    const hl = t < T.s3 ? 0 : 0.9;
    site += section(secX, secY, hl);
    if (slings) site += `<g stroke="${C.steel}" stroke-width="4" stroke-linecap="round"><line x1="${f1(tr)}" y1="${f1(hookB - 4)}" x2="${f1(secX - 36)}" y2="${f1(secY + 2)}"/><line x1="${f1(tr)}" y1="${f1(hookB - 4)}" x2="${f1(secX + 36)}" y2="${f1(secY + 2)}"/></g>`;
    if (hung) site += `<rect x="${f1(secX - 9)}" y="${f1(base - 13)}" width="18" height="16" rx="4" fill="${C.navy}"/>`;
    if (t < T.s3 + 0.65) site += `<rect x="${SX0 - 62}" y="${G - 9}" width="34" height="9" fill="${C.soilD}"/><rect x="${SX0 + 28}" y="${G - 9}" width="34" height="9" fill="${C.soilD}"/>`;
  }
  site += frameFront(base + shake, ext, cover, cutGlow);
  site += drawTop(base + shake, tr) + drawHook(tr, yJib + shake, hookB);

  // ---- markers ----
  let ov = '';
  const pop = (a0) => { const p = seg(t, a0, a0 + 0.35); return [clamp(p * 2), Math.max(0.001, easeBack(p)), p]; };
  const gone = 1 - seg(t, T.fin, T.fin + 0.3);          // everything is cleared for the payoff
  if (pre) {
    const qa = 1 - seg(t, T.tear0, T.tear0 + 0.3);
    [[MX, 1260], [MX, base0 + 96], [SX0, G - 55]].forEach(([x, y], i) => { const q = easeBack(seg(t, 0.5 + i * 0.16, 0.85 + i * 0.16)); const pulse = 1 + 0.06 * Math.sin((t - i * 0.2) * 6); ov += badge(x, y, '?', 30, qa * clamp(q * 2), Math.max(0.001, q) * pulse); });
  } else if (gone > 0.01) {
    let a, sc, p;
    // step 1: the sections, and the bolts between them
    const o1 = 1 - seg(t, T.s2 - 0.15, T.s2 + 0.15);
    [a, sc, p] = pop(T.s1 + 0.3); if (p > 0) ov += badge(MX, G - 55, '1', 30, a * gone, sc);
    [a, sc] = pop(T.s1 + 0.9);
    if (a * o1 > 0.01) ov += `<g opacity="${(a * o1).toFixed(2)}" stroke="#fff" stroke-width="6" stroke-linecap="round"><line x1="318" y1="${G - 2 * H + 6}" x2="318" y2="${G - H - 6}"/><line x1="306" y1="${G - 2 * H + 6}" x2="330" y2="${G - 2 * H + 6}"/><line x1="306" y1="${G - H - 6}" x2="330" y2="${G - H - 6}"/></g>`;
    ov += label(id, 186, G - 1.5 * H, 'one section', a * o1, sc, { w: 232 });
    [a, sc] = pop(T.s1 + 2.05); ov += lead(556, G - 2 * H, MX + MW / 2 + 12, G - 2 * H, a * o1) + label(id, 628, G - 2 * H, 'bolted', a * o1, sc, { w: 148 });
    // step 2: the frame
    const o2 = 1 - seg(t, T.s3 - 0.15, T.s3 + 0.15);
    [a, sc, p] = pop(T.s2 + 0.3); if (p > 0) ov += badge(FR.x0 - 24, base + FR.h - 4, '2', 30, a * gone, sc);
    [a, sc] = pop(T.s2 + 0.9); ov += lead(286, base0 + 96, FR.x0 - 4, base0 + 96, a * o2) + label(id, 176, base0 + 96, 'climbing frame', a * o2, sc, { size: 25, w: 232 });
    // step 3: the new section
    const o3 = 1 - seg(t, T.s4 - 0.15, T.s4 + 0.15);
    [a, sc, p] = pop(T.s3 + 0.25); if (p > 0 && !inPlace) ov += badge(secX, secY + H / 2, '3', 30, a, sc);
    [a, sc] = pop(T.s3 + 0.5); ov += label(id, secX + 176, secY + H / 2, 'new section', a * o3, sc, { w: 226 });
    // step 4: the jack and the gap
    const o4 = 1 - seg(t, T.s5 - 0.15, T.s5 + 0.15);
    [a, sc, p] = pop(T.s4 + 0.25); ov += lead(252, base + 112, 320, base + 90, a * o4) + label(id, 166, base + 122, 'hydraulic jack', a * o4, sc, { size: 25, w: 226 });
    if (p > 0) ov += badge(FR.x0 - 4, base + 30, '4', 28, a * gone, sc);
    // it goes up: arrows beside the tower head, and the gap it leaves
    const ga = seg(t, T.s4 + 0.95, T.s4 + 1.25) * (1 - seg(t, T.s4 + 2.8, T.s4 + 3.1)), pu = 7 * Math.sin(t * 9);
    ov += upArrow(300, base - 150 - pu, base - 222 - pu, C.orange, ga) + upArrow(500, base - 150 - pu, base - 222 - pu, C.orange, ga);
    [a, sc] = pop(T.s4 + 2.55); ov += label(id, MX, base0 - up / 2, 'gap', a * o4, sc, { size: 27, w: 96 });
    // step 5: in, bolted, repeat
    [a, sc, p] = pop(T.s5 + 1.2); if (p > 0 && inPlace) ov += badge(MX, secY + H / 2, '5', 30, a * gone, sc);
    [a, sc] = pop(T.s5 + 1.7); ov += check(560, base + H / 2, a * gone, sc);
    [a, sc] = pop(T.s5 + 1.9); ov += label(id, 162, base + 104, '+1 section', a * gone, sc, { fill: C.green, c: '#fff', w: 220 });
    [a, sc] = pop(T.s5 + 2.75); ov += label(id, 170, base + 264, 'then, repeat', a * gone, sc, { w: 232 });
  }
  // payoff: +1 each time it grows
  let plus = '';
  FT.forEach((a0, i) => { const p = seg(t, a0 + 0.25, a0 + 0.6), o = 1 - seg(t, a0 + 0.75, a0 + 1.0); if (p > 0 && o > 0) plus += label(id, ox + 170, G + (base - 150 - G) * zoom, '+1', clamp(p * 2) * o, Math.max(0.001, easeBack(p)), { fill: C.green, c: '#fff', size: 34, w: 96 }); });

  // cards
  const cardIn = (a0, b0) => { const i = seg(t, a0, a0 + 0.35), q = seg(t, b0 - 0.25, b0); return { a: clamp(i * 1.6) * (1 - q), dy: (1 - easeOut(i)) * -40 + q * -24, sc: lerp(0.94, 1, easeOut(i)) }; };
  let cards = '';
  const add = (a0, b0, lines, opt = {}) => { if (t >= a0 && t < b0) { const k = cardIn(a0, b0); cards += card(id, 60, 262, 960, lines, Object.assign(opt, k)).svg; } };
  add(-0.4, T.tear0 + 0.4, HOOK, { center: true, pad: 50 });   // the hook card is on screen from the first frame
  const bounds = [T.s1, T.s2, T.s3, T.s4, T.s5, T.fin + 0.4];
  STEPS.forEach((s, i) => add(bounds[i], bounds[i + 1], [{ t: s.title, size: 72 }].concat(s.reel.map((ln, k) => ({ t: ln, size: 44, w: 500, gap: k ? 10 : 30, c: '#E8ECF7', indent: false }))), { badge: s.n, pad: 48 }));
  add(T.fin + 0.4, 99, [{ t: 'That crane above', size: 62 }, { t: 'the skyline?', size: 62, gap: 4 }, { t: 'It grew there,', size: 52, gap: 24, c: C.hint }, { t: 'one section at a time.', size: 52, gap: 6, c: C.hint }], { center: true, pad: 46 });

  // CTA
  let cta = '';
  const cp2 = seg(t, T.cta, T.cta + 0.4);
  if (cp2 > 0) {
    const sc = Math.max(0.001, easeBack(cp2));
    const logo = window.LOGO ? `<clipPath id="lgc"><rect x="-378" y="-55" width="110" height="110" rx="24"/></clipPath><image href="${window.LOGO}" x="-378" y="-55" width="110" height="110" clip-path="url(#lgc)" preserveAspectRatio="xMidYMid slice"/>` : '';
    cta = `<g transform="translate(540,1580) scale(${sc})" opacity="${clamp(cp2 * 2)}"><rect x="-410" y="-80" width="820" height="160" rx="80" fill="${C.navy}" filter="url(#shadow${id})"/>${logo}
      <text x="-244" y="-8" font-family="${FONT}" font-weight="700" font-size="42" fill="${C.orange}">Save + send to a friend</text>
      <text x="-244" y="44" font-family="${FONT}" font-weight="500" font-size="40" fill="#fff">Follow @the_section_cut</text></g>`;
  }
  const zoomed = `<g transform="translate(${f1(ox)},${G}) scale(${zoom.toFixed(4)}) translate(${-MX},${-G})">${site}${ov}</g>`;
  const inner = `<g transform="translate(640,0)">${clouds(W, 160, t)}</g>` + drawCity() + zoomed + plus + cards + cta;
  stage(W, HH, inner, id);
};
