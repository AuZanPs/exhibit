/**
 * Hybrid search over a workspace's evidence:
 *   dense (Vectorize / D1) + sparse (D1 FTS5, BM25)  →  RRF  →  rerank.
 * Returns core `Evidence`, which is what the agent reads and cites.
 */
import { ftsQuery, reciprocalRankFusion, stem, type Evidence } from '@exhibit/core';
import type { SearchHit } from '@exhibit/shared';
import { keywords } from '@exhibit/shared';
import { eq, inArray } from 'drizzle-orm';
import { schema, type Db } from '../db';
import type { Env } from '../env';
import { embedderFor, rerank } from './ai';
import { today } from './ids';
import { recordUsage } from './usage';
import { chunkNs, vectorStoreFor } from './vectors';

export type SearchOptions = { topK: number; rerank?: boolean; questionnaireId?: string | null; itemId?: string | null };

export async function hybridSearch(env: Env, db: Db, workspaceId: string, query: string, opts: SearchOptions) {
  const embedder = embedderFor(env);
  const store = vectorStoreFor(env);
  const candidates = Math.max(opts.topK * 4, 16);

  const [{ vectors, tokens }, keywordIds] = await Promise.all([
    embedder.embed([query]),
    keywordSearch(env.DB, workspaceId, query, candidates),
  ]);
  await recordUsage(db, { workspaceId, kind: 'embed', model: embedder.id, inputTokens: tokens, questionnaireId: opts.questionnaireId, itemId: opts.itemId });
  const vectorHits = await store.query(chunkNs(workspaceId), embedder.id, vectors[0]!, candidates);

  const fused = reciprocalRankFusion(vectorHits, keywordIds.map((id) => ({ id }))).slice(0, Math.max(opts.topK * 2, 10));
  if (!fused.length) return { evidence: [] as Evidence[], hits: [] as SearchHit[], reranked: false };

  const rows = await db
    .select({
      id: schema.chunks.id,
      documentId: schema.chunks.documentId,
      heading: schema.chunks.heading,
      page: schema.chunks.page,
      text: schema.chunks.text,
      title: schema.documents.title,
      reviewBy: schema.documents.reviewBy,
      status: schema.documents.status,
      workspaceId: schema.chunks.workspaceId,
    })
    .from(schema.chunks)
    .innerJoin(schema.documents, eq(schema.documents.id, schema.chunks.documentId))
    .where(inArray(schema.chunks.id, fused.map((f) => f.id)));
  // Defence in depth: never return a chunk from another workspace.
  const byId = new Map(rows.filter((r) => r.workspaceId === workspaceId && r.status === 'ready').map((r) => [r.id, r]));
  const present = fused.filter((f) => byId.has(f.id));

  let rerankScores: number[] | null = null;
  if (opts.rerank !== false && present.length) {
    const rr = await rerank(env, query, present.map((f) => byId.get(f.id)!.text));
    rerankScores = rr.scores;
    if (rr.tokens) await recordUsage(db, { workspaceId, kind: 'rerank', model: rr.model, inputTokens: rr.tokens, questionnaireId: opts.questionnaireId, itemId: opts.itemId });
  }

  const now = today();
  const scored = present.map((f, i) => {
    const r = byId.get(f.id)!;
    const vec = f.vectorScore ?? 0;
    const rr = rerankScores?.[i] ?? null;
    // Relevance shown to the agent: the cross-encoder when it ran, blended
    // with the dense score so one noisy signal cannot dominate.
    const score = rr == null ? vec : 0.7 * rr + 0.3 * Math.max(0, vec);
    return {
      f,
      r,
      rr,
      score: Math.round(score * 1000) / 1000,
      stale: !!r.reviewBy && r.reviewBy < now,
    };
  });
  scored.sort((a, b) => b.score - a.score || b.f.fused - a.f.fused);
  const top = scored.slice(0, opts.topK);

  const evidence: Evidence[] = top.map(({ r, score, stale }) => ({
    chunkId: r.id,
    documentId: r.documentId,
    documentTitle: r.title,
    heading: r.heading,
    page: r.page,
    text: r.text,
    score,
    stale,
  }));
  const hits: SearchHit[] = top.map(({ f, r, rr }) => ({
    chunkId: r.id,
    documentId: r.documentId,
    documentTitle: r.title,
    heading: r.heading,
    page: r.page,
    text: r.text,
    vectorScore: f.vectorScore,
    keywordRank: f.keywordRank,
    fusedScore: Math.round(f.fused * 10000) / 10000,
    rerankScore: rr,
  }));
  return { evidence, hits, reranked: rerankScores !== null };
}

/** FTS5 with the porter tokenizer; terms are quoted, so user input cannot inject syntax. */
export async function keywordSearch(d1: D1Database, workspaceId: string, query: string, limit: number): Promise<string[]> {
  const terms = keywords(query);
  const match = ftsQuery([...terms, ...terms.map(stem).filter((s) => s.length > 3)]);
  if (!match) return [];
  const res = await d1
    .prepare(
      `SELECT chunk_id FROM chunk_fts WHERE chunk_fts MATCH ?1 AND workspace_id = ?2 ORDER BY bm25(chunk_fts, 0, 0, 1.0, 2.0) LIMIT ?3`,
    )
    .bind(match, workspaceId, limit)
    .all<{ chunk_id: string }>();
  return res.results.map((r) => r.chunk_id);
}
