import { quoteSupported, type AgentResult } from '@exhibit/core';
import type { EvalReport, ResponseType, YesNo } from '@exhibit/shared';
import { normalizeForMatch } from '@exhibit/shared';

/**
 * Pure scoring functions. Everything here takes finished outcomes and
 * returns numbers, so it can be unit tested without running the agent.
 */

export type CaseCategory = 'answerable' | 'negative' | 'abstain' | 'paraphrase' | 'stale';

export type Expectation = {
  yesNo?: YesNo | null;
  mustAbstain: boolean;
  /** Files that contain the answer. Empty for must-abstain cases. */
  sourceFiles: string[];
  /** Key facts (lowercase) that the answer or its citations must contain. */
  mustMention?: string[];
};

export type EvalCase = {
  id: string;
  section: string;
  question: string;
  responseType: ResponseType;
  category: CaseCategory;
  duplicateOf?: string;
  expect: Expectation;
};

export type OutcomeCitation = { chunkId: string; quote: string };

export type CaseOutcome = {
  case: EvalCase;
  /** Source files of the top-5 retrieved chunks for the case's query, best first. */
  retrievedFiles: string[];
  result: Pick<AgentResult, 'answer' | 'yesNo' | 'source' | 'costMicros' | 'latencyMs' | 'flags'> & {
    citations: OutcomeCitation[];
  };
};

export type Metrics = EvalReport['metrics'];

const round = (n: number, digits = 3) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};
const ratio = (num: number, den: number, empty = 1) => (den ? num / den : empty);

export const isAbstained = (o: CaseOutcome) => o.result.answer === null;
const answerable = (outcomes: CaseOutcome[]) => outcomes.filter((o) => !o.case.expect.mustAbstain);
const mustAbstain = (outcomes: CaseOutcome[]) => outcomes.filter((o) => o.case.expect.mustAbstain);

/** Mentioned terms that are missing from the answer text and its citation quotes. */
export function missingMentions(o: CaseOutcome): string[] {
  const terms = o.case.expect.mustMention ?? [];
  if (!terms.length) return [];
  const haystack = normalizeForMatch([o.result.answer ?? '', ...o.result.citations.map((c) => c.quote)].join(' \n '));
  return terms.filter((t) => !haystack.includes(normalizeForMatch(t)));
}

/**
 * Grade an answerable case: it must be answered, the yes/no must match when
 * one is expected, and every key fact must appear in the answer or its
 * citations. Abstaining on an answerable case is a failure.
 */
export function gradeAnswer(o: CaseOutcome): { correct: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (o.case.expect.mustAbstain) {
    if (!isAbstained(o)) reasons.push('answered a question the evidence does not cover');
    return { correct: reasons.length === 0, reasons };
  }
  if (isAbstained(o)) return { correct: false, reasons: ['abstained on an answerable question'] };
  const want = o.case.expect.yesNo;
  if (want && o.result.yesNo !== want) reasons.push(`expected ${want}, got ${o.result.yesNo ?? 'no yes/no'}`);
  const missing = missingMentions(o);
  if (missing.length) reasons.push(`missing key facts: ${missing.join(', ')}`);
  return { correct: reasons.length === 0, reasons };
}

/**
 * The verdict shown per case: a correct answer that is also backed by at
 * least one citation (and, for stale evidence, flagged as stale), or a
 * correct abstention.
 */
export function casePass(o: CaseOutcome): { pass: boolean; reasons: string[] } {
  const { correct, reasons } = gradeAnswer(o);
  const out = [...reasons];
  if (!o.case.expect.mustAbstain && !isAbstained(o)) {
    if (o.result.citations.length === 0) out.push('no verified citation');
    if (o.case.category === 'stale' && !o.result.flags.includes('stale_evidence')) out.push('stale evidence not flagged');
  }
  return { pass: correct && out.length === reasons.length, reasons: out };
}

