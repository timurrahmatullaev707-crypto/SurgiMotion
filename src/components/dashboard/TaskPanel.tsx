import { motion } from 'framer-motion';
import { CheckCircle2, Circle, ClipboardList, Crosshair, Info, Timer, Trophy } from 'lucide-react';
import type { UISnapshot } from '../../types';
import { EXPECTED_SECONDS, TRAINING_DESCRIPTION, TRAINING_TITLE } from '../../data/training';
import { formatTime } from '../../utils/math';

interface Props {
  snapshot: UISnapshot;
  onReset: () => void;
}

export function TaskPanel({ snapshot, onReset }: Props) {
  const placed = snapshot.objectStates.filter((o) => o.placed).length;
  const progress = snapshot.objectStates.length ? (placed / snapshot.objectStates.length) * 100 : 0;

  return (
    <div data-ui-interactive className="pointer-events-auto rounded-2xl border border-white/10 bg-[#07142a]/85 p-4 shadow-glass backdrop-blur-xl">
      <div className="flex items-start gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-400/15 text-sky-300">
          <ClipboardList size={18} />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-300/80">Mashg‘ulot 01</p>
          <h2 className="truncate text-sm font-bold text-white">{TRAINING_TITLE}</h2>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{TRAINING_DESCRIPTION}</p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-1.5 text-slate-300"><Crosshair size={13} className="text-sky-400" /> Vazifa jarayoni</span>
        <span className="font-mono font-semibold text-white">{placed}/{snapshot.objectStates.length}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-emerald-400"
          animate={{ width: `${progress}%` }}
          transition={{ type: 'spring', stiffness: 100, damping: 20 }}
        />
      </div>

      <div className="mt-4 space-y-1.5">
        {snapshot.objectStates.map((object) => (
          <div
            key={object.id}
            className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 transition ${
              object.placed
                ? 'border-emerald-400/25 bg-emerald-400/[0.07]'
                : object.inTargetZone
                  ? 'border-emerald-400/40 bg-emerald-400/[0.12]'
                  : object.grabbedBy
                    ? 'border-sky-400/35 bg-sky-400/[0.08]'
                    : 'border-white/[0.06] bg-white/[0.02]'
            }`}
          >
            {object.placed ? <CheckCircle2 size={15} className="shrink-0 text-emerald-400" /> : <Circle size={15} className="shrink-0 text-slate-600" />}
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: object.color, boxShadow: `0 0 10px ${object.color}80` }} />
            <span className={`flex-1 text-[11px] ${object.placed ? 'text-emerald-200' : 'text-slate-300'}`}>
              {object.label}
              {object.inTargetZone && !object.placed ? ' · Qo‘yib yuboring!' : ''}
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              {object.placed ? `${(object.error * 100).toFixed(0)} sm` : object.grabbedBy ? 'Qo‘lda' : '—'}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2 text-center">
          <Timer size={12} className="mx-auto text-slate-500" />
          <p className="mt-1 font-mono text-xs font-semibold text-white">{formatTime(snapshot.elapsed)}</p>
          <p className="text-[9px] text-slate-500">Vaqt</p>
        </div>
        <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2 text-center">
          <Trophy size={12} className="mx-auto text-slate-500" />
          <p className="mt-1 font-mono text-xs font-semibold text-sky-300">{snapshot.score.total}</p>
          <p className="text-[9px] text-slate-500">Natija</p>
        </div>
        <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2 text-center">
          <Crosshair size={12} className="mx-auto text-slate-500" />
          <p className="mt-1 font-mono text-xs font-semibold text-white">{snapshot.metrics.dropped + snapshot.metrics.toolCollisions}</p>
          <p className="text-[9px] text-slate-500">Xatolar</p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between text-[10px] text-slate-500">
        <span>Mo‘ljal vaqt: {formatTime(EXPECTED_SECONDS)}</span>
        <button onClick={onReset} className="font-medium text-sky-300 hover:text-sky-200">Qaytadan boshlash →</button>
      </div>

      <p className="mt-3 flex items-start gap-1.5 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2 text-[10px] leading-snug text-slate-500">
        <Info size={12} className="mt-0.5 shrink-0 text-slate-400" />
        Ta’limiy simulyator — haqiqiy klinik tayyorgarlik yoki tibbiy sertifikatlash o‘rnini bosmaydi.
      </p>
    </div>
  );
}
