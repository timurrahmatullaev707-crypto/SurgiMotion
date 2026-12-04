import { useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import type { CameraStatus, TrackingFrame } from '../../types';
import { SIDE_LABELS, SIDE_SHORT } from '../../data/training';

const CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

interface Props {
  videoRef: MutableRefObject<HTMLVideoElement | null>;
  frameRef: MutableRefObject<TrackingFrame | null>;
  status: CameraStatus;
  mirrored: boolean;
  compact?: boolean;
  showGuideZones?: boolean;
}

export function CameraPreview({
  videoRef,
  frameRef,
  status,
  mirrored,
  compact = false,
  showGuideZones = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    const W = 480;
    const H = 270;
    const render = () => {
      raf = requestAnimationFrame(render);
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, W, H);
      if (video.readyState >= 2 && video.videoWidth > 0) {
        ctx.save();
        if (mirrored) {
          ctx.translate(W, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(video, 0, 0, W, H);
        ctx.restore();
      } else {
        ctx.fillStyle = '#07121f';
        ctx.fillRect(0, 0, W, H);
      }

      // Subtle medical reticle grid
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.1)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= W; x += W / 8) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 0; y <= H; y += H / 6) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      if (showGuideZones) {
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.strokeRect(W * 0.14, H * 0.24, W * 0.3, H * 0.56);
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.45)';
        ctx.strokeRect(W * 0.56, H * 0.24, W * 0.3, H * 0.56);
        ctx.fillStyle = 'rgba(186, 230, 253, 0.7)';
        ctx.font = '600 10px Inter, sans-serif';
        ctx.fillText('CHAP QO‘L', W * 0.22, H * 0.21);
        ctx.fillStyle = 'rgba(221, 214, 254, 0.7)';
        ctx.fillText('O‘NG QO‘L', W * 0.64, H * 0.21);
        ctx.restore();
      }

      const frame = frameRef.current;
      if (frame && performance.now() - frame.receivedAt < 400) {
        for (const hand of frame.hands) {
          const color = hand.side === 'Left' ? '#38bdf8' : '#c4b5fd';
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.globalAlpha = 0.88;
          for (const [a, b] of CONNECTIONS) {
            ctx.beginPath();
            ctx.moveTo(hand.landmarks[a].x * W, hand.landmarks[a].y * H);
            ctx.lineTo(hand.landmarks[b].x * W, hand.landmarks[b].y * H);
            ctx.stroke();
          }
          for (let i = 0; i < hand.landmarks.length; i++) {
            const point = hand.landmarks[i];
            ctx.beginPath();
            ctx.arc(point.x * W, point.y * H, i === 4 || i === 8 ? 3.5 : 2.3, 0, Math.PI * 2);
            ctx.fillStyle = i === 4 || i === 8 ? color : '#ffffff';
            ctx.fill();
          }
          const thumb = hand.landmarks[4];
          const index = hand.landmarks[8];
          const pinch = Math.hypot(thumb.x - index.x, thumb.y - index.y);
          ctx.beginPath();
          ctx.moveTo(thumb.x * W, thumb.y * H);
          ctx.lineTo(index.x * W, index.y * H);
          ctx.strokeStyle = pinch < 0.065 ? '#4ade80' : '#f472b6';
          ctx.lineWidth = 3;
          ctx.stroke();

          // Readable side tag next to wrist
          const wrist = hand.landmarks[0];
          const tx = Math.min(W - 52, Math.max(8, wrist.x * W - 20));
          const ty = Math.min(H - 12, Math.max(18, wrist.y * H + 18));
          ctx.fillStyle = 'rgba(4, 9, 21, 0.78)';
          ctx.fillRect(tx - 4, ty - 11, 44, 15);
          ctx.fillStyle = color;
          ctx.font = '700 10px Inter, sans-serif';
          ctx.fillText(SIDE_SHORT[hand.side], tx, ty);
        }
        ctx.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [frameRef, mirrored, showGuideZones, videoRef]);

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-white/10 bg-ink-950/80 shadow-glass ${compact ? 'aspect-video' : 'aspect-video'}`}>
      <canvas ref={canvasRef} width={480} height={270} className="h-full w-full object-cover" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-950/75 via-transparent to-ink-950/25" />
      <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
        <span
          className={`h-2 w-2 rounded-full ${
            status.state === 'ready' ? 'animate-pulse bg-emerald-400' : status.state === 'requesting' ? 'animate-pulse bg-amber-400' : 'bg-slate-500'
          }`}
        />
        <span className="font-mono text-[10px] uppercase tracking-widest text-white/80">
          {status.state === 'ready' ? `JONLI · ${status.fps} FPS` : status.state === 'requesting' ? 'YUKLANMOQDA' : 'KAMERA O‘CHIQ'}
        </span>
      </div>
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {(['Left', 'Right'] as const).map((side) => {
            const detected = status.state === 'ready' && status.presentHands[side];
            return (
              <span
                key={side}
                className={`rounded-md border px-2 py-1 text-[10px] font-semibold backdrop-blur ${
                  detected
                    ? side === 'Left'
                      ? 'border-sky-400/50 bg-sky-400/20 text-sky-200'
                      : 'border-violet-400/50 bg-violet-400/20 text-violet-200'
                    : 'border-white/10 bg-black/50 text-white/45'
                }`}
              >
                {SIDE_LABELS[side]} {detected ? '✓' : '—'}
              </span>
            );
          })}
        </div>
        <span className="font-mono text-[10px] text-white/60">{status.inferenceMs.toFixed(0)} ms</span>
      </div>
    </div>
  );
}
