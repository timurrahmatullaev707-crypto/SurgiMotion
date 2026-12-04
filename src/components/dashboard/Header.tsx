import {
  Activity,
  Bot,
  Camera,
  CameraOff,
  Eye,
  HelpCircle,
  Keyboard,
  Layers,
  Maximize2,
  Minimize2,
  Presentation,
  RotateCcw,
  Settings2,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CameraPreset, CameraStatus, ControlMode, WorkspaceModule } from '../../types';
import { formatTime } from '../../utils/math';

interface Props {
  module: WorkspaceModule;
  status: CameraStatus;
  controlMode: ControlMode;
  elapsed: number;
  sound: boolean;
  fullscreen: boolean;
  cameraPreset: CameraPreset;
  demoPresentation: boolean;
  assistantOpen: boolean;
  onChangeModule: (module: WorkspaceModule) => void;
  onCalibrate: () => void;
  onStopCamera: () => void;
  onReset: () => void;
  onToggleSound: () => void;
  onToggleFullscreen: () => void;
  onToggleSettings: () => void;
  onToggleMode: () => void;
  onChangePreset: (preset: CameraPreset) => void;
  onToggleDemoPresentation: () => void;
  onToggleAssistant: () => void;
}

const MODULES: Array<{ id: WorkspaceModule; label: string; icon: typeof Layers }> = [
  { id: 'anatomy', label: 'Anatomiya', icon: Layers },
  { id: 'coordination', label: 'Koordinatsiya', icon: Target },
  { id: 'quiz', label: 'Bilim sinovi', icon: HelpCircle },
];

const OR_PRESETS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'default', label: 'Umumiy' },
  { id: 'closeup', label: 'Bemor' },
  { id: 'detail', label: 'A’zolar' },
  { id: 'top', label: 'Tepa' },
  { id: 'cinematic', label: 'Aylanish' },
];

const ANATOMY_PRESETS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'default', label: 'Asosiy' },
  { id: 'closeup', label: 'Yaqin' },
  { id: 'top', label: 'Yuqori' },
  { id: 'cinematic', label: 'Kino' },
];

export function Header({
  module,
  status,
  controlMode,
  elapsed,
  sound,
  fullscreen,
  cameraPreset,
  demoPresentation,
  assistantOpen,
  onChangeModule,
  onCalibrate,
  onStopCamera,
  onReset,
  onToggleSound,
  onToggleFullscreen,
  onToggleSettings,
  onToggleMode,
  onChangePreset,
  onToggleDemoPresentation,
  onToggleAssistant,
}: Props) {
  const presets = module === 'coordination' ? OR_PRESETS : ANATOMY_PRESETS;

  return (
    <header
      data-ui-interactive
      className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#061024]/85 px-4 py-2 backdrop-blur-xl"
    >
      <div className="flex items-center gap-3">
        <div className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-sky-400 to-cyan-500 text-white shadow-lg shadow-sky-500/25">
          <Activity size={20} strokeWidth={2.4} />
          <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-[#061024] bg-emerald-400" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-bold tracking-tight text-white">SurgiMotion <span className="text-sky-400">3D</span></h1>
          </div>
          <p className="hidden text-[10px] text-slate-400 2xl:block">3D anatomiya va ikki qo‘l kuzatuv tibbiy ta’lim simulyatori</p>
        </div>

        <nav className="ml-2 flex items-center rounded-xl border border-white/10 bg-white/[0.04] p-0.5">
          {MODULES.map((m) => (
            <button
              key={m.id}
              onClick={() => onChangeModule(m.id)}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                module === m.id ? 'bg-sky-500/25 text-sky-100 shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              <m.icon size={13} />
              <span className="hidden sm:inline">{m.label}</span>
            </button>
          ))}
        </nav>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {module === 'coordination' && (
          <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 font-mono text-xs text-slate-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {formatTime(elapsed)}
          </div>
        )}

        <div className="hidden items-center rounded-lg border border-white/10 bg-white/[0.04] p-0.5 lg:flex">
          <Eye size={13} className="mx-1.5 text-slate-400" />
          {presets.map((p) => (
            <button
              key={p.id}
              onClick={() => onChangePreset(p.id)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                cameraPreset === p.id ? 'bg-sky-500/25 text-sky-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <button
          onClick={onToggleDemoPresentation}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            demoPresentation
              ? 'border-sky-400/50 bg-sky-500/25 text-sky-100'
              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          <Presentation size={14} /> <span className="hidden md:inline">Taqdimot</span>
        </button>

        <button
          onClick={onToggleAssistant}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            assistantOpen
              ? 'border-cyan-400/50 bg-cyan-500/25 text-cyan-100'
              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          <Bot size={14} /> <span className="hidden md:inline">Yordamchi</span>
        </button>

        <div
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
            controlMode === 'camera' && status.state === 'ready'
              ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300'
              : 'border-amber-400/25 bg-amber-400/10 text-amber-300'
          }`}
        >
          {controlMode === 'camera' ? <Camera size={14} /> : <Keyboard size={14} />}
          <span className="hidden xl:inline">
            {controlMode === 'camera' ? (status.state === 'ready' ? 'Kamera faol' : 'Kamera kutilyapti') : 'Qo‘lda rejim'}
          </span>
        </div>

        {status.state === 'ready' && (
          <button
            onClick={onStopCamera}
            title="Kamerani o‘chirish"
            className="flex items-center gap-1 rounded-lg border border-rose-400/30 bg-rose-500/15 px-2 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-500/25"
          >
            <CameraOff size={14} />
          </button>
        )}

        <button onClick={onToggleMode} title="Boshqarish rejimini almashtirish" className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white">
          {controlMode === 'camera' ? <Keyboard size={15} /> : <Camera size={15} />}
        </button>
        <button onClick={onCalibrate} className="flex items-center gap-1 rounded-lg border border-sky-400/25 bg-sky-400/10 px-2.5 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-400/20">
          <Camera size={14} /> <span className="hidden xl:inline">Kalibrlash</span>
        </button>
        <button onClick={onReset} title="Qayta boshlash" className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white">
          <RotateCcw size={15} />
        </button>
        <button onClick={onToggleSound} title={sound ? 'Ovozni o‘chirish' : 'Ovozni yoqish'} className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white">
          {sound ? <Volume2 size={15} /> : <VolumeX size={15} />}
        </button>
        <button onClick={onToggleFullscreen} title={fullscreen ? 'To‘liq ekrandan chiqish' : 'To‘liq ekran'} className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white">
          {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
        <button onClick={onToggleSettings} title="Sozlamalar" className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white">
          <Settings2 size={15} />
        </button>
      </div>
    </header>
  );
}

export function ConnectionBadge({ status }: { status: CameraStatus }) {
  if (status.state === 'ready' || status.state === 'idle') return null;
  return (
    <div className="pointer-events-auto absolute left-4 top-20 z-30 flex max-w-sm items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-100 backdrop-blur">
      <CameraOff size={15} className="mt-0.5 shrink-0" />
      <span>{status.message}</span>
    </div>
  );
}
