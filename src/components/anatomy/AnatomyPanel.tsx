import { motion } from 'framer-motion';
import {
  Activity,
  Award,
  BookOpen,
  CheckCircle2,
  Columns2,
  Eye,
  EyeOff,
  Focus,
  Hand,
  HelpCircle,
  Layers,
  MoveRight,
  RotateCcw,
  Scissors,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { AnatomyLayerId, AnatomyOrganId, ClippingAxis, WorkspaceModule } from '../../types';
import {
  ANATOMY_LAYERS,
  ANATOMY_ORGANS,
  QUIZ_ORGAN_IDS,
  SUBSTRUCTURE_LABELS_UZ,
} from '../../data/anatomy';
import type { AnatomySelection } from '../3d/AnatomyModel';

interface Props {
  module: WorkspaceModule;
  visibleLayers: Record<AnatomyLayerId, boolean>;
  selection: AnatomySelection | null;
  isolatedOrgan: AnatomyOrganId | null;
  inspectingOrgan: AnatomyOrganId | null;
  compareOrgans: [AnatomyOrganId, AnatomyOrganId] | null;
  externalOpacity: number;
  muscleOpacity: number;
  clipAxis: ClippingAxis;
  clipOffset: number;
  animatePhysiology: boolean;
  gestureControlEnabled: boolean;
  quizIndex: number;
  quizScore: number;
  quizAttempts: number;
  quizFeedback: 'idle' | 'correct' | 'wrong';
  onToggleLayer: (layer: AnatomyLayerId) => void;
  onApplyPresetLayers: (preset: 'full' | 'organs' | 'musculoskeletal') => void;
  onSelectOrgan: (organId: AnatomyOrganId) => void;
  onToggleIsolate: (organId: AnatomyOrganId) => void;
  onToggleInspect: (organId: AnatomyOrganId) => void;
  onSetCompare: (pair: [AnatomyOrganId, AnatomyOrganId] | null) => void;
  onChangeExternalOpacity: (value: number) => void;
  onChangeMuscleOpacity: (value: number) => void;
  onChangeClipAxis: (axis: ClippingAxis) => void;
  onChangeClipOffset: (offset: number) => void;
  onTogglePhysiology: () => void;
  onToggleGestureControl: () => void;
  onResetAnatomy: () => void;
  onAskAssistant: (topic: string) => void;
  onRestartQuiz: () => void;
  onNextQuiz: () => void;
}

const SELECTABLE_ORGANS: AnatomyOrganId[] = [
  'brain',
  'heart',
  'lungs',
  'liver',
  'stomach',
  'spleen',
  'pancreas',
  'small_intestine',
  'large_intestine',
  'kidneys',
  'bladder',
  'vessels',
];

const SHORT_ORGAN_LABEL: Record<AnatomyOrganId, string> = {
  external_body: 'Tana',
  skeleton: 'Skelet',
  muscles: 'Mushak',
  brain: 'Miya',
  heart: 'Yurak',
  vessels: 'Tomirlar',
  lungs: 'O‘pka',
  esophagus: 'Qizilo‘ngach',
  liver: 'Jigar',
  stomach: 'Oshqozon',
  spleen: 'Taloq',
  pancreas: 'Me’da osti bezi',
  small_intestine: 'Ing. ichak',
  large_intestine: 'Yo‘g‘. ichak',
  kidneys: 'Buyrak',
  bladder: 'Qovuq',
};

export function AnatomyPanel({
  module,
  visibleLayers,
  selection,
  isolatedOrgan,
  inspectingOrgan,
  compareOrgans,
  externalOpacity,
  muscleOpacity,
  clipAxis,
  clipOffset,
  animatePhysiology,
  gestureControlEnabled,
  quizIndex,
  quizScore,
  quizAttempts,
  quizFeedback,
  onToggleLayer,
  onApplyPresetLayers,
  onSelectOrgan,
  onToggleIsolate,
  onToggleInspect,
  onSetCompare,
  onChangeExternalOpacity,
  onChangeMuscleOpacity,
  onChangeClipAxis,
  onChangeClipOffset,
  onTogglePhysiology,
  onToggleGestureControl,
  onResetAnatomy,
  onAskAssistant,
  onRestartQuiz,
  onNextQuiz,
}: Props) {
  if (module === 'quiz') {
    const finished = quizIndex >= QUIZ_ORGAN_IDS.length;
    const targetId = QUIZ_ORGAN_IDS[Math.min(quizIndex, QUIZ_ORGAN_IDS.length - 1)];
    const targetOrgan = ANATOMY_ORGANS[targetId];

    return (
      <div data-ui-interactive className="pointer-events-auto rounded-2xl border border-white/10 bg-[#07142a]/95 p-4 shadow-glass backdrop-blur-xl">
        <div className="flex items-start gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-cyan-400/15 text-cyan-300">
            <HelpCircle size={18} />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-300/80">Bilim sinovi</p>
            <h2 className="text-sm font-bold text-white">A’zoni topish mashqi</h2>
          </div>
        </div>

        {!finished ? (
          <>
            <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
              <span>Savol: {quizIndex + 1}/{QUIZ_ORGAN_IDS.length}</span>
              <span className="font-mono font-semibold text-emerald-300">Ball: {quizScore}/{quizAttempts || 0}</span>
            </div>

            <div className="mt-3 rounded-xl border border-sky-400/25 bg-sky-400/[0.08] p-3">
              <p className="text-[11px] font-semibold text-sky-200">3D modelda quyidagi a’zoni topib bosing:</p>
              <p className="mt-1.5 text-base font-bold text-white">{targetOrgan.nameUz}</p>
              <p className="text-[11px] italic text-slate-400">{targetOrgan.nameLat}</p>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-300">{targetOrgan.summary}</p>
            </div>

            {quizFeedback === 'correct' && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-xl border border-emerald-400/35 bg-emerald-500/15 p-3 text-xs text-emerald-100">
                <p className="flex items-center gap-1.5 font-semibold"><CheckCircle2 size={15} /> To‘g‘ri topdingiz!</p>
                <button
                  onClick={onNextQuiz}
                  className="mt-2 w-full rounded-lg bg-emerald-500/30 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500/45"
                >
                  Keyingi savol →
                </button>
              </motion.div>
            )}

            {quizFeedback === 'wrong' && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-xl border border-rose-400/35 bg-rose-500/15 p-3 text-xs text-rose-100">
                <p className="flex items-center gap-1.5 font-semibold"><XCircle size={15} /> Boshqa a’zoni tanladingiz</p>
                <p className="mt-1 text-[11px] text-rose-200/80">Modelni aylantiring yoki mushak qatlamini shaffof qilib qayta urinib ko‘ring.</p>
              </motion.div>
            )}
          </>
        ) : (
          <div className="mt-4 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-center">
            <Award size={28} className="mx-auto text-emerald-300" />
            <p className="mt-2 text-sm font-bold text-white">Sinov yakunlandi!</p>
            <p className="mt-1 font-mono text-lg font-bold text-emerald-300">
              {quizScore} / {QUIZ_ORGAN_IDS.length} to‘g‘ri ({quizAttempts} urinish)
            </p>
            <button
              onClick={onRestartQuiz}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-500 py-2 text-xs font-semibold text-white hover:bg-sky-400"
            >
              <RotateCcw size={14} /> Qaytadan boshlash
            </button>
          </div>
        )}

        <div className="mt-4 border-t border-white/10 pt-3">
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="text-slate-300">Mushaklar shaffofligi</span>
            <span className="font-mono text-sky-300">{Math.round(muscleOpacity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muscleOpacity}
            onChange={(e) => onChangeMuscleOpacity(Number(e.target.value))}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-sky-400"
          />
        </div>
      </div>
    );
  }

  const selectedInfo = selection ? ANATOMY_ORGANS[selection.organId] : null;
  const subLabel =
    selection?.subName && SUBSTRUCTURE_LABELS_UZ[selection.subName]
      ? SUBSTRUCTURE_LABELS_UZ[selection.subName]
      : selection?.subName;

  return (
    <div data-ui-interactive className="pointer-events-auto flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#07142a]/95 p-3.5 shadow-glass backdrop-blur-xl">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-sky-400/15 text-sky-300">
            <Layers size={17} />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-300/80">Anatomiya laboratoriyasi</p>
            <h2 className="text-sm font-bold text-white">Inson anatomiyasi</h2>
          </div>
        </div>
        <button
          onClick={onResetAnatomy}
          title="Anatomiya modelini to‘liq tiklash"
          className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-medium text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <RotateCcw size={11} /> Tiklash
        </button>
      </div>

      {/* Quick layer presets */}
      <div className="grid grid-cols-3 gap-1">
        <button onClick={() => onApplyPresetLayers('organs')} className="rounded-lg border border-white/10 bg-white/[0.04] py-1.5 text-[10px] font-medium text-slate-200 hover:bg-white/10">
          Ichki a’zolar
        </button>
        <button onClick={() => onApplyPresetLayers('musculoskeletal')} className="rounded-lg border border-white/10 bg-white/[0.04] py-1.5 text-[10px] font-medium text-slate-200 hover:bg-white/10">
          Skelet + Mushak
        </button>
        <button onClick={() => onApplyPresetLayers('full')} className="rounded-lg border border-white/10 bg-white/[0.04] py-1.5 text-[10px] font-medium text-slate-200 hover:bg-white/10">
          To‘liq tana
        </button>
      </div>

      {/* Layer toggles */}
      <div className="space-y-1">
        {ANATOMY_LAYERS.map((layer) => {
          const active = visibleLayers[layer.id];
          return (
            <button
              key={layer.id}
              onClick={() => onToggleLayer(layer.id)}
              className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${
                active ? 'border-sky-400/30 bg-sky-400/[0.08] text-white' : 'border-white/[0.06] bg-white/[0.02] text-slate-400 hover:bg-white/[0.05]'
              }`}
            >
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: layer.color }} />
                {layer.label}
              </span>
              {active ? <Eye size={13} className="text-sky-300" /> : <EyeOff size={13} className="text-slate-600" />}
            </button>
          );
        })}
      </div>

      {/* Transparency sliders */}
      <div className="space-y-2 border-t border-white/10 pt-2.5">
        {visibleLayers.external && (
          <div>
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="text-slate-300">Tashqi tana shaffofligi</span>
              <span className="font-mono text-sky-300">{Math.round(externalOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={externalOpacity}
              onChange={(e) => onChangeExternalOpacity(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-sky-400"
            />
          </div>
        )}
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="text-slate-300">Mushak qatlami shaffofligi</span>
            <span className="font-mono text-sky-300">{Math.round(muscleOpacity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={muscleOpacity}
            onChange={(e) => onChangeMuscleOpacity(Number(e.target.value))}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-sky-400"
          />
        </div>

        {/* Educational Cross-section clipping */}
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-2">
          <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <span className="flex items-center gap-1"><Scissors size={11} className="text-sky-400" /> Kesma tekisligi</span>
            <span className="font-mono text-sky-300">{clipAxis === 'none' ? 'O‘chiq' : clipAxis}</span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {([
              { id: 'none', label: 'Yo‘q' },
              { id: 'sagittal', label: 'Sagittal' },
              { id: 'coronal', label: 'Frontal' },
              { id: 'transverse', label: 'Goriz.' },
            ] as const).map((item) => (
              <button
                key={item.id}
                onClick={() => onChangeClipAxis(item.id)}
                className={`rounded py-1 text-[10px] font-medium transition ${
                  clipAxis === item.id ? 'bg-sky-500/25 text-sky-100' : 'bg-white/5 text-slate-400 hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          {clipAxis !== 'none' && (
            <input
              type="range"
              min={-1}
              max={1}
              step={0.04}
              value={clipOffset}
              onChange={(e) => onChangeClipOffset(Number(e.target.value))}
              className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-sky-400"
            />
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={onTogglePhysiology}
            className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-medium transition ${
              animatePhysiology ? 'border-emerald-400/35 bg-emerald-400/15 text-emerald-200' : 'border-white/10 bg-white/5 text-slate-400'
            }`}
          >
            <Activity size={12} /> Fiziologiya
          </button>
          <button
            onClick={onToggleGestureControl}
            className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-medium transition ${
              gestureControlEnabled ? 'border-sky-400/35 bg-sky-400/15 text-sky-200' : 'border-white/10 bg-white/5 text-slate-400'
            }`}
          >
            <Hand size={12} /> Qo‘l boshqaruvi
          </button>
        </div>
      </div>

      {/* Quick Organ Selector Pills (including separate Small & Large intestine) */}
      <div className="border-t border-white/10 pt-2.5">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">A’zoni tanlash</p>
        <div className="flex flex-wrap gap-1">
          {SELECTABLE_ORGANS.map((id) => (
            <button
              key={id}
              onClick={() => onSelectOrgan(id)}
              className={`rounded-md px-2 py-1 text-[10px] font-medium transition ${
                selection?.organId === id ? 'bg-sky-500/30 text-sky-100 ring-1 ring-sky-400/40' : 'bg-white/[0.04] text-slate-300 hover:bg-white/10'
              }`}
            >
              {SHORT_ORGAN_LABEL[id]}
            </button>
          ))}
        </div>
      </div>

      {/* Selected Organ Details & Laboratory Actions */}
      {selectedInfo && (
        <div className="rounded-xl border border-sky-400/25 bg-sky-400/[0.06] p-3">
          <div>
            <p className="text-xs font-bold text-white">{selectedInfo.nameUz}</p>
            <p className="text-[10px] italic text-sky-300/80">{selectedInfo.nameLat}</p>
            {subLabel && <p className="mt-0.5 text-[10px] font-medium text-cyan-200">Qism: {subLabel}</p>}
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1">
            <button
              onClick={() => onToggleIsolate(selectedInfo.id)}
              className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[10px] font-semibold transition ${
                isolatedOrgan === selectedInfo.id ? 'bg-amber-500/25 text-amber-200' : 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/40'
              }`}
            >
              <Focus size={11} /> {isolatedOrgan === selectedInfo.id ? 'Barchasi' : 'Ajratish'}
            </button>
            <button
              onClick={() => onToggleInspect(selectedInfo.id)}
              className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[10px] font-semibold transition ${
                inspectingOrgan === selectedInfo.id ? 'bg-emerald-500/25 text-emerald-200' : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <MoveRight size={11} /> {inspectingOrgan === selectedInfo.id ? 'Qaytarish' : 'Tekshirish'}
            </button>
            <button
              onClick={() => {
                if (compareOrgans) {
                  onSetCompare(null);
                } else {
                  const pairWith: AnatomyOrganId =
                    selectedInfo.id === 'small_intestine'
                      ? 'large_intestine'
                      : selectedInfo.id === 'heart'
                        ? 'lungs'
                        : 'heart';
                  onSetCompare([selectedInfo.id, pairWith]);
                }
              }}
              className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[10px] font-semibold transition ${
                compareOrgans ? 'bg-violet-500/30 text-violet-100' : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <Columns2 size={11} /> {compareOrgans ? 'Yopish' : 'Taqqoslash'}
            </button>
          </div>

          {compareOrgans && (
            <div className="mt-2 rounded-lg border border-violet-400/25 bg-violet-500/10 p-2 text-[10px] text-violet-100">
              <p className="font-semibold">Yonma-yon taqqoslash (3D):</p>
              <div className="mt-1 grid grid-cols-2 gap-1.5">
                <select
                  value={compareOrgans[0]}
                  onChange={(e) => onSetCompare([e.target.value as AnatomyOrganId, compareOrgans[1]])}
                  className="rounded border border-white/15 bg-ink-900 px-1.5 py-1 text-[10px] text-white"
                >
                  {SELECTABLE_ORGANS.map((id) => (
                    <option key={id} value={id}>{SHORT_ORGAN_LABEL[id]}</option>
                  ))}
                </select>
                <select
                  value={compareOrgans[1]}
                  onChange={(e) => onSetCompare([compareOrgans[0], e.target.value as AnatomyOrganId])}
                  className="rounded border border-white/15 bg-ink-900 px-1.5 py-1 text-[10px] text-white"
                >
                  {SELECTABLE_ORGANS.map((id) => (
                    <option key={id} value={id}>{SHORT_ORGAN_LABEL[id]}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <p className="mt-2 text-[11px] leading-relaxed text-slate-300">{selectedInfo.summary}</p>
          <ul className="mt-2 space-y-1 text-[10px] text-slate-400">
            {selectedInfo.facts.map((fact) => (
              <li key={fact} className="flex items-start gap-1.5">
                <BookOpen size={10} className="mt-0.5 shrink-0 text-sky-400" />
                <span>{fact}</span>
              </li>
            ))}
          </ul>
          <button
            onClick={() => onAskAssistant(`${selectedInfo.nameUz} haqida batafsil tushuntir`)}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/15 py-1.5 text-[11px] font-semibold text-cyan-100 hover:bg-cyan-400/25"
          >
            <Sparkles size={12} /> Yordamchidan so‘rash
          </button>
        </div>
      )}
    </div>
  );
}
