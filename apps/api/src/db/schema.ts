/**
 * Exhibit: Drizzle schema for D1 (SQLite).
 *
 * Instants are integer milliseconds. Money is microdollars (millionths of a
 * US dollar) so a single embedding call still has a non-zero cost. JSON
 * columns hold arrays that are always read and written whole.
 *
 * The full-text index `chunk_fts` (FTS5) is created in a hand-written
 * migration, since Drizzle does not model virtual tables.
 */
import { sql } from 'drizzle-orm';
import { blob, index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { AgentStep, Citation, ColumnMapping, ItemFlag } from '@exhibit/shared';

const ts = (name: string) => integer(name, { mode: 'timestamp_ms' });
const NOW_MS = sql`(CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))`;
const json = <T>(name: string) => text(name, { mode: 'json' }).$type<T>();

// ─── workspaces ───────────────────────────────────────────────────────────
export const workspaces = sqliteTable('workspaces', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  plan: text('plan', { enum: ['free', 'starter', 'team'] }).notNull().default('free'),
  planStatus: text('plan_status', { enum: ['active', 'on_hold', 'cancelled'] }).notNull().default('active'),
  planRenewsAt: ts('plan_renews_at'),
  billingCustomerId: text('billing_customer_id'),
  billingSubscriptionId: text('billing_subscription_id'),
  companyProfile: text('company_profile').notNull().default(''),
  modelProfile: text('model_profile', { enum: ['economy', 'balanced', 'quality'] }).notNull().default('balanced'),
  monthlyBudgetCents: integer('monthly_budget_cents').notNull().default(100),
  reuseThreshold: real('reuse_threshold').notNull().default(0.92),
  isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false),
  createdAt: ts('created_at').notNull().default(NOW_MS),
  updatedAt: ts('updated_at').notNull().default(NOW_MS),
});

export const members = sqliteTable(
  'members',
  {
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['owner', 'editor', 'viewer'] }).notNull(),
    createdAt: ts('created_at').notNull().default(NOW_MS),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.userId] }), index('members_user_idx').on(t.userId)],
);

// ─── evidence ─────────────────────────────────────────────────────────────
export const documents = sqliteTable(
  'documents',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    kind: text('kind', { enum: ['policy', 'report', 'architecture', 'contract', 'other'] }).notNull().default('policy'),
    mime: text('mime').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    fileKey: text('file_key').notNull(),
    status: text('status', { enum: ['queued', 'processing', 'ready', 'failed'] }).notNull().default('queued'),
    error: text('error'),
    pages: integer('pages'),
    chunkCount: integer('chunk_count').notNull().default(0),
    tokenCount: integer('token_count').notNull().default(0),
    embedder: text('embedder'),
    reviewBy: text('review_by'), // YYYY-MM-DD
    uploadedBy: text('uploaded_by').notNull(),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('documents_ws_idx').on(t.workspaceId, t.createdAt)],
);

export const chunks = sqliteTable(
  'chunks',
  {
    id: text('id').primaryKey(),
    documentId: text('document_id')
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    workspaceId: text('workspace_id').notNull(),
    ordinal: integer('ordinal').notNull(),
    heading: text('heading'),
    page: integer('page'),
    text: text('text').notNull(),
    tokenCount: integer('token_count').notNull(),
  },
  (t) => [index('chunks_doc_idx').on(t.documentId, t.ordinal), index('chunks_ws_idx').on(t.workspaceId)],
);

/**
 * Local vector store, used only when no Vectorize index is bound (wrangler
 * dev, tests). Float32 vectors as blobs, brute-force cosine per workspace.
 */
export const localVectors = sqliteTable(
  'local_vectors',
  {
    id: text('id').notNull(),
    namespace: text('namespace').notNull(), // c:<workspace> chunks, a:<workspace> answers
    embedder: text('embedder').notNull(),
    vector: blob('vector', { mode: 'buffer' }).$type<ArrayBuffer>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.namespace, t.id] })],
);

