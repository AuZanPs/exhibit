import {
  createQuestionnaireSchema,
  planFor,
  redraftSchema,
  runSchema,
  toCsv,
  updateItemSchema,
  type Citation,
  type ItemFlag,
  type QuestionnaireDetail,
} from '@exhibit/shared';
import { quoteSupported } from '@exhibit/core';
import { and, asc, count, desc, eq, gte, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { schema, type Db } from '../db';
import type { ItemRow, QuestionnaireRow } from '../db/schema';
import type { AppEnv } from '../env';
import { requireWorkspace } from '../lib/access';
import { Budget, draftItem } from '../lib/draft';
import { fail, parseJson } from '../lib/http';
import { monthStart, newId, today } from '../lib/ids';
import { saveToLibrary } from '../lib/library';
import { EMPTY_COUNTS, itemView, questionnaireSummary } from '../lib/views';
import { summarize } from './workspace';

const app = new Hono<AppEnv>();

app.get('/questionnaires', async (c) => {
  const { db, workspace } = await requireWorkspace(c);
  const rows = await db.query.questionnaires.findMany({
    where: eq(schema.questionnaires.workspaceId, workspace.id),
    orderBy: desc(schema.questionnaires.updatedAt),
  });
  return c.json({ questionnaires: await summarize(db, rows) });
});

app.post('/questionnaires', async (c) => {
  const { db, workspace, userId } = await requireWorkspace(c, 'editor');
  const input = await parseJson(c, createQuestionnaireSchema);
  const plan = planFor(workspace.plan);
  if (plan.questionnairesPerMonth !== null) {
    const used = await db
      .select({ n: count() })
      .from(schema.questionnaires)
      .where(and(eq(schema.questionnaires.workspaceId, workspace.id), gte(schema.questionnaires.createdAt, new Date(monthStart()))))
      .get();
    if ((used?.n ?? 0) >= plan.questionnairesPerMonth)
      fail(402, 'plan_limit', `The ${plan.name} plan includes ${plan.questionnairesPerMonth} questionnaires a month. Upgrade to add more.`);
  }
  const id = await createQuestionnaire(db, workspace.id, userId, input);
  return c.json(await detail(db, (await getQ(db, workspace.id, id))!), 201);
});

app.get('/questionnaires/:qid', async (c) => {
  const { db, workspace } = await requireWorkspace(c);
  const q = await mustQ(db, workspace.id, c.req.param('qid'));
  return c.json(await detail(db, q));
});

app.delete('/questionnaires/:qid', async (c) => {
  const { db, workspace } = await requireWorkspace(c, 'editor');
  const q = await mustQ(db, workspace.id, c.req.param('qid'));
  await c.env.RUNS.get(c.env.RUNS.idFromName(q.id)).pause();
  await db.delete(schema.questionnaires).where(eq(schema.questionnaires.id, q.id));
  return c.json({ ok: true });
});

app.post('/questionnaires/:qid/run', async (c) => {
  const { db, workspace } = await requireWorkspace(c, 'editor');
  const q = await mustQ(db, workspace.id, c.req.param('qid'));
  const input = await parseJson(c, runSchema);
  const statuses: ItemRow['status'][] = input.redraft ? ['pending', 'drafted', 'needs_review'] : ['pending'];
  const rows = await db
    .select({ id: schema.items.id })
    .from(schema.items)
    .where(
      and(
        eq(schema.items.questionnaireId, q.id),
        inArray(schema.items.status, statuses),
        input.itemIds?.length ? inArray(schema.items.id, input.itemIds) : undefined,
      ),
    )
    .orderBy(asc(schema.items.ordinal));
  if (!rows.length) return c.json({ ok: true, queued: 0 });
  const budget = await Budget.load(db, workspace);
  if (budget.exhausted) fail(402, 'budget_exhausted', 'This month’s AI budget is used up. Raise it in Settings to keep drafting.');
  const queued = await c.env.RUNS.get(c.env.RUNS.idFromName(q.id)).start(workspace.id, q.id, rows.map((r) => r.id));
  return c.json({ ok: true, queued });
});

app.post('/questionnaires/:qid/pause', async (c) => {
  const { db, workspace } = await requireWorkspace(c, 'editor');
  const q = await mustQ(db, workspace.id, c.req.param('qid'));
  await c.env.RUNS.get(c.env.RUNS.idFromName(q.id)).pause();
  return c.json({ ok: true });
});

app.get('/questionnaires/:qid/stream', async (c) => {
  const { db, workspace } = await requireWorkspace(c);
  const q = await mustQ(db, workspace.id, c.req.param('qid'));
  const stub = c.env.RUNS.get(c.env.RUNS.idFromName(q.id));
  const url = new URL('https://run/stream');
  const after = c.req.query('after');
  if (after) url.searchParams.set('after', after);
  const headers = new Headers();
  const last = c.req.header('last-event-id');
  if (last) headers.set('last-event-id', last);
  const res = await stub.fetch(new Request(url, { headers, signal: c.req.raw.signal }));
  // Re-wrap: responses from a Durable Object have immutable headers.
  return new Response(res.body, { status: res.status, headers: new Headers(res.headers) });
});

app.patch('/questionnaires/:qid/items/:itemId', async (c) => {
  const { db, workspace, userId, userName } = await requireWorkspace(c, 'editor');
  const q = await mustQ(db, workspace.id, c.req.param('qid'));
  const item = await mustItem(db, q.id, c.req.param('itemId'));
  const input = await parseJson(c, updateItemSchema);

  const patch: Partial<ItemRow> = { updatedAt: new Date() };
  const flags = new Set<ItemFlag>(item.flags);
  if (input.answer !== undefined && input.answer !== item.answer) {
    patch.answer = input.answer;
    flags.add('edited');
    if (item.source !== 'manual' && !item.answer) patch.source = 'manual';
  }
  if (input.yesNo !== undefined && input.yesNo !== item.yesNo) {
    patch.yesNo = input.yesNo;
    flags.add('edited');
  }
  if (input.citations) {
    patch.citations = await resolveCitations(db, workspace.id, input.citations);
    flags.delete('unsupported_claim');
  }
  patch.flags = [...flags];
  if (input.status) {
    patch.status = input.status;
    patch.reviewedBy = input.status === 'drafted' ? null : userName;
    patch.reviewedAt = input.status === 'drafted' ? null : new Date();
    if (input.status === 'approved' && !(patch.answer ?? item.answer)) fail(400, 'invalid_input', 'Write an answer before approving.');
  }
  await db.update(schema.items).set(patch).where(eq(schema.items.id, item.id));
  const next = { ...item, ...patch } as ItemRow;

  if (next.status === 'approved' && input.saveToLibrary !== false && next.source !== 'library') {
    await saveToLibrary(c.env, db, {
      workspaceId: workspace.id,
      itemId: next.id,
      question: next.question,
      answer: next.answer!,
      yesNo: next.yesNo,
      citations: next.citations,
      approvedBy: userId,
    });
  }
  await touchStatus(db, q);
  return c.json(itemView(next));
});

app.post('/questionnaires/:qid/items/:itemId/redraft', async (c) => {
  const { db, workspace } = await requireWorkspace(c, 'editor');
  const q = await mustQ(db, workspace.id, c.req.param('qid'));
  const item = await mustItem(db, q.id, c.req.param('itemId'));
  if (item.status === 'approved') fail(409, 'already_approved', 'Unapprove the answer before redrafting it.');
  const input = await parseJson(c, redraftSchema);
  const budget = await Budget.load(db, workspace);
  if (budget.exhausted) fail(402, 'budget_exhausted', 'This month’s AI budget is used up.');
  const { view } = await draftItem(c.env, db, workspace, item, { budget, hint: input.hint, skipLibrary: true });
  return c.json(view);
});

app.post('/questionnaires/:qid/approve', async (c) => {
  const { db, workspace, userId, userName } = await requireWorkspace(c, 'editor');
  const q = await mustQ(db, workspace.id, c.req.param('qid'));
  const { minConfidence } = await parseJson(c, z.object({ minConfidence: z.enum(['high', 'medium']).default('high') }));
  const levels = minConfidence === 'high' ? ['high'] : ['high', 'medium'];
  const rows = await db.query.items.findMany({ where: and(eq(schema.items.questionnaireId, q.id), eq(schema.items.status, 'drafted')) });
  const clean = rows.filter((r) => r.confidence && levels.includes(r.confidence) && r.answer && r.citations.length > 0);
  for (const r of clean) {
    await db.update(schema.items).set({ status: 'approved', reviewedBy: userName, reviewedAt: new Date() }).where(eq(schema.items.id, r.id));
    if (r.source !== 'library')
      await saveToLibrary(c.env, db, { workspaceId: workspace.id, itemId: r.id, question: r.question, answer: r.answer!, yesNo: r.yesNo, citations: r.citations, approvedBy: userId });
  }
  await touchStatus(db, q);
  return c.json({ approved: clean.length });
});

app.get('/questionnaires/:qid/export.csv', async (c) => {
  const { db, workspace } = await requireWorkspace(c);
  const q = await mustQ(db, workspace.id, c.req.param('qid'));
  const rows = await db.query.items.findMany({ where: eq(schema.items.questionnaireId, q.id), orderBy: asc(schema.items.ordinal) });
  const cols = [...q.columns];
  const answerCol = q.mapping.answer ?? 'Answer';
  if (!cols.includes(answerCol)) cols.push(answerCol);
  if (q.mapping.yesNo && !cols.includes(q.mapping.yesNo)) cols.push(q.mapping.yesNo);
  const extra = ['Exhibit evidence', 'Exhibit confidence', 'Exhibit status'];
  const out: string[][] = [[...cols, ...extra]];
  for (const r of rows) {
    const final = r.status === 'approved' || r.status === 'drafted' || r.status === 'needs_review';
    const cells = cols.map((col) => {
      if (col === answerCol) return final ? (r.answer ?? '') : (r.row[col] ?? '');
      if (col === q.mapping.yesNo) return final && r.yesNo ? yesNoLabel(r.yesNo) : (r.row[col] ?? '');
      return r.row[col] ?? '';
    });
    out.push([
      ...cells,
      r.citations.map((ct) => `${ct.documentTitle}${ct.heading ? `, ${ct.heading}` : ''}${ct.page ? `, p. ${ct.page}` : ''}: "${ct.quote}"`).join('\n'),
      r.confidence ?? '',
      r.status,
    ]);
  }
  const name = `${q.title.replace(/[^\w .-]+/g, '_')} - answered ${today()}.csv`;
  return new Response(`﻿${toCsv(out)}`, {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'private, no-store' },
  });
});

