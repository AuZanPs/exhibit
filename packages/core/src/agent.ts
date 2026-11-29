import type { AgentStep, Citation, Confidence, ItemFlag, ResponseType, YesNo } from '@exhibit/shared';
import { estimateTokens } from '@exhibit/shared';
import { scoreConfidence } from './confidence';
import type { ChatMessage, ChatModel, ToolCall, ToolSpec } from './model';
import { costMicros } from './pricing';
import { quoteSupported } from './verify';

/**
 * The answering agent. One question in, one grounded draft out.
 *
 *   1. Reuse: if an approved answer in the library is close enough, return it
 *      with no model call (the cheapest and most consistent path).
 *   2. Retrieve: hybrid search for the question, handed to the model as
 *      labelled evidence (E1, E2, …).
 *   3. Act: the model may search again with its own query, then must either
 *      submit an answer that quotes its evidence or abstain. It has a hard
 *      step limit and a token limit.
 *   4. Verify: every quote is checked against the chunk it names; unproven
 *      quotes are dropped, and an answer with none left goes to review.
 *   5. Score: confidence from model, retrieval and citation signals.
 */

export type Evidence = {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  heading: string | null;
  page: number | null;
  text: string;
  /** Relevance in 0..1 (reranker when it ran, else vector similarity). */
  score: number;
  stale: boolean;
};

export type LibraryMatch = {
  answerId: string;
  question: string;
  answer: string;
  yesNo: YesNo | null;
  citations: Citation[];
  similarity: number;
};

export type AgentDeps = {
  model: ChatModel;
  search: (query: string, topK: number) => Promise<Evidence[]>;
  findInLibrary?: (question: string) => Promise<LibraryMatch | null>;
  /** Called before each model call; return false to stop (budget spent). */
  canSpend?: (estimatedMicros: number) => Promise<boolean> | boolean;
  onStep?: (step: AgentStep) => void;
  now?: () => number;
};

export type AgentInput = {
  question: string;
  section: string | null;
  responseType: ResponseType;
  companyProfile: string;
  reuseThreshold: number;
  hint?: string;
  maxSteps?: number;
};

export type AgentResult = {
  status: 'drafted' | 'needs_review';
  answer: string | null;
  yesNo: YesNo | null;
  citations: Citation[];
  confidence: Confidence;
  confidenceScore: number;
  flags: ItemFlag[];
  rationale: string;
  source: 'agent' | 'library';
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
  latencyMs: number;
  steps: AgentStep[];
};

export const TOOLS: ToolSpec[] = [
  {
    name: 'search_evidence',
    description:
      'Search the company evidence library again with a different query. Use it when the evidence you have does not cover the question, for example to look up a specific control, standard or number.',
    parameters: {
      type: 'object',
      properties: { query: { type: 'string', description: 'A focused search query, 3 to 12 words.' } },
      required: ['query'],
    },
  },
  {
    name: 'submit_answer',
    description:
      'Submit the final answer. Every factual claim must be backed by a citation that quotes the evidence word for word.',
    parameters: {
      type: 'object',
      properties: {
        answer: { type: 'string', description: 'The answer as the vendor would write it, 1 to 4 sentences, first person plural.' },
        yes_no: { type: 'string', enum: ['yes', 'no', 'partial', 'na'], description: 'Required for yes/no questions.' },
        citations: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              evidence: { type: 'string', description: 'The evidence label, for example E2.' },
              quote: { type: 'string', description: 'An exact quote of 8 to 40 words copied from that evidence.' },
            },
            required: ['evidence', 'quote'],
          },
        },
        confidence: { type: 'number', description: 'How sure you are, 0 to 1.' },
        rationale: { type: 'string', description: 'One sentence for the reviewer on why this answer is right.' },
      },
      required: ['answer', 'citations', 'confidence', 'rationale'],
    },
  },
  {
    name: 'abstain',
    description:
      'Use when the evidence does not answer the question. Never guess: a wrong security answer can become a contractual commitment.',
    parameters: {
      type: 'object',
      properties: {
        reason: { type: 'string', description: 'What is missing, in one sentence.' },
      },
      required: ['reason'],
    },
  },
];

