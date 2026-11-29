/**
 * The answer library: approved answers, embedded so a new questionnaire can
 * reuse them without a model call. Reuse is the biggest cost control there
 * is: buyers ask the same 200 questions in different words.
 */
import type { LibraryMatch } from '@exhibit/core';
import type { Citation, YesNo } from '@exhibit/shared';
import { eq, sql } from 'drizzle-orm';
import { schema, type Db } from '../db';
import type { Env } from '../env';
import { embedderFor } from './ai';
import { newId, today } from './ids';
import { recordUsage } from './usage';
import { answerNs, vectorStoreFor } from './vectors';

export async function findInLibrary(env: Env, db: Db, workspaceId: string, question: string): Promise<LibraryMatch | null> {
  const embedder = embedderFor(env);
  const { vectors, tokens } = await embedder.embed([question]);
  await recordUsage(db, { workspaceId, kind: 'embed', model: embedder.id, inputTokens: tokens });
  const [hit] = await vectorStoreFor(env).query(answerNs(workspaceId), embedder.id, vectors[0]!, 1);
  if (!hit) return null;
  const row = await db.query.answers.findFirst({ where: eq(schema.answers.id, hit.id) });
  if (!row || row.workspaceId !== workspaceId) return null;
  // Re-check staleness now: a document may have passed its review date
  // since the answer was approved.
  const docIds = [...new Set(row.citations.map((c) => c.documentId))];
  const docs = docIds.length
    ? await db.query.documents.findMany({ where: (d, { inArray }) => inArray(d.id, docIds) })
    : [];
  const now = today();
  const staleDocs = new Set(docs.filter((d) => d.reviewBy && d.reviewBy < now).map((d) => d.id));
  const liveDocs = new Set(docs.map((d) => d.id));
  const citations = row.citations
    .filter((c) => liveDocs.has(c.documentId))
    .map((c) => ({ ...c, stale: staleDocs.has(c.documentId) }));
  return {
    answerId: row.id,
    question: row.question,
    answer: row.answer,
    yesNo: row.yesNo,
    citations,
    similarity: hit.score,
  };
}

export async function markReused(db: Db, answerId: string) {
  await db
    .update(schema.answers)
    .set({ usedCount: sql`${schema.answers.usedCount} + 1` })
    .where(eq(schema.answers.id, answerId));
}

export async function saveToLibrary(
  env: Env,
  db: Db,
  a: { workspaceId: string; itemId: string; question: string; answer: string; yesNo: YesNo | null; citations: Citation[]; approvedBy: string },
): Promise<string> {
  const existing = await db.query.answers.findFirst({ where: eq(schema.answers.sourceItemId, a.itemId) });
  const id = existing?.id ?? newId();
  if (existing) {
    await db
      .update(schema.answers)
      .set({ question: a.question, answer: a.answer, yesNo: a.yesNo, citations: a.citations, approvedBy: a.approvedBy, updatedAt: new Date() })
      .where(eq(schema.answers.id, id));
  } else {
    await db.insert(schema.answers).values({
      id,
      workspaceId: a.workspaceId,
      question: a.question,
      answer: a.answer,
      yesNo: a.yesNo,
      citations: a.citations,
      sourceItemId: a.itemId,
      approvedBy: a.approvedBy,
    });
  }
  await indexAnswer(env, db, a.workspaceId, id, a.question);
  return id;
}

export async function indexAnswer(env: Env, db: Db, workspaceId: string, answerId: string, question: string) {
  const embedder = embedderFor(env);
  const { vectors, tokens } = await embedder.embed([question]);
  await recordUsage(db, { workspaceId, kind: 'embed', model: embedder.id, inputTokens: tokens });
  await vectorStoreFor(env).upsert(answerNs(workspaceId), embedder.id, [{ id: answerId, values: vectors[0]! }]);
}
