import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9900 + Math.floor(Math.random() * 90);
const URL = process.argv[2] ?? 'http://localhost:5174/?demo=1';
const OUTDIR = process.argv[3] ?? 'scripts/coord-check';
const profile = path.join(os.tmpdir(), `opencode-coord-${PORT}`);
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
await sleep(5500);

const readPanel = () =>
  evaluate(`(() => {
    const el = document.querySelector('[data-procedure-status]');
    if (!el) return null;
    return {
      status: el.getAttribute('data-procedure-status'),
      completed: el.getAttribute('data-procedure-completed') === '1',
      phase: Number(el.getAttribute('data-procedure-phase')),
      progress: Number(el.getAttribute('data-procedure-progress')),
      held: el.getAttribute('data-procedure-held') || null,
    };
  })()`);

const hasCanvas = await evaluate(`!!document.querySelector('canvas')`);
console.log('canvas:', hasCanvas);
console.log('panel exists:', !!(await readPanel()));

const history = [];
let lastKey = '';
let completed = false;
const start = Date.now();
for (let i = 0; i < 75; i++) {
  const panel = await readPanel();
  if (!panel) {
    await sleep(1000);
    continue;
  }
  const key = `${panel.phase}:${panel.progress}:${panel.status}:${panel.held ?? '-'}`;
  if (key !== lastKey) {
    history.push(panel);
    lastKey = key;
    console.log(
      `t=${((Date.now() - start) / 1000).toFixed(1)}s phase=${panel.phase} progress=${panel.progress}% status=${panel.status} held=${panel.held ?? '-'}`,
    );
  }
  if (panel.completed) {
    completed = true;
    break;
  }
  await sleep(900);
}

const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
fs.writeFileSync(path.join(OUTDIR, 'coordination-final.png'), Buffer.from(shot.data, 'base64'));

const heldSeen = [...new Set(history.map((h) => h.held).filter(Boolean))];
const maxPhase = Math.max(0, ...history.map((h) => h.phase));
console.log('held instruments seen:', JSON.stringify(heldSeen));
console.log('max phase reached:', maxPhase);
console.log('completed:', completed);
console.log('console errors:', JSON.stringify(consoleErrors.slice(0, 12)));

ws.close();
await sleep(200);
chrome.kill();
process.exit(completed && consoleErrors.length === 0 ? 0 : 1);
