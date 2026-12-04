import type { ScoreBreakdown, SessionMetrics } from '../types';
import { clamp } from '../utils/math';
import { EXPECTED_SECONDS } from '../data/training';

export function scoreSession(metrics: SessionMetrics): ScoreBreakdown {
  const completion = metrics.total > 0 ? (metrics.placed / metrics.total) * 100 : 0;
  const speed =
    metrics.placed > 0
      ? clamp(100 - (Math.max(0, metrics.elapsed - 18) / (EXPECTED_SECONDS * 1.4)) * 100, 0, 100)
      : 0;
  const avgError = metrics.errorSamples > 0 ? metrics.totalError / metrics.errorSamples : 0.42;
  const accuracy =
    metrics.errorSamples > 0
      ? clamp(100 - avgError * 65 - metrics.dropped * 4, 0, 100)
      : 0;
  const missedGrabs = Math.max(0, metrics.grabAttempts - metrics.grabSuccess);
  const economy =
    metrics.activeFrames > 0
      ? clamp(
          100 -
            metrics.jerks * 2.2 -
            missedGrabs * 3.5 -
            metrics.toolCollisions * 3 -
            metrics.unnecessaryDistance * 1.2,
          0,
          100,
        )
      : 0;
  const coordination =
    metrics.activeFrames > 0 ? clamp((metrics.bothHandsFrames / metrics.activeFrames) * 115, 0, 100) : 0;

  const total = Math.round(
    completion * 0.4 + accuracy * 0.2 + coordination * 0.15 + economy * 0.15 + speed * 0.1,
  );

  return {
    completion: Math.round(completion),
    speed: Math.round(speed),
    accuracy: Math.round(accuracy),
    economy: Math.round(economy),
    coordination: Math.round(coordination),
    total,
  };
}

export const GRADE_LABELS: Array<{ min: number; label: string }> = [
  { min: 90, label: 'Ajoyib' },
  { min: 75, label: 'Yaxshi' },
  { min: 55, label: 'Qoniqarli' },
  { min: 0, label: 'Mashq qilish kerak' },
];
