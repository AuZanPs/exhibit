import type {
  AnswerView,
  DocumentView,
  ItemStatus,
  ItemView,
  QuestionnaireSummary,
  WorkspaceView,
} from '@exhibit/shared';
import type { AnswerRow, DocumentRow, ItemRow, QuestionnaireRow, WorkspaceRow } from '../db/schema';
import { today } from './ids';

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export function workspaceView(w: WorkspaceRow, role: WorkspaceView['role']): WorkspaceView {
  return {
    id: w.id,
    name: w.name,
    plan: w.plan,
    role,
    companyProfile: w.companyProfile,
    modelProfile: w.modelProfile,
    monthlyBudgetCents: w.monthlyBudgetCents,
    reuseThreshold: w.reuseThreshold,
    createdAt: w.createdAt.toISOString(),
  };
}

export function documentView(d: DocumentRow, citedCount = 0, uploaderName = ''): DocumentView {
  return {
    id: d.id,
    title: d.title,
    kind: d.kind,
    mime: d.mime,
    sizeBytes: d.sizeBytes,
    status: d.status,
    error: d.error,
    pages: d.pages,
    chunkCount: d.chunkCount,
    tokenCount: d.tokenCount,
    reviewBy: d.reviewBy,
    stale: !!d.reviewBy && d.reviewBy < today(),
    citedCount,
    uploadedBy: uploaderName,
    createdAt: d.createdAt.toISOString(),
  };
}

export function itemView(i: ItemRow): ItemView {
  return {
    id: i.id,
    ordinal: i.ordinal,
    section: i.section,
    question: i.question,
    responseType: i.responseType,
    status: i.status,
    answer: i.answer,
    yesNo: i.yesNo,
    citations: i.citations,
    confidence: i.confidence,
    confidenceScore: i.confidenceScore,
    flags: i.flags,
    rationale: i.rationale,
    source: i.source,
    model: i.model,
    costMicros: i.costMicros,
    latencyMs: i.latencyMs,
    steps: i.steps,
    reviewedBy: i.reviewedBy,
    reviewedAt: iso(i.reviewedAt),
    row: i.row,
  };
}

export const EMPTY_COUNTS = (): Record<ItemStatus, number> => ({
  pending: 0,
  drafting: 0,
  drafted: 0,
  needs_review: 0,
  approved: 0,
  rejected: 0,
});

export function questionnaireSummary(
  q: QuestionnaireRow,
  counts: Record<ItemStatus, number>,
  costMicros: number,
): QuestionnaireSummary {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return {
    id: q.id,
    title: q.title,
    customer: q.customer,
    dueDate: q.dueDate,
    status: q.status,
    total,
    counts,
    costMicros,
    createdAt: q.createdAt.toISOString(),
    updatedAt: q.updatedAt.toISOString(),
  };
}

export function answerView(a: AnswerRow, approverName = ''): AnswerView {
  return {
    id: a.id,
    question: a.question,
    answer: a.answer,
    yesNo: a.yesNo,
    citations: a.citations,
    usedCount: a.usedCount,
    approvedBy: approverName,
    approvedAt: a.approvedAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}
