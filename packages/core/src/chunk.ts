import { estimateTokens } from '@exhibit/shared';

/**
 * Split extracted text into retrieval chunks.
 *
 * Security evidence is written as numbered sections ("4.2 Encryption at
 * rest"), so the chunker cuts on headings first and only then on size. Each
 * chunk keeps the heading it sits under and the page it starts on, which is
 * what a citation shows the reviewer. A small overlap keeps a sentence that
 * straddles a cut findable from both sides.
 */
export type PageText = { page: number | null; text: string };
export type DraftChunk = {
  ordinal: number;
  heading: string | null;
  page: number | null;
  text: string;
  tokenCount: number;
};

const HEADING =
  /^(?:#{1,6}\s+.+|(?:\d+(?:\.\d+){0,3}\.?|[A-Z]\.|Section\s+\d+[:.]?)\s+[A-Z][^\n]{2,90}|[A-Z][A-Z0-9 &/,-]{4,80})$/;

export function isHeading(line: string): boolean {
  const t = line.trim();
  if (t.length < 4 || t.length > 100) return false;
  if (/[.:;,]$/.test(t) && !/^#/.test(t)) return false;
  return HEADING.test(t);
}

const cleanHeading = (h: string) => h.replace(/^#+\s*/, '').trim();

export function chunkPages(
  pages: PageText[],
  opts: { targetTokens?: number; maxTokens?: number; overlapTokens?: number } = {},
): DraftChunk[] {
  const target = opts.targetTokens ?? 220;
  const max = opts.maxTokens ?? 380;
  const overlap = opts.overlapTokens ?? 40;

  type Block = { heading: string | null; page: number | null; paras: string[] };
  const blocks: Block[] = [];
  let heading: string | null = null;
  let current: Block | null = null;

  for (const p of pages) {
    const paras = p.text
      .replace(/\r/g, '')
      .split(/\n{2,}|\n(?=\s*(?:[-*•]|\d+\)|\(\w\))\s)/)
      .flatMap((para) => {
        // A heading on its own line inside a paragraph starts a new block.
        const lines = para.split('\n');
        const out: string[] = [];
        let buf: string[] = [];
        for (const line of lines) {
          if (isHeading(line)) {
            if (buf.length) out.push(buf.join(' '));
            out.push(`\u0000${line}`);
            buf = [];
          } else buf.push(line.trim());
        }
        if (buf.length) out.push(buf.join(' '));
        return out;
      })
      .map((s) => s.replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean);

    for (const para of paras) {
      if (para.startsWith('\u0000')) {
        heading = cleanHeading(para.slice(1));
        current = { heading, page: p.page, paras: [] };
        blocks.push(current);
        continue;
      }
      if (!current) {
        current = { heading, page: p.page, paras: [] };
        blocks.push(current);
      }
      current.paras.push(para);
    }
  }

  const chunks: DraftChunk[] = [];
  const push = (b: Block, text: string) => {
    const t = text.trim();
    if (t.length < 20) return;
    chunks.push({
      ordinal: chunks.length,
      heading: b.heading,
      page: b.page,
      text: t,
      tokenCount: estimateTokens(t),
    });
  };

  for (const b of blocks) {
    let buf: string[] = [];
    let tokens = 0;
    for (const para of splitLong(b.paras, max)) {
      const pt = estimateTokens(para);
      if (tokens + pt > target && buf.length) {
        push(b, buf.join('\n\n'));
        const tail = tailWords(buf.join(' '), overlap);
        buf = tail ? [tail] : [];
        tokens = tail ? estimateTokens(tail) : 0;
      }
      buf.push(para);
      tokens += pt;
    }
    if (buf.length) push(b, buf.join('\n\n'));
  }
  // Merge a tiny trailing chunk into its neighbour under the same heading.
  return chunks
    .reduce<DraftChunk[]>((acc, c) => {
      const prev = acc[acc.length - 1];
      if (prev && c.tokenCount < 40 && prev.heading === c.heading && prev.tokenCount + c.tokenCount <= max) {
        prev.text = `${prev.text}\n\n${c.text}`;
        prev.tokenCount += c.tokenCount;
      } else acc.push({ ...c });
      return acc;
    }, [])
    .map((c, i) => ({ ...c, ordinal: i }));
}

function splitLong(paras: string[], max: number): string[] {
  const out: string[] = [];
  for (const p of paras) {
    if (estimateTokens(p) <= max) {
      out.push(p);
      continue;
    }
    const sentences = p.split(/(?<=[.!?])\s+(?=[A-Z0-9("])/);
    let buf = '';
    for (const s of sentences) {
      if (estimateTokens(buf + s) > max && buf) {
        out.push(buf.trim());
        buf = '';
      }
      buf += `${s} `;
    }
    if (buf.trim()) out.push(buf.trim());
  }
  return out;
}

function tailWords(text: string, tokens: number): string {
  const words = text.split(/\s+/);
  const n = Math.max(0, Math.floor(tokens * 0.75));
  return n ? words.slice(-n).join(' ') : '';
}
