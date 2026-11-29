import { PLANS, planFor, updateWorkspaceSchema, type OverviewView, type UsageSummary } from '@exhibit/shared';
import { and, count, desc, eq, gte, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { schema, type Db } from '../db';
import type { WorkspaceRow } from '../db/schema';
import type { AppEnv } from '../env';
import { requireWorkspace } from '../lib/access';
import { parseJson } from '../lib/http';
import { monthStart, today } from '../lib/ids';
import { EMPTY_COUNTS, questionnaireSummary, workspaceView } from '../lib/views';

const app = new Hono<AppEnv>();

app.get('/', async (c) => {
  const { workspace, role } = await requireWorkspace(c);
  return c.json(workspaceView(workspace, role));
});

app.patch('/', async (c) => {
  const { db, workspace, role } = await requireWorkspace(c, 'owner');
  const input = await parseJson(c, updateWorkspaceSchema);
  await db.update(schema.workspaces).set({ ...input, updatedAt: new Date() }).where(eq(schema.workspaces.id, workspace.id));
  return c.json(workspaceView({ ...workspace, ...input }, role));
});

app.get('/usage', async (c) => {
  const { db, workspace } = await requireWorkspace(c);
  return c.json(await usageSummary(db, workspace));
});

app.get('/overview', async (c) => {
  const { db, workspace, role } = await requireWorkspace(c);
  const [usage, recentRows, docRows, answerCount] = await Promise.all([
    usageSummary(db, workspace),
    db.query.questionnaires.findMany({
      where: eq(schema.questionnaires.workspaceId, workspace.id),
      orderBy: desc(schema.questionnaires.updatedAt),
      limit: 6,
    }),
    db
      .select({ status: schema.documents.status, reviewBy: schema.documents.reviewBy })
      .from(schema.documents)
      .where(eq(schema.documents.workspaceId, workspace.id)),
    db.select({ n: count() }).from(schema.answers).where(eq(schema.answers.workspaceId, workspace.id)).get(),
  ]);
  const summaries = await summarize(db, recentRows);
  const now = today();
  const body: OverviewView = {
    workspace: workspaceView(workspace, role),
    usage,
    recent: summaries,
    documents: {
      ready: docRows.filter((d) => d.status === 'ready').length,
      processing: docRows.filter((d) => d.status === 'queued' || d.status === 'processing').length,
      failed: docRows.filter((d) => d.status === 'failed').length,
      stale: docRows.filter((d) => d.reviewBy && d.reviewBy < now).length,
    },
    answers: answerCount?.n ?? 0,
  };
  return c.json(body);
});

export async function summarize(db: Db, rows: (typeof schema.questionnaires.$inferSelect)[]) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const stats = await db
    .select({
      q: schema.items.questionnaireId,
      status: schema.items.status,
      n: count(),
      cost: sql<number>`sum(${schema.items.costMicros})`,
    })
    .from(schema.items)
    .where(sql`${schema.items.questionnaireId} IN ${ids}`)
    .groupBy(schema.items.questionnaireId, schema.items.status);
  return rows.map((r) => {
    const counts = EMPTY_COUNTS();
    let cost = 0;
    for (const s of stats.filter((x) => x.q === r.id)) {
      counts[s.status] = s.n;
      cost += Number(s.cost ?? 0);
    }
    return questionnaireSummary(r, counts, cost);
  });
}

export async function usageSummary(db: Db, w: WorkspaceRow): Promise<UsageSummary> {
  const since = new Date(monthStart());
  const plan = planFor(w.plan);
  const [byModel, byDay, qCount, docCount, items] = await Promise.all([
    db
      .select({ model: schema.usageEvents.model, calls: count(), cost: sql<number>`sum(${schema.usageEvents.costMicros})` })
      .from(schema.usageEvents)
      .where(and(eq(schema.usageEvents.workspaceId, w.id), gte(schema.usageEvents.createdAt, since)))
      .groupBy(schema.usageEvents.model),
    db
      .select({
        day: sql<string>`strftime('%Y-%m-%d', ${schema.usageEvents.createdAt} / 1000, 'unixepoch')`,
        cost: sql<number>`sum(${schema.usageEvents.costMicros})`,
        items: sql<number>`count(distinct ${schema.usageEvents.itemId})`,
      })
      .from(schema.usageEvents)
      .where(and(eq(schema.usageEvents.workspaceId, w.id), gte(schema.usageEvents.createdAt, new Date(Date.now() - 30 * 86_400_000))))
      .groupBy(sql`1`)
      .orderBy(sql`1`),
    db
      .select({ n: count() })
      .from(schema.questionnaires)
      .where(and(eq(schema.questionnaires.workspaceId, w.id), gte(schema.questionnaires.createdAt, since)))
      .get(),
    db.select({ n: count() }).from(schema.documents).where(eq(schema.documents.workspaceId, w.id)).get(),
    db
      .select({ source: schema.items.source, n: count() })
      .from(schema.items)
      .where(and(eq(schema.items.workspaceId, w.id), gte(schema.items.updatedAt, since), sql`${schema.items.source} IS NOT NULL`))
      .groupBy(schema.items.source),
  ]);
  const spent = byModel.reduce((n, m) => n + Number(m.cost ?? 0), 0);
  const drafted = items.reduce((n, i) => n + i.n, 0);
  const reused = items.find((i) => i.source === 'library')?.n ?? 0;
  return {
    month: since.toISOString().slice(0, 7),
    spentMicros: spent,
    budgetMicros: w.monthlyBudgetCents * 10_000,
    questionnairesThisMonth: qCount?.n ?? 0,
    questionnaireLimit: plan.questionnairesPerMonth,
    documents: docCount?.n ?? 0,
    documentLimit: plan.documents,
    itemsDrafted: drafted,
    itemsReused: reused,
    reuseRate: drafted ? Math.round((reused / drafted) * 1000) / 1000 : 0,
    byModel: byModel.map((m) => ({ model: m.model, calls: m.calls, costMicros: Number(m.cost ?? 0) })).sort((a, b) => b.costMicros - a.costMicros),
    byDay: byDay.map((d) => ({ day: d.day, costMicros: Number(d.cost ?? 0), items: Number(d.items ?? 0) })),
  };
}

export { PLANS };
export default app;
