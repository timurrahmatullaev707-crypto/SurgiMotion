import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const freePort = () =>
  new Promise((resolve) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 9700;
      server.close(() => resolve(port));
    });
  });
const PORT = await freePort();
const BASE = process.argv[2] ?? 'http://localhost:5174/';
const OUTDIR = process.argv[3] ?? 'scripts/clinical-natural';
const URL = `${BASE}?clinical=1`;
const profile = path.join(os.tmpdir(), `opencode-clinical-natural-${PORT}`);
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
const hardStop = setTimeout(() => {
  try {
    chrome.kill();
  } catch {
    /* ignore */
  }
  process.exit(2);
}, 180000);
hardStop.unref();

async function getTarget() {
  for (let i = 0; i < 160; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.url.startsWith('http'));
      if (page) return page;
    } catch {
      /* retry */
    }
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
const shot = async (name) => {
  const res = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(OUTDIR, name), Buffer.from(res.data, 'base64'));
};
const waitFor = async (expression, timeoutMs) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await evaluate(expression);
    if (value) return value;
    await sleep(300);
  }
  return null;
};

await send('Page.enable');
await send('Runtime.enable');
await sleep(2500);

const report = { url: URL, ok: false, consoleErrors, steps: [] };
report.debugReady = await waitFor(
  `typeof window.__surgicalDebug === 'function' && typeof window.__surgicalDebug.finishPhase === 'function'`,
  30000,
);

const readPanel = `(() => {
  const el = document.querySelector('[data-procedure-status]');
  if (!el) return null;
  return {
    caseId: el.getAttribute('data-clinical-case'),
    status: el.getAttribute('data-procedure-status'),
    completed: el.getAttribute('data-procedure-completed') === '1',
    phase: Number(el.getAttribute('data-procedure-phase')),
    progress: Number(el.getAttribute('data-procedure-progress')),
  };
})()`;

// Finish each real guided phase through the same handler used by the 3D
// engine, then verify the final phase opens the clinical report.
let sawResult = false;
for (let i = 0; i < 20 && !sawResult; i++) {
  const before = await evaluate(readPanel);
  report.steps.push(before);
  if (before?.completed) {
    sawResult = true;
    break;
  }
  await evaluate(`window.__surgicalDebug.finishPhase()`);
  await sleep(1400);
  sawResult = await evaluate(`!!document.querySelector('[data-clinical-result]')`);
}
if (!sawResult) {
  report.steps.push(await evaluate(readPanel));
  sawResult = await waitFor(`!!document.querySelector('[data-clinical-result]')`, 15000);
}

report.resultCase = await waitFor(
  `document.querySelector('[data-clinical-result]')?.getAttribute('data-clinical-result')`,
  5000,
);
report.finalPanel = await evaluate(readPanel);
report.resultText = await evaluate(
  `document.querySelector('[data-clinical-result]')?.innerText.slice(0, 1600) ?? null`,
);
report.quizPresent = await evaluate(
  `!!(document.querySelector('[data-clinical-result]')?.innerText || '').match(/mini-tekshiruv/i)`,
);
report.nextPatientButton = await evaluate(
  `!!(document.querySelector('[data-clinical-result]')?.innerText || '').match(/keyingi bemor|boshidan boshlash/i)`,
);
report.storage = await evaluate(`window.localStorage.getItem('surgimotion.clinical.progress.v1')`);
await shot('natural-result.png');

report.ok =
  report.debugReady === true &&
  report.finalPanel?.completed === true &&
  report.finalPanel?.phase === 7 &&
  report.resultCase === 'appendicitis' &&
  report.quizPresent === true &&
  report.nextPatientButton === true &&
  consoleErrors.length === 0;

console.log(JSON.stringify(report, null, 2));

ws.close();
await sleep(200);
chrome.kill();
process.exit(report.ok ? 0 : 1);
