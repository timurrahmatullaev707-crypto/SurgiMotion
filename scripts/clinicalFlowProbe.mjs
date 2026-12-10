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
      const port = typeof address === 'object' && address ? address.port : 9400;
      server.close(() => resolve(port));
    });
  });
const PORT = await freePort();
const MODE = process.argv[2] ?? 'intro';
const BASE = process.argv[3] ?? 'http://localhost:5174/';
const OUTDIR = process.argv[4] ?? `scripts/clinical-${MODE}`;
const WAIT_MS = Number(process.argv[5] ?? (MODE === 'full' ? 300000 : 45000));
const URL = MODE === 'full' ? `${BASE}?clinical=1` : BASE;
const profile = path.join(os.tmpdir(), `opencode-clinical-${PORT}`);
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

const hardStop = setTimeout(
  () => {
    console.error('probe hard timeout');
    try {
      chrome.kill();
    } catch {
      /* ignore */
    }
    process.exit(2);
  },
  MODE === 'full' ? WAIT_MS + 90000 : 150000,
);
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
    await sleep(400);
  }
  return null;
};

await send('Page.enable');
await send('Runtime.enable');
await sleep(2500);

const report = { mode: MODE, url: URL, ok: false, consoleErrors };

if (MODE === 'intro') {
  const welcome = await waitFor(
    `(() => [...document.querySelectorAll('button')].some((b) => (b.innerText || '').includes('Klinik amaliyot')))()`,
    30000,
  );
  report.welcome = !!welcome;
  if (welcome) {
    await evaluate(
      `(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').includes('Klinik amaliyot')); b && b.click(); return true; })()`,
    );
    const intro = await waitFor(`document.querySelector('[data-clinical-intro]')?.getAttribute('data-clinical-intro')`, 15000);
    report.introCase = intro;
    report.introText = await evaluate(
      `document.querySelector('[data-clinical-intro]')?.innerText.slice(0, 900) ?? null`,
    );
    report.roadmapSteps = await evaluate(
      `document.querySelector('[data-clinical-intro]')?.innerText.match(/^\\s*\\d+\\s*$/gm)?.length ?? 0`,
    );
    report.introBackground = await evaluate(`(() => {
      const el = document.querySelector('[data-clinical-intro]');
      if (!el) return null;
      const style = getComputedStyle(el);
      return { backgroundColor: style.backgroundColor, opacity: style.opacity };
    })()`);
    await shot('clinical-intro.png');

    const started = await evaluate(
      `(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').includes('Operatsiyani boshlash')); if (!b) return false; b.click(); return true; })()`,
    );
    report.started = started;
    report.appAfterClick = await waitFor(
      `(() => {
        const root = document.querySelector('[data-app-mode]');
        const intro = document.querySelector('[data-clinical-intro]');
        if (!root || intro) return null;
        return { mode: root.getAttribute('data-app-mode'), clinicalOpen: root.getAttribute('data-clinical-open'), intro: false };
      })()`,
      15000,
    );
    await sleep(4000);
    report.panel = await evaluate(`(() => {
      const el = document.querySelector('[data-procedure-status]');
      if (!el) return null;
      return {
        caseId: el.getAttribute('data-clinical-case'),
        status: el.getAttribute('data-procedure-status'),
        phase: Number(el.getAttribute('data-procedure-phase')),
        progress: Number(el.getAttribute('data-procedure-progress')),
        text: el.innerText.slice(0, 1200),
      };
    })()`);
    report.introClosed = await evaluate(`!document.querySelector('[data-clinical-intro]')`);
    report.requiredToolText = await evaluate(
      `!!document.querySelector('[data-procedure-status]')?.innerText.match(/shu asbob kerak/i)`,
    );
    report.stepOneVisible = await evaluate(
      `!!document.querySelector('[data-procedure-status]')?.innerText.match(/1-qadam/i)`,
    );
    report.futureStepsHidden = await evaluate(
      `!(document.querySelector('[data-procedure-status]')?.innerText || '').match(/[2-7]-qadam/i)`,
    );
    await shot('clinical-operation.png');
  }
  report.ok =
    report.welcome === true &&
    typeof report.introCase === 'string' &&
    report.started === true &&
    report.introClosed === true &&
    report.requiredToolText === true &&
    report.stepOneVisible === true &&
    report.futureStepsHidden === true &&
    consoleErrors.length === 0;
} else {
  report.timeline = [];
  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline) {
    const state = await evaluate(`(() => {
      const panel = document.querySelector('[data-procedure-status]');
      const result = document.querySelector('[data-clinical-result]');
      return {
        panel: panel
          ? {
              caseId: panel.getAttribute('data-clinical-case'),
              status: panel.getAttribute('data-procedure-status'),
              completed: panel.getAttribute('data-procedure-completed') === '1',
              phase: Number(panel.getAttribute('data-procedure-phase')),
              progress: Number(panel.getAttribute('data-procedure-progress')),
              held: panel.getAttribute('data-procedure-held') || null,
            }
          : null,
        result: result ? result.getAttribute('data-clinical-result') : null,
      };
    })()`);
    const last = report.timeline[report.timeline.length - 1];
    const key = state.panel ? `${state.panel.phase}:${state.panel.completed}:${state.result}` : `none:${state.result}`;
    const lastKey = last ? `${last.phase}:${last.completed}:${last.result}` : null;
    if (key !== lastKey) report.timeline.push({ t: Math.round((Date.now() - (deadline - WAIT_MS)) / 1000), ...state });
    if (state.panel?.completed && state.result) break;
    await sleep(1500);
  }
  report.finalPanel = await evaluate(`(() => {
    const el = document.querySelector('[data-procedure-status]');
    if (!el) return null;
    return {
      caseId: el.getAttribute('data-clinical-case'),
      status: el.getAttribute('data-procedure-status'),
      completed: el.getAttribute('data-procedure-completed') === '1',
      phase: Number(el.getAttribute('data-procedure-phase')),
      progress: Number(el.getAttribute('data-procedure-progress')),
      text: el.innerText.slice(0, 1400),
    };
  })()`);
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
  await shot('clinical-result.png');
  report.ok =
    report.finalPanel?.completed === true &&
    Boolean(report.resultText) &&
    report.quizPresent === true &&
    report.nextPatientButton === true &&
    consoleErrors.length === 0;
}

console.log(JSON.stringify(report, null, 2));

ws.close();
await sleep(200);
chrome.kill();
process.exit(report.ok ? 0 : 1);