// ─── helpers ──────────────────────────────────────────────────────────────

const yesNoLabel = (v: string) => ({ yes: 'Yes', no: 'No', partial: 'Partial', na: 'N/A' })[v] ?? v;

export async function createQuestionnaire(
  db: Db,
  workspaceId: string,
  userId: string,
  input: z.infer<typeof createQuestionnaireSchema>,
): Promise<string> {
  const id = newId();
  await db.insert(schema.questionnaires).values({
    id,
    workspaceId,
    title: input.title,
    customer: input.customer ?? null,
    dueDate: input.dueDate ?? null,
    sourceFormat: input.sourceFormat,
    columns: input.columns,
    mapping: input.mapping,
    createdBy: userId,
  });
  const rows = input.items.map((it, i) => ({
    id: newId(),
    questionnaireId: id,
    workspaceId,
    ordinal: i + 1,
    section: it.section,
    question: it.question,
    responseType: it.responseType,
    row: it.row,
  }));
  // D1 allows 100 bound parameters per statement, and Drizzle binds every
  // column (defaults included), so items go in three at a time.
  for (let i = 0; i < rows.length; i += 3) await db.insert(schema.items).values(rows.slice(i, i + 3));
  return id;
}

async function getQ(db: Db, workspaceId: string, id: string) {
  return db.query.questionnaires.findFirst({ where: and(eq(schema.questionnaires.id, id), eq(schema.questionnaires.workspaceId, workspaceId)) });
}

