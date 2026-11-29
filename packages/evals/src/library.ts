import { cosine, type AgentResult, type Embedder, type LibraryMatch } from '@exhibit/core';

/**
 * An in-memory stand-in for the approved answer library. During a run,
 * every case that passes grading (and was answered, not abstained) is
 * "approved" as a reviewer would approve it, so later paraphrased questions
 * can be answered from the library without a model call.
 */
type Entry = Omit<LibraryMatch, 'similarity'> & { vector: number[] };

export class AnswerLibrary {
  private readonly entries: Entry[] = [];
  private readonly cache = new Map<string, number[]>();

  constructor(private readonly embedder: Embedder) {}

  get size(): number {
    return this.entries.length;
  }

  private async vector(question: string): Promise<number[]> {
    const key = question.trim().toLowerCase();
    let v = this.cache.get(key);
    if (!v) {
      v = (await this.embedder.embed([question])).vectors[0] ?? [];
      this.cache.set(key, v);
    }
    return v;
  }

  async approve(answerId: string, question: string, result: AgentResult): Promise<void> {
    if (!result.answer) return;
    this.entries.push({
      answerId,
      question,
      answer: result.answer,
      yesNo: result.yesNo,
      citations: result.citations,
      vector: await this.vector(question),
    });
  }

  /** Best cosine match in the library, or null when it is empty. */
  async find(question: string): Promise<LibraryMatch | null> {
    if (!this.entries.length) return null;
    const q = await this.vector(question);
    let best: LibraryMatch | null = null;
    for (const { vector, ...e } of this.entries) {
      const similarity = cosine(q, vector);
      if (!best || similarity > best.similarity) best = { ...e, similarity };
    }
    return best;
  }
}
