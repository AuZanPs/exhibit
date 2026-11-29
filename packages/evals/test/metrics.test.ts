import { ExtractiveModel, HashEmbedder, draftAnswer } from '@exhibit/core';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Bm25Index, isStale, splitPages, tokenize } from '../src/corpus';
import { runEval } from '../src/evaluate';
import {
  abstentionPrecision,
  abstentionRecall,
  answerAccuracy,
  casePass,
  citationValidity,
  computeMetrics,
  costPerQuestionMicros,
  gradeAnswer,
  hallucinationRate,
  percentile,
  retrievalRecallAt5,
  reuseRate,
  type CaseOutcome,
  type EvalCase,
} from '../src/metrics';
import { OpenAICompatibleChatModel, fromWireToolCalls, liveConfigFromEnv, toWireMessages } from '../src/openai-compatible';
import { checkThresholds } from '../src/thresholds';

const CHUNKS: Record<string, string> = {
  enc: 'All customer data is encrypted at rest using AES-256. Data in transit is encrypted with TLS 1.2 or higher.',
  ir: 'Northwind notifies affected customers within 72 hours of confirming a security breach involving their data.',
};
const chunkText = (id: string) => CHUNKS[id];

const kase = (over: Partial<EvalCase> & { expect: EvalCase['expect'] }): EvalCase => ({
  id: 'X-1',
  section: 'Test',
  question: 'Is customer data encrypted at rest?',
  responseType: 'yes_no',
  category: 'answerable',
  ...over,
});

const outcome = (c: EvalCase, r: Partial<CaseOutcome['result']> = {}, retrievedFiles: string[] = []): CaseOutcome => ({
  case: c,
  retrievedFiles,
  result: { answer: null, yesNo: null, source: 'agent', costMicros: 0, latencyMs: 10, flags: [], citations: [], ...r },
});

const encCase = kase({ expect: { yesNo: 'yes', mustAbstain: false, sourceFiles: ['policy.md'], mustMention: ['aes-256'] } });
const abstainCase = kase({ id: 'X-2', question: 'What is your ISO 27001 certificate number?', category: 'abstain', expect: { yesNo: null, mustAbstain: true, sourceFiles: [] } });

const goodAnswer = outcome(
  encCase,
  { answer: 'Yes. All customer data is encrypted at rest.', yesNo: 'yes', citations: [{ chunkId: 'enc', quote: 'encrypted at rest using AES-256' }] },
  ['other.md', 'policy.md'],
);
const correctAbstain = outcome(abstainCase);
const hallucinated = outcome(abstainCase, {
  answer: 'Our certificate number is 12345.',
  citations: [{ chunkId: 'enc', quote: 'certificate number 12345 issued by an accredited body' }],
});

describe('gradeAnswer', () => {
  it('passes a matching yes/no answer whose key facts appear in its citations', () => {
    expect(gradeAnswer(goodAnswer)).toEqual({ correct: true, reasons: [] });
  });

  it('fails a wrong yes/no, a missing fact and an abstention on an answerable case', () => {
    expect(gradeAnswer(outcome(encCase, { answer: 'No.', yesNo: 'no' })).reasons).toEqual([
      'expected yes, got no',
      'missing key facts: aes-256',
    ]);
    expect(gradeAnswer(outcome(encCase)).reasons).toEqual(['abstained on an answerable question']);
  });

  it('matches key facts case- and punctuation-insensitively', () => {
    const c = kase({ responseType: 'text', expect: { mustAbstain: false, sourceFiles: [], mustMention: ['72 hours'] } });
    expect(gradeAnswer(outcome(c, { answer: 'Within 72 Hours, by email.' })).correct).toBe(true);
  });

  it('requires a citation, and a stale flag on stale cases, for a case to pass', () => {
    expect(casePass(outcome(encCase, { answer: 'Yes, AES-256.', yesNo: 'yes' })).reasons).toContain('no verified citation');
    const stale = { ...goodAnswer, case: { ...encCase, category: 'stale' as const } };
    expect(casePass(stale).pass).toBe(false);
    expect(casePass({ ...stale, result: { ...stale.result, flags: ['stale_evidence'] } }).pass).toBe(true);
  });
});

