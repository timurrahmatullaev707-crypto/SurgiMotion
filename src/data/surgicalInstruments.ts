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
  /**
   * Point along the instrument's local Y axis that sits between the thumb and
   * index finger. Negative local Y is the working end (blade / jaws / pad).
   */
  gripY: number;
  /**
   * Uniform scale applied to the modelled instrument. The raw geometry is
   * authored large enough to read in the tray, so it is brought down to
   * life-size (a #3 scalpel is ~20 cm, Metzenbaum scissors ~20 cm, etc.).
   */
  scale: number;
  /** Local Y of the working end (blade tip / jaw tip / pad). Negative = below origin. */
  tipY: number;
  /**
   * How the instrument is rolled about its handle so it reads like a real
   * pencil grip:
   *  - `lateral`: the flat face of a blade faces sideways (scalpel, retractor)
   *  - `anti-palm`: the jaws/rings open sideways across the pinch (forceps,
   *    scissors, hemostat, needle holder)
   *  - `palm`: the pad rests flat against the fingers (gauze)
   */
  roll: 'lateral' | 'anti-palm' | 'palm';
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
  { id: 'scalpel', label: 'Skalpel', home: [0.16, 0.634, 1.06], angle: 0.05, accent: '#f59e0b', gripY: 0.04, scale: 0.46, tipY: -0.185, roll: 'lateral' },
  { id: 'scissors', label: 'Qaychi', home: [0.315, 0.634, 1.1], angle: -0.04, accent: '#38bdf8', gripY: 0.09, scale: 0.36, tipY: -0.165, roll: 'anti-palm' },
  { id: 'forceps', label: 'Pinset', home: [0.47, 0.634, 1.05], angle: 0.07, accent: '#22d3ee', gripY: 0.07, scale: 0.42, tipY: -0.2, roll: 'anti-palm' },
  { id: 'hemostat', label: 'Qisqich', home: [0.63, 0.634, 1.1], angle: -0.06, accent: '#eab308', gripY: 0.085, scale: 0.34, tipY: -0.24, roll: 'anti-palm' },
  { id: 'needle_holder', label: 'Igna ushlagich', home: [0.79, 0.634, 1.05], angle: 0.04, accent: '#a78bfa', gripY: 0.085, scale: 0.38, tipY: -0.235, roll: 'anti-palm' },
  { id: 'retractor', label: 'Retraktor', home: [0.95, 0.634, 1.1], angle: -0.05, accent: '#f472b6', gripY: 0.06, scale: 0.44, tipY: -0.21, roll: 'lateral' },
  { id: 'gauze', label: 'Steril salfetka', home: [1.08, 0.632, 1.02], angle: 0.14, accent: '#e2e8f0', gripY: 0, scale: 0.72, tipY: 0, roll: 'palm' },
];

export function findSurgicalInstrument(id: string): SurgicalInstrumentSpec | undefined {
  return SURGICAL_INSTRUMENTS.find((item) => item.id === id);
}
