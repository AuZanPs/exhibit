import { PLANS, createWorkspaceSchema } from '@exhibit/shared';
import type { MeView } from '@exhibit/shared';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { createDb, schema } from '../db';
import type { AppEnv } from '../env';
import { fail, parseJson, requireUser } from '../lib/http';
import { newId } from '../lib/ids';
import { workspaceView } from '../lib/views';
import { createDemoWorkspace } from '../demo/seed';

const app = new Hono<AppEnv>();

app.get('/me', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const rows = await db
    .select({ w: schema.workspaces, role: schema.members.role })
    .from(schema.members)
    .innerJoin(schema.workspaces, eq(schema.workspaces.id, schema.members.workspaceId))
    .where(eq(schema.members.userId, user.id));
  const body: MeView = {
    user,
    workspaces: rows
      .sort((a, b) => Number(a.w.isDemo) - Number(b.w.isDemo) || a.w.createdAt.getTime() - b.w.createdAt.getTime())
      .map(({ w, role }) => ({ id: w.id, name: w.name, role, plan: w.plan })),
  };
  return c.json(body);
});

app.post('/workspaces', async (c) => {
  const user = requireUser(c);
  const input = await parseJson(c, createWorkspaceSchema);
  const db = createDb(c.env.DB);
  const owned = await db.select({ id: schema.members.workspaceId }).from(schema.members).where(eq(schema.members.userId, user.id));
  if (owned.length >= 10) fail(409, 'too_many_workspaces', 'You can be in up to 10 workspaces.');
  const id = newId();
  await db.batch([
    db.insert(schema.workspaces).values({
      id,
      name: input.name,
      companyProfile: input.companyProfile,
      monthlyBudgetCents: PLANS.free.aiBudgetCents,
    }),
    db.insert(schema.members).values({ workspaceId: id, userId: user.id, role: 'owner' }),
  ]);
  const w = await db.query.workspaces.findFirst({ where: eq(schema.workspaces.id, id) });
  return c.json(workspaceView(w!, 'owner'), 201);
});

app.post('/demo', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const existing = await db
    .select({ id: schema.workspaces.id })
    .from(schema.members)
    .innerJoin(schema.workspaces, eq(schema.workspaces.id, schema.members.workspaceId))
    .where(eq(schema.members.userId, user.id))
    .all();
  const demos = await db.query.workspaces.findMany({ where: (w, { and, eq: e, inArray }) => and(e(w.isDemo, true), inArray(w.id, existing.map((x) => x.id).concat('-'))) });
  if (demos[0]) return c.json({ workspaceId: demos[0].id });
  const workspaceId = await createDemoWorkspace(c.env, user, c.executionCtx);
  return c.json({ workspaceId }, 201);
});

export default app;
