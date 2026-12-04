import type { AnatomyOrganId, CoordinationView } from '../types';

export interface CoordinationViewInfo {
  id: CoordinationView;
  label: string;
  shortLabel: string;
  description: string;
}

export const COORDINATION_VIEWS: CoordinationViewInfo[] = [
  {
    id: 'external',
    label: 'Tashqi ko‘rinish',
    shortLabel: 'Tashqi',
    description: 'Operatsiya stolidagi bemor teri qoplami bilan — ichki a’zolar ko‘rinmaydi.',
  },
  {
    id: 'anatomy',
    label: 'Anatomiya ko‘rinishi',
    shortLabel: 'Anatomiya',
    description: 'Teri shaffof, mushak, skelet va a’zolar birgalikda ko‘rsatiladi.',
  },
  {
    id: 'organs',
    label: 'Ichki organlar',
    shortLabel: 'Organlar',
    description: 'Faqat ichki a’zolar: ichaklar, jigar, oshqozon, yurak, o‘pkalar va buyraklar.',
  },
];

/** Organs shown on the supine patient in the coordination module. */
export const COORDINATION_ORGAN_IDS: AnatomyOrganId[] = [
  'small_intestine',
  'liver',
  'stomach',
  'heart',
  'lungs',
  'kidneys',
];

export const COORDINATION_ORGAN_LABELS: Record<string, string> = {
  small_intestine: 'Ichaklar',
  liver: 'Jigar',
  stomach: 'Oshqozon',
  heart: 'Yurak',
  lungs: 'O‘pkalar',
  kidneys: 'Buyraklar',
};
