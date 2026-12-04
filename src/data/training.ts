import type { HandSide, ToolKind, TrainingObjectState } from '../types';
import { vec } from '../utils/math';

export const TRAINING_TITLE = 'Ikki qo‘l koordinatsiyasi';
export const TRAINING_DESCRIPTION =
  'Chap va o‘ng ta’limiy tibbiy asboblar yordamida rangli halqalarni maqsad ustunchalariga xavfsiz joylashtiring.';

export const TOOL_LABELS: Record<ToolKind, string> = {
  forceps: 'Pinset',
  scissors: 'Tibbiy qaychi',
  clamp: 'Tibbiy qisqich',
  probe: 'Tekshiruv zondi',
};

export const TOOL_OPTIONS: ToolKind[] = ['forceps', 'scissors', 'clamp', 'probe'];

export const SIDE_LABELS: Record<HandSide, string> = {
  Left: 'Chap qo‘l',
  Right: 'O‘ng qo‘l',
};

export const SIDE_SHORT: Record<HandSide, string> = {
  Left: 'CHAP',
  Right: 'O‘NG',
};

export const TOOL_HOMES: Record<HandSide, { x: number; y: number; z: number }> = {
  Left: vec(-2.35, 0.72, 0.25),
  Right: vec(2.35, 0.72, 0.25),
};

export const SIDE_TOOL: Record<HandSide, ToolKind> = {
  Left: 'clamp',
  Right: 'forceps',
};

export function createTrainingObjects(): TrainingObjectState[] {
  return [
    {
      id: 'obj-1',
      label: '1-halqa (Pushti)',
      color: '#fb7185',
      position: vec(2.0, 0.24, 1.85),
      target: vec(2.1, 0.24, 1.25),
      placed: false,
      grabbedBy: null,
      targetError: 1,
      hoveredBy: null,
      inTargetZone: false,
    },
    {
      id: 'obj-2',
      label: '2-halqa (Moviy)',
      color: '#38bdf8',
      position: vec(2.38, 0.24, 1.85),
      target: vec(2.48, 0.24, 1.25),
      placed: false,
      grabbedBy: null,
      targetError: 1,
      hoveredBy: null,
      inTargetZone: false,
    },
    {
      id: 'obj-3',
      label: '3-halqa (Sariq)',
      color: '#fbbf24',
      position: vec(2.76, 0.24, 1.85),
      target: vec(2.86, 0.24, 1.25),
      placed: false,
      grabbedBy: null,
      targetError: 1,
      hoveredBy: null,
      inTargetZone: false,
    },
    {
      id: 'obj-4',
      label: '4-halqa (Binafsha)',
      color: '#a78bfa',
      position: vec(3.14, 0.24, 1.85),
      target: vec(3.24, 0.24, 1.25),
      placed: false,
      grabbedBy: null,
      targetError: 1,
      hoveredBy: null,
      inTargetZone: false,
    },
  ];
}

export const EXPECTED_SECONDS = 120;

export const KEY_HINTS: Record<HandSide, string> = {
  Left: 'W/A/S/D + Q/E + F',
  Right: '↑/←/↓/→ + I/K + Enter',
};
