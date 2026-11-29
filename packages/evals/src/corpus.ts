import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  chunkPages,
  cosine,
  lexicalRelevance,
  reciprocalRankFusion,
  stem,
  type Embedder,
  type Evidence,
  type PageText,
} from '@exhibit/core';
import type { DocumentKind } from '@exhibit/shared';
import { keywords } from '@exhibit/shared';
import { Bm25Index } from './bm25';

export { Bm25Index } from './bm25';

/** Evaluation date used for staleness unless one is passed in, so runs are reproducible. */
export const DEFAULT_AS_OF = '2026-11-29';

export type DocumentMeta = {
  file: string;
  title: string;
  kind: DocumentKind;
  reviewBy: string | null;
};

export type CorpusChunk = {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  file: string;
  heading: string | null;
  page: number | null;
  text: string;
  tokenCount: number;
  stale: boolean;
  vector: number[];
};

export type Corpus = {
  documents: (DocumentMeta & { id: string; stale: boolean; pages: number; chunkCount: number })[];
  chunks: CorpusChunk[];
  byId: Map<string, CorpusChunk>;
};

export type RetrieverOptions = {
  /** Candidates taken from each of the dense and sparse lists before fusion. */
  candidates?: number;
  /** Fused candidates passed to the rerank stage. */
  rerankDepth?: number;
  /** Weight of lexical relevance in the 0..1 rerank score; the rest is vector similarity. */
  lexicalWeight?: number;
};

const PAGE_MARKER = /^\s*<!--\s*page\s+(\d+)\s*-->\s*$/im;

/** Split a Markdown document into pages on `<!-- page N -->` lines. */
export function splitPages(markdown: string): PageText[] {
  const pages: PageText[] = [];
  let rest = markdown.replace(/\r/g, '');
  let page = 1;
  for (;;) {
    const m = PAGE_MARKER.exec(rest);
    if (!m) {
      if (rest.trim()) pages.push({ page, text: rest.trim() });
      break;
    }
    const before = rest.slice(0, m.index);
    if (before.trim()) pages.push({ page, text: before.trim() });
    page = Number(m[1]);
    rest = rest.slice(m.index + m[0].length);
  }
  return pages;
}

/** Tokens for the keyword index: the same keywords and stemmer the app uses. */
export function tokenize(text: string): string[] {
  return keywords(text).map(stem);
}

export function isStale(reviewBy: string | null, asOf: string): boolean {
  return reviewBy !== null && reviewBy < asOf;
}

const slug = (file: string) => file.replace(/\.md$/, '');

/** Text a chunk is indexed under: its document and heading give it context. */
const indexText = (c: { documentTitle: string; heading: string | null; text: string }) =>
  `${c.documentTitle}. ${c.heading ?? ''}\n${c.text}`;

export async function loadCorpus(opts: { dataDir: string; embedder: Embedder; asOf?: string }): Promise<Corpus> {
  const asOf = opts.asOf ?? DEFAULT_AS_OF;
  const metas = JSON.parse(await readFile(join(opts.dataDir, 'documents.json'), 'utf8')) as DocumentMeta[];
  const documents: Corpus['documents'] = [];
  const pending: Omit<CorpusChunk, 'vector'>[] = [];

  for (const meta of metas) {
    const markdown = await readFile(join(opts.dataDir, 'docs', meta.file), 'utf8');
    const pages = splitPages(markdown);
    const id = `doc_${slug(meta.file)}`;
    const stale = isStale(meta.reviewBy, asOf);
    const drafts = chunkPages(pages);
    for (const d of drafts) {
      pending.push({
        chunkId: `${id}#${d.ordinal}`,
        documentId: id,
        documentTitle: meta.title,
        file: meta.file,
        heading: d.heading,
        page: d.page,
        text: d.text,
        tokenCount: d.tokenCount,
        stale,
      });
    }
    documents.push({ ...meta, id, stale, pages: pages.length, chunkCount: drafts.length });
  }

  const vectors: number[][] = [];
  for (let i = 0; i < pending.length; i += 64) {
    const batch = pending.slice(i, i + 64);
    vectors.push(...(await opts.embedder.embed(batch.map(indexText))).vectors);
  }
  const chunks = pending.map((c, i) => ({ ...c, vector: vectors[i] ?? [] }));
  return { documents, chunks, byId: new Map(chunks.map((c) => [c.chunkId, c])) };
}

export type Retriever = {
  search: (query: string, topK: number) => Promise<Evidence[]>;
};

/**
 * Hybrid retriever over the in-memory corpus, the same shape as the API's:
 * dense cosine + BM25, merged with reciprocal rank fusion, then a rerank
 * stage that blends lexical relevance with vector similarity into the 0..1
 * score the agent uses for its low-retrieval check.
 */
export function createRetriever(corpus: Corpus, embedder: Embedder, opts: RetrieverOptions = {}): Retriever {
  const candidates = opts.candidates ?? 30;
  const rerankDepth = opts.rerankDepth ?? 20;
  const lexicalWeight = opts.lexicalWeight ?? 0.6;
  const bm25 = new Bm25Index(corpus.chunks.map((c) => ({ id: c.chunkId, tokens: tokenize(indexText(c)) })));

  return {
    async search(query, topK) {
      const [qv] = (await embedder.embed([query])).vectors;
      const qVec = qv ?? [];
      const dense = corpus.chunks
        .map((c) => ({ id: c.chunkId, score: cosine(qVec, c.vector) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, candidates);
      const sparse = bm25.search(tokenize(query), candidates);
      const fused = reciprocalRankFusion(dense, sparse).slice(0, rerankDepth);

      const reranked = fused
        .map((f, i) => {
          const c = corpus.byId.get(f.id)!;
          const vector = Math.max(0, f.vectorScore ?? cosine(qVec, c.vector));
          const lexical = lexicalRelevance(query, `${c.heading ?? ''} ${c.text}`);
          return { c, i, score: lexicalWeight * lexical + (1 - lexicalWeight) * vector };
        })
        .sort((a, b) => b.score - a.score || a.i - b.i);

      return reranked.slice(0, topK).map(({ c, score }) => ({
        chunkId: c.chunkId,
        documentId: c.documentId,
        documentTitle: c.documentTitle,
        heading: c.heading,
        page: c.page,
        text: c.text,
        score: Math.round(Math.min(1, score) * 1000) / 1000,
        stale: c.stale,
      }));
    },
  };
}
