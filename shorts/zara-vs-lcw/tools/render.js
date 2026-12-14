// Render scene.html frame by frame with headless Chromium, encode with ffmpeg.
//   node tools/render.js              -> build/video_silent.mp4 + build/cues.json
//   node tools/render.js --stills 1,5.2,30   -> build/still_<t>.png (quick checks)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const BUILD = path.join(ROOT, 'build');
const WORKERS = Math.max(1, Math.min(4, require('os').cpus().length));

async function openPage(browser) {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') console.log('[page]', m.text()); });
  await page.goto('file://' + path.join(ROOT, 'scene.html'));
  await page.evaluate(() => document.fonts.ready);
  const tl = JSON.parse(fs.readFileSync(path.join(BUILD, 'timeline.json'), 'utf8'));
  const svg = fs.readFileSync(path.join(ROOT, 'assets', 'ece.svg'), 'utf8');
  const info = await page.evaluate(([tl, svg]) => window.init(tl, svg), [tl, svg]);
  return { page, info };
}

async function renderRange(browser, from, to, fps, out) {
  const { page } = await openPage(browser);
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', out]);
  const done = new Promise((res, rej) => ff.on('close', (c) => (c ? rej(new Error('ffmpeg ' + c)) : res())));
  for (let f = from; f < to; f++) {
    await page.evaluate((t) => window.render(t), f / fps);
    const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await done;
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  const stillsArg = process.argv.indexOf('--stills');
  if (stillsArg > 0) {
    const { page } = await openPage(browser);
    for (const s of process.argv[stillsArg + 1].split(',')) {
      await page.evaluate((t) => window.render(t), parseFloat(s));
      await page.screenshot({ path: path.join(BUILD, `still_${s}.png`) });
    }
    await browser.close();
    return;
  }
  const { page, info } = await openPage(browser);
  fs.writeFileSync(path.join(BUILD, 'cues.json'), JSON.stringify(info.cues, null, 1));
  await page.close();
  const fps = info.fps, total = Math.round(info.duration * fps);
  const per = Math.ceil(total / WORKERS);
  const parts = [];
  const t0 = Date.now();
  await Promise.all([...Array(WORKERS).keys()].map((w) => {
    const out = path.join(BUILD, `part${w}.mp4`); parts.push(out);
    return renderRange(browser, w * per, Math.min(total, (w + 1) * per), fps, out);
  }));
  fs.writeFileSync(path.join(BUILD, 'parts.txt'), parts.map((p) => `file '${p}'`).join('\n'));
  await new Promise((res, rej) => spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(BUILD, 'parts.txt'),
    '-c', 'copy', path.join(BUILD, 'video_silent.mp4')], { stdio: 'inherit' }).on('close', (c) => (c ? rej(c) : res())));
  parts.forEach((p) => fs.unlinkSync(p));
  console.log(`${total} kare, ${((Date.now() - t0) / 1000).toFixed(0)} sn`);
  await browser.close();
})();
