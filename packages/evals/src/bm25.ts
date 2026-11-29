/**
 * A small Okapi BM25 index. The production API uses SQLite FTS5 for the
 * keyword half of hybrid search; this stands in for it so the eval suite
 * runs in memory with the same ranking behaviour (exact terms such as
 * "SOC", "AES" or "RPO" outrank loose paraphrases).
 */
export type Bm25Doc = { id: string; tokens: string[] };
export type Bm25Hit = { id: string; score: number };

export class Bm25Index {
  private readonly docs: { id: string; tf: Map<string, number>; length: number }[] = [];
  private readonly df = new Map<string, number>();
  private readonly avgLength: number;

  constructor(
    docs: Bm25Doc[],
    private readonly k1 = 1.2,
    private readonly b = 0.75,
  ) {
    let total = 0;
    for (const d of docs) {
      const tf = new Map<string, number>();
      for (const t of d.tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
      this.docs.push({ id: d.id, tf, length: d.tokens.length });
      total += d.tokens.length;
    }
    this.avgLength = docs.length ? total / docs.length : 0;
  }

  get size(): number {
    return this.docs.length;
  }

  /** Inverse document frequency with the usual +1 so common terms never go negative. */
  idf(term: string): number {
    const n = this.docs.length;
    const df = this.df.get(term) ?? 0;
    return Math.log(1 + (n - df + 0.5) / (df + 0.5));
  }

  score(queryTokens: string[], docIndex: number): number {
    const d = this.docs[docIndex];
    if (!d) return 0;
    let s = 0;
    for (const term of new Set(queryTokens)) {
      const f = d.tf.get(term);
      if (!f) continue;
      const norm = this.k1 * (1 - this.b + (this.b * d.length) / (this.avgLength || 1));
      s += this.idf(term) * ((f * (this.k1 + 1)) / (f + norm));
    }
    return s;
  }

  /** Documents with a positive score, best first. Ties keep index order. */
  search(queryTokens: string[], topK: number): Bm25Hit[] {
    const hits: Bm25Hit[] = [];
    for (let i = 0; i < this.docs.length; i++) {
      const score = this.score(queryTokens, i);
      if (score > 0) hits.push({ id: this.docs[i]!.id, score });
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, topK);
  }
}
