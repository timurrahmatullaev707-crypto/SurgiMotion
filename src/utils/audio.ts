/**
 * Tiny procedural audio engine for the operating theatre.
 *
 * Every cue is synthesised locally with the Web Audio API, so there are no
 * remote assets and no autoplay policy surprises beyond the browser's normal
 * "wait for a user gesture" rule. The master switch is driven by the existing
 * `settings.sound` toggle in the header and settings panel.
 */
export type AudioCue =
  | 'pickup'
  | 'drop'
  | 'scalpel'
  | 'scissors'
  | 'clamp'
  | 'suture'
  | 'gauze'
  | 'monitor'
  | 'success'
  | 'error';

let enabled = true;
let context: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
const lastPlayed = new Map<AudioCue, number>();

const MASTER_VOLUME = 0.34;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!context) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = enabled ? MASTER_VOLUME : 0;
      master.connect(context.destination);
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    return null;
  }
}

/** Turn the whole procedural sound bed on or off (header speaker button). */
export function setAudioEnabled(value: boolean) {
  enabled = value;
  if (context && master) {
    try {
      master.gain.setTargetAtTime(value ? MASTER_VOLUME : 0, context.currentTime, 0.03);
    } catch {
      // Audio is optional.
    }
  }
}

export function isAudioEnabled() {
  return enabled;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer) return noiseBuffer;
  const length = Math.floor(ctx.sampleRate * 0.4);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 0x9e3779b9;
  for (let i = 0; i < length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 0xffffffff) * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

function tone(
  ctx: AudioContext,
  options: {
    freq: number;
    endFreq?: number;
    start: number;
    duration: number;
    gain: number;
    type?: OscillatorType;
  },
) {
  const { freq, endFreq, start, duration, gain, type = 'sine' } = options;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), start);
  if (endFreq != null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
  }
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.006);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(amp).connect(master ?? ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function noise(
  ctx: AudioContext,
  options: {
    start: number;
    duration: number;
    gain: number;
    filter: 'lowpass' | 'bandpass' | 'highpass';
    freq: number;
    q?: number;
  },
) {
  const { start, duration, gain, filter, freq, q = 1 } = options;
  const source = ctx.createBufferSource();
  source.buffer = getNoiseBuffer(ctx);
  const biquad = ctx.createBiquadFilter();
  biquad.type = filter;
  biquad.frequency.setValueAtTime(freq, start);
  biquad.Q.value = q;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(biquad).connect(amp).connect(master ?? ctx.destination);
  source.start(start);
  source.stop(start + duration + 0.02);
}

/** One short UI tone on the shared context (used by the training engine). */
export function playTone(frequency: number, duration = 0.09, type: OscillatorType = 'sine') {
  if (!enabled) return;
  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime + 0.005;
  tone(ctx, { freq: frequency, start: t, duration, gain: 0.03, type });
}

/** Play one of the short procedural cues. Safe to call from a render loop. */
export function playCue(cue: AudioCue, volume = 1) {
  if (!enabled) return;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  // Never auto-start the audio device for the background monitor beep; wait
  // until a user-gesture cue (pickup/instrument) has created the context.
  if (cue === 'monitor' && !context) return;

  const wall =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  const previous = lastPlayed.get(cue) ?? -1000;
  // Collapse duplicate cues fired by both the 3D field and the UI.
  if (wall - previous < 55) return;
  lastPlayed.set(cue, wall);

  const ctx = getContext();
  if (!ctx) return;
  const t = ctx.currentTime + 0.01;
  const v = Math.max(0.05, Math.min(1, volume));

  switch (cue) {
    case 'pickup':
      tone(ctx, { freq: 1250, start: t, duration: 0.035, gain: 0.028 * v });
      tone(ctx, { freq: 1680, start: t + 0.02, duration: 0.03, gain: 0.018 * v });
      break;
    case 'drop':
      tone(ctx, { freq: 620, endFreq: 420, start: t, duration: 0.07, gain: 0.022 * v });
      break;
    case 'scalpel':
      noise(ctx, { start: t, duration: 0.2, gain: 0.06 * v, filter: 'bandpass', freq: 1650, q: 0.7 });
      noise(ctx, { start: t + 0.07, duration: 0.13, gain: 0.035 * v, filter: 'highpass', freq: 2600, q: 0.5 });
      tone(ctx, { freq: 310, endFreq: 260, start: t, duration: 0.16, gain: 0.018 * v, type: 'triangle' });
      break;
    case 'scissors':
      for (let i = 0; i < 2; i++) {
        const at = t + i * 0.075;
        noise(ctx, { start: at, duration: 0.045, gain: 0.045 * v, filter: 'bandpass', freq: 2400, q: 1.1 });
        tone(ctx, { freq: 1900, endFreq: 1450, start: at, duration: 0.04, gain: 0.025 * v, type: 'triangle' });
      }
      break;
    case 'clamp':
      tone(ctx, { freq: 2100, endFreq: 1500, start: t, duration: 0.04, gain: 0.028 * v, type: 'square' });
      noise(ctx, { start: t + 0.045, duration: 0.035, gain: 0.05 * v, filter: 'bandpass', freq: 1200, q: 1.4 });
      break;
    case 'suture':
      noise(ctx, { start: t, duration: 0.16, gain: 0.022 * v, filter: 'highpass', freq: 2200, q: 0.6 });
      tone(ctx, { freq: 540, start: t + 0.02, duration: 0.09, gain: 0.02 * v });
      break;
    case 'gauze':
      noise(ctx, { start: t, duration: 0.32, gain: 0.04 * v, filter: 'lowpass', freq: 760, q: 0.4 });
      break;
    case 'monitor':
      tone(ctx, { freq: 880, start: t, duration: 0.045, gain: 0.02 * v });
      break;
    case 'success':
      tone(ctx, { freq: 660, start: t, duration: 0.11, gain: 0.03 * v });
      tone(ctx, { freq: 880, start: t + 0.09, duration: 0.13, gain: 0.03 * v });
      tone(ctx, { freq: 1320, start: t + 0.19, duration: 0.16, gain: 0.024 * v });
      break;
    case 'error':
      tone(ctx, { freq: 168, endFreq: 96, start: t, duration: 0.32, gain: 0.05 * v, type: 'sawtooth' });
      tone(ctx, { freq: 90, start: t + 0.06, duration: 0.24, gain: 0.03 * v, type: 'square' });
      break;
    default:
      break;
  }
}