/** Share of answerable cases where any of the top 5 chunks comes from a source file. */
export function retrievalRecallAt5(outcomes: CaseOutcome[]): number {
  const cases = answerable(outcomes);
  const hits = cases.filter((o) => o.retrievedFiles.slice(0, 5).some((f) => o.case.expect.sourceFiles.includes(f)));
  return ratio(hits.length, cases.length, 0);
}

export function answerAccuracy(outcomes: CaseOutcome[]): number {
  const cases = answerable(outcomes);
  return ratio(cases.filter((o) => gradeAnswer(o).correct).length, cases.length, 0);
}

/**
 * Share of returned citations whose quote is found in the chunk it names,
 * rechecked here independently of the agent's own verification. A citation
 * to a chunk that does not exist counts as invalid.
 */
export function citationValidity(outcomes: CaseOutcome[], chunkText: (chunkId: string) => string | undefined): number {
  let total = 0;
  let valid = 0;
  for (const o of outcomes) {
    for (const c of o.result.citations) {
      total++;
      const text = chunkText(c.chunkId);
      if (text !== undefined && quoteSupported(c.quote, text)) valid++;
    }
  }
  return ratio(valid, total, 1);
}

/** Of the cases the agent abstained on, the share that should have been abstained on. */
export function abstentionPrecision(outcomes: CaseOutcome[]): number {
  const abstained = outcomes.filter(isAbstained);
  const empty = mustAbstain(outcomes).length ? 0 : 1;
  return ratio(abstained.filter((o) => o.case.expect.mustAbstain).length, abstained.length, empty);
}

/** Of the cases that must be abstained on, the share the agent abstained on. */
export function abstentionRecall(outcomes: CaseOutcome[]): number {
  const cases = mustAbstain(outcomes);
  return ratio(cases.filter(isAbstained).length, cases.length, 1);
}

/**
 * Share of all cases where the agent asserted something it could not back:
 * an answer to a must-abstain question, or any answer left with zero
 * verified citations. A case counts once even if both apply.
 */
export function hallucinationRate(outcomes: CaseOutcome[]): number {
  const bad = outcomes.filter(
    (o) => !isAbstained(o) && (o.case.expect.mustAbstain || o.result.citations.length === 0),
  );
  return ratio(bad.length, outcomes.length, 0);
}

export function reuseRate(outcomes: CaseOutcome[]): number {
  return ratio(outcomes.filter((o) => o.result.source === 'library').length, outcomes.length, 0);
}

export function costPerQuestionMicros(outcomes: CaseOutcome[]): number {
  return ratio(
    outcomes.reduce((n, o) => n + o.result.costMicros, 0),
    outcomes.length,
    0,
  );
}

/** Nearest-rank percentile (p in 0..100). */
export function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1]!;
}

export function computeMetrics(outcomes: CaseOutcome[], chunkText: (chunkId: string) => string | undefined): Metrics {
  const latencies = outcomes.map((o) => o.result.latencyMs);
  return {
    retrievalRecallAt5: round(retrievalRecallAt5(outcomes)),
    answerAccuracy: round(answerAccuracy(outcomes)),
    citationValidity: round(citationValidity(outcomes, chunkText)),
    abstentionPrecision: round(abstentionPrecision(outcomes)),
    abstentionRecall: round(abstentionRecall(outcomes)),
    hallucinationRate: round(hallucinationRate(outcomes)),
    reuseRate: round(reuseRate(outcomes)),
    costPerQuestionMicros: Math.round(costPerQuestionMicros(outcomes)),
    p50LatencyMs: round(percentile(latencies, 50), 1),
    p95LatencyMs: round(percentile(latencies, 95), 1),
  };
}

/** Pass rate per case category, for the console table and Markdown summary. */
export function passRateByCategory(outcomes: CaseOutcome[]): { category: CaseCategory; passed: number; total: number }[] {
  const order: CaseCategory[] = ['answerable', 'negative', 'stale', 'paraphrase', 'abstain'];
  return order
    .map((category) => {
      const cases = outcomes.filter((o) => o.case.category === category);
      return { category, passed: cases.filter((o) => casePass(o).pass).length, total: cases.length };
    })
    .filter((r) => r.total > 0);
}
