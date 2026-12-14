/**
 * Live condition of the operative field.
 *
 * The 3D engine owns these numbers while the operation runs. They are mirrored
 * into `ProcedureSnapshot` for the React UI and derived physiology, but the
 * frame loops read this module directly so wound visuals never lag behind the
 * instrument animation.
 */
export interface SurgicalFieldState {
  /** 0..1 active bleeding. Incision/dissection raise it, clamping lowers it. */
  bleed: number;
  /** 0..1 how widely the wound lips are held apart. */
  exposure: number;
  /** 0..1 how clean the operative bed is after the final wipe. */
  cleanliness: number;
  /** 0..1 cumulative avoidable tissue trauma (rough handling / wrong tools). */
  trauma: number;
}

const INITIAL: SurgicalFieldState = {
  bleed: 0,
  exposure: 0,
  cleanliness: 1,
  trauma: 0,
};

let state: SurgicalFieldState = { ...INITIAL };

export function getFieldState(): SurgicalFieldState {
  return state;
}

export function resetFieldState() {
  state = { ...INITIAL };
}

export function clampFieldState(value: SurgicalFieldState): SurgicalFieldState {
  return {
    bleed: Math.max(0, Math.min(1, value.bleed)),
    exposure: Math.max(0, Math.min(1, value.exposure)),
    cleanliness: Math.max(0, Math.min(1, value.cleanliness)),
    trauma: Math.max(0, Math.min(1, value.trauma)),
  };
}

export function setFieldState(patch: Partial<SurgicalFieldState>) {
  state = clampFieldState({ ...state, ...patch });
  return state;
}
