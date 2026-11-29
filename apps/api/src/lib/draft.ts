/**
 * Draft one questionnaire item with the agent and persist the result.
 * Shared by the run coordinator (bulk) and the redraft endpoint (single).
 */
import { draftAnswer, type AgentResult } from '@exhibit/core';
import type { AgentStep, ItemView } from '@exhibit/shared';
import { eq } from 'drizzle-orm';
import { schema, type Db } from '../db';
import type { ItemRow, WorkspaceRow } from '../db/schema';
import type { Env } from '../env';
import { chatModelFor } from './ai';
import { findInLibrary, markReused } from './library';
import { hybridSearch } from './retrieval';
import { spentThisMonth, usageInsert } from './usage';
import { itemView } from './views';

/** Tracks spend for one run so the budget check needs one query, not one per call. */
export class Budget {
  private constructor(
    private spent: number,
    private readonly cap: number,
  ) {}

  static async load(db: Db, w: WorkspaceRow) {
    return new Budget(await spentThisMonth(db, w.id), w.monthlyBudgetCents * 10_000);
  }

  canSpend(estimate: number) {
    return this.spent + estimate <= this.cap;
  }
  add(micros: number) {
    this.spent += micros;
  }
  get exhausted() {
    return this.spent >= this.cap;
  }
  get spentMicros() {
    return this.spent;
  }
}

export async function draftItem(
  env: Env,
  db: Db,
  workspace: WorkspaceRow,
  item: ItemRow,
  opts: { budget: Budget; hint?: string; onStep?: (s: AgentStep) => void; skipLibrary?: boolean },
): Promise<{ view: ItemView; result: AgentResult }> {
  await db.update(schema.items).set({ status: 'drafting', updatedAt: new Date() }).where(eq(schema.items.id, item.id));

  let reusedId: string | null = null;
  const result = await draftAnswer(
    {
      question: item.question,
      section: item.section,
      responseType: item.responseType,
      companyProfile: workspace.companyProfile,
      reuseThreshold: workspace.reuseThreshold,
      hint: opts.hint,
    },
    {
      model: chatModelFor(env, workspace.modelProfile, item.question, item.responseType),
      search: async (query, topK) =>
        (await hybridSearch(env, db, workspace.id, query, { topK, questionnaireId: item.questionnaireId, itemId: item.id })).evidence,
      findInLibrary:
        opts.skipLibrary || opts.hint
          ? undefined
          : async (q) => {
              const m = await findInLibrary(env, db, workspace.id, q);
              if (m && m.similarity >= workspace.reuseThreshold) reusedId = m.answerId;
              return m;
            },
      canSpend: (estimate) => opts.budget.canSpend(estimate),
      onStep: opts.onStep,
    },
  );
  opts.budget.add(result.costMicros);
  if (reusedId) await markReused(db, reusedId);

  const updated = {
    status: result.status,
    answer: result.answer,
    yesNo: result.yesNo,
    citations: result.citations,
    confidence: result.confidence,
    confidenceScore: result.confidenceScore,
    flags: result.flags,
    rationale: result.rationale,
    source: result.source,
    model: result.model,
    inputTokens: item.inputTokens + result.inputTokens,
    outputTokens: item.outputTokens + result.outputTokens,
    costMicros: item.costMicros + result.costMicros,
    latencyMs: result.latencyMs,
    steps: result.steps,
    reviewedBy: null,
    reviewedAt: null,
    updatedAt: new Date(),
  } satisfies Partial<ItemRow>;

  const writes = [db.update(schema.items).set(updated).where(eq(schema.items.id, item.id))] as const;
  if (result.costMicros > 0) {
    await db.batch([
      ...writes,
      usageInsert(db, {
        workspaceId: workspace.id,
        kind: 'chat',
        model: result.model,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        costMicros: result.costMicros,
        questionnaireId: item.questionnaireId,
        itemId: item.id,
      }),
    ]);
  } else await db.batch([...writes]);

  return { view: itemView({ ...item, ...updated }), result };
}

/** If the agent throws (provider outage), leave the item reviewable, not stuck in "drafting". */
export async function markItemFailed(db: Db, item: ItemRow, message: string): Promise<ItemView> {
  const patch = {
    status: 'needs_review' as const,
    flags: ['abstained' as const],
    rationale: `The model provider failed (${message}). Redraft to try again.`,
    confidence: 'low' as const,
    confidenceScore: 0,
    updatedAt: new Date(),
  };
  await db.update(schema.items).set(patch).where(eq(schema.items.id, item.id));
  return itemView({ ...item, ...patch });
}
