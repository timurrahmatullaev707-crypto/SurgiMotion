import { useSyncExternalStore } from 'react';

export interface SurgicalPhase {
  id: string;
  label: string;
  instrument: string;
  instrumentLabel: string;
  instruction: string;
}

/** Four guided steps of the simulated operation. */
export const SURGICAL_PHASES: SurgicalPhase[] = [
  {
    id: 'incision',
    label: 'Kesma',
    instrument: 'scalpel',
    instrumentLabel: 'Skalpel',
    instruction: 'Skalpelni oling va operatsiya maydonida kesma qiling.',
  },
  {
    id: 'expose',
    label: 'To‘qimani ushlash',
    instrument: 'forceps',
    instrumentLabel: 'Pinset',
    instruction: 'Pinset bilan to‘qimani ushlab, maydonni oching.',
  },
  {
    id: 'suture',
    label: 'Tikish',
    instrument: 'needle_holder',
    instrumentLabel: 'Igna ushlagich',
    instruction: 'Igna ushlagich bilan tikuv qo‘ying.',
  },
  {
    id: 'dress',
    label: 'Bog‘lam',
    instrument: 'gauze',
    instrumentLabel: 'Steril salfetka',
    instruction: 'Steril salfetkani maydonga qo‘ying va bog‘lamni yoping.',
  },
];

export interface ProcedureSnapshot {
  phaseIndex: number;
  progress: number;
  heldId: string | null;
  heldLabel: string | null;
  message: string;
  status: 'idle' | 'holding' | 'working' | 'complete';
  completed: boolean;
  used: string[];
}

function initialState(): ProcedureSnapshot {
  return {
    phaseIndex: 0,
    progress: 0,
    heldId: null,
    heldLabel: null,
    message: SURGICAL_PHASES[0].instruction,
    status: 'idle',
    completed: false,
    used: [],
  };
}

let snapshot: ProcedureSnapshot = initialState();
const listeners = new Set<() => void>();
const resetListeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeProcedure(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function subscribeProcedureReset(listener: () => void) {
  resetListeners.add(listener);
  return () => resetListeners.delete(listener);
}

export function getProcedureSnapshot() {
  return snapshot;
}

export function updateProcedure(patch: Partial<ProcedureSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  emit();
}

export function resetProcedure() {
  snapshot = initialState();
  emit();
  for (const listener of resetListeners) listener();
}

export function useProcedureSnapshot() {
  return useSyncExternalStore(subscribeProcedure, getProcedureSnapshot, getProcedureSnapshot);
}
