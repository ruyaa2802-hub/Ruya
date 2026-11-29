// Frame renderer: serves the project, drives headless Chromium (software WebGL) and
// writes JPEG frames.   node render.js --stills 1.0,5.5 outDir   |   node render.js --frames [workers]
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = __dirname;
const FPS = 30, DUR = 30, N = FPS * DUR;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };

function serve() {
  return new Promise((res) => {
    const srv = http.createServer((req, rsp) => {
      const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { rsp.writeHead(404); return rsp.end(); }
      rsp.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(rsp);
    });
    srv.listen(0, () => res(srv));
  });
}

async function openPage(port) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
  page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text()); });
  page.on('pageerror', (e) => console.error('[pageerror]', e.message));
  await page.goto(`http://localhost:${port}/scene.html`);
  await page.waitForFunction('window.ready === true', null, { timeout: 120000 });
  return { browser, page };
}

const save = (dataUrl, file) => fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));

(async () => {
  const srv = await serve();
  const port = srv.address().port;
  const mode = process.argv[2];
  if (mode === '--stills') {
    const times = process.argv[3].split(',').map(Number), dir = process.argv[4];
    fs.mkdirSync(dir, { recursive: true });
    const { browser, page } = await openPage(port);
    if (process.argv[5]) await page.evaluate(process.argv[5]);
    for (const t of times) {
      const t0 = Date.now();
      save(await page.evaluate((x) => window.renderTime(x), t), path.join(dir, `still_${t.toFixed(2)}.jpg`));
      console.log(`t=${t} ${Date.now() - t0}ms`);
    }
    await browser.close();
  } else {
    const workers = Number(process.argv[3] || 3);
    const dir = path.join(ROOT, 'build', 'frames');
    fs.mkdirSync(dir, { recursive: true });
    let next = 0, done = 0;
    const t0 = Date.now();
    await Promise.all(Array.from({ length: workers }, async () => {
      const { browser, page } = await openPage(port);
      // each worker renders frames in order from a shared counter
      while (true) {
        const f = next++;
        if (f >= N) break;
        const file = path.join(dir, `f_${String(f).padStart(4, '0')}.jpg`);
        if (fs.existsSync(file)) { done++; continue; }
        save(await page.evaluate((x) => window.renderFrame(x), f), file);
        if (++done % 30 === 0) console.log(`${done}/${N} frames, ${((Date.now() - t0) / done).toFixed(0)} ms/frame avg`);
      }
      await browser.close();
    }));
    console.log('all frames done in', ((Date.now() - t0) / 1000).toFixed(0), 's');
  }
  srv.close();
})();
