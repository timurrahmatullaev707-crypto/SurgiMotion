import { motion } from 'framer-motion';
import { ArrowRight, Cpu, Gauge, Hand, Radio, ShieldCheck, Zap } from 'lucide-react';
import type { MutableRefObject } from 'react';
import type { CameraStatus, HandSide, ToolKind, TrackingFrame, UISnapshot, WorkspaceModule } from '../../types';
import { KEY_HINTS, SIDE_LABELS, SIDE_SHORT, TOOL_LABELS, TOOL_OPTIONS } from '../../data/training';
import { GESTURE_LABELS } from '../../utils/math';
import { CameraPreview } from '../camera/CameraPreview';

interface Props {
  module: WorkspaceModule;
  videoRef: MutableRefObject<HTMLVideoElement | null>;
  frameRef: MutableRefObject<TrackingFrame | null>;
  status: CameraStatus;
  snapshot: UISnapshot;
  mirrored: boolean;
  onSelectTool: (side: HandSide, kind: ToolKind) => void;
}

function directionLabel(dx: number, dy: number, speed: number): string {
  if (speed < 0.15) return 'Barqaror';
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'O‘ngga' : 'Chapga';
  return dy > 0 ? 'Yuqoriga' : 'Pastga';
}

function HandCard({
  side,
  module,
  snapshot,
  onSelectTool,
}: {
  side: HandSide;
  module: WorkspaceModule;
  snapshot: UISnapshot;
  onSelectTool: (side: HandSide, kind: ToolKind) => void;
}) {
  const hand = snapshot.hands[side];
  const tool = snapshot.tools[side];
  const accent =
    side === 'Left'
      ? { card: 'border-sky-400/30 bg-sky-400/[0.07]', icon: 'bg-sky-400/20 text-sky-300' }
      : { card: 'border-violet-400/30 bg-violet-400/[0.07]', icon: 'bg-violet-400/20 text-violet-300' };

  const statusText = hand.trackingLost ? 'Kuzatuv yo‘qoldi' : hand.present ? 'Aniqlandi' : 'Kutilmoqda';
  const badgeStyle = hand.trackingLost
    ? 'bg-amber-400/15 text-amber-300'
    : hand.present
      ? 'bg-emerald-400/15 text-emerald-300'
      : 'bg-slate-500/15 text-slate-400';

  return (
    <div
      className={`relative overflow-hidden rounded-xl border p-2.5 ${
        hand.trackingLost ? 'border-amber-400/35 bg-amber-500/[0.06]' : hand.present ? accent.card : 'border-white/10 bg-white/[0.03]'
      }`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className={`grid h-7 w-7 place-items-center rounded-lg ${hand.present ? accent.icon : 'bg-white/5 text-slate-500'}`}>
            <Hand size={15} />
          </div>
          <div>
            <p className="text-xs font-semibold text-white">{SIDE_LABELS[side]}</p>
            <p className="text-[10px] text-sky-300/90">
              {hand.present ? GESTURE_LABELS[hand.gesture] : module === 'coordination' ? TOOL_LABELS[tool.kind] : 'Kutilyapti'}
            </p>
          </div>
        </div>
        <div className="text-right">
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${badgeStyle}`}>
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                hand.trackingLost ? 'animate-pulse bg-amber-400' : hand.present ? 'animate-pulse bg-emerald-400' : 'bg-slate-500'
              }`}
            />
            {statusText}
          </span>
          <p className="mt-0.5 flex items-center justify-end gap-1 font-mono text-[10px] text-slate-400">
            <span>{Math.round(hand.confidence * 100)}%</span>
            <span>·</span>
            <ArrowRight size={9} />
            <span>{directionLabel(hand.direction.x, hand.direction.y, hand.speed)}</span>
          </p>
        </div>
      </div>

      {module === 'coordination' && (
        <div className="mt-2 grid grid-cols-3 gap-1">
          {TOOL_OPTIONS.map((kind) => (
            <button
              key={kind}
              onClick={() => onSelectTool(side, kind)}
              className={`rounded-md px-1.5 py-1 text-[10px] font-medium transition ${
                tool.kind === kind
                  ? 'bg-sky-400/25 text-sky-200 ring-1 ring-sky-400/40'
                  : 'bg-white/[0.04] text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              {TOOL_LABELS[kind]}
            </button>
          ))}
        </div>
      )}

      <div className="mt-2 flex items-center gap-2">
        <span className="text-[10px] uppercase tracking-wider text-slate-500">Ushlash</span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
          <motion.div
            className={`h-full rounded-full ${hand.pinch ? 'bg-emerald-400' : 'bg-slate-500'}`}
            animate={{ width: hand.pinch ? '100%' : '12%' }}
          />
        </div>
        <span className={`text-[10px] font-semibold ${hand.pinch ? 'text-emerald-300' : 'text-slate-500'}`}>
          {tool.held && module === 'coordination' ? 'Asbob qo‘lda' : hand.pinch ? 'Chimchilash' : 'Ochiq'}
        </span>
      </div>
    </div>
  );
}

export function StatusPanel({ module, videoRef, frameRef, status, snapshot, mirrored, onSelectTool }: Props) {
  return (
    <div data-ui-interactive className="pointer-events-auto flex w-full flex-col gap-2.5">
      <div className="rounded-2xl border border-white/10 bg-[#07142a]/85 p-2.5 shadow-glass backdrop-blur-xl">
        <div className="mb-1.5 flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
            <Radio size={12} className="text-sky-400" /> Kamera ko‘rinishi
          </div>
          <div className="flex items-center gap-1 font-mono text-[10px] text-emerald-300">
            <Zap size={11} /> {status.fps} FPS
          </div>
        </div>
        <CameraPreview videoRef={videoRef} frameRef={frameRef} status={status} mirrored={mirrored} compact />
      </div>

      <div className="flex flex-col gap-2">
        <HandCard side="Left" module={module} snapshot={snapshot} onSelectTool={onSelectTool} />
        <HandCard side="Right" module={module} snapshot={snapshot} onSelectTool={onSelectTool} />
      </div>

      {snapshot.twoHandDistance > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-sky-400/20 bg-sky-400/[0.05] px-3 py-2 text-[10px] text-sky-200">
          <span>Ikki qo‘l masofasi</span>
          <span className="font-mono font-semibold">{snapshot.twoHandDistance.toFixed(2)} b.</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500"><Cpu size={12} /> Aniqlash</div>
          <p className="mt-0.5 font-mono text-xs font-semibold text-sky-300">{status.backend.toUpperCase()}</p>
          <p className="font-mono text-[10px] text-slate-500">{status.inferenceMs.toFixed(0)} ms / kadr</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500"><Gauge size={12} /> Maxfiylik</div>
          <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-emerald-300"><ShieldCheck size={13} /> Lokal</p>
          <p className="text-[10px] text-slate-500">Video saqlanmaydi</p>
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-[10px] leading-relaxed text-slate-400">
        <span className="font-semibold text-slate-300">Klaviatura zaxirasi:</span>
        <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 font-mono">
          <span>{SIDE_SHORT.Left}: {KEY_HINTS.Left}</span>
          <span>{SIDE_SHORT.Right}: {KEY_HINTS.Right}</span>
        </div>
      </div>
    </div>
  );
}
