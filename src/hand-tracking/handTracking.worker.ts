/// <reference lib="webworker" />
import { LandmarkerSession } from './landmarkerSession';
import type { TrackingFrame } from '../types';

type Incoming =
  | { type: 'init'; wasmPath: string; modelPath: string; preferGpu: boolean }
  | { type: 'detect'; bitmap: ImageBitmap; timestamp: number; mirrored: boolean }
  | { type: 'close' };

type Outgoing =
  | { type: 'ready'; backend: 'GPU' | 'CPU'; message: string }
  | { type: 'error'; message: string }
  | ({ type: 'result' } & TrackingFrame);

const session = new LandmarkerSession();
const scope = self as DedicatedWorkerGlobalScope;

const post = (message: Outgoing) => scope.postMessage(message);

scope.onmessage = async (event: MessageEvent<Incoming>) => {
  const data = event.data;
  try {
    if (data.type === 'init') {
      const result = await session.init(data.wasmPath, data.modelPath, data.preferGpu);
      post({
        type: 'ready',
        backend: result.backend === 'GPU' ? 'GPU' : 'CPU',
        message: result.message,
      });
      return;
    }

    if (data.type === 'detect') {
      try {
        const frame = session.detect(data.bitmap, data.timestamp, data.mirrored);
        post({ type: 'result', ...frame });
      } finally {
        data.bitmap.close();
      }
      return;
    }

    if (data.type === 'close') {
      session.close();
      scope.close();
    }
  } catch (error) {
    post({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};

export {};
