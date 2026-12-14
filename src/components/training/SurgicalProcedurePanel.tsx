import { motion } from 'framer-motion';
import { useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  Droplets,
  Eye,
  Hand,
  Lock,
  RotateCcw,
  Scissors,
  Sparkles,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import {
  SURGICAL_PHASES,
  getActiveCase,
  getCaseById,
  resetProcedure,
  useProcedureSnapshot,
} from '../../simulation/procedure';
import { deriveVitals } from '../../simulation/vitals';

export function SurgicalProcedurePanel() {
  const procedure = useProcedureSnapshot();
  const clinicalCase = getCaseById(procedure.caseId) ?? getActiveCase();
  const phases = SURGICAL_PHASES;
  const phaseCount = Math.max(1, phases.length);
  const currentPhase = phases[Math.min(procedure.phaseIndex, phaseCount - 1)];
  const assist = procedure.assist;
  const arming = assist?.phase === 'arming';
  const overallProgress = procedure.completed
    ? 100
    : ((procedure.phaseIndex + procedure.progress / 100) / phaseCount) * 100;
  const donePhases = procedure.completed ? phases : phases.slice(0, procedure.phaseIndex);
  const remaining = procedure.completed ? 0 : Math.max(0, phaseCount - procedure.phaseIndex - 1);
  const stepNumber = Math.min(procedure.phaseIndex + 1, phaseCount);
  const vitals = useMemo(() => deriveVitals(procedure), [procedure]);
  const field = procedure.field;
  const fieldMetrics = [
    {
      label: 'Qon',
      value: Math.round(field.bleed * 100),
      color: field.bleed > 0.6 ? '#fb7185' : field.bleed > 0.25 ? '#fbbf24' : '#34d399',
      icon: Droplets,
    },
    {
      label: 'Ko‘rinish',
      value: Math.round(field.exposure * 100),
      color: field.exposure > 0.45 ? '#38bdf8' : '#64748b',
      icon: Eye,
    },
    {
      label: 'Tozalik',
      value: Math.round(field.cleanliness * 100),
      color: field.cleanliness > 0.7 ? '#34d399' : '#fbbf24',
      icon: Sparkles,
    },
    {
      label: 'Shikast',
      value: Math.round(field.trauma * 100),
      color: field.trauma > 0.5 ? '#fb7185' : '#94a3b8',
      icon: AlertTriangle,
    },
  ];

  return (
    <div
      data-ui-interactive
      data-clinical-case={clinicalCase.id}
      data-procedure-status={procedure.status}
      data-procedure-completed={procedure.completed ? '1' : '0'}
      data-procedure-phase={procedure.phaseIndex}
      data-procedure-progress={Math.round(procedure.progress)}
      data-procedure-held={procedure.heldLabel ?? ''}
      data-field-bleed={field.bleed.toFixed(2)}
      data-field-exposure={field.exposure.toFixed(2)}
      data-field-cleanliness={field.cleanliness.toFixed(2)}
      data-field-trauma={field.trauma.toFixed(2)}
      className="pointer-events-auto rounded-2xl border border-white/10 bg-[#07142a]/95 p-4 shadow-glass backdrop-blur-xl"
    >
      <div className="flex items-start gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-400/15 text-rose-300">
          <Stethoscope size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-rose-300/80">
              Klinik operatsiya
            </p>
            <span className="flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> Live
            </span>
          </div>
          <h2 className="truncate text-sm font-bold text-white">{clinicalCase.disease}</h2>
          <p className="mt-0.5 truncate text-[11px] text-slate-400">{clinicalCase.operation}</p>
        </div>
      </div>

      {/* Live derived physiology: reacts to wrong tools and to stabilising steps.
          Single vitals block — the admission numbers are the starting point, so
          showing them twice only made the panel harder to scan. */}
      <div
        data-patient-status={vitals.status}
        data-patient-hr={vitals.hr}
        data-patient-spo2={vitals.spo2}
        className="mt-3 rounded-lg border p-2"
        style={{
          borderColor: `${vitals.statusColor}55`,
          backgroundColor: `${vitals.statusColor}12`,
        }}
      >
        <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-wider">
          <span className="flex items-center gap-1.5" style={{ color: vitals.statusColor }}>
            <span
              className="h-1.5 w-1.5 animate-pulse rounded-full"
              style={{ backgroundColor: vitals.statusColor }}
            />
            Bemor · {vitals.statusLabel}
          </span>
          <span className="font-mono text-slate-300">
            {vitals.trend === 'rising' ? '▲' : vitals.trend === 'falling' ? '▼' : '•'}{' '}
            {vitals.stability}%
          </span>
        </div>
        <div className="mt-1.5 grid grid-cols-4 gap-1.5 font-mono text-[11px]">
          <div>
            <p className="text-[7px] uppercase tracking-wider text-slate-500">Yurak</p>
            <p className="font-bold text-emerald-300">{vitals.hr}</p>
          </div>
          <div>
            <p className="text-[7px] uppercase tracking-wider text-slate-500">SpO₂</p>
            <p className="font-bold text-sky-300">{vitals.spo2}%</p>
          </div>
          <div>
            <p className="text-[7px] uppercase tracking-wider text-slate-500">AB</p>
            <p className="font-bold text-slate-200">
              {vitals.bpSys}/{vitals.bpDia}
            </p>
          </div>
          <div>
            <p className="text-[7px] uppercase tracking-wider text-slate-500">T°</p>
            <p className="font-bold text-amber-300">{vitals.temp.toFixed(1)}</p>
          </div>
        </div>
      </div>

      {/* Operative-field condition: bleeding, exposure, cleanliness and the
          consequence of rough/wrong handling, all driven by the 3D engine. */}
      <div className="mt-1.5 grid grid-cols-4 gap-1.5">
        {fieldMetrics.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="rounded-lg border border-white/10 bg-white/5 px-1.5 py-1">
              <p className="flex items-center gap-1 text-[7px] font-semibold uppercase tracking-wider text-slate-500">
                <Icon size={8} style={{ color: item.color }} /> {item.label}
              </p>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full transition-[width] duration-200"
                  style={{ width: `${item.value}%`, backgroundColor: item.color }}
                />
              </div>
              <p className="mt-0.5 font-mono text-[9px] font-bold" style={{ color: item.color }}>
                {item.value}%
              </p>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between text-[10px]">
        <span className="flex items-center gap-1.5 text-slate-300">
          <Crosshair size={12} className="text-sky-400" /> Yo‘l-yo‘riq
        </span>
        <span className="font-mono font-semibold text-white">
          {Math.min(stepNumber, phaseCount)}/{phaseCount}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-cyan-300 to-sky-400"
          animate={{ width: `${overallProgress}%` }}
          transition={{ type: 'spring', stiffness: 100, damping: 20 }}
        />
      </div>

      {/* The current step is revealed alone; the next one only appears after
          this one is finished. This keeps the trainee focused on one action. */}
      {!procedure.completed && currentPhase && (
        <motion.div
          key={currentPhase.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28 }}
          className="mt-3 rounded-xl border border-sky-400/35 bg-sky-400/[0.08] p-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-sky-300">
              <ArrowRight size={10} /> {stepNumber}-qadam · {currentPhase.label}
            </p>
            <span className="rounded-full bg-sky-400/15 px-1.5 py-0.5 text-[8px] font-semibold text-sky-200">
              {currentPhase.instrumentLabel}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2 rounded-lg border border-cyan-300/45 bg-cyan-400/[0.12] px-2.5 py-2">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-300 opacity-70" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-cyan-300" />
            </span>
            <div className="min-w-0">
              <p className="text-[8px] font-bold uppercase tracking-[0.14em] text-cyan-200/90">
                Shu asbob kerak · faqat shu olinadi
              </p>
              <p className="truncate text-[12px] font-bold text-white">{currentPhase.instrumentLabel}</p>
            </div>
          </div>
          <p className="mt-1.5 text-[11px] font-medium leading-snug text-white">
            {currentPhase.instruction}
          </p>
          <p className="mt-1 text-[10px] leading-snug text-slate-400">{currentPhase.detail}</p>

          <div className="mt-2 grid gap-1.5">
            <div className="flex items-start gap-1.5 rounded-lg bg-white/[0.03] px-2 py-1.5">
              <ShieldCheck size={11} className="mt-0.5 shrink-0 text-emerald-300" />
              <p className="text-[9px] leading-snug text-slate-300">
                <span className="font-semibold text-slate-200">Nega muhim:</span>{' '}
                {currentPhase.rationale}
              </p>
            </div>
            <div className="flex items-start gap-1.5 rounded-lg bg-amber-400/[0.06] px-2 py-1.5">
              <AlertTriangle size={11} className="mt-0.5 shrink-0 text-amber-300" />
              <p className="text-[9px] leading-snug text-amber-100/90">
                <span className="font-semibold text-amber-200">Xavf:</span> {currentPhase.risk}
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {procedure.completed && (
        <div className="mt-3 rounded-xl border border-emerald-400/35 bg-emerald-400/10 p-2.5">
          <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-emerald-300">
            <CheckCircle2 size={11} /> Operatsiya yakunlandi
          </p>
          <p className="mt-1 text-[11px] leading-snug text-emerald-100">
            {clinicalCase.operation} muvaffaqiyatli bajarildi. Bemor barqaror.
          </p>
        </div>
      )}

      {/* Automatic in-cavity action: the hand is frozen against tremor and the
          instrument finishes the movement by itself in a close-up view. While
          the tool is arming, the same card explains the pre-lock cue. */}
      {assist && (
        <div
          data-procedure-assist={assist.toolId}
          data-procedure-assist-correct={assist.correct ? '1' : '0'}
          data-procedure-assist-phase={assist.phase}
          data-procedure-assist-progress={Math.round(assist.progress * 100)}
          className={`mt-3 rounded-xl border p-2.5 ${
            arming
              ? 'border-amber-400/45 bg-amber-400/[0.09]'
              : assist.correct
                ? 'border-emerald-400/40 bg-emerald-400/[0.1]'
                : 'border-amber-400/35 bg-amber-400/[0.08]'
          }`}
        >
          <p
            className={`flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider ${
              arming ? 'text-amber-300' : assist.correct ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {arming ? <Crosshair size={10} className="animate-pulse" /> : <Lock size={10} />}
            {arming ? 'Qotishga tayyorlanmoqda…' : 'Qo‘l qotirildi — avtomatik harakat'}
          </p>
          <p className="mt-1 flex items-center justify-between gap-2 text-[11px] font-medium text-white">
            <span className="truncate">
              {arming
                ? `${assist.toolLabel}: 4 burchakli maydon oldida ushlab turing`
                : `${assist.toolLabel}: ${assist.action}…`}
            </span>
            <span className="font-mono text-[10px] text-slate-300">
              {Math.round(assist.progress * 100)}%
            </span>
          </p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
            <motion.div
              className={`h-full rounded-full ${
                arming
                  ? 'bg-gradient-to-r from-amber-400 to-yellow-300'
                  : assist.correct
                    ? 'bg-gradient-to-r from-emerald-400 to-cyan-300'
                    : 'bg-gradient-to-r from-amber-400 to-orange-300'
              }`}
              animate={{ width: `${Math.max(2, assist.progress * 100)}%` }}
              transition={{ ease: 'linear', duration: 0.18 }}
            />
          </div>
          {arming ? (
            <p className="mt-1.5 text-[9px] leading-snug text-amber-200/85">
              Qo‘lni qimirlatmasdan 4 burchakli maydon oldida ushlab turing — ramka yashil
              bo‘lishi bilan asbob qotadi va {assist.action.toLowerCase()} boshlanadi.
            </p>
          ) : (
            !assist.correct &&
            !procedure.completed && (
              <p className="mt-1.5 text-[9px] leading-snug text-amber-200/80">
                Bu bosqichda {currentPhase?.instrumentLabel} kerak — bu asbob bilan qorin
                ichida mashq qilindi.
              </p>
            )
          )}
        </div>
      )}

      {/* Completed steps: compact, so the trainee can see the path travelled
          without being distracted from the current step. */}
      {donePhases.length > 0 && (
        <div className="mt-3 space-y-1">
          {donePhases.map((phase, index) => (
            <div
              key={phase.id}
              className="flex items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/[0.05] px-2.5 py-1"
            >
              <CheckCircle2 size={12} className="shrink-0 text-emerald-400" />
              <p className="min-w-0 flex-1 truncate text-[10px] text-emerald-200/90">
                {index + 1}. {phase.label}
              </p>
              <span className="text-[8px] text-emerald-300/60">{phase.instrumentLabel}</span>
            </div>
          ))}
        </div>
      )}

      {!procedure.completed && remaining > 0 && (
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-1.5 text-[9px] text-slate-500">
          <Lock size={11} className="shrink-0" />
          Keyingi {remaining} bosqich joriy qadam tugagach ochiladi.
        </div>
      )}

      {/* Only shown when the engine has something extra to say (wrong tool,
          tool held). The step instruction above is not repeated. */}
      {!procedure.completed &&
        ((procedure.message && procedure.message !== currentPhase?.instruction) || procedure.heldLabel) && (
          <div className="mt-3 rounded-xl border border-sky-400/25 bg-sky-400/[0.06] p-2.5">
            {procedure.message && procedure.message !== currentPhase?.instruction && (
              <>
                <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                  <Hand size={11} className="text-sky-400" /> Hozirgi ko‘rsatma
                </p>
                <p className="mt-1 text-[11px] leading-snug text-slate-200">{procedure.message}</p>
              </>
            )}
            {procedure.heldLabel && (
              <p className="mt-1.5 flex items-center gap-1 text-[10px] text-sky-200">
                <Scissors size={10} /> Qo‘lda: <strong>{procedure.heldLabel}</strong>
              </p>
            )}
          </div>
        )}

      <div className="mt-2.5 flex items-center justify-between text-[9px] text-slate-500">
        <span className="flex items-center gap-1">
          <Hand size={10} /> Chimchilash — olish / qo‘yish · Qoringa tushiring — qotib, o‘zi bajaradi
        </span>
        <button
          onClick={resetProcedure}
          className="flex items-center gap-1 font-medium text-sky-300 hover:text-sky-200"
        >
          <RotateCcw size={10} /> Qaytadan
        </button>
      </div>

      <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2 text-[9px] leading-snug text-slate-500">
        <Activity size={11} className="mt-0.5 shrink-0 text-slate-400" />
        O‘quv simulyatori — haqiqiy klinik operatsiya yoki tibbiy sertifikatlash o‘rnini bosmaydi.
      </p>
    </div>
  );
}
