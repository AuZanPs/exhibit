/**
 * Cost accounting and the monthly AI budget.
 */
import { and, eq, gte, sql } from 'drizzle-orm';
import { costMicros } from '@exhibit/core';
import { schema, type Db } from '../db';
import { monthStart, newId } from './ids';

export async function spentThisMonth(db: Db, workspaceId: string): Promise<number> {
  const row = await db
    .select({ total: sql<number>`coalesce(sum(${schema.usageEvents.costMicros}), 0)` })
    .from(schema.usageEvents)
    .where(and(eq(schema.usageEvents.workspaceId, workspaceId), gte(schema.usageEvents.createdAt, new Date(monthStart()))))
    .get();
  return Number(row?.total ?? 0);
}

export type UsageRecord = {
  workspaceId: string;
  kind: 'embed' | 'chat' | 'rerank';
  model: string;
  inputTokens: number;
  outputTokens?: number;
  costMicros?: number;
  questionnaireId?: string | null;
  itemId?: string | null;
};

export function usageInsert(db: Db, r: UsageRecord) {
  return db.insert(schema.usageEvents).values({
    id: newId(),
    workspaceId: r.workspaceId,
    kind: r.kind,
    model: r.model,
    inputTokens: r.inputTokens,
    outputTokens: r.outputTokens ?? 0,
    costMicros: r.costMicros ?? costMicros(r.model, r.inputTokens, r.outputTokens ?? 0),
    questionnaireId: r.questionnaireId ?? null,
    itemId: r.itemId ?? null,
  });
}

export async function recordUsage(db: Db, r: UsageRecord) {
  if ((r.costMicros ?? costMicros(r.model, r.inputTokens, r.outputTokens ?? 0)) <= 0 && r.model.startsWith('local/')) return;
  await usageInsert(db, r);
}
