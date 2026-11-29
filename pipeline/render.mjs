// Renders Day assets. Usage: node render.mjs stills | frames 1.5,4,7 | reel
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
const require = createRequire('/opt/npm-tools/node_modules/');
const { chromium } = require('playwright');

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(ROOT, 'out/day01');
const TMP = path.join(ROOT, 'tmp');
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'assets/logo.png')).toString('base64');
const mode = process.argv[2] || 'stills';

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--font-render-hinting=none'] });
async function open(w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(ROOT, 'src/page.html'));
  await page.evaluate(l => { window.LOGO = l; }, logo);
  const tl = path.join(TMP, 'timeline.json');
  if (fs.existsSync(tl)) await page.evaluate(T => { window.REEL_T = T; window.REEL_LEN = T.len; }, JSON.parse(fs.readFileSync(tl, 'utf8')).T);
  await page.evaluate(() => document.fonts.load('700 40px Poppins').then(() => document.fonts.load('500 40px Poppins')));
  return page;
}

if (mode === 'stills') {
  const p = await open(1080, 1350);
  for (let n = 1; n <= 6; n++) { await p.evaluate(k => window.drawSlide(k), n); await p.screenshot({ path: path.join(OUT, `post-slide-${n}.jpg`), type: 'jpeg', quality: 93 }); }
  await p.close();
  const s = await open(1080, 1920);
  await s.evaluate(() => window.drawStory()); await s.screenshot({ path: path.join(OUT, 'story.jpg'), type: 'jpeg', quality: 93 });
  await s.close();
} else if (mode === 'frames') {
  const ts = (process.argv[3] || '1.5').split(',').map(Number);
  const p = await open(1080, 1920);
  for (const t of ts) { await p.evaluate(k => window.drawReel(k), t); await p.screenshot({ path: path.join(TMP, `frame-${t}.jpg`), type: 'jpeg', quality: 92 }); }
  await p.close();
} else if (mode === 'reel') {
  const p = await open(1080, 1920);
  const len = await p.evaluate(() => window.REEL_LEN);
  const fps = 30, n = Math.round(len * fps);
  const tmpOut = path.join(TMP, 'reel.part.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart', tmpOut], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('exit', c => (c === 0 ? res() : rej(new Error('ffmpeg ' + c)))));
  for (let i = 0; i < n; i++) {
    await p.evaluate(k => window.drawReel(k), i / fps);
    const buf = await p.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end(); await done;
  fs.renameSync(tmpOut, path.join(TMP, 'reel.video.mp4'));
  await p.close();
}
await browser.close();
console.log('done', mode);
