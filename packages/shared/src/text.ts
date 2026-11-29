/**
 * Text helpers shared by ingestion, citation checks and the web app.
 */

/** Lowercase, fold quotes and dashes, collapse whitespace. */
export function normalizeForMatch(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/[^\p{L}\p{N}%$.'"-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Rough token estimate (~4 characters per token for English). */
export const estimateTokens = (s: string): number => Math.max(1, Math.ceil(s.length / 4));

/** Words used for keyword search and the offline embedder. */
const STOP = new Set(
  'a an and are as at be by can do does for from has have how if in is it its of on or our that the their there these this to was we what when where which who will with you your yes no please describe provide'.split(
    ' ',
  ),
);

export function keywords(s: string): string[] {
  return normalizeForMatch(s)
    .replace(/[.'"%$-]/g, ' ')
    .split(' ')
    .filter((w) => w.length > 1 && !STOP.has(w));
}

/** Microdollars (millionths of a US dollar) as a short price string. */
export function formatMicros(micros: number): string {
  const usd = micros / 1_000_000;
  if (usd === 0) return '$0';
  if (usd < 0.01) return `<$0.01`;
  if (usd < 10) return `$${usd.toFixed(2)}`;
  return `$${Math.round(usd).toLocaleString('en-US')}`;
}
