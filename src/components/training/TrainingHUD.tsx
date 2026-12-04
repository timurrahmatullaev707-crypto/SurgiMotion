import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Camera, Keyboard, Maximize2, Minimize2, Mouse, MousePointer2, RotateCw, Sparkles, X } from 'lucide-react';
import type { CameraPreset, ControlMode, HandSide, UISnapshot } from '../../types';
import { SIDE_TOOL, TOOL_LABELS } from '../../data/training';

interface Props {
  snapshot: UISnapshot;
  controlMode: ControlMode;
  mouseHand: HandSide | null;
  cameraPreset: CameraPreset;
  fullscreen: boolean;
  onChangeMouseHand: (hand: HandSide | null) => void;
  onToggleMousePinch: () => void;
  onStopDemo: () => void;
  onChangeCameraPreset: (preset: CameraPreset) => void;
  onToggleFullscreen: () => void;
}

const CAMERA_VIEWS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'default', label: 'Butun OR' },
  { id: 'closeup', label: 'Bemor' },
  { id: 'detail', label: 'A’zolar' },
  { id: 'cinematic', label: 'Aylanish' },
];

export function TrainingHUD({
  snapshot,
  controlMode,
  mouseHand,
  cameraPreset,
  fullscreen,
  onChangeMouseHand,
  onToggleMousePinch,
  onStopDemo,
  onChangeCameraPreset,
  onToggleFullscreen,
}: Props) {
  const lostLeft = snapshot.hands.Left.trackingLost;
  const lostRight = snapshot.hands.Right.trackingLost;

  return (
    <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 w-[min(94vw,720px)] -translate-x-1/2">
      <div
        data-ui-interactive
        className="pointer-events-auto mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#07142a]/88 px-2.5 py-1.5 shadow-glass backdrop-blur-xl"
      >
        <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <Camera size={12} className="text-sky-400" /> Kamera
        </span>
        <div className="flex flex-1 flex-wrap items-center justify-center gap-1">
          {CAMERA_VIEWS.map((view) => (
            <button
              key={view.id}
              onClick={() => onChangeCameraPreset(view.id)}
              className={`rounded-md px-2 py-1 text-[10px] font-medium transition ${
                cameraPreset === view.id
                  ? 'bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/40'
                  : 'bg-white/[0.04] text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              {view.id === 'cinematic' ? <RotateCw size={10} className="mr-1 inline" /> : null}
              {view.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="hidden text-[9px] text-slate-500 sm:inline">Tortish — orbit · G‘ildirak — zoom</span>
          <button
            onClick={onToggleFullscreen}
            title={fullscreen ? 'To‘liq ekrandan chiqish' : 'To‘liq ekran'}
            className="rounded-md border border-white/10 bg-white/5 p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            {fullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {(lostLeft || lostRight) && controlMode === 'camera' && !snapshot.autoDemo && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mb-2 flex items-center justify-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2 text-xs text-amber-100 backdrop-blur-xl"
          >
            <AlertTriangle size={14} className="shrink-0 text-amber-300" />
            <span>
              Kuzatuv vaqtincha yo‘qoldi ({lostLeft && lostRight ? 'Chap va o‘ng qo‘l' : lostLeft ? 'Chap qo‘l' : 'O‘ng qo‘l'}) — oxirgi holat saqlandi
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {snapshot.autoDemo && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            data-ui-interactive
            className="pointer-events-auto mb-2 flex items-center justify-between gap-3 rounded-xl border border-violet-400/30 bg-violet-500/15 px-4 py-2 backdrop-blur-xl"
          >
            <div className="flex items-center gap-2 text-xs text-violet-100">
              <Sparkles size={15} className="shrink-0 animate-pulse" />
              <span>
                <strong>SIMULYATSIYA (avtomatik namoyish)</strong>. Kameraga qo‘llaringizni ko‘rsatsangiz, real kuzatuv boshlanadi.
              </span>
            </div>
            <button onClick={onStopDemo} className="flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] text-white hover:bg-white/20">
              <X size={12} /> To‘xtatish
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {controlMode === 'manual' && (
        <div
          data-ui-interactive
          className="pointer-events-auto mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2 text-[11px] text-emerald-100 backdrop-blur-xl"
        >
          <span className="flex items-center gap-1.5 font-medium">
            <Keyboard size={14} className="text-emerald-300" />
            <span>Zaxira rejim: Sichqoncha boshqaruvi</span>
          </span>
          <div className="flex items-center gap-1">
            {([
              { id: null, label: 'Kamera aylanishi' },
              { id: 'Left', label: 'Chap qo‘l' },
              { id: 'Right', label: 'O‘ng qo‘l' },
            ] as const).map((opt) => (
              <button
                key={String(opt.id)}
                onClick={() => onChangeMouseHand(opt.id)}
                className={`rounded-md px-2 py-1 text-[10px] font-semibold transition ${
                  mouseHand === opt.id ? 'bg-emerald-400/30 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {opt.label}
              </button>
            ))}
            {mouseHand && (
              <button
                onClick={onToggleMousePinch}
                className="ml-1 flex items-center gap-1 rounded-md bg-sky-500/30 px-2 py-1 text-[10px] font-semibold text-white hover:bg-sky-500/45"
              >
                <Mouse size={11} /> Ushlash (Space)
              </button>
            )}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-white/10 bg-[#07142a]/85 px-4 py-2 text-center shadow-glass backdrop-blur-xl">
        <p className="flex items-center justify-center gap-2 text-[11px] text-slate-300">
          <MousePointer2 size={13} className="shrink-0 text-sky-400" />
          <span>
            <strong className="text-white">CHAP</strong> chimchilash — <span className="text-sky-200">{TOOL_LABELS[snapshot.tools.Left.kind || SIDE_TOOL.Left]}</span> ·{' '}
            <strong className="text-white">O‘NG</strong> chimchilash — <span className="text-violet-200">{TOOL_LABELS[snapshot.tools.Right.kind || SIDE_TOOL.Right]}</span> · asboblarni bemor ustida boshqaring
          </span>
        </p>
      </div>
    </div>
  );
}
