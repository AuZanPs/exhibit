import { updateAnswerSchema } from '@exhibit/shared';
import { and, desc, eq, like, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { schema } from '../db';
import type { AppEnv } from '../env';
import { requireWorkspace } from '../lib/access';
import { fail, parseJson } from '../lib/http';
import { indexAnswer } from '../lib/library';
import { answerNs, vectorStoreFor } from '../lib/vectors';
import { answerView } from '../lib/views';

const app = new Hono<AppEnv>();

app.get('/answers', async (c) => {
  const { db, workspace } = await requireWorkspace(c);
  const q = (c.req.query('q') ?? '').trim().slice(0, 100);
  const pattern = `%${q.replace(/[%_]/g, '')}%`;
  const rows = await db
    .select({ a: schema.answers, approver: schema.users.name })
    .from(schema.answers)
    .leftJoin(schema.users, eq(schema.users.id, schema.answers.approvedBy))
    .where(
      and(
        eq(schema.answers.workspaceId, workspace.id),
        q ? or(like(schema.answers.question, pattern), like(schema.answers.answer, pattern)) : undefined,
      ),
    )
    .orderBy(desc(schema.answers.updatedAt))
    .limit(500);
  return c.json({ answers: rows.map((r) => answerView(r.a, r.approver ?? '')) });
});

app.patch('/answers/:id', async (c) => {
  const { db, workspace } = await requireWorkspace(c, 'editor');
  const row = await db.query.answers.findFirst({ where: and(eq(schema.answers.id, c.req.param('id')), eq(schema.answers.workspaceId, workspace.id)) });
  if (!row) fail(404, 'not_found', 'Answer not found.');
  const input = await parseJson(c, updateAnswerSchema);
  const patch = { ...input, updatedAt: new Date() };
  await db.update(schema.answers).set(patch).where(eq(schema.answers.id, row.id));
  if (input.question && input.question !== row.question) await indexAnswer(c.env, db, workspace.id, row.id, input.question);
  return c.json(answerView({ ...row, ...patch } as typeof row));
});

app.delete('/answers/:id', async (c) => {
  const { db, workspace } = await requireWorkspace(c, 'editor');
  const row = await db.query.answers.findFirst({ where: and(eq(schema.answers.id, c.req.param('id')), eq(schema.answers.workspaceId, workspace.id)) });
  if (!row) fail(404, 'not_found', 'Answer not found.');
  await db.delete(schema.answers).where(eq(schema.answers.id, row.id));
  await vectorStoreFor(c.env).remove(answerNs(workspace.id), [row.id]);
  return c.json({ ok: true });
});

export default app;