// ─── answer library ──────────────────────────────────────────────────────
export const answers = sqliteTable(
  'answers',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    question: text('question').notNull(),
    answer: text('answer').notNull(),
    yesNo: text('yes_no', { enum: ['yes', 'no', 'partial', 'na'] }),
    citations: json<Citation[]>('citations').notNull().default([]),
    sourceItemId: text('source_item_id'),
    usedCount: integer('used_count').notNull().default(0),
    approvedBy: text('approved_by').notNull(),
    approvedAt: ts('approved_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('answers_ws_idx').on(t.workspaceId), uniqueIndex('answers_source_item_uq').on(t.sourceItemId)],
);

// ─── questionnaires ──────────────────────────────────────────────────────
export const questionnaires = sqliteTable(
  'questionnaires',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    customer: text('customer'),
    dueDate: text('due_date'),
    sourceFormat: text('source_format', { enum: ['csv', 'xlsx', 'paste'] }).notNull(),
    status: text('status', { enum: ['draft', 'running', 'review', 'done', 'paused'] }).notNull().default('draft'),
    columns: json<string[]>('columns').notNull().default([]),
    mapping: json<ColumnMapping>('mapping').notNull(),
    createdBy: text('created_by').notNull(),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('questionnaires_ws_idx').on(t.workspaceId, t.createdAt)],
);

export const items = sqliteTable(
  'items',
  {
    id: text('id').primaryKey(),
    questionnaireId: text('questionnaire_id')
      .notNull()
      .references(() => questionnaires.id, { onDelete: 'cascade' }),
    workspaceId: text('workspace_id').notNull(),
    ordinal: integer('ordinal').notNull(),
    section: text('section'),
    question: text('question').notNull(),
    responseType: text('response_type', { enum: ['yes_no', 'text'] }).notNull(),
    row: json<Record<string, string>>('row').notNull(),
    status: text('status', { enum: ['pending', 'drafting', 'drafted', 'needs_review', 'approved', 'rejected'] })
      .notNull()
      .default('pending'),
    answer: text('answer'),
    yesNo: text('yes_no', { enum: ['yes', 'no', 'partial', 'na'] }),
    citations: json<Citation[]>('citations').notNull().default([]),
    confidence: text('confidence', { enum: ['high', 'medium', 'low'] }),
    confidenceScore: real('confidence_score'),
    flags: json<ItemFlag[]>('flags').notNull().default([]),
    rationale: text('rationale'),
    source: text('source', { enum: ['agent', 'library', 'manual'] }),
    model: text('model'),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    costMicros: integer('cost_micros').notNull().default(0),
    latencyMs: integer('latency_ms'),
    steps: json<AgentStep[]>('steps').notNull().default([]),
    reviewedBy: text('reviewed_by'),
    reviewedAt: ts('reviewed_at'),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('items_q_idx').on(t.questionnaireId, t.ordinal), index('items_ws_status_idx').on(t.workspaceId, t.status)],
);

// ─── usage ────────────────────────────────────────────────────────────────
// One row per billable model call. The monthly budget is the sum of
// cost_micros for the workspace since the first of the month (UTC).
export const usageEvents = sqliteTable(
  'usage_events',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id').notNull(),
    kind: text('kind', { enum: ['embed', 'chat', 'rerank'] }).notNull(),
    model: text('model').notNull(),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    costMicros: integer('cost_micros').notNull(),
    questionnaireId: text('questionnaire_id'),
    itemId: text('item_id'),
    createdAt: ts('created_at').notNull().default(NOW_MS),
  },
  (t) => [index('usage_ws_time_idx').on(t.workspaceId, t.createdAt)],
);

export const billingEvents = sqliteTable('billing_events', {
  id: text('id').primaryKey(), // provider's webhook-id, for idempotency
  type: text('type').notNull(),
  workspaceId: text('workspace_id'),
  receivedAt: ts('received_at').notNull().default(NOW_MS),
});

// ─── Better Auth ──────────────────────────────────────────────────────────
export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: ts('created_at').notNull().default(NOW_MS),
  updatedAt: ts('updated_at').notNull().default(NOW_MS),
});
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    expiresAt: ts('expires_at').notNull(),
    token: text('token').unique().notNull(),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export const accounts = sqliteTable(
  'accounts',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: ts('access_token_expires_at'),
    refreshTokenExpiresAt: ts('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('accounts_user_idx').on(t.userId)],
);

export const verifications = sqliteTable(
  'verifications',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: ts('expires_at').notNull(),
    createdAt: ts('created_at').default(NOW_MS),
    updatedAt: ts('updated_at').default(NOW_MS),
  },
  (t) => [index('verifications_identifier_idx').on(t.identifier)],
);

export type WorkspaceRow = typeof workspaces.$inferSelect;
export type DocumentRow = typeof documents.$inferSelect;
export type ChunkRow = typeof chunks.$inferSelect;
export type AnswerRow = typeof answers.$inferSelect;
export type QuestionnaireRow = typeof questionnaires.$inferSelect;
export type ItemRow = typeof items.$inferSelect;
