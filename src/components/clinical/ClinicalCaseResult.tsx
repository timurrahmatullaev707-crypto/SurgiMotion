import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  HeartPulse,
  RotateCcw,
  Sparkles,
  Stethoscope,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { getClinicalCase } from '../../data/clinicalCases';

interface Props {
  caseId: string;
  elapsed: number;
  nextCaseId: string | null;
  completedCount: number;
  totalCount: number;
  allDone: boolean;
  onNext: () => void;
  onRetry: () => void;
  onRestartAll: () => void;
  onClose: () => void;
}

function formatClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${rest.toString().padStart(2, '0')}`;
}

export function ClinicalCaseResult({
  caseId,
  elapsed,
  nextCaseId,
  completedCount,
  totalCount,
  allDone,
  onNext,
  onRetry,
  onRestartAll,
  onClose,
}: Props) {
  const clinicalCase = getClinicalCase(caseId);
  const quiz = clinicalCase?.quiz ?? [];
  const [elapsedAtOpen] = useState(elapsed);
  const [quizIndex, setQuizIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [quizDone, setQuizDone] = useState(false);
  const current = quiz[quizIndex];
  const answered = selected !== null;

  if (!clinicalCase) return null;

  const choose = (index: number) => {
    if (answered || !current) return;
    setSelected(index);
    if (index === current.answer) setCorrectCount((value) => value + 1);
  };

  const advanceQuiz = () => {
    if (quizIndex + 1 >= quiz.length) {
      setQuizDone(true);
      return;
    }
    setQuizIndex((value) => value + 1);
    setSelected(null);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      data-ui-interactive
      data-clinical-result={clinicalCase.id}
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#020610]/80 p-4 backdrop-blur-md"
    >
      <motion.div
        initial={{ y: 24, scale: 0.985 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 24 }}
        className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-white/10 bg-gradient-to-br from-[#0c1b33]/96 to-[#050c18]/98 shadow-glass"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
              <Trophy size={20} />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-300/80">
                Operatsiya yakunlandi
              </p>
              <h2 className="text-lg font-bold text-white">{clinicalCase.disease}</h2>
              <p className="text-[11px] text-slate-400">{clinicalCase.operation}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
            title="Yopish"
          >
            <X size={15} />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.07] p-3 text-center">
              <CheckCircle2 size={18} className="mx-auto text-emerald-300" />
              <p className="mt-1 font-mono text-xl font-bold text-white">
                {clinicalCase.phases.length}/{clinicalCase.phases.length}
              </p>
              <p className="text-[9px] uppercase tracking-wider text-emerald-200/70">Bosqichlar</p>
            </div>
            <div className="rounded-2xl border border-sky-400/25 bg-sky-400/[0.07] p-3 text-center">
              <Clock3 size={18} className="mx-auto text-sky-300" />
              <p className="mt-1 font-mono text-xl font-bold text-white">{formatClock(elapsedAtOpen)}</p>
              <p className="text-[9px] uppercase tracking-wider text-sky-200/70">Vaqt</p>
            </div>
            <div className="rounded-2xl border border-cyan-400/25 bg-cyan-400/[0.07] p-3 text-center">
              <HeartPulse size={18} className="mx-auto text-cyan-300" />
              <p className="mt-1 text-sm font-bold text-white">Barqaror</p>
              <p className="text-[9px] uppercase tracking-wider text-cyan-200/70">Bemor holati</p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <Stethoscope size={12} /> Operatsiyadan keyingi reja
            </p>
            <ul className="mt-2 space-y-1">
              {clinicalCase.postOp.map((item) => (
                <li key={item} className="flex items-start gap-1.5 text-[11px] leading-snug text-slate-300">
                  <CheckCircle2 size={11} className="mt-0.5 shrink-0 text-emerald-400" /> {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Mini quiz */}
          <div className="rounded-2xl border border-violet-400/25 bg-violet-400/[0.06] p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                <ClipboardCheck size={12} /> Mini-tekshiruv
              </p>
              {!quizDone && (
                <span className="font-mono text-[10px] text-slate-400">
                  {quizIndex + 1}/{quiz.length}
                </span>
              )}
            </div>

            {!quizDone && current ? (
              <div className="mt-2">
                <p className="text-[12px] font-medium text-white">{current.question}</p>
                <div className="mt-2 grid gap-1.5">
                  {current.options.map((option, index) => {
                    const isPicked = selected === index;
                    const isCorrect = index === current.answer;
                    return (
                      <button
                        key={option}
                        onClick={() => choose(index)}
                        disabled={answered}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[11px] transition ${
                          answered
                            ? isCorrect
                              ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-100'
                              : isPicked
                                ? 'border-rose-400/40 bg-rose-400/10 text-rose-100'
                                : 'border-white/[0.06] bg-white/[0.02] text-slate-500'
                            : 'border-white/10 bg-white/[0.03] text-slate-200 hover:border-violet-400/40 hover:bg-violet-400/10'
                        }`}
                      >
                        {answered ? (
                          isCorrect ? (
                            <CheckCircle2 size={13} className="shrink-0 text-emerald-400" />
                          ) : isPicked ? (
                            <XCircle size={13} className="shrink-0 text-rose-400" />
                          ) : (
                            <span className="h-3 w-3 shrink-0" />
                          )
                        ) : (
                          <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-white/15 text-[8px]">
                            {String.fromCharCode(65 + index)}
                          </span>
                        )}
                        {option}
                      </button>
                    );
                  })}
                </div>
                {answered && (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] p-2">
                    <p className="text-[10px] leading-snug text-slate-300">{current.explanation}</p>
                    <button
                      onClick={advanceQuiz}
                      className="shrink-0 rounded-lg border border-violet-400/30 bg-violet-400/15 px-2.5 py-1 text-[10px] font-semibold text-violet-100"
                    >
                      {quizIndex + 1 >= quiz.length ? 'Yakunlash' : 'Keyingisi'}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-2 rounded-xl border border-violet-400/20 bg-white/[0.03] p-3 text-center">
                <Sparkles size={16} className="mx-auto text-violet-300" />
                <p className="mt-1 text-sm font-bold text-white">
                  {correctCount}/{quiz.length} to‘g‘ri javob
                </p>
                <p className="text-[10px] text-slate-400">
                  {correctCount === quiz.length
                    ? 'Ajoyib — bilim mustahkam.'
                    : 'Tushuntirishlarni qayta ko‘rib chiqing.'}
                </p>
              </div>
            )}
          </div>

          {allDone && (
            <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/[0.08] p-3 text-center">
              <Trophy size={18} className="mx-auto text-emerald-300" />
              <p className="mt-1 text-sm font-bold text-emerald-100">
                Barcha {totalCount} holat yakunlandi!
              </p>
              <p className="text-[10px] text-emerald-200/70">
                Siz appenditsit, xoletsistit, ichak tutilishi, perforatsiya va churra
                amaliyotlarini bajarib chiqdingiz.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
            <p className="text-[10px] text-slate-500">
              Yakunlangan holatlar: {completedCount}/{totalCount}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onRetry}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <RotateCcw size={12} /> Qayta mashq
              </button>
              {nextCaseId ? (
                <button
                  onClick={onNext}
                  className="flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-gradient-to-r from-emerald-500/25 to-cyan-500/20 px-3.5 py-2 text-[11px] font-bold text-emerald-100 transition hover:from-emerald-500/35 hover:to-cyan-500/30"
                >
                  Keyingi bemor <ArrowRight size={13} />
                </button>
              ) : (
                <button
                  onClick={onRestartAll}
                  className="flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-gradient-to-r from-emerald-500/25 to-cyan-500/20 px-3.5 py-2 text-[11px] font-bold text-emerald-100 transition hover:from-emerald-500/35 hover:to-cyan-500/30"
                >
                  <RotateCcw size={12} /> Boshidan boshlash
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
