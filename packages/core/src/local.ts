import { estimateTokens, keywords, normalizeForMatch } from '@exhibit/shared';
import type { ChatModel, ChatRequest, ChatResponse, Embedder } from './model';

/**
 * Local models that need no network or account. They make the app usable
 * end to end in `wrangler dev`, keep unit tests deterministic, and give the
 * eval suite a baseline that any real model must beat.
 */

/** Feature-hashed bag of words and bigrams, L2-normalised. */
export class HashEmbedder implements Embedder {
  readonly id = 'local/hash-embed';
  constructor(readonly dimensions = 384) {}

  async embed(texts: string[]) {
    return { vectors: texts.map((t) => this.vector(t)), tokens: texts.reduce((n, t) => n + estimateTokens(t), 0) };
  }

  vector(text: string): number[] {
    const v = new Array<number>(this.dimensions).fill(0);
    const words = keywords(text).map(stem);
    const feats = [...words, ...words.slice(1).map((w, i) => `${words[i]}_${w}`)];
    for (const f of feats) {
      const h = fnv1a(f);
      const idx = h % this.dimensions;
      v[idx]! += (h & 0x80000000 ? -1 : 1) * (f.includes('_') ? 0.6 : 1);
    }
    const norm = Math.hypot(...v) || 1;
    return v.map((x) => x / norm);
  }
}

/** Light stemmer so "encrypts", "encrypted" and "encryption" meet. */
export function stem(w: string): string {
  return w
    .replace(/(ations?|ions?|ments?|ings?|ed|es|s)$/, '')
    .replace(/(i)$/, 'y')
    .slice(0, 10);
}

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const NEGATION = /\b(not|no|never|none|cannot|can't|don't|do not|does not|isn't|aren't|without|unsupported)\b/i;

/**
 * An extractive "model": it reads the labelled evidence in the prompt, picks
 * the sentence with the most question words, quotes it, and abstains when
 * the overlap is weak. It speaks the same tool protocol as a real model.
 */
export class ExtractiveModel implements ChatModel {
  readonly id = 'local/extractive';
  constructor(private readonly minOverlap = 0.34) {}

  async chat(req: ChatRequest): Promise<ChatResponse> {
    const text = req.messages.map((m) => ('content' in m && m.content ? m.content : '')).join('\n\n');
    const question = /Question: (.+)/.exec(text)?.[1] ?? '';
    const yesNo = /Response type: yes\/no/.test(text);
    const qWords = new Set(keywords(question).map(stem));

    let best: { label: string; sentence: string; overlap: number } | null = null;
    for (const block of text.split(/\n(?=\[E\d+\])/)) {
      const label = /^\[(E\d+)\]/.exec(block)?.[1];
      if (!label) continue;
      const body = block.split('\n').slice(1).join(' ');
      for (const sentence of body.split(/(?<=[.!?])\s+/)) {
        const sWords = new Set(keywords(sentence).map(stem));
        if (sWords.size < 3) continue;
        let hits = 0;
        for (const w of qWords) if (sWords.has(w)) hits++;
        const overlap = qWords.size ? hits / qWords.size : 0;
        if (!best || overlap > best.overlap) best = { label, sentence: sentence.trim(), overlap };
      }
    }

    const usage = { inputTokens: estimateTokens(text), outputTokens: 60 };
    if (!best || best.overlap < this.minOverlap) {
      return {
        content: null,
        toolCalls: [{ id: 'local-1', name: 'abstain', arguments: { reason: 'No passage in the evidence addresses this question.' } }],
        usage,
      };
    }
    const negative = NEGATION.test(best.sentence);
    const answer = yesNo ? `${negative ? 'No' : 'Yes'}. ${best.sentence}` : best.sentence;
    return {
      content: null,
      toolCalls: [
        {
          id: 'local-1',
          name: 'submit_answer',
          arguments: {
            answer,
            yes_no: yesNo ? (negative ? 'no' : 'yes') : undefined,
            citations: [{ evidence: best.label, quote: best.sentence }],
            confidence: Math.min(0.95, 0.4 + best.overlap),
            rationale: `The cited passage covers ${Math.round(best.overlap * 100)}% of the question's key terms.`,
          },
        },
      ],
      usage,
    };
  }
}

/** Keyword overlap in 0..1, used as a stand-in reranker locally. */
export function lexicalRelevance(query: string, text: string): number {
  const q = new Set(keywords(query).map(stem));
  if (!q.size) return 0;
  const t = new Set(keywords(text).map(stem));
  let hits = 0;
  for (const w of q) if (t.has(w)) hits++;
  return hits / q.size;
}

export { normalizeForMatch };
