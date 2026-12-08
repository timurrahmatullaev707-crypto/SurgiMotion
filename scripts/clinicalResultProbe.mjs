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
      const port = typeof address === 'object' && address ? address.port : 9500;
      server.close(() => resolve(port));
    });
  });
const PORT = await freePort();
const BASE = process.argv[2] ?? 'http://localhost:5174/';
const OUTDIR = process.argv[3] ?? 'scripts/clinical-result';
const URL = `${BASE}?clinical=1`;
const profile = path.join(os.tmpdir(), `opencode-clinical-result-${PORT}`);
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
const evaluate = async (expression, awaitPromise = false) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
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
    await sleep(350);
  }
  return null;
};

await send('Page.enable');
await send('Runtime.enable');
await sleep(2500);

const report = { url: URL, ok: false, consoleErrors };
report.panelBefore = await waitFor(`document.querySelector('[data-procedure-status]')?.getAttribute('data-procedure-status')`, 30000);

// Fast-forward the active case in the real store module used by the app. This
// exercises the completion subscription, report and quiz without waiting for
// the full seven-step demonstration.
report.forward = await evaluate(
  `(() => {
    const store = window.__clinicalStore;
    if (!store) return null;
    store.updateProcedure({
      phaseIndex: 7,
      progress: 100,
      heldId: null,
      heldLabel: null,
      status: 'complete',
      completed: true,
      message: 'Operatsiya muvaffaqiyatli yakunlandi. Bemor barqaror.',
    });
    return { caseId: store.getProcedureSnapshot().caseId, completed: store.getProcedureSnapshot().completed };
  })()`,
);
report.resultCase = await waitFor(
  `document.querySelector('[data-clinical-result]')?.getAttribute('data-clinical-result')`,
  15000,
);
report.resultText = await evaluate(
  `document.querySelector('[data-clinical-result]')?.innerText.slice(0, 2000) ?? null`,
);
report.storageAfterComplete = await evaluate(
  `window.localStorage.getItem('surgimotion.clinical.progress.v1')`,
);
await shot('result-overview.png');

// Answer both quiz questions correctly.
const quiz = [
  { option: 'Shoshilinch appendektomiya', pick: 1 },
  { option: 'Qisqich va bog‘lash', pick: 2 },
];
report.quizSteps = [];
for (let i = 0; i < 2; i++) {
  const clicked = await evaluate(
    `(() => {
      const root = document.querySelector('[data-clinical-result]');
      if (!root) return false;
      const buttons = [...root.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
      const option = buttons.find((b) => (b.innerText || '').includes(${JSON.stringify(quiz[i].option)}));
      if (!option) return false;
      option.click();
      return true;
    })()`,
  );
  await sleep(600);
  const feedback = await evaluate(`(() => {
    const root = document.querySelector('[data-clinical-result]');
    return root ? root.innerText.slice(-500) : null;
  })()`);
  report.quizSteps.push({ clicked, feedback });
  await shot(`quiz-${i + 1}.png`);
  const advanced = await evaluate(
    `(() => {
      const root = document.querySelector('[data-clinical-result]');
      if (!root) return false;
      const b = [...root.querySelectorAll('button')].find((x) => (x.innerText || '').includes(${JSON.stringify(i === 0 ? 'Keyingisi' : 'Yakunlash')}));
      if (!b) return false;
      b.click();
      return true;
    })()`,
  );
  report.quizSteps[report.quizSteps.length - 1].advanced = advanced;
  await sleep(600);
}
report.quizSummary = await evaluate(
  `document.querySelector('[data-clinical-result]')?.innerText.match(/\\d+\\/2 to‘g‘ri javob/)?.[0] ?? null`,
);
report.nextButton = await evaluate(`(() => {
  const root = document.querySelector('[data-clinical-result]');
  return root ? !!(root.innerText || '').match(/Keyingi bemor/) : false;
})()`);

// Move to the next patient and check the rotation picked a different disease.
report.nextClicked = await evaluate(`(() => {
  const root = document.querySelector('[data-clinical-result]');
  const b = root ? [...root.querySelectorAll('button')].find((x) => (x.innerText || '').includes('Keyingi bemor')) : null;
  if (!b) return false;
  b.click();
  return true;
})()`);
report.nextIntroCase = await waitFor(
  `document.querySelector('[data-clinical-intro]')?.getAttribute('data-clinical-intro')`,
  15000,
);
report.nextIntroText = await evaluate(
  `document.querySelector('[data-clinical-intro]')?.innerText.slice(0, 240) ?? null`,
);
report.storageAfterNext = await evaluate(
  `window.localStorage.getItem('surgimotion.clinical.progress.v1')`,
);
await shot('next-case-intro.png');

report.ok =
  report.resultCase === 'appendicitis' &&
  report.nextIntroCase === 'cholecystitis' &&
  report.quizSummary === '2/2 to‘g‘ri javob' &&
  report.nextButton === true &&
  consoleErrors.length === 0;

console.log(JSON.stringify(report, null, 2));

ws.close();
await sleep(200);
chrome.kill();
process.exit(report.ok ? 0 : 1);
