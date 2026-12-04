import { Layers, RotateCcw, RotateCw, Scan, Search, ZoomIn, ZoomOut } from 'lucide-react';
import type { AnatomyOrganId, CoordinationView } from '../../types';
import {
  COORDINATION_ORGAN_IDS,
  COORDINATION_ORGAN_LABELS,
  COORDINATION_VIEWS,
} from '../../data/coordination';
import { ANATOMY_ORGANS } from '../../data/anatomy';

interface Props {
  view: CoordinationView;
  selectedOrgan: AnatomyOrganId | null;
  rotation: number;
  zoom: number;
  onChangeView: (view: CoordinationView) => void;
  onSelectOrgan: (organId: AnatomyOrganId) => void;
  onChangeRotation: (rotation: number) => void;
  onChangeZoom: (zoom: number) => void;
}

export function CoordinationAnatomyPanel({
  view,
  selectedOrgan,
  rotation,
  zoom,
  onChangeView,
  onSelectOrgan,
  onChangeRotation,
  onChangeZoom,
}: Props) {
  const activeView = COORDINATION_VIEWS.find((item) => item.id === view) ?? COORDINATION_VIEWS[0];
  const organInfo = selectedOrgan ? ANATOMY_ORGANS[selectedOrgan] : null;
  const organLabel = selectedOrgan
    ? COORDINATION_ORGAN_LABELS[selectedOrgan] ?? ANATOMY_ORGANS[selectedOrgan].nameUz
    : 'A’zo tanlanmagan';

  return (
    <div
      data-ui-interactive
      className="pointer-events-auto mt-3 rounded-2xl border border-white/10 bg-[#07142a]/85 p-4 shadow-glass backdrop-blur-xl"
    >
      <div className="flex items-center gap-2">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
          <Layers size={16} />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-300/80">Anatomik qatlamlar</p>
          <h3 className="truncate text-xs font-bold text-white">Bemor ko‘rinishi</h3>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-1.5">
        {COORDINATION_VIEWS.map((item) => (
          <button
            key={item.id}
            onClick={() => onChangeView(item.id)}
            className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition ${
              view === item.id
                ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-100'
                : 'border-white/[0.06] bg-white/[0.02] text-slate-300 hover:border-white/15 hover:bg-white/[0.06]'
            }`}
          >
            <Scan size={13} className={view === item.id ? 'text-emerald-300' : 'text-slate-500'} />
            <span className="flex-1">{item.label}</span>
            {view === item.id && <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[10px] leading-snug text-slate-500">{activeView.description}</p>

      {(view === 'anatomy' || view === 'organs') && (
        <div className="mt-3 border-t border-white/[0.07] pt-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <Search size={11} className="text-sky-400" /> A’zolar
            </span>
            <span className="text-[10px] text-slate-500">Tanlash uchun bosing</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1">
            {COORDINATION_ORGAN_IDS.map((organId) => (
              <button
                key={organId}
                onClick={() => onSelectOrgan(organId)}
                className={`truncate rounded-md border px-2 py-1.5 text-[10px] font-medium transition ${
                  selectedOrgan === organId
                    ? 'border-sky-400/45 bg-sky-400/20 text-sky-100'
                    : 'border-white/[0.06] bg-white/[0.02] text-slate-400 hover:bg-white/[0.07] hover:text-white'
                }`}
              >
                {COORDINATION_ORGAN_LABELS[organId] ?? ANATOMY_ORGANS[organId].nameUz}
              </button>
            ))}
          </div>

          <div className="mt-3 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
            <p className="truncate text-[11px] font-semibold text-white">{organLabel}</p>
            {organInfo && (
              <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-500">
                {organInfo.nameLat}
              </p>
            )}
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => onChangeRotation(rotation - Math.PI / 8)}
                  title="Chapga aylantirish"
                  className="rounded-md border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw size={12} />
                </button>
                <button
                  onClick={() => onChangeRotation(0)}
                  title="Aylanishni tiklash"
                  className="rounded-md border border-white/[0.06] bg-white/[0.02] px-1.5 py-1.5 text-[9px] text-slate-500 hover:text-white"
                >
                  0°
                </button>
                <button
                  onClick={() => onChangeRotation(rotation + Math.PI / 8)}
                  title="O‘ngga aylantirish"
                  className="rounded-md border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <RotateCw size={12} />
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => onChangeZoom(Math.max(0.7, Math.round((zoom - 0.1) * 10) / 10))}
                  title="Kichraytirish"
                  className="rounded-md border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <ZoomOut size={12} />
                </button>
                <span className="w-8 text-center font-mono text-[10px] text-sky-300">{zoom.toFixed(1)}x</span>
                <button
                  onClick={() => onChangeZoom(Math.min(1.8, Math.round((zoom + 0.1) * 10) / 10))}
                  title="Kattalashtirish"
                  className="rounded-md border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <ZoomIn size={12} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <p className="mt-3 text-[10px] leading-snug text-slate-500">
        Sahnada sichqoncha bilan aylantiring, g‘ildirak bilan yaqinlashtiring. A’zoni tanlab, alohida aylantirish va
        kattalashtirish mumkin.
      </p>
    </div>
  );
}
