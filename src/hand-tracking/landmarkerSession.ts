import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { HandDetection, HandSide, TrackingBackend, TrackingFrame } from '../types';

export interface InitResult {
  backend: TrackingBackend;
  message: string;
}

/**
 * Thin wrapper around MediaPipe Tasks Vision HandLandmarker.
 * Used both inside the Web Worker and as the main-thread fallback, so both
 * paths produce exactly the same normalized data structure.
 */
export class LandmarkerSession {
  private landmarker: HandLandmarker | null = null;
  private backend: TrackingBackend = 'none';
  private lastVideoTime = -1;
  private blobLoaderUrl: string | null = null;

  async init(wasmPath: string, modelPath: string, preferGpu = true): Promise<InitResult> {
    const fileset = await FilesetResolver.forVisionTasks(wasmPath);

    // In Vite ES-module Workers, importing a JS file under /public triggers Vite's
    // transform-middleware error. Fetching it into a Blob URL works identically in dev & prod.
    if (typeof document === 'undefined' && typeof fileset.wasmLoaderPath === 'string' && !fileset.wasmLoaderPath.startsWith('blob:')) {
      const response = await fetch(fileset.wasmLoaderPath);
      if (!response.ok) {
        throw new Error(`WASM yuklovchi fayli topilmadi: ${fileset.wasmLoaderPath}`);
      }
      const source = await response.text();
      this.blobLoaderUrl = URL.createObjectURL(new Blob([source], { type: 'application/javascript' }));
      fileset.wasmLoaderPath = this.blobLoaderUrl;
    }

    const errors: string[] = [];

    if (preferGpu) {
      try {
        this.landmarker = await HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: modelPath, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
        this.backend = 'GPU';
        return { backend: 'GPU', message: 'GPU tezlatgich bilan ishga tushdi' };
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error));
      }
    }

    this.landmarker = await HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: modelPath, delegate: 'CPU' },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    this.backend = 'CPU';
    return {
      backend: 'CPU',
      message: errors.length ? `GPU ishlamadi, CPU rejimiga o‘tildi: ${errors[0]}` : 'CPU rejimida ishga tushdi',
    };
  }

  getBackend(): TrackingBackend {
    return this.backend;
  }

  /**
   * Expects an image already oriented to match the user's screen view
   * (flipped horizontally when `mirrored` is enabled in front-camera mode).
   * Since MediaPipe's handedness classifier expects raw unflipped selfie-camera input,
   * we invert the returned label when the capture frame was horizontally mirrored.
   */
  detect(image: ImageBitmap | HTMLVideoElement | HTMLCanvasElement, timestamp: number, mirrored = true): TrackingFrame {
    if (!this.landmarker) throw new Error('Hand Landmarker ishga tushirilmagan');
    const started = performance.now();
    const result = this.landmarker.detectForVideo(image, timestamp);
    const hands: HandDetection[] = [];

    for (let i = 0; i < result.landmarks.length; i++) {
      const landmarks = result.landmarks[i].map((p) => ({ x: p.x, y: p.y, z: p.z }));
      if (landmarks.length !== 21) continue;
      const worldLandmarks = result.worldLandmarks?.[i]?.map((p) => ({ x: p.x, y: p.y, z: p.z }));
      const label = result.handedness[i]?.[0]?.categoryName;
      const score = result.handedness[i]?.[0]?.score ?? 0;
      const isRight = mirrored ? label === 'Left' : label === 'Right';
      const side: HandSide = isRight ? 'Right' : 'Left';
      hands.push({ side, score, landmarks, worldLandmarks });
    }

    // Resolve rare duplicate labels by screen-horizontal position (left < right).
    if (hands.length === 2 && hands[0].side === hands[1].side) {
      const [left, right] = hands[0].landmarks[9].x < hands[1].landmarks[9].x ? [hands[0], hands[1]] : [hands[1], hands[0]];
      left.side = 'Left';
      right.side = 'Right';
    }

    this.lastVideoTime = timestamp;
    return { timestamp, receivedAt: 0, hands, inferenceMs: performance.now() - started };
  }

  getLastVideoTime() {
    return this.lastVideoTime;
  }

  close() {
    this.landmarker?.close();
    this.landmarker = null;
    if (this.blobLoaderUrl) {
      URL.revokeObjectURL(this.blobLoaderUrl);
      this.blobLoaderUrl = null;
    }
  }
}
