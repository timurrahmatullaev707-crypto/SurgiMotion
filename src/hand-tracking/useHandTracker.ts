import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { CameraStatus, TrackingFrame } from '../types';
import { LandmarkerSession } from './landmarkerSession';

const WASM_PATH = '/wasm';
const MODEL_PATH = '/models/hand_landmarker.task';
const FRAME_INTERVAL = 1000 / 30;
const CAPTURE_WIDTH = 640;
const CAPTURE_HEIGHT = 360;

const initialStatus: CameraStatus = {
  state: 'idle',
  message: 'Kamera o‘chirilgan',
  fps: 0,
  inferenceMs: 0,
  backend: 'none',
  handsSeen: 0,
  presentHands: { Left: false, Right: false },
};

interface Options {
  videoRef: MutableRefObject<HTMLVideoElement | null>;
  mirrored: boolean;
  onFirstHands?: () => void;
}

export function useHandTracker({ videoRef, mirrored, onFirstHands }: Options) {
  const frameRef = useRef<TrackingFrame | null>(null);
  const [status, setStatus] = useState<CameraStatus>(initialStatus);

  const streamRef = useRef<MediaStream | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const sessionRef = useRef<LandmarkerSession | null>(null);
  const rafRef = useRef(0);
  const runningRef = useRef(false);
  const sessionTokenRef = useRef(0);
  const busyRef = useRef(false);
  const offscreenCanvasRef = useRef<OffscreenCanvas | null>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastVideoTimeRef = useRef(-1);
  const timestampRef = useRef(0);
  const fpsRef = useRef({ count: 0, started: 0, value: 0, inference: 0, lastUiPush: 0 });
  const firstHandsRef = useRef(false);
  const mirroredRef = useRef(mirrored);
  const onFirstHandsRef = useRef(onFirstHands);

  useEffect(() => {
    mirroredRef.current = mirrored;
  }, [mirrored]);
  useEffect(() => {
    onFirstHandsRef.current = onFirstHands;
  }, [onFirstHands]);

  const handleFrame = useCallback((frame: TrackingFrame) => {
    const now = performance.now();
    frame.receivedAt = now;
    frameRef.current = frame;

    const hasLeft = frame.hands.some((h) => h.side === 'Left');
    const hasRight = frame.hands.some((h) => h.side === 'Right');

    const fps = fpsRef.current;
    fps.count += 1;
    fps.inference = frame.inferenceMs;

    if (now - fps.started >= 1000) {
      fps.value = Math.round((fps.count * 1000) / (now - fps.started));
      fps.count = 0;
      fps.started = now;
    }

    if (now - fps.lastUiPush >= 160) {
      fps.lastUiPush = now;
      setStatus((prev) => {
        if (prev.state !== 'ready') return prev;
        if (
          prev.fps === fps.value &&
          prev.handsSeen === frame.hands.length &&
          prev.presentHands.Left === hasLeft &&
          prev.presentHands.Right === hasRight &&
          Math.abs(prev.inferenceMs - Math.round(fps.inference)) < 2
        ) {
          return prev;
        }
        return {
          ...prev,
          fps: fps.value,
          inferenceMs: Math.round(fps.inference),
          handsSeen: frame.hands.length,
          presentHands: { Left: hasLeft, Right: hasRight },
        };
      });
    }

    if (!firstHandsRef.current && hasLeft && hasRight) {
      firstHandsRef.current = true;
      onFirstHandsRef.current?.();
    }
  }, []);

  const cleanupResources = useCallback(() => {
    runningRef.current = false;
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    workerRef.current?.postMessage({ type: 'close' });
    workerRef.current?.terminate();
    workerRef.current = null;
    sessionRef.current?.close();
    sessionRef.current = null;
    frameRef.current = null;
    busyRef.current = false;
    lastVideoTimeRef.current = -1;
    firstHandsRef.current = false;
    const video = videoRef.current;
    if (video) video.srcObject = null;
  }, [videoRef]);

  const stop = useCallback(() => {
    sessionTokenRef.current += 1;
    cleanupResources();
    setStatus(initialStatus);
  }, [cleanupResources]);

  const start = useCallback(async () => {
    if (runningRef.current) return;
    const token = ++sessionTokenRef.current;
    setStatus({ ...initialStatus, state: 'requesting', message: 'Kamera ruxsati so‘ralmoqda…' });

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setStatus({
        ...initialStatus,
        state: 'error',
        message: 'Kamera faqat HTTPS yoki localhost manzilida ishlaydi. Ilovani localhost orqali oching.',
      });
      return;
    }

    let stream: MediaStream;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Bu brauzer kamerani qo‘llab-quvvatlamaydi');
      }
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 60 },
        },
        audio: false,
      });
    } catch (error) {
      if (token !== sessionTokenRef.current) return;
      const name = error instanceof DOMException ? error.name : '';
      const denied = name === 'NotAllowedError' || name === 'SecurityError';
      setStatus({
        ...initialStatus,
        state: denied ? 'denied' : 'error',
        message: denied
          ? 'Kamera ruxsati berilmadi. Brauzer manzil satridagi kamera ikonasidan ruxsat bering.'
          : `Kameraga ulanib bo‘lmadi: ${error instanceof Error ? error.message : String(error)}`,
      });
      return;
    }

    if (token !== sessionTokenRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    streamRef.current = stream;
    const video = videoRef.current;
    if (!video) {
      cleanupResources();
      setStatus({ ...initialStatus, state: 'error', message: 'Video elementi topilmadi' });
      return;
    }
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    try {
      await video.play();
    } catch {
      // Autoplay may wait for a user gesture; the capture loop still works.
    }

    stream.getVideoTracks().forEach((track) => {
      track.addEventListener('ended', () => {
        if (token === sessionTokenRef.current && runningRef.current) {
          cleanupResources();
          setStatus({ ...initialStatus, state: 'error', message: 'Kamera o‘chirildi yoki boshqa ilovaga o‘tdi' });
        }
      });
    });

    runningRef.current = true;
    firstHandsRef.current = false;
    fpsRef.current = { count: 0, started: performance.now(), value: 0, inference: 0, lastUiPush: 0 };
    setStatus({ ...initialStatus, state: 'requesting', message: 'Qo‘l aniqlash modeli yuklanmoqda…' });

    let backend: 'GPU' | 'CPU' | 'main' = 'CPU';
    let backendMessage = '';
    let worker: Worker | null = null;

    try {
      worker = new Worker(new URL('./handTracking.worker.ts', import.meta.url), { type: 'module' });
      const ready = await new Promise<{ backend: 'GPU' | 'CPU'; message: string }>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('Ishchi oqim kutish vaqti tugadi')), 20000);
        worker!.onmessage = (event: MessageEvent) => {
          const data = event.data as { type: string; backend?: 'GPU' | 'CPU'; message?: string };
          if (data.type === 'ready') {
            window.clearTimeout(timer);
            resolve({ backend: data.backend!, message: data.message! });
          } else if (data.type === 'error') {
            window.clearTimeout(timer);
            reject(new Error(data.message ?? 'Ishchi oqim xatosi'));
          }
        };
        worker!.onerror = (event) => {
          window.clearTimeout(timer);
          reject(new Error(event.message || 'Ishchi oqim ishga tushmadi'));
        };
        worker!.postMessage({ type: 'init', wasmPath: WASM_PATH, modelPath: MODEL_PATH, preferGpu: true });
      });
      if (token !== sessionTokenRef.current) {
        worker.postMessage({ type: 'close' });
        worker.terminate();
        return;
      }
      backend = ready.backend;
      backendMessage = ready.message;
      worker.onmessage = (event: MessageEvent) => {
        const data = event.data as { type: string } & TrackingFrame;
        if (data.type === 'result') {
          busyRef.current = false;
          handleFrame({ ...data, receivedAt: performance.now() });
        } else if (data.type === 'error') {
          busyRef.current = false;
          console.warn('[SurgiMotion] worker detect error:', data);
        }
      };
      workerRef.current = worker;
    } catch (error) {
      worker?.terminate();
      worker = null;
      workerRef.current = null;
      if (token !== sessionTokenRef.current) return;
      try {
        const session = new LandmarkerSession();
        const result = await session.init(WASM_PATH, MODEL_PATH, true);
        if (token !== sessionTokenRef.current) {
          session.close();
          return;
        }
        sessionRef.current = session;
        backend = 'main';
        backendMessage = `Asosiy oqimga zaxira o‘tildi: ${result.message}`;
        console.warn('[SurgiMotion] worker unavailable, using main thread:', error);
      } catch (fallbackError) {
        if (token !== sessionTokenRef.current) return;
        cleanupResources();
        setStatus({
          ...initialStatus,
          state: 'error',
          message: `Qo‘l aniqlash modeli yuklanmadi: ${fallbackError instanceof Error ? fallbackError.message : String(fallbackError)}`,
        });
        return;
      }
    }

    if (token !== sessionTokenRef.current || !runningRef.current) return;
    setStatus({
      ...initialStatus,
      state: 'ready',
      backend,
      message: backendMessage || 'Kamera tayyor. Ikkala qo‘lingizni ko‘rsating.',
    });

    const drawCaptureFrame = (
      ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
      source: HTMLVideoElement,
    ) => {
      ctx.save();
      if (mirroredRef.current) {
        ctx.translate(CAPTURE_WIDTH, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(source, 0, 0, CAPTURE_WIDTH, CAPTURE_HEIGHT);
      ctx.restore();
    };

    const loop = () => {
      if (!runningRef.current || token !== sessionTokenRef.current) return;
      rafRef.current = requestAnimationFrame(loop);
      const currentVideo = videoRef.current;
      if (!currentVideo || currentVideo.readyState < 2 || busyRef.current) return;
      if (currentVideo.currentTime === lastVideoTimeRef.current) return;
      if (performance.now() - timestampRef.current < FRAME_INTERVAL) return;

      lastVideoTimeRef.current = currentVideo.currentTime;
      timestampRef.current = performance.now();
      busyRef.current = true;

      if (workerRef.current) {
        if (!offscreenCanvasRef.current) {
          offscreenCanvasRef.current = new OffscreenCanvas(CAPTURE_WIDTH, CAPTURE_HEIGHT);
        }
        const ctx = offscreenCanvasRef.current.getContext('2d', { willReadFrequently: false });
        if (!ctx) {
          busyRef.current = false;
          return;
        }
        drawCaptureFrame(ctx, currentVideo);
        const bitmap = offscreenCanvasRef.current.transferToImageBitmap();
        workerRef.current.postMessage(
          { type: 'detect', bitmap, timestamp: timestampRef.current, mirrored: mirroredRef.current },
          [bitmap],
        );
      } else if (sessionRef.current) {
        try {
          if (!fallbackCanvasRef.current) {
            const canvas = document.createElement('canvas');
            canvas.width = CAPTURE_WIDTH;
            canvas.height = CAPTURE_HEIGHT;
            fallbackCanvasRef.current = canvas;
          }
          const ctx = fallbackCanvasRef.current.getContext('2d');
          if (!ctx) {
            busyRef.current = false;
            return;
          }
          drawCaptureFrame(ctx, currentVideo);
          const frame = sessionRef.current.detect(fallbackCanvasRef.current, timestampRef.current, mirroredRef.current);
          busyRef.current = false;
          handleFrame(frame);
        } catch (error) {
          busyRef.current = false;
          console.warn('[SurgiMotion] detect error:', error);
        }
      } else {
        busyRef.current = false;
      }
    };
    rafRef.current = requestAnimationFrame(loop);
  }, [cleanupResources, handleFrame, videoRef]);

  useEffect(() => () => cleanupResources(), [cleanupResources]);

  return { frameRef, status, start, stop };
}
