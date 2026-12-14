import { useSyncExternalStore } from 'react';
import {
  CLINICAL_CASES,
  getClinicalCase,
  type ClinicalCase,
  type ClinicalPhase,
} from '../data/clinicalCases';
import { getFieldState, resetFieldState, type SurgicalFieldState } from './fieldState';

export type SurgicalPhase = ClinicalPhase;

/** Live phase list of the active clinical case. Reassigned by `startCase`. */
export let SURGICAL_PHASES: ClinicalPhase[] = CLINICAL_CASES[0].phases;

/** Live state of the automatic in-cavity action and its close-up view. */
export interface ProcedureAssist {
  toolId: string;
  toolLabel: string;
  action: string;
  /** True when this tool belongs to the current phase (it advances the procedure). */
  correct: boolean;
  /** Normalised action progress, 0..1. */
  progress: number;
  /** `arming` = about to lock; `active` = locked and performing the action. */
  phase: 'arming' | 'active';
}

export interface ProcedureSnapshot {
  /** Clinical case currently being operated on. */
  caseId: string;
  phaseIndex: number;
  progress: number;
  heldId: string | null;
  heldLabel: string | null;
  message: string;
  status: 'idle' | 'holding' | 'working' | 'complete';
  completed: boolean;
  used: string[];
  /** Wrong-tool actions performed during this operation (drives patient vitals). */
  errors: number;
  /** Mirror of the live wound condition, throttled with the other UI state. */
  field: SurgicalFieldState;
  assist: ProcedureAssist | null;
  /** Cases already finished on this device (persisted in localStorage). */
  completedCaseIds: string[];
}

const PROGRESS_KEY = 'surgimotion.clinical.progress.v1';

interface StoredProgress {
  activeCaseId: string | null;
  completed: string[];
}

function isKnownCase(id: string): boolean {
  return CLINICAL_CASES.some((item) => item.id === id);
}

function readProgress(): StoredProgress {
  if (typeof window === 'undefined') return { activeCaseId: null, completed: [] };
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { activeCaseId: null, completed: [] };
    const parsed = JSON.parse(raw) as { activeCaseId?: unknown; completed?: unknown };
    const completed = Array.isArray(parsed.completed)
      ? parsed.completed.filter(
          (id): id is string => typeof id === 'string' && isKnownCase(id),
        )
      : [];
    const activeCaseId =
      typeof parsed.activeCaseId === 'string' && isKnownCase(parsed.activeCaseId)
        ? parsed.activeCaseId
        : null;
    return { activeCaseId, completed };
  } catch {
    return { activeCaseId: null, completed: [] };
  }
}

const stored = readProgress();
let completedCaseIds: string[] = stored.completed;
let activeCaseId: string =
  stored.activeCaseId ?? CLINICAL_CASES.find((item) => !stored.completed.includes(item.id))?.id ?? CLINICAL_CASES[0].id;

SURGICAL_PHASES = getClinicalCase(activeCaseId)?.phases ?? CLINICAL_CASES[0].phases;

function persist() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({ activeCaseId, completed: completedCaseIds }),
    );
  } catch {
    // Private mode / storage disabled: progress simply stays in memory.
  }
}

function initialState(caseId: string): ProcedureSnapshot {
  const clinicalCase = getClinicalCase(caseId) ?? CLINICAL_CASES[0];
  SURGICAL_PHASES = clinicalCase.phases;
  resetFieldState();
  return {
    caseId: clinicalCase.id,
    phaseIndex: 0,
    progress: 0,
    heldId: null,
    heldLabel: null,
    message: clinicalCase.phases[0]?.instruction ?? '',
    status: 'idle',
    completed: false,
    used: [],
    errors: 0,
    field: { ...getFieldState() },
    assist: null,
    completedCaseIds,
  };
}

