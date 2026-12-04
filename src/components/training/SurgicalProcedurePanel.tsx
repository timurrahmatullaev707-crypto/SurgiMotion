import { motion } from 'framer-motion';
import {
  Activity,
  CheckCircle2,
  Circle,
  Crosshair,
  Hand,
  HeartPulse,
  RotateCcw,
  Scissors,
  ShieldCheck,
} from 'lucide-react';
import { SURGICAL_PHASES, resetProcedure, useProcedureSnapshot } from '../../simulation/procedure';

const VITALS = [
  { label: 'HR', value: '72', unit: 'bpm', color: '#34d399' },
  { label: 'SpO₂', value: '98', unit: '%', color: '#38bdf8' },
  { label: 'BP', value: '118/76', unit: 'mmHg', color: '#fbbf24' },
  { label: 'Temp', value: '36.6', unit: '°C', color: '#f472b6' },
];

export function SurgicalProcedurePanel() {
  const procedure = useProcedureSnapshot();
  const currentPhase = SURGICAL_PHASES[Math.min(procedure.phaseIndex, SURGICAL_PHASES.length - 1)];
  const overallProgress = procedure.completed
    ? 100
    : ((procedure.phaseIndex + procedure.progress / 100) / SURGICAL_PHASES.length) * 100;

  return (
    <div
      data-ui-interactive
      className="pointer-events-auto rounded-2xl border border-white/10 bg-[#07142a]/88 p-4 shadow-glass backdrop-blur-xl"
    >
      <div className="flex items-start gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
          <Activity size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-300/80">
              Operatsiya jarayoni
            </p>
            <span className="flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> Live
            </span>
          </div>
          <h2 className="truncate text-sm font-bold text-white">Umumiy xirurgik yordam</h2>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Bemor narkoz ostida. Asbobni chimchilab oling va operatsiya maydonida ishlang.
          </p>
        </div>
      </div>

      {/* Anaesthesia vitals */}
      <div className="mt-3 grid grid-cols-4 gap-1.5">
        {VITALS.map((vital) => (
          <div key={vital.label} className="rounded-lg border border-white/[0.07] bg-white/[0.025] p-1.5 text-center">
            <p className="flex items-center justify-center gap-1 text-[8px] font-semibold uppercase tracking-wider text-slate-500">
              <HeartPulse size={8} style={{ color: vital.color }} /> {vital.label}
            </p>
            <p className="mt-0.5 font-mono text-[12px] font-bold leading-none" style={{ color: vital.color }}>
              {vital.value}
            </p>
            <p className="mt-0.5 text-[8px] text-slate-600">{vital.unit}</p>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between text-[10px]">
        <span className="flex items-center gap-1.5 text-slate-300">
          <Crosshair size={12} className="text-emerald-400" /> Operatsiya bosqichi
        </span>
        <span className="font-mono font-semibold text-white">
          {Math.min(procedure.phaseIndex + (procedure.completed ? 0 : 1), SURGICAL_PHASES.length)}/
          {SURGICAL_PHASES.length}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-cyan-300 to-sky-400"
          animate={{ width: `${overallProgress}%` }}
          transition={{ type: 'spring', stiffness: 100, damping: 20 }}
        />
      </div>

      <div className="mt-3 space-y-1.5">
        {SURGICAL_PHASES.map((phase, index) => {
          const done = procedure.completed || index < procedure.phaseIndex;
          const active = !procedure.completed && index === procedure.phaseIndex;
          return (
            <div
              key={phase.id}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 transition ${
                done
                  ? 'border-emerald-400/25 bg-emerald-400/[0.07]'
                  : active
                    ? 'border-sky-400/40 bg-sky-400/[0.1]'
                    : 'border-white/[0.06] bg-white/[0.02]'
              }`}
            >
              {done ? (
                <CheckCircle2 size={14} className="shrink-0 text-emerald-400" />
              ) : active ? (
                <Scissors size={14} className="shrink-0 animate-pulse text-sky-300" />
              ) : (
                <Circle size={14} className="shrink-0 text-slate-600" />
              )}
              <div className="min-w-0 flex-1">
                <p className={`text-[11px] font-medium ${done ? 'text-emerald-200' : active ? 'text-white' : 'text-slate-400'}`}>
                  {phase.label}
                </p>
                {active && (
                  <p className="truncate text-[9px] text-slate-500">Asbob: {phase.instrumentLabel}</p>
                )}
              </div>
              {active && (
                <span className="font-mono text-[10px] text-sky-300">{Math.round(procedure.progress)}%</span>
              )}
            </div>
          );
        })}
      </div>

      <div
        className={`mt-3 rounded-xl border p-2.5 ${
          procedure.completed
            ? 'border-emerald-400/35 bg-emerald-400/10'
            : procedure.status === 'working'
              ? 'border-emerald-400/30 bg-emerald-400/[0.07]'
              : 'border-sky-400/25 bg-sky-400/[0.06]'
        }`}
      >
        <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-slate-400">
          {procedure.completed ? <ShieldCheck size={11} className="text-emerald-400" /> : <Hand size={11} className="text-sky-400" />}
          {procedure.completed ? 'Yakunlandi' : 'Hozirgi ko‘rsatma'}
        </p>
        <p className={`mt-1 text-[11px] leading-snug ${procedure.completed ? 'text-emerald-100' : 'text-slate-200'}`}>
          {procedure.message || currentPhase.instruction}
        </p>
        {procedure.heldLabel && !procedure.completed && (
          <p className="mt-1.5 flex items-center gap-1 text-[10px] text-sky-200">
            <Scissors size={10} /> Qo‘lda: <strong>{procedure.heldLabel}</strong>
          </p>
        )}
      </div>

      <div className="mt-2.5 flex items-center justify-between text-[9px] text-slate-500">
        <span className="flex items-center gap-1">
          <Hand size={10} /> Chimchilash — olish / qo‘yish
        </span>
        <button
          onClick={resetProcedure}
          className="flex items-center gap-1 font-medium text-sky-300 hover:text-sky-200"
        >
          <RotateCcw size={10} /> Qaytadan
        </button>
      </div>

      <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2 text-[9px] leading-snug text-slate-500">
        <ShieldCheck size={11} className="mt-0.5 shrink-0 text-slate-400" />
        O‘quv simulyatori — haqiqiy klinik operatsiya yoki tibbiy sertifikatlash o‘rnini bosmaydi.
      </p>
    </div>
  );
}
