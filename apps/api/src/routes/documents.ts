import { planFor, searchSchema, updateDocumentSchema, type DocumentDetail } from '@exhibit/shared';
import { and, asc, count, desc, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { schema, type Db } from '../db';
import type { DocumentRow } from '../db/schema';
import type { AppEnv, Env } from '../env';
import { requireWorkspace } from '../lib/access';
import { mimeFor } from '../lib/extract';
import { fail, parseJson } from '../lib/http';
import { newId } from '../lib/ids';
import { ingestDocument } from '../lib/ingest';
import { hybridSearch } from '../lib/retrieval';
import { chunkNs, vectorStoreFor } from '../lib/vectors';
import { documentView } from '../lib/views';

const MAX_BYTES = 15 * 1024 * 1024;
const app = new Hono<AppEnv>();

app.get('/documents', async (c) => {
  const { db, workspace } = await requireWorkspace(c);
  const rows = await db
    .select({ d: schema.documents, uploader: schema.users.name })
    .from(schema.documents)
    .leftJoin(schema.users, eq(schema.users.id, schema.documents.uploadedBy))
    .where(eq(schema.documents.workspaceId, workspace.id))
    .orderBy(desc(schema.documents.createdAt));
  const cited = await citedCounts(db, workspace.id);
  return c.json({ documents: rows.map((r) => documentView(r.d, cited.get(r.d.id) ?? 0, r.uploader ?? '')) });
});

app.post('/documents', async (c) => {
  const { db, workspace, userId, userName } = await requireWorkspace(c, 'editor');
  await enforceDocumentLimit(db, workspace.id, workspace.plan);
  const form = await c.req.formData().catch(() => null);
  const file = form?.get('file');
  if (!form || !file || typeof file === 'string') fail(400, 'invalid_input', 'Attach a file.');
  if (file.size > MAX_BYTES) fail(413, 'too_large', 'Files can be up to 15 MB.');
  const mime = mimeFor(file.name, file.type);
  if (!mime) fail(415, 'unsupported_type', 'Upload a PDF, Markdown, text, HTML or CSV file.');
  const meta = updateDocumentSchema.parse({
    title: (form.get('title') as string | null) || undefined,
    kind: (form.get('kind') as string | null) || undefined,
    reviewBy: (form.get('reviewBy') as string | null) || null,
  });
  const bytes = await file.arrayBuffer();
  const doc = await createDocument(c.env, db, {
    workspaceId: workspace.id,
    title: meta.title ?? file.name.replace(/\.[a-z0-9]+$/i, ''),
    kind: meta.kind ?? 'policy',
    mime,
    bytes,
    reviewBy: meta.reviewBy ?? null,
    uploadedBy: userId,
  });
  return c.json(documentView(doc, 0, userName), 201);
});

const pasteSchema = z.object({
  title: z.string().trim().min(1).max(160),
  kind: z.enum(['policy', 'report', 'architecture', 'contract', 'other']).default('policy'),
  text: z.string().min(40, 'Paste at least a paragraph.').max(400_000),
  reviewBy: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

app.post('/documents/text', async (c) => {
  const { db, workspace, userId, userName } = await requireWorkspace(c, 'editor');
  await enforceDocumentLimit(db, workspace.id, workspace.plan);
  const input = await parseJson(c, pasteSchema);
  const doc = await createDocument(c.env, db, {
    workspaceId: workspace.id,
    title: input.title,
    kind: input.kind,
    mime: 'text/markdown',
    bytes: new TextEncoder().encode(input.text).buffer as ArrayBuffer,
    reviewBy: input.reviewBy ?? null,
    uploadedBy: userId,
  });
  return c.json(documentView(doc, 0, userName), 201);
});

app.get('/documents/:id', async (c) => {
  const { db, workspace } = await requireWorkspace(c);
  const doc = await ownDoc(db, workspace.id, c.req.param('id'));
  const chunkRows = await db.query.chunks.findMany({ where: eq(schema.chunks.documentId, doc.id), orderBy: asc(schema.chunks.ordinal) });
  const cited = await citedCounts(db, workspace.id);
  const body: DocumentDetail = {
    ...documentView(doc, cited.get(doc.id) ?? 0),
    chunks: chunkRows.map((ch) => ({ id: ch.id, ordinal: ch.ordinal, heading: ch.heading, page: ch.page, text: ch.text, tokenCount: ch.tokenCount })),
  };
  return c.json(body);
});

app.patch('/documents/:id', async (c) => {
  const { db, workspace } = await requireWorkspace(c, 'editor');
  const doc = await ownDoc(db, workspace.id, c.req.param('id'));
  const input = await parseJson(c, updateDocumentSchema);
  const patch = { ...input, reviewBy: input.reviewBy === undefined ? doc.reviewBy : input.reviewBy, updatedAt: new Date() };
  await db.update(schema.documents).set(patch).where(eq(schema.documents.id, doc.id));
  return c.json(documentView({ ...doc, ...patch }));
});

app.post('/documents/:id/reprocess', async (c) => {
  const { db, workspace } = await requireWorkspace(c, 'editor');
  const doc = await ownDoc(db, workspace.id, c.req.param('id'));
  await db.update(schema.documents).set({ status: 'queued', error: null }).where(eq(schema.documents.id, doc.id));
  await c.env.INGEST_QUEUE.send({ documentId: doc.id });
  return c.json(documentView({ ...doc, status: 'queued', error: null }));
});

app.delete('/documents/:id', async (c) => {
  const { db, workspace } = await requireWorkspace(c, 'editor');
  const doc = await ownDoc(db, workspace.id, c.req.param('id'));
  const ids = (await db.select({ id: schema.chunks.id }).from(schema.chunks).where(eq(schema.chunks.documentId, doc.id))).map((r) => r.id);
  await c.env.DB.prepare(`DELETE FROM chunk_fts WHERE chunk_id IN (SELECT id FROM chunks WHERE document_id = ?1)`).bind(doc.id).run();
  await db.delete(schema.documents).where(eq(schema.documents.id, doc.id)); // chunks cascade
  await vectorStoreFor(c.env).remove(chunkNs(workspace.id), ids);
  c.executionCtx.waitUntil(c.env.FILES.delete(doc.fileKey));
  return c.json({ ok: true });
});

app.get('/documents/:id/file', async (c) => {
  const { db, workspace } = await requireWorkspace(c);
  const doc = await ownDoc(db, workspace.id, c.req.param('id'));
  const obj = await c.env.FILES.get(doc.fileKey);
  if (!obj) fail(404, 'not_found', 'The original file is gone.');
  const ext = doc.mime === 'application/pdf' ? 'pdf' : doc.mime === 'text/csv' ? 'csv' : doc.mime === 'text/html' ? 'html' : 'md';
  return new Response(obj.body, {
    headers: {
      'content-type': doc.mime,
      'content-disposition': `attachment; filename="${doc.title.replace(/[^\w .-]+/g, '_')}.${ext}"`,
      'cache-control': 'private, no-store',
    },
  });
});

app.post('/search', async (c) => {
  const { db, workspace } = await requireWorkspace(c);
  const input = await parseJson(c, searchSchema);
  const t0 = Date.now();
  const { hits, reranked } = await hybridSearch(c.env, db, workspace.id, input.query, { topK: 8, rerank: input.rerank });
  return c.json({ query: input.query, hits, ms: Date.now() - t0, reranked });
});

// ─── helpers ──────────────────────────────────────────────────────────────

async function ownDoc(db: Db, workspaceId: string, id: string): Promise<DocumentRow> {
  const doc = await db.query.documents.findFirst({ where: and(eq(schema.documents.id, id), eq(schema.documents.workspaceId, workspaceId)) });
  if (!doc) fail(404, 'not_found', 'Document not found.');
  return doc;
}

async function enforceDocumentLimit(db: Db, workspaceId: string, plan: string) {
  const row = await db.select({ n: count() }).from(schema.documents).where(eq(schema.documents.workspaceId, workspaceId)).get();
  const limit = planFor(plan).documents;
  if ((row?.n ?? 0) >= limit) fail(402, 'plan_limit', `Your plan holds ${limit} documents. Upgrade or remove old ones.`);
}

/** How many questionnaire answers cite each document (JSON scan, fine at this scale). */
async function citedCounts(db: Db, workspaceId: string): Promise<Map<string, number>> {
  const rows = await db.all<{ doc: string; n: number }>(sql`
    SELECT json_extract(c.value, '$.documentId') AS doc, count(*) AS n
    FROM items, json_each(items.citations) AS c
    WHERE items.workspace_id = ${workspaceId}
    GROUP BY doc`);
  return new Map(rows.map((r) => [r.doc, Number(r.n)]));
}

export async function createDocument(
  env: Env,
  db: Db,
  d: { workspaceId: string; title: string; kind: DocumentRow['kind']; mime: string; bytes: ArrayBuffer; reviewBy: string | null; uploadedBy: string },
  opts: { inline?: boolean } = {},
): Promise<DocumentRow> {
  const id = newId();
  const fileKey = `w/${d.workspaceId}/d/${id}`;
  await env.FILES.put(fileKey, d.bytes, { httpMetadata: { contentType: d.mime } });
  const row = {
    id,
    workspaceId: d.workspaceId,
    title: d.title,
    kind: d.kind,
    mime: d.mime,
    sizeBytes: d.bytes.byteLength,
    fileKey,
    reviewBy: d.reviewBy,
    uploadedBy: d.uploadedBy,
  };
  await db.insert(schema.documents).values(row);
  if (opts.inline) await ingestDocument(env, id, d.bytes);
  else await env.INGEST_QUEUE.send({ documentId: id });
  return (await db.query.documents.findFirst({ where: eq(schema.documents.id, id) }))!;
}

export default app;