let snapshot: ProcedureSnapshot = initialState(activeCaseId);
const listeners = new Set<() => void>();
const resetListeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeProcedure(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function subscribeProcedureReset(listener: () => void) {
  resetListeners.add(listener);
  return () => {
    resetListeners.delete(listener);
  };
}

export function getProcedureSnapshot() {
  return snapshot;
}

/** Full data for the case in progress (or any case by id). */
export function getActiveCase(): ClinicalCase {
  return getClinicalCase(activeCaseId) ?? CLINICAL_CASES[0];
}

export function getCaseById(id: string | null | undefined): ClinicalCase | undefined {
  return getClinicalCase(id);
}

export function getActiveCaseId() {
  return activeCaseId;
}

export function getCompletedCaseIds(): string[] {
  return completedCaseIds;
}

/** A random case that has not been finished yet, or null when all are done. */
export function getRecommendedCaseId(): string | null {
  const remaining = CLINICAL_CASES.filter((item) => !completedCaseIds.includes(item.id));
  if (remaining.length === 0) return null;
  return remaining[Math.floor(Math.random() * remaining.length)].id;
}

export function updateProcedure(patch: Partial<ProcedureSnapshot>) {
  // The 3D engine writes the wound condition every frame; every UI emit should
  // carry the latest copy so the panel, vitals and monitor never disagree.
  snapshot = { ...snapshot, ...patch, field: { ...getFieldState() } };
  emit();
}

/**
 * Switch to a clinical case and reset its guided steps. Used by the intro
 * screen and by the "keyingi bemor" flow.
 */
export function startCase(caseId: string) {
  if (!isKnownCase(caseId)) return;
  activeCaseId = caseId;
  SURGICAL_PHASES = getClinicalCase(caseId)?.phases ?? CLINICAL_CASES[0].phases;
  snapshot = initialState(caseId);
  persist();
  emit();
  for (const listener of resetListeners) listener();
}

/** Record the active case as completed (idempotent). */
export function markActiveCaseComplete() {
  if (completedCaseIds.includes(activeCaseId)) return;
  completedCaseIds = [...completedCaseIds, activeCaseId];
  snapshot = { ...snapshot, completedCaseIds };
  persist();
  emit();
}

/** Clear the saved clinical progress so the rotation starts from case one. */
export function resetClinicalProgress() {
  completedCaseIds = [];
  persist();
  snapshot = { ...snapshot, completedCaseIds };
  emit();
}

export function resetProcedure() {
  snapshot = initialState(activeCaseId);
  persist();
  emit();
  for (const listener of resetListeners) listener();
}

export function useProcedureSnapshot() {
  return useSyncExternalStore(subscribeProcedure, getProcedureSnapshot, getProcedureSnapshot);
}

/**
 * 0..1 progress of a named surgical step. Every case uses the same step ids in
 * its own order, so wound/tissue animation can follow the operation itself
 * instead of assuming a fixed instrument sequence.
 */
export function getPhaseFraction(
  phaseId: string,
  procedure: ProcedureSnapshot = getProcedureSnapshot(),
): number {
  const index = SURGICAL_PHASES.findIndex((phase) => phase.id === phaseId);
  if (index < 0) return 1;
  if (procedure.completed || procedure.phaseIndex > index) return 1;
  if (procedure.phaseIndex < index) return 0;
  return Math.max(0, Math.min(1, procedure.progress / 100));
}

export function getPhase(phaseId: string): ClinicalPhase | undefined {
  return SURGICAL_PHASES.find((phase) => phase.id === phaseId);
}

// Dev-only introspection for headless verification probes. It exposes the real
// store instance used by the running app, so a probe can fast-forward a case
// and check the completion/report flow without replaying every step.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__clinicalStore = {
    updateProcedure,
    startCase,
    markActiveCaseComplete,
    resetClinicalProgress,
    resetProcedure,
    getProcedureSnapshot,
    getRecommendedCaseId,
    getCompletedCaseIds,
  };
}
