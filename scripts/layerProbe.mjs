import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9600 + Math.floor(Math.random() * 200);
const URL = process.argv[2] ?? 'http://localhost:5174/';
const OUTDIR = process.argv[3] ?? 'scripts/layer-check';
const profile = path.join(os.tmpdir(), `opencode-layers-${PORT}`);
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
const consoleErrors = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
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
await sleep(6000);

const clickLabel = async (label) =>
  evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(label)});
    if (b) { b.click(); return true; }
    return false;
  })()`);

const analyze = async (name) => {
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(OUTDIR, `${name}.png`), Buffer.from(shot.data, 'base64'));
  const analysis = await evaluate(
    `(async () => {
      const src = 'data:image/png;base64,${shot.data}';
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; });
      const W = 220, H = 124;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, W, H);
      const data = ctx.getImageData(0, 0, W, H).data;
      let skin = 0, red = 0, teal = 0, pale = 0, sumL = 0;
      let sx = 0, sy = 0, rx = 0, ry = 0;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
          sumL += l;
          if (r > 95 && r > g * 1.14 && g > b * 1.03 && l > 0.2) { skin++; sx += x; sy += y; }
          if (r > 55 && r > g * 1.45 && r > b * 1.25) { red++; rx += x; ry += y; }
          if (g > 45 && b > 40 && g > r * 1.1) teal++;
          if (r > 120 && g > 120 && b > 120) pale++;
        }
      }
      const p = (n, t) => (t ? +(n / t * 100).toFixed(2) : 0);
      return {
        meanL: +(sumL / (W * H)).toFixed(3),
        skinPct: p(skin, W * H),
        redPct: p(red, W * H),
        tealPct: p(teal, W * H),
        palePct: p(pale, W * H),
        skinCx: skin ? +(sx / skin / W).toFixed(2) : null,
        skinCy: skin ? +(sy / skin / H).toFixed(2) : null,
        redCx: red ? +(rx / red / W).toFixed(2) : null,
        redCy: red ? +(ry / red / H).toFixed(2) : null,
      };
    })()`,
    true,
  );
  console.log(name, JSON.stringify(analysis));
  return analysis;
};

console.log('camera Bemor:', await clickLabel('Bemor'));
await sleep(3000);

for (const [name, label] of [
  ['external', 'Tashqi ko‘rinish'],
  ['anatomy', 'Anatomiya ko‘rinishi'],
  ['organs', 'Ichki organlar'],
]) {
  console.log('layer', label, await clickLabel(label));
  await sleep(2200);
  await analyze(name);
}

// Organ selection + rotate + zoom
console.log('organ Yurak:', await clickLabel('Yurak'));
await sleep(1500);
const organSelected = await evaluate(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Yurak');
  return b ? b.className : null;
})()`);
console.log('Yurak button class:', organSelected);
const rotate = await evaluate(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => (x.getAttribute('title') || '').includes('O‘ngga aylantirish'));
  if (b) { b.click(); return true; } return false;
})()`);
console.log('rotate right:', rotate, 'zoom+:', await evaluate(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => (x.getAttribute('title') || '').includes('Kattalashtirish'));
  if (b) { b.click(); return true; } return false;
})()`));
await sleep(1800);
await analyze('organs-heart-selected');

console.log('coordBox removed:', (await evaluate('JSON.stringify(window.__coordBox ?? null)')) === 'null');
console.log('console errors:', JSON.stringify(consoleErrors.slice(0, 12)));

ws.close();
await sleep(200);
chrome.kill();
process.exit(consoleErrors.length === 0 ? 0 : 1);
