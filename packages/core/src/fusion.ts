/**
 * Hybrid retrieval: dense vectors find paraphrases ("encrypted in transit"
 * for "TLS"), BM25 finds exact terms ("SOC 2", "AES-256", "RPO"). Reciprocal
 * rank fusion merges the two lists without having to calibrate their scores
 * against each other.
 */
export type RankedId = { id: string; score?: number };
export type Fused = { id: string; fused: number; vectorRank: number | null; keywordRank: number | null; vectorScore: number | null };

export function reciprocalRankFusion(
  vector: RankedId[],
  keyword: RankedId[],
  { k = 60, vectorWeight = 1, keywordWeight = 1 }: { k?: number; vectorWeight?: number; keywordWeight?: number } = {},
): Fused[] {
  const map = new Map<string, Fused>();
  const get = (id: string) => {
    let f = map.get(id);
    if (!f) {
      f = { id, fused: 0, vectorRank: null, keywordRank: null, vectorScore: null };
      map.set(id, f);
    }
    return f;
  };
  vector.forEach((h, i) => {
    const f = get(h.id);
    f.vectorRank = i + 1;
    f.vectorScore = h.score ?? null;
    f.fused += vectorWeight / (k + i + 1);
  });
  keyword.forEach((h, i) => {
    const f = get(h.id);
    f.keywordRank = i + 1;
    f.fused += keywordWeight / (k + i + 1);
  });
  return [...map.values()].sort((a, b) => b.fused - a.fused);
}

/** Cosine similarity of two equal-length vectors. */
export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const y = b[i]!;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Build a safe FTS5 MATCH expression from free text (OR of quoted terms). */
export function ftsQuery(terms: string[]): string | null {
  const uniq = [...new Set(terms.map((t) => t.replace(/"/g, '')).filter((t) => t.length > 1))].slice(0, 16);
  if (!uniq.length) return null;
  return uniq.map((t) => `"${t}"`).join(' OR ');
}