describe('aggregate metrics', () => {
  const all = [goodAnswer, correctAbstain, hallucinated, outcome(encCase, { source: 'library', answer: 'Yes.', yesNo: 'yes', costMicros: 0 })];

  it('computes recall@5 over answerable cases only', () => {
    expect(retrievalRecallAt5([goodAnswer, correctAbstain])).toBe(1);
    expect(retrievalRecallAt5([outcome(encCase, {}, ['a', 'b', 'c', 'd', 'e', 'policy.md'])])).toBe(0);
  });

  it('computes answer accuracy', () => {
    expect(answerAccuracy(all)).toBe(0.5);
  });

  it('rechecks every citation against its chunk', () => {
    expect(citationValidity(all, chunkText)).toBe(0.5);
    expect(citationValidity([outcome(encCase, { answer: 'x', citations: [{ chunkId: 'missing', quote: 'encrypted at rest using AES-256' }] })], chunkText)).toBe(0);
    expect(citationValidity([], chunkText)).toBe(1);
  });

  it('computes abstention precision and recall with must-abstain as the positive class', () => {
    expect(abstentionRecall(all)).toBe(0.5);
    expect(abstentionPrecision(all)).toBe(1);
    expect(abstentionPrecision([outcome(encCase), correctAbstain])).toBe(0.5);
    expect(abstentionPrecision([goodAnswer])).toBe(1);
    expect(abstentionPrecision([hallucinated])).toBe(0);
  });

  it('counts answered must-abstain cases and uncited answers once each as hallucinations', () => {
    // hallucinated (answered a must-abstain case) + library answer with no citations.
    expect(hallucinationRate(all)).toBe(0.5);
  });

  it('computes reuse, cost and latency percentiles', () => {
    expect(reuseRate(all)).toBe(0.25);
    expect(costPerQuestionMicros([outcome(encCase, { costMicros: 300 }), outcome(encCase, { costMicros: 100 })])).toBe(200);
    expect(percentile([5, 1, 4, 2, 3], 50)).toBe(3);
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10);
    expect(percentile([], 95)).toBe(0);
  });

  it('rounds into the EvalReport metrics shape', () => {
    const m = computeMetrics(all, chunkText);
    expect(Object.keys(m).sort()).toEqual(
      [
        'abstentionPrecision',
        'abstentionRecall',
        'answerAccuracy',
        'citationValidity',
        'costPerQuestionMicros',
        'hallucinationRate',
        'p50LatencyMs',
        'p95LatencyMs',
        'retrievalRecallAt5',
        'reuseRate',
      ].sort(),
    );
    expect(m.answerAccuracy).toBe(0.5);
  });
});

describe('BM25', () => {
  const docs = [
    { id: 'enc', tokens: tokenize('Customer data is encrypted at rest using AES-256 keys managed by the provider.') },
    { id: 'bcp', tokens: tokenize('Our recovery point objective is one hour and our recovery time objective is four hours.') },
    { id: 'soc', tokens: tokenize('We hold a SOC 2 Type II report covering the Security and Availability criteria.') },
    { id: 'long', tokens: tokenize(`SOC 2 ${'unrelated filler words about office plants and lunches '.repeat(12)}`) },
  ];
  const index = new Bm25Index(docs);

  it('ranks the document with the exact rare term first', () => {
    expect(index.search(tokenize('AES-256 encryption at rest'), 3)[0]!.id).toBe('enc');
    expect(index.search(tokenize('recovery time objective'), 3)[0]!.id).toBe('bcp');
  });

  it('normalises for document length', () => {
    const hits = index.search(tokenize('SOC 2 report'), 4);
    expect(hits.map((h) => h.id)).toEqual(['soc', 'long']);
  });

  it('returns only positive-scoring documents and gives rarer terms more weight', () => {
    expect(index.search(tokenize('penguins'), 5)).toEqual([]);
    expect(index.idf('aes')).toBeGreaterThan(index.idf('soc'));
  });
});

describe('corpus helpers', () => {
  it('splits Markdown on page markers', () => {
    const pages = splitPages('# Title\nIntro\n<!-- page 2 -->\n## 2. Next\nBody\n\n<!--page 3-->\nEnd');
    expect(pages).toEqual([
      { page: 1, text: '# Title\nIntro' },
      { page: 2, text: '## 2. Next\nBody' },
      { page: 3, text: 'End' },
    ]);
  });

  it('marks evidence stale after its review date', () => {
    expect(isStale('2026-09-30', '2026-11-29')).toBe(true);
    expect(isStale('2027-01-15', '2026-11-29')).toBe(false);
    expect(isStale(null, '2026-11-29')).toBe(false);
  });
});

