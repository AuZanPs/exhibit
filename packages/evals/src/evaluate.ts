import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { draftAnswer, type AgentResult, type ChatModel, type Embedder } from '@exhibit/core';
import type { EvalReport } from '@exhibit/shared';
import { DEFAULT_AS_OF, createRetriever, loadCorpus, type Corpus, type RetrieverOptions } from './corpus';
import { AnswerLibrary } from './library';
import { casePass, computeMetrics, isAbstained, type CaseOutcome, type EvalCase } from './metrics';

export const DATASET_NAME = 'Northwind Analytics v1';

export const COMPANY_PROFILE =
  'Northwind Analytics is a 35-person B2B product analytics SaaS. The platform runs on Cloudflare Workers, D1 and R2, with managed PostgreSQL (Neon) in AWS us-east-1. Workforce identity is Google Workspace with SSO; source code is on GitHub.';

/** Similarity above which an approved answer is reused (the workspace default in the app). */
export const REUSE_THRESHOLD = 0.85;

export type EvalRun = {
  report: EvalReport;
  outcomes: CaseOutcome[];
  results: AgentResult[];
  corpus: Corpus;
};

export async function loadCases(dataDir: string): Promise<EvalCase[]> {
  return JSON.parse(await readFile(join(dataDir, 'questions.json'), 'utf8')) as EvalCase[];
}

export async function runEval(opts: {
  dataDir: string;
  model: ChatModel;
  embedder: Embedder;
  asOf?: string;
  reuseThreshold?: number;
  retriever?: RetrieverOptions;
  onCase?: (o: CaseOutcome, index: number, total: number) => void;
}): Promise<EvalRun> {
  const cases = await loadCases(opts.dataDir);
  const corpus = await loadCorpus({ dataDir: opts.dataDir, embedder: opts.embedder, asOf: opts.asOf ?? DEFAULT_AS_OF });
  const retriever = createRetriever(corpus, opts.embedder, opts.retriever);
  const library = new AnswerLibrary(opts.embedder);
  const reuseThreshold = opts.reuseThreshold ?? REUSE_THRESHOLD;

  const outcomes: CaseOutcome[] = [];
  const results: AgentResult[] = [];
  const idsByAnswer = new Map<string, string>(); // library answer id -> case id

  for (const [i, c] of cases.entries()) {
    // Retrieval is measured on its own, so cases answered from the library
    // still count toward recall.
    const query = c.section ? `${c.section}: ${c.question}` : c.question;
    const top = await retriever.search(query, 5);
    const retrievedFiles = top.map((e) => corpus.byId.get(e.chunkId)?.file ?? '');

    const result = await draftAnswer(
      { question: c.question, section: c.section, responseType: c.responseType, companyProfile: COMPANY_PROFILE, reuseThreshold },
      {
        model: opts.model,
        search: retriever.search,
        findInLibrary: (q) => library.find(q),
        now: () => performance.now(),
      },
    );
    result.latencyMs = Math.round(result.latencyMs * 10) / 10;

    const outcome: CaseOutcome = {
      case: c,
      retrievedFiles,
      result: {
        answer: result.answer,
        yesNo: result.yesNo,
        source: result.source,
        costMicros: result.costMicros,
        latencyMs: result.latencyMs,
        flags: result.flags,
        citations: result.citations.map((x) => ({ chunkId: x.chunkId, quote: x.quote })),
      },
    };
    outcomes.push(outcome);
    results.push(result);

    // A reviewer approves drafts that are right; only those enter the library.
    if (result.source === 'agent' && !isAbstained(outcome) && casePass(outcome).pass) {
      const answerId = `ans_${c.id}`;
      idsByAnswer.set(answerId, c.id);
      await library.approve(answerId, c.question, result);
    }
    opts.onCase?.(outcome, i, cases.length);
  }

  const metrics = computeMetrics(outcomes, (id) => corpus.byId.get(id)?.text);
  const report: EvalReport = {
    generatedAt: new Date().toISOString(),
    model: opts.model.id,
    embedder: opts.embedder.id,
    dataset: { name: DATASET_NAME, questions: cases.length, documents: corpus.documents.length },
    metrics,
    cases: outcomes.map((o, i) => describeCase(o, results[i]!, idsByAnswer)),
  };
  return { report, outcomes, results, corpus };
}

const truncate = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function expectedText(c: EvalCase): string {
  if (c.expect.mustAbstain) return 'abstain (not covered by the evidence)';
  const parts = [c.expect.yesNo ?? 'answer'];
  if (c.expect.mustMention?.length) parts.push(`mentions ${c.expect.mustMention.join(', ')}`);
  parts.push(`from ${c.expect.sourceFiles.join(', ')}`);
  return parts.join(' · ');
}

function describeCase(o: CaseOutcome, r: AgentResult, idsByAnswer: Map<string, string>): EvalReport['cases'][number] {
  const { pass, reasons } = casePass(o);
  const notes = [...reasons];
  let got: string;
  if (isAbstained(o)) {
    got = `abstained: ${truncate(r.rationale, 160)}`;
  } else {
    const prefix = r.source === 'library' ? `reused ${idsByAnswer.get(r.steps.find((s) => s.kind === 'cache')?.matchedAnswerId ?? '') ?? 'answer'}: ` : '';
    got = `${prefix}${o.result.yesNo ? `${o.result.yesNo} · ` : ''}${truncate(o.result.answer ?? '', 220)}`;
  }
  if (o.result.citations.length) {
    const docs = [...new Set(r.citations.map((c) => `${c.documentTitle}${c.page ? ` p.${c.page}` : ''}`))];
    notes.push(`cites ${docs.join('; ')}`);
  }
  const flags = o.result.flags.filter((f) => f !== 'abstained');
  if (flags.length) notes.push(`flags: ${flags.join(', ')}`);
  if (!o.case.expect.mustAbstain && !o.retrievedFiles.some((f) => o.case.expect.sourceFiles.includes(f))) {
    notes.push('source document not in the top 5 retrieved chunks');
  }
  if (o.case.duplicateOf) notes.push(`near-duplicate of ${o.case.duplicateOf}`);
  return { id: o.case.id, question: o.case.question, expected: expectedText(o.case), got, pass, notes };
}
