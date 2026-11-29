import { normalizeForMatch } from '@exhibit/shared';

/**
 * Citation check: a quote counts only if its words appear in the cited
 * chunk. Exact substring after normalisation passes outright; otherwise the
 * longest run of the quote's words found contiguously in the chunk must
 * cover at least `minCoverage` of the quote (this forgives a model that
 * drops an "also" or fixes a double space, but not one that invents a
 * sentence). This is the main guard against hallucinated evidence.
 */
export function quoteSupported(quote: string, chunkText: string, minCoverage = 0.8): boolean {
  const q = normalizeForMatch(quote);
  const c = normalizeForMatch(chunkText);
  if (q.length < 8) return false;
  if (c.includes(q)) return true;
  const qw = q.split(' ');
  const cw = c.split(' ');
  if (qw.length < 4) return false;
  return longestCommonRun(qw, cw) / qw.length >= minCoverage;
}

function longestCommonRun(a: string[], b: string[]): number {
  // Dynamic programming over word positions, O(a*b) with two rows.
  let best = 0;
  let prev = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] === b[j - 1]) {
        cur[j] = prev[j - 1]! + 1;
        if (cur[j]! > best) best = cur[j]!;
      }
    }
    prev = cur;
  }
  return best;
}