describe('OpenAI-compatible adapter', () => {
  it('maps tool calls both ways', () => {
    const wire = toWireMessages([
      { role: 'assistant', content: null, toolCalls: [{ id: 'c1', name: 'search_evidence', arguments: { query: 'tls' } }] },
      { role: 'tool', toolCallId: 'c1', name: 'search_evidence', content: 'E2 ...' },
    ]);
    expect(wire[0]).toEqual({
      role: 'assistant',
      content: null,
      tool_calls: [{ id: 'c1', type: 'function', function: { name: 'search_evidence', arguments: '{"query":"tls"}' } }],
    });
    expect(wire[1]).toEqual({ role: 'tool', tool_call_id: 'c1', content: 'E2 ...' });
    expect(fromWireToolCalls([{ id: 'x', function: { name: 'abstain', arguments: '{"reason":"none"}' } }, { function: { name: 'abstain', arguments: 'not json' } }])).toEqual([
      { id: 'x', name: 'abstain', arguments: { reason: 'none' } },
      { id: 'call_1', name: 'abstain', arguments: {} },
    ]);
  });

  it('refuses to run live without configuration', () => {
    expect(() => liveConfigFromEnv({})).toThrow(/EXHIBIT_EVAL_BASE_URL, EXHIBIT_EVAL_API_KEY, EXHIBIT_EVAL_MODEL/);
    expect(liveConfigFromEnv({ EXHIBIT_EVAL_BASE_URL: 'https://x/v1/', EXHIBIT_EVAL_API_KEY: 'k', EXHIBIT_EVAL_MODEL: 'm' }).baseUrl).toBe('https://x/v1');
  });
});

describe('offline run on the Northwind dataset', () => {
  it('meets every offline threshold and fills the report', async () => {
    const run = await runEval({ dataDir: fileURLToPath(new URL('../data', import.meta.url)), model: new ExtractiveModel(), embedder: new HashEmbedder() });
    expect(run.report.dataset).toEqual({ name: 'Northwind Analytics v1', questions: 48, documents: 7 });
    expect(run.report.cases).toHaveLength(48);
    const failed = checkThresholds(run.report.metrics, 'offline').filter((c) => !c.ok);
    expect(failed).toEqual([]);
    // A near-duplicate asked after its original is answered from the library.
    expect(run.outcomes.find((o) => o.case.id === 'AQ-04')!.result.source).toBe('library');
    // The 2025 pentest is past its review date, so answers citing it are flagged.
    expect(run.outcomes.find((o) => o.case.id === 'VM-02')!.result.flags).toContain('stale_evidence');
  });
});

describe('OpenAI-compatible chat model', () => {
  it('drives the agent through a chat completions endpoint', async () => {
    const requests: { url: string; body: Record<string, unknown> }[] = [];
    const fakeFetch = async (url: string, init: RequestInit) => {
      requests.push({ url, body: JSON.parse(String(init.body)) as Record<string, unknown> });
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: null,
                tool_calls: [
                  {
                    id: 'call_1',
                    type: 'function',
                    function: {
                      name: 'submit_answer',
                      arguments: JSON.stringify({
                        answer: 'Yes. We encrypt customer data at rest with AES-256.',
                        yes_no: 'yes',
                        citations: [{ evidence: 'E1', quote: 'All customer data is encrypted at rest using AES-256.' }],
                        confidence: 0.9,
                        rationale: 'Policy states it.',
                      }),
                    },
                  },
                ],
              },
            },
          ],
          usage: { prompt_tokens: 800, completion_tokens: 70 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    };
    const model = new OpenAICompatibleChatModel({ baseUrl: 'https://llm.example/v1', apiKey: 'test-key', model: 'gpt-5-mini' }, fakeFetch);
    const r = await draftAnswer(
      { question: 'Is customer data encrypted at rest?', section: null, responseType: 'yes_no', companyProfile: '', reuseThreshold: 0.9 },
      {
        model,
        search: async () => [
          { chunkId: 'enc', documentId: 'd', documentTitle: 'Policy', heading: null, page: 1, text: CHUNKS.enc!, score: 0.8, stale: false },
        ],
      },
    );
    expect(requests[0]!.url).toBe('https://llm.example/v1/chat/completions');
    expect((requests[0]!.body.tools as unknown[]).length).toBe(3);
    expect(r.yesNo).toBe('yes');
    expect(r.citations).toHaveLength(1);
    expect(r.inputTokens).toBe(800);
    expect(r.costMicros).toBeGreaterThan(0);
  });
});
