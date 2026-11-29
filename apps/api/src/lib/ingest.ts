/**
 * Queue consumer: turn an uploaded file into searchable chunks.
 *   R2 → extract pages → chunk → D1 (chunks + FTS) → embed → vector store.
 * Idempotent: reprocessing deletes the document's old chunks and vectors first.
 */
import { chunkPages } from '@exhibit/core';
import { eq } from 'drizzle-orm';
import { createDb, schema } from '../db';
import type { Env, IngestJob } from '../env';
import { embedderFor } from './ai';
import { extractPages } from './extract';
import { recordUsage } from './usage';
import { chunkNs, vectorStoreFor } from './vectors';

export async function handleIngestBatch(batch: MessageBatch<IngestJob>, env: Env) {
  for (const msg of batch.messages) {
    try {
      await ingestDocument(env, msg.body.documentId);
      msg.ack();
    } catch (err) {
      console.error('ingest failed', msg.body.documentId, String(err));
      if (msg.attempts >= 3) {
        await markFailed(env, msg.body.documentId, 'We could not read this file. Try a text-based PDF or Markdown.');
        msg.ack();
      } else msg.retry({ delaySeconds: 10 * msg.attempts });
    }
  }
}

async function markFailed(env: Env, documentId: string, error: string) {
  await createDb(env.DB)
    .update(schema.documents)
    .set({ status: 'failed', error, updatedAt: new Date() })
    .where(eq(schema.documents.id, documentId));
}

export async function ingestDocument(env: Env, documentId: string, inlineBytes?: ArrayBuffer) {
  const db = createDb(env.DB);
  const doc = await db.query.documents.findFirst({ where: eq(schema.documents.id, documentId) });
  if (!doc) return;
  await db.update(schema.documents).set({ status: 'processing', error: null, updatedAt: new Date() }).where(eq(schema.documents.id, doc.id));

  let bytes = inlineBytes;
  if (!bytes) {
    const obj = await env.FILES.get(doc.fileKey);
    if (!obj) return markFailed(env, doc.id, 'The uploaded file is missing. Upload it again.');
    bytes = await obj.arrayBuffer();
  }
  const pages = await extractPages(bytes, doc.mime);
  const drafts = chunkPages(pages);
  if (!drafts.length) return markFailed(env, doc.id, 'No readable text found. Scanned PDFs need OCR first.');
  if (drafts.length > 4000) return markFailed(env, doc.id, 'This document is too long (over 4,000 sections). Split it and upload the parts.');

  // Remove the previous version's chunks (FTS rows first, by chunk id).
  const old = await db.select({ id: schema.chunks.id }).from(schema.chunks).where(eq(schema.chunks.documentId, doc.id));
  if (old.length) {
    await env.DB.prepare(`DELETE FROM chunk_fts WHERE chunk_id IN (SELECT id FROM chunks WHERE document_id = ?1)`).bind(doc.id).run();
    await db.delete(schema.chunks).where(eq(schema.chunks.documentId, doc.id));
    await vectorStoreFor(env).remove(chunkNs(doc.workspaceId), old.map((o) => o.id));
  }

  const rows = drafts.map((c) => ({
    id: `${doc.id}-${c.ordinal.toString().padStart(4, '0')}`,
    documentId: doc.id,
    workspaceId: doc.workspaceId,
    ordinal: c.ordinal,
    heading: c.heading,
    page: c.page,
    text: c.text,
    tokenCount: c.tokenCount,
  }));
  for (let i = 0; i < rows.length; i += 12) {
    // D1 allows 100 bound parameters per statement: 12 rows x 8 columns.
    const slice = rows.slice(i, i + 12);

    await db.insert(schema.chunks).values(slice);
    await env.DB.batch(
      slice.map((r) =>
        env.DB.prepare(`INSERT INTO chunk_fts (chunk_id, workspace_id, heading, text) VALUES (?1, ?2, ?3, ?4)`).bind(
          r.id,
          r.workspaceId,
          r.heading ?? '',
          r.text,
        ),
      ),
    );
  }

  const embedder = embedderFor(env);
  const { vectors, tokens } = await embedder.embed(rows.map((r) => (r.heading ? `${doc.title} · ${r.heading}\n${r.text}` : `${doc.title}\n${r.text}`)));
  await vectorStoreFor(env).upsert(
    chunkNs(doc.workspaceId),
    embedder.id,
    rows.map((r, i) => ({ id: r.id, values: vectors[i]! })),
  );
  await recordUsage(db, { workspaceId: doc.workspaceId, kind: 'embed', model: embedder.id, inputTokens: tokens });

  await db
    .update(schema.documents)
    .set({
      status: 'ready',
      error: null,
      pages: pages.some((p) => p.page !== null) ? Math.max(...pages.map((p) => p.page ?? 0)) : null,
      chunkCount: rows.length,
      tokenCount: rows.reduce((n, r) => n + r.tokenCount, 0),
      embedder: embedder.id,
      updatedAt: new Date(),
    })
    .where(eq(schema.documents.id, doc.id));
}
