/**
 * The API contract between the Worker and the web app. Every response the
 * API sends is one of these shapes; the web app imports them as-is.
 */

export type Role = 'owner' | 'editor' | 'viewer';
export type PlanId = 'free' | 'starter' | 'team';
export type ModelProfile = 'economy' | 'balanced' | 'quality';

export type DocumentKind = 'policy' | 'report' | 'architecture' | 'contract' | 'other';
export type DocumentStatus = 'queued' | 'processing' | 'ready' | 'failed';

export type ResponseType = 'yes_no' | 'text';
export type YesNo = 'yes' | 'no' | 'partial' | 'na';

export type ItemStatus =
  | 'pending' // not drafted yet
  | 'drafting' // the agent is on it
  | 'drafted' // a grounded draft is ready for a reviewer
  | 'needs_review' // drafted, but flagged (low confidence, abstained, unsupported)
  | 'approved'
  | 'rejected';

export type Confidence = 'high' | 'medium' | 'low';

export type ItemFlag =
  | 'abstained' // the agent found no evidence and did not guess
  | 'unsupported_claim' // a citation's quote was not found in its source
  | 'stale_evidence' // a cited document is past its review date
  | 'low_retrieval' // nothing in the library scored well for this question
  | 'reused' // answered from the approved answer library, no model call
  | 'budget_exceeded' // the monthly AI budget ran out before this item
  | 'edited'; // a reviewer changed the draft

export type QuestionnaireStatus = 'draft' | 'running' | 'review' | 'done' | 'paused';

export type Citation = {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  page: number | null;
  heading: string | null;
  /** Exact words from the chunk that support the answer. */
  quote: string;
  /** True when the quote was found in the chunk text (after normalising). */
  verified: boolean;
  /** True when the document is past its review date. */
  stale: boolean;
};

export type AgentStep =
  | { kind: 'cache'; matchedAnswerId: string; similarity: number }
  | { kind: 'search'; query: string; hits: number; topScore: number; ms: number }
  | { kind: 'read'; chunkId: string }
  | { kind: 'model'; model: string; inputTokens: number; outputTokens: number; ms: number }
  | { kind: 'verify'; kept: number; dropped: number }
  | { kind: 'final'; action: 'answer' | 'abstain' };

export type UserView = { id: string; name: string; email: string };

export type WorkspaceSummary = {
  id: string;
  name: string;
  role: Role;
  plan: PlanId;
};

export type MeView = { user: UserView; workspaces: WorkspaceSummary[] };

export type WorkspaceView = {
  id: string;
  name: string;
  plan: PlanId;
  role: Role;
  companyProfile: string;
  modelProfile: ModelProfile;
  /** Monthly cap on AI spend, in US cents. */
  monthlyBudgetCents: number;
  /** Similarity above which an approved library answer is reused verbatim. */
  reuseThreshold: number;
  createdAt: string;
};

export type UsageSummary = {
  month: string; // YYYY-MM
  spentMicros: number; // millionths of a US dollar
  budgetMicros: number;
  questionnairesThisMonth: number;
  questionnaireLimit: number | null;
  documents: number;
  documentLimit: number;
  itemsDrafted: number;
  itemsReused: number;
  /** Share of drafted items answered from the library, 0..1. */
  reuseRate: number;
  byModel: { model: string; calls: number; costMicros: number }[];
  byDay: { day: string; costMicros: number; items: number }[];
};

export type OverviewView = {
  workspace: WorkspaceView;
  usage: UsageSummary;
  recent: QuestionnaireSummary[];
  documents: { ready: number; processing: number; failed: number; stale: number };
  answers: number;
};

export type DocumentView = {
  id: string;
  title: string;
  kind: DocumentKind;
  mime: string;
  sizeBytes: number;
  status: DocumentStatus;
  error: string | null;
  pages: number | null;
  chunkCount: number;
  tokenCount: number;
  /** Date after which answers citing this document are flagged as stale. */
  reviewBy: string | null;
  stale: boolean;
  citedCount: number;
  uploadedBy: string;
  createdAt: string;
};

export type ChunkView = {
  id: string;
  ordinal: number;
  heading: string | null;
  page: number | null;
  text: string;
  tokenCount: number;
};

export type DocumentDetail = DocumentView & { chunks: ChunkView[] };

export type SearchHit = {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  heading: string | null;
  page: number | null;
  text: string;
  /** Cosine similarity from the vector index, or null if not a vector hit. */
  vectorScore: number | null;
  /** BM25 rank position from full-text search, or null. */
  keywordRank: number | null;
  /** Reciprocal-rank-fusion score. */
  fusedScore: number;
  /** Cross-encoder relevance (0..1) when reranking ran. */
  rerankScore: number | null;
};

export type SearchResult = { query: string; hits: SearchHit[]; ms: number; reranked: boolean };

export type AnswerView = {
  id: string;
  question: string;
  answer: string;
  yesNo: YesNo | null;
  citations: Citation[];
  usedCount: number;
  approvedBy: string;
  approvedAt: string;
  updatedAt: string;
};

export type QuestionnaireSummary = {
  id: string;
  title: string;
  customer: string | null;
  dueDate: string | null;
  status: QuestionnaireStatus;
  total: number;
  counts: Record<ItemStatus, number>;
  costMicros: number;
  createdAt: string;
  updatedAt: string;
};

export type ItemView = {
  id: string;
  ordinal: number;
  section: string | null;
  question: string;
  responseType: ResponseType;
  status: ItemStatus;
  answer: string | null;
  yesNo: YesNo | null;
  citations: Citation[];
  confidence: Confidence | null;
  confidenceScore: number | null;
  flags: ItemFlag[];
  rationale: string | null;
  source: 'agent' | 'library' | 'manual' | null;
  model: string | null;
  costMicros: number;
  latencyMs: number | null;
  steps: AgentStep[];
  reviewedBy: string | null;
  reviewedAt: string | null;
  /**
   * The original spreadsheet row (column name to cell text), when the API
   * includes it. The web app uses it to rebuild an XLSX export with every
   * original column intact; without it, only mapped columns are filled.
   */
  row?: Record<string, string>;
};

export type QuestionnaireDetail = QuestionnaireSummary & {
  columns: string[];
  mapping: ColumnMapping;
  items: ItemView[];
};

export type ColumnMapping = {
  question: string;
  section: string | null;
  answer: string | null;
  yesNo: string | null;
  notes: string | null;
};

/** Server-sent events from a questionnaire run (GET .../stream). */
export type RunEvent =
  | { type: 'run.started'; total: number; at: string }
  | { type: 'item.started'; itemId: string }
  | { type: 'item.step'; itemId: string; step: AgentStep }
  | { type: 'item.done'; item: ItemView }
  | { type: 'run.progress'; done: number; total: number; costMicros: number }
  | { type: 'run.paused'; reason: 'user' | 'budget'; at: string }
  | { type: 'run.finished'; at: string; costMicros: number }
  | { type: 'run.error'; message: string };

export type EvalReport = {
  generatedAt: string;
  model: string;
  embedder: string;
  dataset: { name: string; questions: number; documents: number };
  metrics: {
    retrievalRecallAt5: number;
    answerAccuracy: number;
    citationValidity: number;
    abstentionPrecision: number;
    abstentionRecall: number;
    hallucinationRate: number;
    reuseRate: number;
    costPerQuestionMicros: number;
    p50LatencyMs: number;
    p95LatencyMs: number;
  };
  cases: {
    id: string;
    question: string;
    expected: string;
    got: string;
    pass: boolean;
    notes: string[];
  }[];
};

export type ApiError = { error: string; message: string; details?: unknown };
