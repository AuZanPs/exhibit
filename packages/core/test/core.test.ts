import { describe, expect, it } from 'vitest';
import {
  ExtractiveModel,
  HashEmbedder,
  chunkPages,
  cosine,
  draftAnswer,
  ftsQuery,
  parseToolCallFromText,
  quoteSupported,
  reciprocalRankFusion,
  scoreConfidence,
  type ChatModel,
  type Evidence,
} from '../src';

const ev = (id: string, text: string, score = 0.8, stale = false): Evidence => ({
  chunkId: id,
  documentId: `doc-${id}`,
  documentTitle: 'Information Security Policy',
  heading: '4.2 Encryption',
  page: 3,
  text,
  score,
  stale,
});

const ENCRYPTION =
  'All customer data is encrypted at rest using AES-256 through the storage provider. Data in transit is protected with TLS 1.2 or higher, and TLS 1.0 and 1.1 are disabled on every public endpoint.';

describe('chunkPages', () => {
  it('cuts on numbered headings and keeps page numbers', () => {
    const chunks = chunkPages([
      { page: 1, text: '1. Purpose\nThis policy sets the rules for protecting company and customer information at Acme.\n\n2. Access Control\nAccess to production requires SSO with hardware-key MFA. Access is reviewed every quarter by the security lead.' },
      { page: 2, text: '3. Encryption\n' + ENCRYPTION },
    ]);
    expect(chunks.map((c) => c.heading)).toEqual(['1. Purpose', '2. Access Control', '3. Encryption']);
    expect(chunks[2]!.page).toBe(2);
  });

  it('splits long sections under the token limit with overlap', () => {
    const long = Array.from({ length: 60 }, (_, i) => `Sentence number ${i} describes a backup control in some detail.`).join(' ');
    const chunks = chunkPages([{ page: 1, text: `Backups\n${long}` }], { targetTokens: 120, maxTokens: 200 });
    expect(chunks.length).toBeGreaterThan(2);
    for (const c of chunks) expect(c.tokenCount).toBeLessThanOrEqual(260);
  });
});

describe('retrieval helpers', () => {
  it('fuses vector and keyword ranks', () => {
    const fused = reciprocalRankFusion(
      [{ id: 'a', score: 0.9 }, { id: 'b', score: 0.8 }, { id: 'c', score: 0.7 }],
      [{ id: 'c' }, { id: 'a' }],
    );
    expect(fused[0]!.id).toBe('a');
    expect(fused.find((f) => f.id === 'c')!.keywordRank).toBe(1);
  });

  it('builds a safe FTS query', () => {
    expect(ftsQuery(['soc', 'type"', 'x'])).toBe('"soc" OR "type"');
    expect(ftsQuery([])).toBeNull();
  });

  it('hash embedder places related text closer', async () => {
    const e = new HashEmbedder();
    const [q, near, far] = (await e.embed(['Is data encrypted at rest?', ENCRYPTION, 'Employees get 20 days of paid leave.'])).vectors;
    expect(cosine(q!, near!)).toBeGreaterThan(cosine(q!, far!));
  });
});

describe('quoteSupported', () => {
  it('accepts exact and lightly reworded quotes', () => {
    expect(quoteSupported('encrypted at rest using AES-256', ENCRYPTION)).toBe(true);
    expect(quoteSupported('Data in transit is protected with TLS 1.2 or higher and TLS 1.0', ENCRYPTION)).toBe(true);
  });
  it('rejects invented evidence', () => {
    expect(quoteSupported('Data is encrypted with customer-managed keys in an HSM', ENCRYPTION)).toBe(false);
    expect(quoteSupported('AES', ENCRYPTION)).toBe(false);
  });
});

describe('scoreConfidence', () => {
  it('caps answers with no surviving citation', () => {
    expect(scoreConfidence({ model: 1, retrieval: 1, citationsKept: 0, citationsTotal: 2, stale: false }).level).toBe('low');
  });
  it('rates a well-supported answer high', () => {
    expect(scoreConfidence({ model: 0.9, retrieval: 0.85, citationsKept: 2, citationsTotal: 2, stale: false }).level).toBe('high');
  });
  it('penalises stale evidence', () => {
    const fresh = scoreConfidence({ model: 0.9, retrieval: 0.85, citationsKept: 1, citationsTotal: 1, stale: false });
    const stale = scoreConfidence({ model: 0.9, retrieval: 0.85, citationsKept: 1, citationsTotal: 1, stale: true });
    expect(stale.score).toBeLessThan(fresh.score);
  });
});

const input = {
  section: 'Encryption',
  responseType: 'yes_no' as const,
  companyProfile: 'Acme is a B2B analytics SaaS.',
  reuseThreshold: 0.92,
};

