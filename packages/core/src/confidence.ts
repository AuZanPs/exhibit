import type { Confidence } from '@exhibit/shared';

/**
 * One confidence score from three signals, because a model's own number is
 * poorly calibrated on its own:
 *  - the model's self-reported confidence,
 *  - how well the best evidence matched the question (retrieval),
 *  - how many of its citations survived the quote check.
 * Stale evidence and missing citations cap the score.
 */
export function scoreConfidence(s: {
  model: number;
  retrieval: number;
  citationsKept: number;
  citationsTotal: number;
  stale: boolean;
}): { score: number; level: Confidence } {
  const citeRatio = s.citationsTotal ? s.citationsKept / s.citationsTotal : 0;
  let score = 0.4 * clamp(s.model) + 0.35 * clamp(s.retrieval) + 0.25 * citeRatio;
  if (s.citationsKept === 0) score = Math.min(score, 0.3);
  if (s.stale) score -= 0.15;
  score = Math.round(clamp(score) * 100) / 100;
  return { score, level: score >= 0.72 ? 'high' : score >= 0.5 ? 'medium' : 'low' };
}

const clamp = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
