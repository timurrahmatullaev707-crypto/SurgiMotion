import { getClinicalCase } from '../data/clinicalCases';
import type { ProcedureSnapshot } from './procedure';

/**
 * Live, derived patient physiology.
 *
 * The baseline comes from the current clinical case (admission vitals); the
 * procedure snapshot then pushes the numbers around: wrong-tool actions raise
 * heart rate and blood pressure, controlling a bleed or closing the wound lets
 * the patient settle, and a finished operation returns to a stable recovery
 * pattern. Nothing here is random, so the monitor and the HUD always agree.
 */
export interface VitalBaseline {
  hr: number;
  spo2: number;
  bpSys: number;
  bpDia: number;
  temp: number;
}

export type PatientStatus = 'stable' | 'watch' | 'critical';

export interface LiveVitals extends VitalBaseline {
  stability: number;
  status: PatientStatus;
  statusLabel: string;
  statusColor: string;
  rhythm: 'sinus' | 'tachy' | 'irregular';
  trend: 'rising' | 'falling' | 'steady';
  /** 0..1 position inside the current heartbeat, for pulse indicators. */
  pulse: number;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function round(value: number, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function parseNumber(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const match = value.replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  if (!match) return fallback;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function getVitalBaseline(caseId: string): VitalBaseline {
  const clinicalCase = getClinicalCase(caseId);
  const lookup = new Map<string, string>();
  for (const vital of clinicalCase?.vitals ?? []) lookup.set(vital.label, vital.value);

  const bp = (lookup.get('BP') ?? '120/80').split('/');
  return {
    hr: parseNumber(lookup.get('HR'), 78),
    spo2: parseNumber(lookup.get('SpO₂') ?? lookup.get('SpO2'), 98),
    bpSys: parseNumber(bp[0], 120),
    bpDia: parseNumber(bp[1], 80),
    temp: parseNumber(lookup.get('Temp'), 36.8),
  };
}

export function deriveVitals(
  procedure: ProcedureSnapshot,
  timeMs?: number,
): LiveVitals {
  const baseline = getVitalBaseline(procedure.caseId);
  const now =
    timeMs ??
    (typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now());
  const phases = getClinicalCase(procedure.caseId)?.phases ?? [];
  const activePhase =
    !procedure.completed && phases.length > 0
      ? phases[Math.min(procedure.phaseIndex, phases.length - 1)]
      : null;
  const instrument = activePhase?.instrument ?? null;
  const phaseProgress = procedure.progress / 100;
  const working = procedure.assist?.phase === 'active';
  const opening = instrument === 'scalpel' || instrument === 'retractor';
  const closing = instrument === 'needle_holder' || instrument === 'gauze';
  const controlling = instrument === 'hemostat' && phaseProgress > 0.4;
  const errorLoad = clamp(procedure.errors / 4, 0, 1);
  // The wound itself now drives physiology: bleeding tachycardia, a drop in
  // oxygen saturation and rough handling all have visible monitor consequences.
  const bleedLoad = clamp(procedure.field.bleed, 0, 1);
  const traumaLoad = clamp(procedure.field.trauma, 0, 1);
  const cleanBonus = clamp(procedure.field.cleanliness, 0, 1);

  let hr: number;
  let spo2: number;
  let bpSys: number;
  let bpDia: number;
  let temp: number;
  let stability: number;

  if (procedure.completed) {
    hr = round(baseline.hr * 0.3 + 76 * 0.7);
    spo2 = round(baseline.spo2 * 0.2 + 99 * 0.8);
    bpSys = round(baseline.bpSys * 0.3 + 120 * 0.7);
    bpDia = round(baseline.bpDia * 0.3 + 78 * 0.7);
    temp = round(baseline.temp * 0.5 + 36.8 * 0.5, 1);
    stability = 100;
  } else {
    const controlBonus = (controlling ? 7 : 0) + (closing ? 9 : 0) + cleanBonus * 4;
    const stress =
      errorLoad +
      bleedLoad * 0.55 +
      traumaLoad * 0.42 +
      (opening ? 0.14 : 0) +
      (working ? 0.1 : 0) +
      (instrument === 'hemostat' ? 0.05 : 0);
    const settle =
      (controlling ? 0.2 : 0) + (closing ? 0.26 : 0) + phaseProgress * 0.05 +
      (1 - bleedLoad) * 0.05;

    hr = round(
      clamp(
        baseline.hr + errorLoad * 26 + bleedLoad * 17 + traumaLoad * 9 +
          (opening ? 4 : 0) + (working ? 3 : 0) - settle * 10,
        52,
        148,
      ),
    );
    spo2 = round(
      clamp(baseline.spo2 - errorLoad * 8.5 - bleedLoad * 4.5 - traumaLoad * 1.5 + settle * 1.2, 86, 100),
    );
    bpSys = round(
      clamp(baseline.bpSys + errorLoad * 20 + stress * 2 - bleedLoad * 8 - settle * 4, 76, 190),
    );
    bpDia = round(
      clamp(baseline.bpDia + errorLoad * 12 + traumaLoad * 4 - bleedLoad * 3 - settle * 2, 42, 118),
    );
    temp = round(clamp(baseline.temp + errorLoad * 0.35 + traumaLoad * 0.12, 35.6, 40.2), 1);
    stability = round(
      clamp(
        100 - errorLoad * 62 - bleedLoad * 22 - traumaLoad * 14 + controlBonus + phaseProgress * 4,
        0,
        100,
      ),
    );
  }

  const status: PatientStatus =
    stability >= 80 ? 'stable' : stability >= 55 ? 'watch' : 'critical';
  const statusLabel =
    status === 'stable' ? 'Barqaror' : status === 'watch' ? 'Kuzatuvda' : 'Kritik';
  const statusColor =
    status === 'stable' ? '#34d399' : status === 'watch' ? '#fbbf24' : '#fb7185';
  const rhythm: LiveVitals['rhythm'] =
    errorLoad > 0.78 || traumaLoad > 0.82
      ? 'irregular'
      : hr > 104 || errorLoad > 0.5 || bleedLoad > 0.55
        ? 'tachy'
        : 'sinus';
  const trend: LiveVitals['trend'] = procedure.completed
    ? 'steady'
    : opening
      ? 'rising'
      : closing
        ? 'falling'
        : 'steady';
  const beatMs = 60000 / Math.max(42, hr);
  const pulse = ((now % beatMs) + beatMs) % beatMs / beatMs;

  return {
    hr,
    spo2,
    bpSys,
    bpDia,
    temp,
    stability,
    status,
    statusLabel,
    statusColor,
    rhythm,
    trend,
    pulse,
  };
}
