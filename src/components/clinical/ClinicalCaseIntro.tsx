import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  HeartPulse,
  Play,
  ShieldCheck,
  Stethoscope,
  X,
} from 'lucide-react';
import { getClinicalCase } from '../../data/clinicalCases';

interface Props {
  caseId: string;
  completedCount: number;
  totalCount: number;
  onStart: () => void;
  onClose: () => void;
}

export function ClinicalCaseIntro({ caseId, completedCount, totalCount, onStart, onClose }: Props) {
  const clinicalCase = getClinicalCase(caseId);
  if (!clinicalCase) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      data-ui-interactive
      data-clinical-intro={clinicalCase.id}
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#020610]/78 p-4 backdrop-blur-md"
    >
      <motion.div
        initial={{ y: 24, scale: 0.985 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 24 }}
        className="max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-white/10 bg-gradient-to-br from-[#0c1b33]/96 to-[#050c18]/98 shadow-glass"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-rose-400/15 text-rose-300">
              <Stethoscope size={20} />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-rose-300/80">
                Klinik amaliyot · {completedCount}/{totalCount} holat yakunlangan
              </p>
              <h2 className="text-lg font-bold text-white">{clinicalCase.disease}</h2>
              <p className="text-[11px] text-slate-400">{clinicalCase.operation}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                clinicalCase.urgency === 'Shoshilinch'
                  ? 'border-rose-400/35 bg-rose-400/10 text-rose-200'
                  : 'border-sky-400/35 bg-sky-400/10 text-sky-200'
              }`}
            >
              {clinicalCase.urgency}
            </span>
            <button
              onClick={onClose}
              className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
              title="Yopish"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="grid gap-4 p-5 lg:grid-cols-[1fr_1.1fr]">
          {/* Patient card */}
          <div className="space-y-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <ClipboardList size={12} /> Bemor kartasi
                </p>
                <span className="font-mono text-[10px] text-slate-500">{clinicalCase.patient.name}</span>
              </div>
              <p className="mt-2 text-sm font-bold text-white">
                {clinicalCase.patient.age} yoshli {clinicalCase.patient.sex.toLowerCase()}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                {clinicalCase.patient.complaint}
              </p>
              <p className="mt-2 rounded-lg bg-white/[0.03] p-2 text-[10px] leading-relaxed text-slate-400">
                {clinicalCase.patient.history}
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
              <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <HeartPulse size={12} /> Vitallar
              </p>
              <div className="grid grid-cols-2 gap-2">
                {clinicalCase.vitals.map((vital) => (
                  <div
                    key={vital.label}
                    className={`rounded-xl border p-2 ${
                      vital.state === 'danger'
                        ? 'border-rose-400/30 bg-rose-400/[0.08]'
                        : vital.state === 'warn'
                          ? 'border-amber-400/25 bg-amber-400/[0.06]'
                          : 'border-white/[0.07] bg-white/[0.02]'
                    }`}
                  >
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                      {vital.label}
                    </p>
                    <p className="mt-0.5 font-mono text-base font-bold" style={{ color: vital.color }}>
                      {vital.value}{' '}
                      <span className="text-[9px] font-normal text-slate-500">{vital.unit}</span>
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-2 space-y-1">
                {clinicalCase.labs.map((lab) => (
                  <div
                    key={lab.label}
                    className="flex items-center justify-between rounded-lg bg-white/[0.025] px-2 py-1 text-[10px]"
                  >
                    <span className="text-slate-400">{lab.label}</span>
                    <span className="text-slate-200">
                      {lab.value} <span className="text-slate-500">· {lab.note}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.07] p-3">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                <ShieldCheck size={12} /> Tashxis
              </p>
              <p className="mt-1 text-sm font-bold text-emerald-100">{clinicalCase.diagnosis}</p>
              <p className="mt-1 text-[10px] leading-relaxed text-emerald-200/70">
                {clinicalCase.diagnosisNote}
              </p>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-300">{clinicalCase.summary}</p>
            </div>
          </div>

          {/* Treatment path */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                <Activity size={12} /> Davolash yo‘li
              </p>
              <span className="font-mono text-[10px] text-slate-500">
                {clinicalCase.phases.length} bosqich
              </span>
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
              Bu — to‘liq davolash yo‘li. Operatsiya davomida qadamlar birma-bir ochiladi:
              keyingisi faqat joriy qadam bajarilgach ko‘rsatiladi.
            </p>

            <div className="relative mt-3 space-y-1.5 pl-4">
              <span className="absolute bottom-2 left-[7px] top-2 w-px bg-gradient-to-b from-sky-400/60 via-sky-400/25 to-transparent" />
              {clinicalCase.phases.map((phase, index) => (
                <motion.div
                  key={phase.id}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.04 * index }}
                  className={`relative rounded-xl border px-2.5 py-2 ${
                    index === 0
                      ? 'border-sky-400/40 bg-sky-400/[0.1]'
                      : 'border-white/[0.06] bg-white/[0.02]'
                  }`}
                >
                  <span
                    className={`absolute -left-[13px] top-2.5 grid h-3.5 w-3.5 place-items-center rounded-full border text-[7px] font-bold ${
                      index === 0
                        ? 'border-sky-300 bg-sky-400 text-[#04101f]'
                        : 'border-white/15 bg-[#0b1930] text-slate-400'
                    }`}
                  >
                    {index + 1}
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-[11px] font-semibold ${index === 0 ? 'text-white' : 'text-slate-300'}`}>
                      {phase.label}
                    </p>
                    <span className="shrink-0 rounded-full bg-white/[0.05] px-1.5 py-0.5 text-[8px] text-slate-400">
                      {phase.instrumentLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[9px] leading-snug text-slate-500">
                    {phase.instruction}
                  </p>
                  {index === 0 && (
                    <p className="mt-1 flex items-start gap-1 text-[9px] leading-snug text-amber-200/80">
                      <AlertTriangle size={9} className="mt-0.5 shrink-0" /> Xavf: {phase.risk}
                    </p>
                  )}
                </motion.div>
              ))}
            </div>

            <div className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-2.5">
              <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-amber-300">
                <AlertTriangle size={11} /> Asosiy xavflar
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                {clinicalCase.risks.map((risk) => (
                  <span
                    key={risk}
                    className="rounded-full border border-amber-400/20 bg-amber-400/[0.07] px-2 py-0.5 text-[9px] text-amber-100/85"
                  >
                    {risk}
                  </span>
                ))}
              </div>
            </div>

            <button
              onClick={onStart}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-gradient-to-r from-emerald-500/25 to-cyan-500/20 px-4 py-3 text-sm font-bold text-emerald-100 transition hover:from-emerald-500/35 hover:to-cyan-500/30"
            >
              <Play size={16} /> Operatsiyani boshlash <ArrowRight size={16} />
            </button>
            <p className="mt-2 text-center text-[9px] text-slate-500">
              Asbobni chimchilab oling, 4 burchakli maydon oldiga keltiring — asbob qotib,
              harakatni o‘zi bajaradi.
            </p>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
