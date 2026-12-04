import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9400 + Math.floor(Math.random() * 300);
const URL = process.argv[2] ?? 'http://localhost:5174/';
const OUTDIR = process.argv[3] ?? 'scripts/shots';
const MODE = process.argv[4] ?? 'manual';
const profile = path.join(os.tmpdir(), `opencode-chrome-${PORT}`);

fs.rmSync(profile, { recursive: true, force: true });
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

// Collect console errors from the start.
const consoleErrors = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  }
});

await sleep(5000);

if (MODE === 'manual' || MODE === 'demo') {
  const label = MODE === 'manual' ? 'Qo‘lda boshqarish' : 'Kamera bilan mashq';
  const result = await evaluate(`(() => {
    const btns = [...document.querySelectorAll('button')];
    const b = btns.find((x) => x.textContent.includes(${JSON.stringify(label)}));
    if (b) { b.click(); return 'clicked'; }
    return 'notfound: ' + btns.map((x) => x.textContent.trim()).slice(0, 16).join(' | ');
  })()`);
  console.log('enter:', result);
  await sleep(6500);
}

async function setUiVisible(visible) {
  await evaluate(`(() => {
    const canvas = document.querySelector('canvas');
    const container = canvas?.closest('div.absolute.inset-0');
    if (!container || !container.parentElement) return 'no container';
    for (const el of container.parentElement.children) {
      if (el === container || el.tagName === 'VIDEO') continue;
      el.style.display = ${visible ? "''" : "'none'"};
    }
    return 'ok';
  })()`);
}

async function capture(name, withAscii = true) {
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = path.join(OUTDIR, `${name}.png`);
  fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
  console.log('saved', file);
  if (!withAscii) return;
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
      const chars = ' .:-=+*#%@';
      const rows = [];
      const stats = {
        warm: { n: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 },
        teal: { n: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 },
        bright: { n: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 },
      };
      for (let y = 0; y < H; y++) {
        let row = '';
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
          row += chars[Math.min(chars.length - 1, Math.floor(l * chars.length))];
          const warm = r > 80 && r > g * 1.14 && r > b * 1.2 && g > 35;
          const teal = g > 55 && b > 55 && g > r * 1.12 && b > r * 1.05;
          const bright = r + g + b > 520;
          for (const [key, on] of [['warm', warm], ['teal', teal], ['bright', bright]]) {
            if (!on) continue;
            const s = stats[key];
            s.n++;
            s.x0 = Math.min(s.x0, x); s.x1 = Math.max(s.x1, x);
            s.y0 = Math.min(s.y0, y); s.y1 = Math.max(s.y1, y);
          }
        }
        rows.push(row);
      }
      for (const s of Object.values(stats)) {
        if (!s.n) continue;
        s.x0 = +(s.x0 / W).toFixed(2); s.x1 = +(s.x1 / W).toFixed(2);
        s.y0 = +(s.y0 / H).toFixed(2); s.y1 = +(s.y1 / H).toFixed(2);
      }
      return { ascii: rows.join('\\n'), stats };
    })()`,
    true,
  );
  console.log(`--- ${name} stats ---`);
  console.log(JSON.stringify(analysis.stats));
  console.log(`--- ${name} ASCII ---`);
  console.log(analysis.ascii);
}

const views = [
  ['Butun OR', 'default'],
  ['Bemor', 'closeup'],
  ['A’zolar', 'detail'],
  ['Aylanish', 'cinematic'],
];

for (const [label, slug] of views) {
  const clicked = await evaluate(`(() => {
    const btns = [...document.querySelectorAll('button')];
    const b = btns.find((x) => x.textContent.trim() === ${JSON.stringify(label)} || x.textContent.includes(${JSON.stringify(label)}));
    if (b) { b.click(); return true; }
    return false;
  })()`);
  if (!clicked) {
    console.log('camera button missing:', label);
    continue;
  }
  await sleep(slug === 'cinematic' ? 3500 : 2600);
  await capture(`${slug}-hud`, false);
  await setUiVisible(false);
  await sleep(350);
  await capture(`${slug}-raw`, true);
  await setUiVisible(true);
  await sleep(150);
}

// Also hide the HUD wrappers to see the raw scene, if the checkbox/button exists.
const hud = await evaluate(`(() => {
  const btns = [...document.querySelectorAll('button')];
  const b = btns.find((x) => x.getAttribute('aria-label') === 'Yordamchi' || x.title === 'Yordamchi');
  if (b) { b.click(); return 'toggled'; }
  return 'none';
})()`);
console.log('hud:', hud);

const errors = await evaluate(`JSON.stringify(window.__captureErrors ?? null)`);
console.log('window errors:', errors);
console.log('console errors:', JSON.stringify(consoleErrors.slice(0, 20)));

ws.close();
await sleep(250);
chrome.kill();
await sleep(250);