describe('draftAnswer', () => {
  it('drafts a cited answer with the local model', async () => {
    const r = await draftAnswer(
      { ...input, question: 'Is customer data encrypted at rest?' },
      { model: new ExtractiveModel(), search: async () => [ev('c1', ENCRYPTION)] },
    );
    expect(r.status).toBe('drafted');
    expect(r.yesNo).toBe('yes');
    expect(r.citations).toHaveLength(1);
    expect(r.citations[0]!.verified).toBe(true);
    expect(r.steps.map((s) => s.kind)).toEqual(['search', 'model', 'verify', 'final']);
  });

  it('abstains when evidence is missing', async () => {
    const r = await draftAnswer(
      { ...input, question: 'Do you hold FedRAMP High authorization?' },
      { model: new ExtractiveModel(), search: async () => [ev('c1', ENCRYPTION, 0.2)] },
    );
    expect(r.status).toBe('needs_review');
    expect(r.flags).toContain('abstained');
    expect(r.flags).toContain('low_retrieval');
  });

  it('drops a fabricated quote and sends the answer to review', async () => {
    const liar: ChatModel = {
      id: 'test/liar',
      chat: async () => ({
        content: null,
        toolCalls: [
          {
            id: '1',
            name: 'submit_answer',
            arguments: {
              answer: 'Yes, we use customer-managed keys in an HSM.',
              yes_no: 'yes',
              citations: [{ evidence: 'E1', quote: 'keys are held in a FIPS 140-3 HSM managed by the customer' }],
              confidence: 0.99,
              rationale: 'Clearly stated.',
            },
          },
        ],
        usage: { inputTokens: 900, outputTokens: 80 },
      }),
    };
    const r = await draftAnswer({ ...input, question: 'Do you support customer-managed keys?' }, { model: liar, search: async () => [ev('c1', ENCRYPTION)] });
    expect(r.status).toBe('needs_review');
    expect(r.flags).toContain('unsupported_claim');
    expect(r.citations).toHaveLength(0);
    expect(r.confidence).toBe('low');
  });

  it('runs a follow-up search when the model asks for one', async () => {
    let turn = 0;
    const searcher: ChatModel = {
      id: 'test/searcher',
      chat: async () => {
        turn++;
        if (turn === 1)
          return { content: null, toolCalls: [{ id: 's', name: 'search_evidence', arguments: { query: 'TLS version' } }], usage: { inputTokens: 500, outputTokens: 20 } };
        return {
          content: null,
          toolCalls: [{ id: 'a', name: 'submit_answer', arguments: { answer: 'Yes. We require TLS 1.2 or higher.', yes_no: 'yes', citations: [{ evidence: 'E2', quote: 'Data in transit is protected with TLS 1.2 or higher' }], confidence: 0.9, rationale: 'Stated in policy.' } }],
          usage: { inputTokens: 700, outputTokens: 60 },
        };
      },
    };
    const queries: string[] = [];
    const r = await draftAnswer(
      { ...input, question: 'Is data encrypted in transit?' },
      {
        model: searcher,
        search: async (q) => {
          queries.push(q);
          return queries.length === 1 ? [ev('c0', 'Unrelated onboarding text about laptops and badges.', 0.3)] : [ev('c1', ENCRYPTION)];
        },
      },
    );
    expect(queries).toEqual(['Encryption: Is data encrypted in transit?', 'TLS version']);
    expect(r.steps[0]).toMatchObject({ kind: 'search', query: 'Encryption: Is data encrypted in transit?' });
    expect(r.citations[0]!.chunkId).toBe('c1');
    expect(r.flags).not.toContain('low_retrieval');
    expect(r.costMicros).toBeGreaterThan(0);
  });

  it('reuses a library answer without a model call', async () => {
    const never: ChatModel = { id: 'x', chat: async () => { throw new Error('should not be called'); } };
    const r = await draftAnswer(
      { ...input, question: 'Is customer data encrypted at rest?' },
      {
        model: never,
        search: async () => [],
        findInLibrary: async () => ({ answerId: 'a1', question: 'Do you encrypt customer data at rest?', answer: 'Yes, AES-256.', yesNo: 'yes', citations: [], similarity: 0.95 }),
      },
    );
    expect(r.source).toBe('library');
    expect(r.flags).toContain('reused');
    expect(r.costMicros).toBe(0);
  });

  it('stops when the budget is spent', async () => {
    const r = await draftAnswer(
      { ...input, question: 'Is customer data encrypted at rest?' },
      { model: new ExtractiveModel(), search: async () => [ev('c1', ENCRYPTION)], canSpend: () => false },
    );
    expect(r.flags).toContain('budget_exceeded');
    expect(r.status).toBe('needs_review');
  });

  it('accepts tool calls written as JSON text', () => {
    const calls = parseToolCallFromText('Sure: {"name":"abstain","arguments":{"reason":"none"}}');
    expect(calls[0]?.name).toBe('abstain');
    expect(parseToolCallFromText('{"name":"rm -rf","arguments":{}}')).toEqual([]);
  });
});