export function systemPrompt(companyProfile: string): string {
  return [
    'You answer security and compliance questionnaires on behalf of a software vendor.',
    'You may only state what the evidence supports. Quote evidence word for word in citations.',
    'If the evidence is silent, partial or contradictory, abstain or answer "partial" and say what is missing.',
    'Never invent certifications, dates, numbers, vendors or controls.',
    'Write like the vendor: plain, specific, first person plural ("We encrypt…"). No marketing language.',
    'Finish by calling submit_answer or abstain. Do not reply with plain text.',
    companyProfile ? `\nAbout the vendor:\n${companyProfile}` : '',
  ].join('\n');
}

export function renderEvidence(items: { label: string; ev: Evidence }[]): string {
  return items
    .map(({ label, ev }) => {
      const where = [ev.documentTitle, ev.heading, ev.page ? `p. ${ev.page}` : null].filter(Boolean).join(' · ');
      return `[${label}] ${where}${ev.stale ? ' (past its review date)' : ''}\n${ev.text}`;
    })
    .join('\n\n---\n\n');
}

export async function draftAnswer(input: AgentInput, deps: AgentDeps): Promise<AgentResult> {
  const now = deps.now ?? (() => Date.now());
  const started = now();
  const steps: AgentStep[] = [];
  const step = (s: AgentStep) => {
    steps.push(s);
    deps.onStep?.(s);
  };
  let inputTokens = 0;
  let outputTokens = 0;
  let cost = 0;

  // 1. Library reuse.
  if (deps.findInLibrary) {
    const hit = await deps.findInLibrary(input.question);
    if (hit && hit.similarity >= input.reuseThreshold) {
      step({ kind: 'cache', matchedAnswerId: hit.answerId, similarity: round(hit.similarity) });
      const { score, level } = scoreConfidence({
        model: 0.9,
        retrieval: hit.similarity,
        citationsKept: Math.max(1, hit.citations.length),
        citationsTotal: Math.max(1, hit.citations.length),
        stale: hit.citations.some((c) => c.stale),
      });
      const flags: ItemFlag[] = ['reused'];
      if (hit.citations.some((c) => c.stale)) flags.push('stale_evidence');
      return {
        status: level === 'low' || flags.includes('stale_evidence') ? 'needs_review' : 'drafted',
        answer: hit.answer,
        yesNo: input.responseType === 'yes_no' ? hit.yesNo : hit.yesNo,
        citations: hit.citations,
        confidence: level,
        confidenceScore: score,
        flags,
        rationale: `Reused an approved answer to a near-identical question (${Math.round(hit.similarity * 100)}% match): "${truncate(hit.question, 120)}"`,
        source: 'library',
        model: 'library',
        inputTokens: 0,
        outputTokens: 0,
        costMicros: 0,
        latencyMs: now() - started,
        steps,
      };
    }
  }

  // 2. Initial retrieval.
  const evidence = new Map<string, Evidence>(); // label -> evidence
  const byChunk = new Map<string, string>(); // chunkId -> label
  const addEvidence = (list: Evidence[]) => {
    const added: { label: string; ev: Evidence }[] = [];
    for (const ev of list) {
      if (byChunk.has(ev.chunkId)) continue;
      const label = `E${evidence.size + 1}`;
      evidence.set(label, ev);
      byChunk.set(ev.chunkId, label);
      added.push({ label, ev });
    }
    return added;
  };

  const t0 = now();
  const first = await deps.search(searchText(input), 6);
  step({ kind: 'search', query: input.question, hits: first.length, topScore: round(first[0]?.score ?? 0), ms: now() - t0 });
  const initial = addEvidence(first);
  const topScore = first[0]?.score ?? 0;

  const flags = new Set<ItemFlag>();
  if (topScore < 0.35) flags.add('low_retrieval');

  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt(input.companyProfile) },
    {
      role: 'user',
      content: [
        input.section ? `Section: ${input.section}` : null,
        `Question: ${input.question}`,
        `Response type: ${input.responseType === 'yes_no' ? 'yes/no with a short explanation' : 'free text'}`,
        input.hint ? `Reviewer note: ${input.hint}` : null,
        '',
        initial.length ? `Evidence:\n\n${renderEvidence(initial)}` : 'Evidence: none found for this question.',
      ]
        .filter((l) => l !== null)
        .join('\n'),
    },
  ];

  // 3. Act.
  const maxSteps = input.maxSteps ?? 4;
  let final:
    | { kind: 'answer'; args: Record<string, unknown> }
    | { kind: 'abstain'; reason: string }
    | { kind: 'budget' }
    | null = null;

  for (let turn = 0; turn < maxSteps && !final; turn++) {
    const estimate = costMicros(deps.model.id, estimateTokens(JSON.stringify(messages)) + 400, 500);
    if (deps.canSpend && !(await deps.canSpend(estimate))) {
      final = { kind: 'budget' };
      break;
    }
    const lastTurn = turn === maxSteps - 1;
    const tm = now();
    const res = await deps.model.chat({
      messages,
      tools: lastTurn ? TOOLS.filter((t) => t.name !== 'search_evidence') : TOOLS,
      maxTokens: 700,
      temperature: 0.1,
    });
    inputTokens += res.usage.inputTokens;
    outputTokens += res.usage.outputTokens;
    cost += costMicros(deps.model.id, res.usage.inputTokens, res.usage.outputTokens);
    step({ kind: 'model', model: deps.model.id, inputTokens: res.usage.inputTokens, outputTokens: res.usage.outputTokens, ms: now() - tm });

    const calls = res.toolCalls.length ? res.toolCalls : parseToolCallFromText(res.content);
    if (!calls.length) {
      // A model that ignores the tools gets one reminder, then is treated as abstaining.
      messages.push({ role: 'assistant', content: res.content });
      messages.push({ role: 'user', content: 'Call submit_answer or abstain now.' });
      continue;
    }
    messages.push({ role: 'assistant', content: res.content, toolCalls: calls });

    for (const call of calls) {
      if (call.name === 'submit_answer') {
        final = { kind: 'answer', args: call.arguments };
        break;
      }
      if (call.name === 'abstain') {
        final = { kind: 'abstain', reason: String(call.arguments.reason ?? 'The evidence does not cover this question.') };
        break;
      }
      if (call.name === 'search_evidence') {
        const query = String(call.arguments.query ?? '').slice(0, 200) || input.question;
        const ts = now();
        const more = await deps.search(query, 4);
        step({ kind: 'search', query, hits: more.length, topScore: round(more[0]?.score ?? 0), ms: now() - ts });
        const added = addEvidence(more);
        if (added.length && (more[0]?.score ?? 0) >= 0.35) flags.delete('low_retrieval');
        messages.push({
          role: 'tool',
          toolCallId: call.id,
          name: call.name,
          content: added.length ? renderEvidence(added) : 'No new evidence found.',
        });
      } else {
        messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content: `Unknown tool ${call.name}.` });
      }
    }
  }

  const base = {
    source: 'agent' as const,
    model: deps.model.id,
    inputTokens,
    outputTokens,
    costMicros: cost,
  };

  if (!final || final.kind !== 'answer') {
    if (final?.kind === 'budget') flags.add('budget_exceeded');
    else flags.add('abstained');
    step({ kind: 'final', action: 'abstain' });
    return {
      ...base,
      status: 'needs_review',
      answer: null,
      yesNo: null,
      citations: [],
      confidence: 'low',
      confidenceScore: 0,
      flags: [...flags],
      rationale:
        final?.kind === 'budget'
          ? 'Stopped: the monthly AI budget is used up. Raise it in Settings or answer by hand.'
          : final?.kind === 'abstain'
            ? final.reason
            : 'The model did not settle on an answer within its step limit.',
      latencyMs: now() - started,
      steps,
    };
  }

  // 4. Verify citations.
  const args = final.args;
  const raw = Array.isArray(args.citations) ? (args.citations as unknown[]) : [];
  const citations: Citation[] = [];
  let dropped = 0;
  for (const r of raw.slice(0, 6)) {
    const c = r as { evidence?: unknown; quote?: unknown };
    const label = String(c.evidence ?? '').trim().toUpperCase().replace(/^\[|\]$/g, '');
    const quote = String(c.quote ?? '').trim();
    const ev = evidence.get(label);
    if (!ev || !quote) {
      dropped++;
      continue;
    }
    const verified = quoteSupported(quote, ev.text);
    if (!verified) {
      dropped++;
      continue;
    }
    if (citations.some((x) => x.chunkId === ev.chunkId && x.quote === quote)) continue;
    citations.push({
      chunkId: ev.chunkId,
      documentId: ev.documentId,
      documentTitle: ev.documentTitle,
      page: ev.page,
      heading: ev.heading,
      quote,
      verified: true,
      stale: ev.stale,
    });
  }
  step({ kind: 'verify', kept: citations.length, dropped });
  if (dropped > 0 || citations.length === 0) flags.add('unsupported_claim');
  const stale = citations.some((c) => c.stale);
  if (stale) flags.add('stale_evidence');

  // 5. Score.
  const citedScore = Math.max(
    0,
    ...citations.map((c) => evidence.get(byChunk.get(c.chunkId) ?? '')?.score ?? 0),
  );
  const { score, level } = scoreConfidence({
    model: Number(args.confidence ?? 0.5),
    retrieval: citedScore || topScore,
    citationsKept: citations.length,
    citationsTotal: Math.max(raw.length, 1),
    stale,
  });

  const answer = String(args.answer ?? '').trim() || null;
  const yesNo = parseYesNo(args.yes_no, input.responseType, answer);
  step({ kind: 'final', action: 'answer' });

  const needsReview = level === 'low' || flags.has('unsupported_claim') || stale || !answer;
  return {
    ...base,
    status: needsReview ? 'needs_review' : 'drafted',
    answer,
    yesNo,
    citations,
    confidence: level,
    confidenceScore: score,
    flags: [...flags],
    rationale: String(args.rationale ?? '').trim().slice(0, 400) || 'Drafted from the cited evidence.',
    latencyMs: now() - started,
    steps,
  };
}

