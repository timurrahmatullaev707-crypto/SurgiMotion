import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9200 + Math.floor(Math.random() * 90);
const URL = process.argv[2] ?? 'http://localhost:5174/?demo=1';
const OUTDIR = process.argv[3] ?? 'scripts/coord-check';
const RUN_MS = Number(process.argv[4] ?? 70000);
const profile = path.join(os.tmpdir(), `opencode-visual-${PORT}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WIN = process.env.PROBE_WIN ?? '1600,900';
const NO_SHOTS = process.env.PROBE_NOSHOT === '1';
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
  if (NO_SHOTS) return;
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(OUTDIR, name), Buffer.from(shot.data, 'base64'));
}

await send('Page.enable');
await send('Runtime.enable');

// Wait for the 3D scene and the dev introspection hook.
let ready = false;
for (let i = 0; i < 120; i++) {
  ready = await evaluate(
    `!!(document.querySelector('canvas') && typeof window.__surgicalDebug === 'function')`,
  );
  if (ready) break;
  await sleep(500);
}
console.log('ready:', ready);

const start = Date.now();
let holdRecord = null;
let workingRecord = null;
let assistRecord = null;
let armingRecord = null;
let shotHeld = false;
let shotWorking = false;
let shotAssist = false;
let shotArming = false;
let lastLogAt = 0;
let lastPhase = -1;
const assistTools = new Set();
const assistPhases = [];

while (Date.now() - start < RUN_MS) {
  const data = await evaluate(
    `(() => {
      if (typeof window.__surgicalDebug !== 'function') return null;
      const d = window.__surgicalDebug();
      const held = d.instruments.filter((i) => i.heldBy);
      return {
        phase: d.phase,
        progress: Math.round(d.progress),
        completed: d.completed,
        procedureHeldId: d.procedureHeldId,
        phaseInstrument: d.phaseInstrument,
        heldInstrument: d.heldInstrument,
        assist: d.assist,
        arming: d.arming,
        focus: d.focus,
        camera: typeof window.__surgicalCamera === 'function' ? window.__surgicalCamera() : null,
        seat: d.seat,
        held: held.map((i) => ({ id: i.id, by: i.heldBy, tip: i.tip, grip: i.grip, position: i.position })),
        hands: d.hands.map((h) => ({
          side: h.side,
          present: h.present,
          pinchClosed: h.pinchClosed,
          position: h.position.map((v) => Number(v.toFixed(3))),
          pinchPoint: h.pinchPoint.map((v) => Number(v.toFixed(3))),
          gripForward: h.gripForward.map((v) => Number(v.toFixed(3))),
          palmNormal: h.palmNormal.map((v) => Number(v.toFixed(3))),
        })),
      };
    })()`,
  );
  if (data) {
    if (!holdRecord && data.held.length) {
      holdRecord = data;
      await screenshot('visual-held.png');
      shotHeld = true;
      console.log('first hold:', JSON.stringify(data));
    }
    if (!workingRecord && data.progress > 30) {
      workingRecord = data;
      await screenshot('visual-working.png');
      shotWorking = true;
      console.log(`working phase ${data.phase} progress ${data.progress}`);
      console.log(JSON.stringify(data.held));
    }
    if (!armingRecord && data.arming && data.arming.progress > 0.15) {
      armingRecord = data;
      await screenshot('visual-arming.png');
      shotArming = true;
      console.log('arming:', JSON.stringify(data.arming));
    }
    if (!assistRecord && data.assist && data.assist.progress > 0.35) {
      assistRecord = data;
      await screenshot('visual-assist.png');
      shotAssist = true;
      console.log('assist:', JSON.stringify(data.assist));
      console.log('focus:', JSON.stringify(data.focus));
      console.log('camera:', JSON.stringify(data.camera));
    }
    if (data.assist) {
      assistTools.add(data.assist.toolId);
      const key = `${data.phase}:${data.assist.toolId}`;
      if (!assistPhases.includes(key)) {
        assistPhases.push(key);
        console.log(`assist-phase ${key} start`);
      }
    }
    if (data.phase !== lastPhase || Date.now() - lastLogAt > 2000) {
      lastPhase = data.phase;
      lastLogAt = Date.now();
      const info = data.held[0];
      const right = data.hands[1];
      const seatR = data.seat?.Right;
      const seatText = seatR
        ? ` seat(dt=${seatR[1].toFixed(3)} tgt=${seatR.slice(2, 5).map((v) => v.toFixed(2)).join(',')} pos=${seatR.slice(5, 8).map((v) => v.toFixed(2)).join(',')} anc=${seatR.slice(8, 11).map((v) => v.toFixed(2)).join(',')})`
        : '';
      console.log(
        `t=${((Date.now() - start) / 1000).toFixed(1)}s phase=${data.phase}(${data.phaseInstrument}) ` +
          `progress=${data.progress} held=${info?.id ?? 'none'} procHeld=${data.procedureHeldId ?? 'none'} ` +
          `tip=${info ? info.tip.map((v) => v.toFixed(2)).join(',') : '-'} ` +
          `hand=(${right.position.map((v) => v.toFixed(2)).join(',')}) ` +
          `pinch=(${right.pinchPoint.map((v) => v.toFixed(2)).join(',')}) pinched=${right.pinchClosed}` +
          seatText,
      );
    }
    if (data.completed) {
      console.log('completed at', ((Date.now() - start) / 1000).toFixed(1), 's');
      break;
    }
  }
  await sleep(400);
}

const finalState = await evaluate(
  `(() => { if (typeof window.__surgicalDebug !== 'function') return null; const d = window.__surgicalDebug(); return { phase: d.phase, progress: Math.round(d.progress), completed: d.completed, held: d.heldInstrument }; })()`,
);
console.log('final state:', JSON.stringify(finalState));

await screenshot('visual-final.png');
console.log('screenshots:', { shotHeld, shotWorking, shotArming, shotAssist, final: true });
console.log('arming seen:', !!armingRecord);
console.log('assist tools:', JSON.stringify([...assistTools]));
console.log('assist phases:', JSON.stringify(assistPhases));
console.log('console errors:', JSON.stringify(consoleErrors.slice(0, 12)));

ws.close();
await sleep(200);
chrome.kill();
process.exit(0);
