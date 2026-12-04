export type SurgicalInstrumentId =
  | 'scalpel'
  | 'scissors'
  | 'forceps'
  | 'hemostat'
  | 'needle_holder'
  | 'retractor'
  | 'gauze';

export interface SurgicalInstrumentSpec {
  id: SurgicalInstrumentId;
  label: string;
  /** World-space resting position on the instrument table. */
  home: [number, number, number];
  /** Small in-plane rotation so the tray looks arranged by hand. */
  angle: number;
  accent: string;
}

/** Front instrument table placed between the surgeon and the patient. */
export const SURGICAL_TABLE = {
  x: 0.63,
  z: 1.08,
  width: 1.18,
  depth: 0.66,
  /** Stainless top surface. */
  topY: 0.62,
  /** Sterile mat surface on top of the stainless steel. */
  matY: 0.626,
} as const;

/* The table depth is aligned with Z, so the instruments lie lengthwise on it.
   Seven instruments fit in a single row; this matches the real back-table setup. */
export const SURGICAL_INSTRUMENTS: SurgicalInstrumentSpec[] = [
  { id: 'scalpel', label: 'Skalpel', home: [0.16, 0.634, 1.06], angle: 0.05, accent: '#f59e0b' },
  { id: 'scissors', label: 'Qaychi', home: [0.315, 0.634, 1.1], angle: -0.04, accent: '#38bdf8' },
  { id: 'forceps', label: 'Pinset', home: [0.47, 0.634, 1.05], angle: 0.07, accent: '#22d3ee' },
  { id: 'hemostat', label: 'Qisqich', home: [0.63, 0.634, 1.1], angle: -0.06, accent: '#eab308' },
  { id: 'needle_holder', label: 'Igna ushlagich', home: [0.79, 0.634, 1.05], angle: 0.04, accent: '#a78bfa' },
  { id: 'retractor', label: 'Retraktor', home: [0.95, 0.634, 1.1], angle: -0.05, accent: '#f472b6' },
  { id: 'gauze', label: 'Steril salfetka', home: [1.08, 0.632, 1.02], angle: 0.14, accent: '#e2e8f0' },
];

export function findSurgicalInstrument(id: string): SurgicalInstrumentSpec | undefined {
  return SURGICAL_INSTRUMENTS.find((item) => item.id === id);
}
