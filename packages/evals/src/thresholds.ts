import type { EvalReport } from '@exhibit/shared';

/**
 * Regression gates. The quality floors sit just under what the offline
 * baseline (hash embedder + extractive model) scores on the Northwind
 * dataset, so a change that makes retrieval, grounding or abstention worse
 * fails CI. A live model is held to the same floors: it has to at least
 * beat the baseline. Cost and latency gates apply offline only, where the
 * numbers are deterministic.
 */
export type Mode = 'offline' | 'live';
export type Threshold = {
  metric: keyof EvalReport['metrics'];
  op: '>=' | '<=';
  value: number;
  modes: Mode[];
};

const both: Mode[] = ['offline', 'live'];

export const THRESHOLDS: Threshold[] = [
  { metric: 'retrievalRecallAt5', op: '>=', value: 0.95, modes: both },
  { metric: 'answerAccuracy', op: '>=', value: 0.75, modes: both },
  { metric: 'citationValidity', op: '>=', value: 0.99, modes: both },
  { metric: 'abstentionPrecision', op: '>=', value: 0.9, modes: both },
  { metric: 'abstentionRecall', op: '>=', value: 0.6, modes: both },
  { metric: 'hallucinationRate', op: '<=', value: 0.07, modes: both },
  { metric: 'reuseRate', op: '>=', value: 0.05, modes: ['offline'] },
  { metric: 'costPerQuestionMicros', op: '<=', value: 0, modes: ['offline'] },
  { metric: 'p95LatencyMs', op: '<=', value: 250, modes: ['offline'] },
];

export type ThresholdResult = Threshold & { actual: number; ok: boolean };

export function checkThresholds(metrics: EvalReport['metrics'], mode: Mode, thresholds = THRESHOLDS): ThresholdResult[] {
  return thresholds
    .filter((t) => t.modes.includes(mode))
    .map((t) => {
      const actual = metrics[t.metric];
      return { ...t, actual, ok: t.op === '>=' ? actual >= t.value : actual <= t.value };
    });
}
