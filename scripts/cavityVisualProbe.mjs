import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9400 + Math.floor(Math.random() * 90);
const URL = process.argv[2] ?? 'http://localhost:5174/?demo=1';
const OUTDIR = process.argv[3] ?? 'scripts/coord-check';
const RUN_MS = Number(process.argv[4] ?? 240000);
const profile = path.join(os.tmpdir(), `opencode-cavity-${PORT}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WIN = process.env.PROBE_WIN ?? '640,400';
fs.mkdirSync(OUTDIR, { recursive: true });

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    `--window-size=${WIN}`,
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
  for (let i = 0; i < 140; i++) {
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
    consoleErrors.push(
      msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text,
    );
  }
});
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'eval error');
  return r.result?.value;
};

async function screenshot(name) {
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(OUTDIR, name), Buffer.from(shot.data, 'base64'));
}

await send('Page.enable');
await send('Runtime.enable');

let ready = false;
for (let i = 0; i < 120; i++) {
  ready = await evaluate(
    `!!(document.querySelector('canvas') && typeof window.__surgicalDebug === 'function')`,
  );
  if (ready) break;
  await sleep(500);
}
console.log('ready:', ready);

// Switch to the close "A'zolar" (detail) camera so the cavity fills the frame.
const clicked = await evaluate(
  `(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const btn = buttons.find((b) => (b.textContent || '').includes('zolar'));
    if (!btn) return false;
    btn.click();
    return true;
  })()`,
);
console.log('detail camera clicked:', clicked);

const start = Date.now();
let captured = false;
let lastPhase = -1;
while (Date.now() - start < RUN_MS) {
  const data = await evaluate(
    `(() => {
      if (typeof window.__surgicalDebug !== 'function') return null;
      const d = window.__surgicalDebug();
      return { phase: d.phase, progress: Math.round(d.progress), completed: d.completed };
    })()`,
  );
  if (data) {
    if (data.phase !== lastPhase) {
      console.log(`t=${((Date.now() - start) / 1000).toFixed(1)}s phase=${data.phase} progress=${data.progress}`);
      lastPhase = data.phase;
    }
    if (!captured && data.phase >= 2) {
      await screenshot('visual-cavity.png');
      captured = true;
      console.log('captured cavity screenshot at phase', data.phase);
      break;
    }
  }
  await sleep(500);
}

console.log('captured:', captured);
console.log('console errors:', JSON.stringify(consoleErrors.slice(0, 12)));

ws.close();
await sleep(200);
chrome.kill();
process.exit(0);
