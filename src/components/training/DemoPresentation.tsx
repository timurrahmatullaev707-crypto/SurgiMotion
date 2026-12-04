import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Presentation,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import type { AnatomyOrganId, CameraPreset, CameraStatus, UISnapshot, WorkspaceModule } from '../../types';

export interface DemoStep {
  id: number;
  title: string;
  body: string;
  durationSec: number;
  module: WorkspaceModule;
  preset: CameraPreset;
  organFocus?: AnatomyOrganId | null;
  action?: 'camera' | 'calibrate' | 'attach' | 'results';
}

const DEMO_STEPS: DemoStep[] = [
  {
    id: 1,
    title: 'SurgiMotion 3D bilan tanishuv',
    body: 'SurgiMotion 3D — oddiy noutbuk veb-kamerasi va real ilmiy 3D anatomiya modellari asosida yaratilgan interaktiv tibbiy ta’lim simulyatori.',
    durationSec: 7,
    module: 'anatomy',
    preset: 'cinematic',
  },
  {
    id: 2,
    title: '3D Inson Anatomiyasi Atlasi',
    body: 'Skelet, mushak, yurak-qon tomir, nafas olish, hazm qilish, siydik chiqarish va bosh miya tizimlari BodyParts3D ilmiy modellari asosida ko‘rsatiladi.',
    durationSec: 8,
    module: 'anatomy',
    preset: 'default',
  },
  {
    id: 3,
    title: 'Yurak, nafas va qon aylanishi',
    body: 'Real vaqtli yurak urishi, o‘pka nafas olishi va arterial/venoz qon oqimi animatsiyasi hamda a’zolarni ajratib o‘rganish imkoniyati.',
    durationSec: 8,
    module: 'anatomy',
    preset: 'closeup',
    organFocus: 'heart',
  },
  {
    id: 4,
    title: 'Veb-kamera ruxsati va maxfiylik',
    body: 'Kamera tasviri hech qanday serverga yuborilmaydi va yozib olinmaydi — barcha 21 nuqtali qo‘l kuzatuvi lokal brauzerda ishlaydi.',
    durationSec: 8,
    module: 'coordination',
    preset: 'default',
    action: 'camera',
  },
  {
    id: 5,
    title: 'Ikki qo‘lni real vaqtda aniqlash',
    body: 'MediaPipe Hand Landmarker chap va o‘ng qo‘lni mustaqil aniqlab, kaft yo‘nalishi, barmoq bukilishi va chimchilash ishorasini kuzatadi.',
    durationSec: 8,
    module: 'coordination',
    preset: 'default',
  },
  {
    id: 6,
    title: 'Boshlang‘ich holatni kalibrlash',
    body: 'Foydalanuvchi qo‘llarining markazi va kaft o‘lchami kalibrlanib, kamera koordinatalari 3D muhitga aniq moslashtiriladi.',
    durationSec: 7,
    module: 'coordination',
    preset: 'closeup',
    action: 'calibrate',
  },
  {
    id: 7,
    title: 'Realistik 3D virtual qo‘llar',
    body: 'Skelet suyaklari bilan bog‘langan 3D qo‘l modellari foydalanuvchi barmoqlarining bukilishi va bilak burilishini silliq takrorlaydi.',
    durationSec: 8,
    module: 'coordination',
    preset: 'closeup',
  },
  {
    id: 8,
    title: 'Ta’limiy asboblar bilan ishlash',
    body: 'Chimchilash ishorasi orqali pinset, skalpel yoki igna tutgich olinadi va obyektlar bilan xavfsiz ta’limiy o‘zaro ta’sir bajariladi.',
    durationSec: 8,
    module: 'coordination',
    preset: 'closeup',
    action: 'attach',
  },
  {
    id: 9,
    title: 'Mashq: “Ikki qo‘l koordinatsiyasi”',
    body: 'Ikkala asbob yordamida rangli halqalarni maqsad ustunchalariga joylashtiring. Haqiqiy qo‘llar ko‘rinsa, boshqaruv darhol sizga o‘tadi.',
    durationSec: 12,
    module: 'coordination',
    preset: 'default',
  },
  {
    id: 10,
    title: 'Yakuniy natijalar tahlili',
    body: 'Simulyator vaqt, joylashtirish aniqligi, ortiqcha harakatlar va ikki qo‘l koordinatsiyasi asosida real ta’limiy bahoni ko‘rsatadi.',
    durationSec: 7,
    module: 'coordination',
    preset: 'default',
    action: 'results',
  },
];

interface Props {
  status: CameraStatus;
  snapshot: UISnapshot;
  onChangeModule: (module: WorkspaceModule) => void;
  onSetPreset: (preset: CameraPreset) => void;
  onSelectOrgan: (organId: AnatomyOrganId | null) => void;
  onStartCamera: () => void;
  onOpenCalibration: () => void;
  onAttachTools: () => void;
  onStartAutoSim: () => void;
  onShowResults: () => void;
  onClose: () => void;
}