function searchText(input: AgentInput): string {
  return input.section ? `${input.section}: ${input.question}` : input.question;
}

function parseYesNo(v: unknown, type: ResponseType, answer: string | null): YesNo | null {
  const s = typeof v === 'string' ? v.toLowerCase().trim() : '';
  if (s === 'yes' || s === 'no' || s === 'partial' || s === 'na') return s;
  if (type !== 'yes_no' || !answer) return null;
  if (/^yes\b/i.test(answer)) return 'yes';
  if (/^no\b/i.test(answer)) return 'no';
  return null;
}

/**
 * Some open models write the tool call as JSON in the message text instead of
 * using the tool channel. Accept {"name": "...", "arguments": {...}} there.
 */
export function parseToolCallFromText(content: string | null): ToolCall[] {
  if (!content) return [];
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) return [];
  try {
    const obj = JSON.parse(match[0]) as { name?: unknown; arguments?: unknown; parameters?: unknown };
    const name = typeof obj.name === 'string' ? obj.name : null;
    const args = (obj.arguments ?? obj.parameters) as Record<string, unknown> | string | undefined;
    if (!name || !TOOLS.some((t) => t.name === name)) return [];
    return [{ id: 'text-0', name, arguments: typeof args === 'string' ? JSON.parse(args) : (args ?? {}) }];
  } catch {
    return [];
  }
}

const round = (n: number) => Math.round(n * 1000) / 1000;
const truncate = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
