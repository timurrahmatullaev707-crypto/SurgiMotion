import { motion } from 'framer-motion';
import { Award, Info, RotateCcw, Sparkles, Timer, X } from 'lucide-react';
import type { ScoreBreakdown, SessionMetrics } from '../../types';
import { GRADE_LABELS } from '../../simulation/scoring';
import { TRAINING_TITLE } from '../../data/training';
import { formatTime } from '../../utils/math';

interface Props {
  score: ScoreBreakdown;
  metrics: SessionMetrics;
  onRestart: () => void;
  onClose: () => void;
}

const ROWS: Array<{ key: keyof Omit<ScoreBreakdown, 'total'>; label: string; weight: string }> = [
  { key: 'completion', label: 'Vazifalarning bajarilishi', weight: '40%' },
  { key: 'accuracy', label: 'Joylashtirish va asbob aniqligi', weight: '20%' },
  { key: 'coordination', label: 'Ikki qo‘l koordinatsiyasi', weight: '15%' },
  { key: 'economy', label: 'Harakatlar tejamkorligi', weight: '15%' },
  { key: 'speed', label: 'Bajarish tezligi', weight: '10%' },
];

export function ResultsPanel({ score, metrics, onRestart, onClose }: Props) {
  const grade = GRADE_LABELS.find((item) => score.total >= item.min)?.label ?? 'Mashq qilish kerak';
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      data-ui-interactive
      className="fixed inset-0 z-40 grid place-items-center bg-[#020610]/85 p-4 backdrop-blur-md"
    >
      <motion.div
        initial={{ scale: 0.94, y: 24 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 24 }}
        className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/10 bg-gradient-to-br from-[#10223f] to-[#061022] shadow-glass"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300"><Award size={22} /></div>
            <div>
              <h2 className="text-lg font-bold text-white">Mashg‘ulot yakunlandi</h2>
              <p className="text-xs text-slate-400">{TRAINING_TITLE} · haqiqiy simulyatsiya tahlili</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Yopish"><X size={20} /></button>
        </div>

        <div className="grid gap-6 p-6 sm:grid-cols-[190px_1fr]">
          <div className="flex flex-col items-center justify-center rounded-2xl border border-sky-400/20 bg-sky-400/[0.05] p-5">
            <div className="relative grid h-28 w-28 place-items-center rounded-full" style={{ background: `conic-gradient(#38bdf8 ${score.total * 3.6}deg, rgba(255,255,255,0.08) 0deg)` }}>
              <div className="grid h-24 w-24 place-items-center rounded-full bg-[#08152b]">
                <div className="text-center">
                  <p className="font-mono text-3xl font-bold text-white">{score.total}</p>
                  <p className="text-[10px] uppercase tracking-widest text-slate-500">ball</p>
                </div>
              </div>
            </div>
            <p className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-sky-300"><Sparkles size={15} /> {grade}</p>
            <p className="mt-1 flex items-center gap-1 font-mono text-[11px] text-slate-400"><Timer size={12} /> {formatTime(metrics.elapsed)}</p>
          </div>

          <div className="space-y-3">
            {ROWS.map((row) => (
              <div key={row.key}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="text-slate-300">{row.label} <span className="text-slate-500">({row.weight})</span></span>
                  <span className="font-mono font-semibold text-white">{score[row.key]}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300"
                    initial={{ width: 0 }}
                    animate={{ width: `${score[row.key]}%` }}
                    transition={{ delay: 0.15, duration: 0.7 }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mx-6 mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ['To‘g‘ri joylashtirish', `${metrics.placed}/${metrics.total}`],
            ['Noto‘g‘ri tashlashlar', String(metrics.dropped)],
            ['Ortiqcha harakat', `${metrics.unnecessaryDistance.toFixed(1)} m`],
            ['Asbob to‘qnashuvi', String(metrics.toolCollisions)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5 text-center">
              <p className="font-mono text-sm font-semibold text-white">{value}</p>
              <p className="mt-0.5 text-[10px] text-slate-500">{label}</p>
            </div>
          ))}
        </div>

        <div className="mx-6 mb-6 flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-3 text-[11px] leading-relaxed text-amber-100/80">
          <Info size={15} className="mt-0.5 shrink-0" />
          Bu natijalar faqat simulyatsiya ichidagi haqiqiy o‘zaro harakatlardan hisoblangan ta’limiy ko‘rsatkichdir. Klinik malaka yoki jarrohlik sertifikati o‘rnini bosmaydi.
        </div>

        <div className="flex gap-3 border-t border-white/10 px-6 py-4">
          <button onClick={onRestart} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 py-2.5 text-sm font-semibold text-white hover:brightness-110">
            <RotateCcw size={16} /> Qayta mashq qilish
          </button>
          <button onClick={onClose} className="rounded-xl border border-white/15 px-5 py-2.5 text-sm text-slate-300 hover:bg-white/10">Sahnani ko‘rish</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
