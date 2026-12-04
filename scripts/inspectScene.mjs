import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9900 + Math.floor(Math.random() * 90);
const URL = process.argv[2] ?? 'http://localhost:5174/';
const OUTDIR = process.argv[3] ?? 'scripts/scene-check';
const profile = path.join(os.tmpdir(), `opencode-scene-${PORT}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUTDIR, { recursive: true });

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    '--window-size=1600,900',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--no-first-run',
    '--no-default-browser-check',
    URL,
  ],
  { stdio: 'ignore' },
);

async function getTarget() {
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.url.startsWith('http'));
      if (page) return page;
    } catch {}
    await sleep(150);
  }
  throw new Error('no target');
}

const target = await getTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
});
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
const evaluate = async (expression, awaitPromise = false) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'eval error');
  return r.result?.value;
};

await send('Page.enable');
await send('Runtime.enable');
await sleep(4500);

await evaluate(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Qo‘lda boshqarish'));
  if (b) b.click();
})()`);
await sleep(5500);

// Release mouse-hand control so camera presets/orbit can animate.
await evaluate(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Kamera aylanishi');
  if (b) b.click();
})()`);
await sleep(600);

async function capture(name, wait = 2800) {
  await sleep(wait);
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(OUTDIR, `${name}.png`), Buffer.from(shot.data, 'base64'));
  const analysis = await evaluate(
    `(async () => {
      const src = 'data:image/png;base64,${shot.data}';
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; });
      const W = 200, H = 112;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, W, H);
      const data = ctx.getImageData(0, 0, W, H).data;
      const cats = {
        skin: { n: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, cx: 0, cy: 0 },
        teal: { n: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, cx: 0, cy: 0 },
        metal: { n: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, cx: 0, cy: 0 },
      };
      const rows = [];
      for (let y = 0; y < H; y++) {
        let row = '';
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
          let cat = null;
          let ch = l > 0.55 ? '=' : l > 0.32 ? '-' : l > 0.12 ? '.' : ' ';
          if (r > 85 && r > g * 1.16 && g > b * 1.08) { cat = 'skin'; ch = 'S'; }
          else if (g > 55 && b > 50 && g > r * 1.12 && b > r * 1.04) { cat = 'teal'; ch = '.'; }
          else if (l > 0.55 && Math.abs(r - b) < 40 && Math.abs(r - g) < 30) { cat = 'metal'; ch = '#'; }
          if (cat) {
            const s = cats[cat];
            s.n++; s.cx += x; s.cy += y;
            s.x0 = Math.min(s.x0, x); s.x1 = Math.max(s.x1, x);
            s.y0 = Math.min(s.y0, y); s.y1 = Math.max(s.y1, y);
          }
          row += ch;
        }
        rows.push(row);
      }
      for (const s of Object.values(cats)) {
        if (!s.n) continue;
        s.x0 = +(s.x0 / W).toFixed(2); s.x1 = +(s.x1 / W).toFixed(2);
        s.y0 = +(s.y0 / H).toFixed(2); s.y1 = +(s.y1 / H).toFixed(2);
        s.cx = +(s.cx / s.n / W).toFixed(2); s.cy = +(s.cy / s.n / H).toFixed(2);
      }
      return { ascii: rows.join('\\n'), stats: cats };
    })()`,
    true,
  );
  console.log(`--- ${name} ---`);
  console.log(JSON.stringify(analysis.stats));
  console.log(analysis.ascii);
}

const views = process.argv[4] ? process.argv[4].split(',') : ['Butun OR', 'Bemor', 'A’zolar', 'Aylanish'];
for (const label of views) {
  const clicked = await evaluate(`(() => {
    const btns = [...document.querySelectorAll('button')];
    const b = btns.find((x) => x.textContent.trim() === ${JSON.stringify(label)});
    if (b) { b.click(); return true; }
    return false;
  })()`);
  console.log('click', label, clicked);
  await capture(label.replace(/[^\w]+/g, '-').toLowerCase(), label === 'Aylanish' ? 5000 : 3000);
}

const box = await evaluate('JSON.stringify(window.__coordBox ?? null)');
console.log('coordBox:', box);

ws.close();
await sleep(200);
chrome.kill();