export function DemoPresentation({
  status,
  snapshot,
  onChangeModule,
  onSetPreset,
  onSelectOrgan,
  onStartCamera,
  onOpenCalibration,
  onAttachTools,
  onStartAutoSim,
  onShowResults,
  onClose,
}: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [stepProgress, setStepProgress] = useState(0);
  const step = DEMO_STEPS[stepIndex];

  useEffect(() => {
    onChangeModule(step.module);
    onSetPreset(step.preset);
    onSelectOrgan(step.organFocus ?? null);
    if (step.id === 7 && status.state !== 'ready' && !snapshot.autoDemo) {
      onStartAutoSim();
    }
    if (step.action === 'attach') {
      onAttachTools();
    }
    if (step.action === 'results') {
      onShowResults();
    }
  }, [stepIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!autoPlay) return;
    setStepProgress(0);
    const totalMs = step.durationSec * 1000;
    const started = performance.now();
    const timer = window.setInterval(() => {
      const ratio = Math.min(1, (performance.now() - started) / totalMs);
      setStepProgress(ratio);
      if (ratio >= 1) {
        if (stepIndex < DEMO_STEPS.length - 1) {
          setStepIndex((i) => i + 1);
        } else {
          setAutoPlay(false);
        }
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [autoPlay, step.durationSec, stepIndex]);

  const cameraReady = status.state === 'ready';
  const bothDetected = cameraReady && status.presentHands.Left && status.presentHands.Right;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 16 }}
      data-ui-interactive
      className="pointer-events-auto fixed bottom-20 left-1/2 z-30 w-[min(94vw,660px)] -translate-x-1/2 rounded-2xl border border-sky-400/30 bg-[#07152c]/95 p-4 shadow-glass backdrop-blur-xl"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-sky-400/20 text-sky-300">
            <Presentation size={15} />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-widest text-sky-300">
            Demo Day Taqdimoti · {stepIndex + 1}/{DEMO_STEPS.length}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              cameraReady && !snapshot.autoDemo
                ? 'bg-emerald-400/15 text-emerald-300'
                : 'bg-violet-400/15 text-violet-200'
            }`}
          >
            {cameraReady && !snapshot.autoDemo ? 'Jonli kamera' : 'Simulyatsiya'}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setAutoPlay((v) => !v)}
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10"
          >
            {autoPlay ? <Pause size={12} /> : <Play size={12} />}
            {autoPlay ? 'Pauza' : 'Davom'}
          </button>
          <button
            onClick={() => {
              setStepIndex(0);
              setAutoPlay(true);
            }}
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10"
            title="Qayta boshlash"
          >
            <RotateCcw size={13} />
          </button>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Taqdimotni yopish">
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-all duration-150"
          style={{ width: `${((stepIndex + (autoPlay ? stepProgress : 1)) / DEMO_STEPS.length) * 100}%` }}
        />
      </div>

      <div className="mt-3">
        <h3 className="text-sm font-bold text-white">{step.title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-300">{step.body}</p>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {step.action === 'camera' && !cameraReady && (
            <button
              onClick={onStartCamera}
              className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-400"
            >
              <Camera size={13} /> Kamerani yoqish
            </button>
          )}
          {step.action === 'camera' && !cameraReady && (
            <button
              onClick={() => {
                onStartAutoSim();
                setStepIndex((i) => Math.min(DEMO_STEPS.length - 1, i + 1));
              }}
              className="flex items-center gap-1.5 rounded-lg border border-violet-400/30 bg-violet-500/15 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-500/25"
            >
              <Sparkles size={13} /> Simulyatsiya bilan davom etish
            </button>
          )}
          {step.id === 5 && (
            <span className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium ${bothDetected ? 'bg-emerald-500/20 text-emerald-200' : 'bg-white/5 text-slate-300'}`}>
              <CheckCircle2 size={13} /> {bothDetected ? 'Ikkala qo‘l aniqlandi!' : snapshot.autoDemo ? 'Simulyatsiya qo‘llari faol' : 'Qo‘llarni kameraga ko‘rsating'}
            </span>
          )}
          {step.action === 'calibrate' && (
            <button
              onClick={onOpenCalibration}
              className="rounded-lg border border-sky-400/30 bg-sky-400/15 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-400/25"
            >
              Kalibrlash oynasini ochish
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            disabled={stepIndex === 0}
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-35"
            aria-label="Oldingi qadam"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            onClick={() => setStepIndex((i) => Math.min(DEMO_STEPS.length - 1, i + 1))}
            disabled={stepIndex === DEMO_STEPS.length - 1}
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20 disabled:opacity-35"
          >
            Keyingi <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
