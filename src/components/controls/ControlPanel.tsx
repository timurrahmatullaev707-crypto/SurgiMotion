import { motion } from 'framer-motion';
import { ArrowLeftRight, Cpu, Eye, EyeOff, Hand, Keyboard, Radio, Settings2, Sparkles, X } from 'lucide-react';
import type { HandSide, Settings, ToolKind } from '../../types';
import { SIDE_LABELS, TOOL_LABELS, TOOL_OPTIONS } from '../../data/training';

interface Props {
  settings: Settings;
  tools: Record<HandSide, { kind: ToolKind; held: boolean }>;
  onChange: (patch: Partial<Settings>) => void;
  onSelectTool: (side: HandSide, kind: ToolKind) => void;
  onAttachTools: (attach: boolean) => void;
  onSwapTools: () => void;
  autoDemo: boolean;
  onToggleDemo: () => void;
  controlMode: 'camera' | 'manual';
  onToggleMode: () => void;
  onClose: () => void;
}

function Toggle({ checked, onClick, label, description }: { checked: boolean; onClick: () => void; label: string; description: string }) {
  return (
    <button onClick={onClick} className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5 text-left transition hover:bg-white/[0.05]">
      <span>
        <span className="block text-xs font-medium text-slate-200">{label}</span>
        <span className="mt-0.5 block text-[10px] text-slate-500">{description}</span>
      </span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${checked ? 'bg-sky-500' : 'bg-slate-700'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${checked ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

function Slider({ label, value, min, max, step, display, onChange }: {
  label: string; value: number; min: number; max: number; step: number; display: string; onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono text-sky-300">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-sky-400"
      />
    </div>
  );
}

export function ControlPanel({
  settings,
  tools,
  onChange,
  onSelectTool,
  onAttachTools,
  onSwapTools,
  autoDemo,
  onToggleDemo,
  controlMode,
  onToggleMode,
  onClose,
}: Props) {
  const anyHeld = tools.Left.held || tools.Right.held;

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      data-ui-interactive
      className="pointer-events-auto absolute right-4 top-20 z-30 max-h-[calc(100vh-6rem)] w-[min(92vw,330px)] overflow-y-auto rounded-2xl border border-white/10 bg-[#08152c]/95 p-4 shadow-glass backdrop-blur-xl"
    >
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-white"><Settings2 size={16} className="text-sky-400" /> Sozlamalar</div>
        <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"><X size={16} /></button>
      </div>

      <div className="space-y-4">
        <Slider
          label="Harakat sezuvchanligi"
          value={settings.sensitivity}
          min={0.5}
          max={1.8}
          step={0.05}
          display={`${settings.sensitivity.toFixed(2)}x`}
          onChange={(value) => onChange({ sensitivity: value })}
        />
        <Slider
          label="Silliqlash darajasi"
          value={settings.smoothing}
          min={0}
          max={1}
          step={0.05}
          display={`${Math.round(settings.smoothing * 100)}%`}
          onChange={(value) => onChange({ smoothing: value })}
        />

        {/* Adaptive rendering quality */}
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-200">
            <Cpu size={13} className="text-sky-400" /> Grafika sifati (i5 optimizatsiyasi)
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {([
              { id: 'high', label: 'Yuqori sifat' },
              { id: 'balanced', label: 'Tezkor (60 FPS)' },
            ] as const).map((q) => (
              <button
                key={q.id}
                onClick={() => onChange({ quality: q.id })}
                className={`rounded-lg py-1.5 text-[11px] font-medium transition ${
                  settings.quality === q.id ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/40' : 'bg-white/5 text-slate-400 hover:bg-white/10'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Toggle
            checked={settings.mirrored}
            onClick={() => onChange({ mirrored: !settings.mirrored })}
            label="Ko‘zgudagi kabi ko‘rsatish"
            description="Kamera harakati foydalanuvchiga mos bo‘ladi"
          />
          <Toggle checked={settings.sound} onClick={() => onChange({ sound: !settings.sound })} label="Ovozli signallar" description="Ushlash va joylashtirish tovushlari" />
          <Toggle checked={autoDemo} onClick={onToggleDemo} label="Avto-harakat yordami" description="Kamera ishlamaganda asboblarni avtomatik boshqaradi" />
        </div>

        <div className="space-y-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
          <p className="text-xs font-medium text-slate-200">Asboblarni tanlash</p>
          {(['Left', 'Right'] as const).map((side) => (
            <div key={side} className="space-y-1">
              <span className="text-[10px] text-slate-400">{SIDE_LABELS[side]}</span>
              <div className="grid grid-cols-3 gap-1">
                {TOOL_OPTIONS.map((kind) => (
                  <button
                    key={kind}
                    onClick={() => onSelectTool(side, kind)}
                    className={`rounded-md px-1.5 py-1 text-[10px] font-medium transition ${
                      tools[side].kind === kind ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/40' : 'bg-white/5 text-slate-400 hover:bg-white/10'
                    }`}
                  >
                    {TOOL_LABELS[kind]}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="flex gap-2 pt-1">
            <button
              onClick={() => onAttachTools(!anyHeld)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-sky-400/25 bg-sky-400/10 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-400/20"
            >
              <Hand size={13} /> {anyHeld ? 'Asboblarni joyiga qo‘yish' : 'Qo‘lga biriktirish'}
            </button>
            <button
              onClick={onSwapTools}
              title="Almashtirish"
              className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-slate-300 hover:bg-white/10"
            >
              <ArrowLeftRight size={14} />
            </button>
          </div>
        </div>

        <button onClick={onToggleMode} className="flex w-full items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-left transition hover:bg-white/[0.05]">
          <span className="flex items-center gap-2">
            {controlMode === 'camera' ? <Radio size={15} className="text-sky-400" /> : <Keyboard size={15} className="text-emerald-400" />}
            <span>
              <span className="block text-xs font-medium text-slate-200">Boshqarish rejimi</span>
              <span className="mt-0.5 block text-[10px] text-slate-500">{controlMode === 'camera' ? 'Kamera orqali kuzatuv' : 'Klaviatura va sichqoncha (zaxira)'}</span>
            </span>
          </span>
          <span className="text-[10px] font-semibold text-sky-300">ALMASHTIRISH</span>
        </button>

        <div className="rounded-xl border border-sky-400/15 bg-sky-400/[0.05] p-3 text-[10px] leading-relaxed text-slate-400">
          <span className="mb-1 flex items-center gap-1.5 font-semibold text-sky-200"><Sparkles size={12} /> Maslahat</span>
          Anatomiya bo‘limida istalgan a’zoni bosib ajrating; koordinatsiya mashqida chimchilash ishorasi bilan asbob va halqalarni boshqaring.
        </div>

        <div className="flex items-center gap-2 text-[10px] text-slate-500">
          {settings.mirrored ? <Eye size={12} /> : <EyeOff size={12} />} Video serverga yuborilmaydi va yozib olinmaydi.
        </div>
      </div>
    </motion.div>
  );
}
