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
      const port = typeof address === 'object' && address ? address.port : 9600;
      server.close(() => resolve(port));
    });
  });
const PORT = await freePort();
const BASE = process.argv[2] ?? 'http://localhost:5174/';
const OUTDIR = process.argv[3] ?? 'scripts/clinical-rotation';
const URL = `${BASE}?clinical=1`;
const profile = path.join(os.tmpdir(), `opencode-clinical-rotation-${PORT}`);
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
await waitFor(`window.__clinicalStore`, 20000);

report.completedAll = await evaluate(`(() => {
  const store = window.__clinicalStore;
  if (!store) return null;
  const ids = ['appendicitis', 'cholecystitis', 'bowel_obstruction', 'perforated_ulcer', 'inguinal_hernia'];
  for (const id of ids) {
    store.startCase(id);
    store.markActiveCaseComplete();
  }
  return {
    completed: store.getCompletedCaseIds(),
    next: store.getRecommendedCaseId(),
    active: store.getProcedureSnapshot().caseId,
  };
})()`);
report.storageFull = await evaluate(
  `window.localStorage.getItem('surgimotion.clinical.progress.v1')`,
);

report.resultShown = await evaluate(`(() => {
  const store = window.__clinicalStore;
  if (!store) return false;
  store.updateProcedure({
    phaseIndex: 7,
    progress: 100,
    heldId: null,
    heldLabel: null,
    status: 'complete',
    completed: true,
    message: 'Operatsiya muvaffaqiyatli yakunlandi. Bemor barqaror.',
  });
  return true;
})()`);
report.allDoneText = await waitFor(
  `(() => {
    const root = document.querySelector('[data-clinical-result]');
    return root && /Barcha 5 holat yakunlandi/.test(root.innerText) ? root.innerText.slice(0, 1200) : null;
  })()`,
  15000,
);
report.restartButton = await evaluate(
  `!!(document.querySelector('[data-clinical-result]')?.innerText || '').match(/Boshidan boshlash/)`,
);
await shot('all-done.png');

report.restartClicked = await evaluate(`(() => {
  const root = document.querySelector('[data-clinical-result]');
  const b = root ? [...root.querySelectorAll('button')].find((x) => (x.innerText || '').includes('Boshidan boshlash')) : null;
  if (!b) return false;
  b.click();
  return true;
})()`);
report.restartIntro = await waitFor(
  `document.querySelector('[data-clinical-intro]')?.getAttribute('data-clinical-intro')`,
  15000,
);
report.restartIntroText = await evaluate(
  `document.querySelector('[data-clinical-intro]')?.innerText.slice(0, 120) ?? null`,
);
report.storageRestarted = await evaluate(
  `window.localStorage.getItem('surgimotion.clinical.progress.v1')`,
);
await shot('restarted.png');

report.ok =
  report.completedAll?.next === null &&
  report.completedAll?.completed?.length === 5 &&
  Boolean(report.allDoneText) &&
  report.restartButton === true &&
  report.restartIntro === 'appendicitis' &&
  report.storageRestarted === '{"activeCaseId":"appendicitis","completed":[]}' &&
  consoleErrors.length === 0;

console.log(JSON.stringify(report, null, 2));

ws.close();
await sleep(200);
chrome.kill();
process.exit(report.ok ? 0 : 1);
