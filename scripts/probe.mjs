import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9700 + Math.floor(Math.random() * 200);
const URL = process.argv[2] ?? 'http://localhost:5174/';
const profile = path.join(os.tmpdir(), `opencode-probe-${PORT}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
await sleep(4500);

const entered = await evaluate(`(() => {
  const btns = [...document.querySelectorAll('button')];
  const b = btns.find((x) => x.textContent.includes('Qo‘lda boshqarish'));
  if (b) { b.click(); return 'clicked'; }
  return 'notfound';
})()`);
console.log('enter:', entered);
await sleep(1500);
console.log('timer test:', await evaluate('(() => { window.__probeTimer = 0; setTimeout(() => { window.__probeTimer = 1; }, 2500); return document.visibilityState; })()'));
await sleep(5500);

const box = await evaluate('JSON.stringify(window.__coordBox ?? null)');
console.log('coordBox:', box);
console.log('probeTimer:', await evaluate('JSON.stringify(window.__probeTimer ?? null)'));
console.log('coordMounted:', await evaluate('JSON.stringify(window.__coordMounted ?? null)'));
console.log('console errors:', JSON.stringify(consoleErrors.slice(0, 10)));

const buttons = await evaluate(`JSON.stringify([...document.querySelectorAll('button')].map((b) => b.textContent.trim()).filter(Boolean).slice(0, 60))`);
console.log('buttons:', buttons);

if (process.argv[3]) {
  const clicked = await evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes(${JSON.stringify(process.argv[3])}));
    if (b) { b.click(); return true; } return false;
  })()`);
  console.log('clicked:', process.argv[3], clicked);
  await sleep(2500);
  const box2 = await evaluate('JSON.stringify(window.__coordBox ?? null)');
  console.log('coordBox after:', box2);
}

ws.close();
await sleep(200);
chrome.kill();