async function mustQ(db: Db, workspaceId: string, id: string): Promise<QuestionnaireRow> {
  const q = await getQ(db, workspaceId, id);
  if (!q) fail(404, 'not_found', 'Questionnaire not found.');
  return q;
}

async function mustItem(db: Db, qid: string, id: string): Promise<ItemRow> {
  const item = await db.query.items.findFirst({ where: and(eq(schema.items.id, id), eq(schema.items.questionnaireId, qid)) });
  if (!item) fail(404, 'not_found', 'Question not found.');
  return item;
}

async function detail(db: Db, q: QuestionnaireRow): Promise<QuestionnaireDetail> {
  const rows = await db.query.items.findMany({ where: eq(schema.items.questionnaireId, q.id), orderBy: asc(schema.items.ordinal) });
  const counts = EMPTY_COUNTS();
  let cost = 0;
  for (const r of rows) {
    counts[r.status]++;
    cost += r.costMicros;
  }
  return { ...questionnaireSummary(q, counts, cost), columns: q.columns, mapping: q.mapping, items: rows.map(itemView) };
}

/** A reviewer's citations are checked the same way the agent's are. */
async function resolveCitations(db: Db, workspaceId: string, input: { chunkId: string; quote: string }[]): Promise<Citation[]> {
  if (!input.length) return [];
  const rows = await db
    .select({ c: schema.chunks, title: schema.documents.title, reviewBy: schema.documents.reviewBy })
    .from(schema.chunks)
    .innerJoin(schema.documents, eq(schema.documents.id, schema.chunks.documentId))
    .where(and(inArray(schema.chunks.id, input.map((i) => i.chunkId)), eq(schema.chunks.workspaceId, workspaceId)));
  const byId = new Map(rows.map((r) => [r.c.id, r]));
  const now = today();
  return input.flatMap((i) => {
    const r = byId.get(i.chunkId);
    if (!r) return [];
    return [
      {
        chunkId: r.c.id,
        documentId: r.c.documentId,
        documentTitle: r.title,
        page: r.c.page,
        heading: r.c.heading,
        quote: i.quote,
        verified: quoteSupported(i.quote, r.c.text),
        stale: !!r.reviewBy && r.reviewBy < now,
      },
    ];
  });
}

async function touchStatus(db: Db, q: QuestionnaireRow) {
  if (q.status === 'running') return;
  const rows = await db.select({ status: schema.items.status }).from(schema.items).where(eq(schema.items.questionnaireId, q.id));
  const all = rows.length > 0 && rows.every((r) => r.status === 'approved' || r.status === 'rejected');
  const any = rows.some((r) => r.status !== 'pending');
  const status = all ? 'done' : any ? 'review' : q.status;
  await db.update(schema.questionnaires).set({ status, updatedAt: new Date() }).where(eq(schema.questionnaires.id, q.id));
}

export default app;
