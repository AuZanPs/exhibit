import type {
  AnswerView,
  ApiError as ApiErrorBody,
  CreateQuestionnaireInput,
  DocumentDetail,
  DocumentKind,
  DocumentView,
  EvalReport,
  ItemView,
  MeView,
  OverviewView,
  PlanId,
  QuestionnaireDetail,
  QuestionnaireSummary,
  SearchResult,
  UpdateItemInput,
  UpdateWorkspaceInput,
  UsageSummary,
  WorkspaceView,
  YesNo,
} from '@exhibit/shared';

/** What every failed request throws: the status, the API's code, and a message to show. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function fallbackMessage(status: number): string {
  if (status === 0) return 'You appear to be offline. Check your connection and try again.';
  if (status === 401) return 'Your session has ended. Sign in again to continue.';
  if (status === 402) return 'This needs a higher plan or more AI budget.';
  if (status === 403) return 'You do not have permission to do that in this workspace.';
  if (status === 404) return 'We could not find what you were looking for.';
  if (status === 409) return 'This changed a moment ago. Refresh and try again.';
  if (status === 413) return 'That file is too large.';
  if (status === 415) return 'That file type is not supported.';
  if (status === 422 || status === 400) return 'Some fields need another look.';
  if (status === 429) return 'Too many requests. Wait a moment and try again.';
  return 'Something went wrong on our side. Try again in a moment.';
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof (value as { error: unknown }).error === 'string'
  );
}

/** Turn a failed response body into an ApiError with the API's own message when it has one. */
export function toApiError(status: number, body: unknown): ApiError {
  if (isErrorBody(body)) {
    return new ApiError(
      status,
      body.error,
      body.message?.trim() || fallbackMessage(status),
      body.details,
    );
  }
  return new ApiError(status, 'unknown', fallbackMessage(status));
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers:
        body === undefined
          ? { Accept: 'application/json' }
          : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network', fallbackMessage(0));
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) throw toApiError(res.status, data);
  return data as T;
}

const enc = encodeURIComponent;
const ws = (wid: string) => `/api/w/${enc(wid)}`;

export type BillingView = {
  plan: PlanId;
  status: string;
  renewsAt: string | null;
  testMode: boolean;
  providerConfigured: boolean;
};

export type TextDocumentInput = {
  title: string;
  kind: DocumentKind;
  text: string;
  reviewBy?: string | null;
};

export type UpdateDocumentInput = {
  title?: string;
  kind?: DocumentKind;
  reviewBy?: string | null;
};

export type UpdateAnswerInput = {
  question?: string;
  answer?: string;
  yesNo?: YesNo | null;
};

export const api = {
  me: () => request<MeView>('GET', '/api/me'),
  createWorkspace: (input: { name: string; companyProfile: string }) =>
    request<WorkspaceView>('POST', '/api/workspaces', input),
  createDemo: () => request<{ workspaceId: string }>('POST', '/api/demo'),
  quality: () => request<EvalReport>('GET', '/api/quality'),

  workspace: {
    get: (wid: string) => request<WorkspaceView>('GET', ws(wid)),
    update: (wid: string, input: UpdateWorkspaceInput) =>
      request<WorkspaceView>('PATCH', ws(wid), input),
    overview: (wid: string) => request<OverviewView>('GET', `${ws(wid)}/overview`),
    usage: (wid: string) => request<UsageSummary>('GET', `${ws(wid)}/usage`),
  },

  documents: {
    list: (wid: string) => request<{ documents: DocumentView[] }>('GET', `${ws(wid)}/documents`),
    get: (wid: string, id: string) =>
      request<DocumentDetail>('GET', `${ws(wid)}/documents/${enc(id)}`),
    createText: (wid: string, input: TextDocumentInput) =>
      request<DocumentView>('POST', `${ws(wid)}/documents/text`, input),
    update: (wid: string, id: string, input: UpdateDocumentInput) =>
      request<DocumentView>('PATCH', `${ws(wid)}/documents/${enc(id)}`, input),
    reprocess: (wid: string, id: string) =>
      request<DocumentView>('POST', `${ws(wid)}/documents/${enc(id)}/reprocess`),
    remove: (wid: string, id: string) =>
      request<{ ok: true }>('DELETE', `${ws(wid)}/documents/${enc(id)}`),
    fileUrl: (wid: string, id: string) => `${ws(wid)}/documents/${enc(id)}/file`,
    uploadUrl: (wid: string) => `${ws(wid)}/documents`,
  },

  search: (wid: string, input: { query: string; rerank: boolean }) =>
    request<SearchResult>('POST', `${ws(wid)}/search`, input),

  answers: {
    list: (wid: string, q?: string) =>
      request<{ answers: AnswerView[] }>(
        'GET',
        `${ws(wid)}/answers${q?.trim() ? `?q=${enc(q.trim())}` : ''}`,
      ),
    update: (wid: string, id: string, input: UpdateAnswerInput) =>
      request<AnswerView>('PATCH', `${ws(wid)}/answers/${enc(id)}`, input),
    remove: (wid: string, id: string) =>
      request<{ ok: true }>('DELETE', `${ws(wid)}/answers/${enc(id)}`),
  },

  questionnaires: {
    list: (wid: string) =>
      request<{ questionnaires: QuestionnaireSummary[] }>('GET', `${ws(wid)}/questionnaires`),
    create: (wid: string, input: CreateQuestionnaireInput) =>
      request<QuestionnaireDetail>('POST', `${ws(wid)}/questionnaires`, input),
    get: (wid: string, id: string) =>
      request<QuestionnaireDetail>('GET', `${ws(wid)}/questionnaires/${enc(id)}`),
    remove: (wid: string, id: string) =>
      request<{ ok: true }>('DELETE', `${ws(wid)}/questionnaires/${enc(id)}`),
    run: (wid: string, id: string, input: { itemIds?: string[]; redraft?: boolean } = {}) =>
      request<{ ok: true; queued: number }>('POST', `${ws(wid)}/questionnaires/${enc(id)}/run`, input),
    pause: (wid: string, id: string) =>
      request<{ ok: true }>('POST', `${ws(wid)}/questionnaires/${enc(id)}/pause`),
    updateItem: (wid: string, id: string, itemId: string, input: UpdateItemInput) =>
      request<ItemView>(
        'PATCH',
        `${ws(wid)}/questionnaires/${enc(id)}/items/${enc(itemId)}`,
        input,
      ),
    redraft: (wid: string, id: string, itemId: string, hint?: string) =>
      request<ItemView>(
        'POST',
        `${ws(wid)}/questionnaires/${enc(id)}/items/${enc(itemId)}/redraft`,
        hint ? { hint } : {},
      ),
    approve: (wid: string, id: string, minConfidence: 'high' | 'medium') =>
      request<{ approved: number }>('POST', `${ws(wid)}/questionnaires/${enc(id)}/approve`, {
        minConfidence,
      }),
    streamUrl: (wid: string, id: string) => `${ws(wid)}/questionnaires/${enc(id)}/stream`,
    exportCsvUrl: (wid: string, id: string) => `${ws(wid)}/questionnaires/${enc(id)}/export.csv`,
  },

  billing: {
    get: (wid: string) => request<BillingView>('GET', `${ws(wid)}/billing`),
    checkout: (wid: string, plan: 'starter' | 'team') =>
      request<{ url: string }>('POST', `${ws(wid)}/billing/checkout`, { plan }),
  },
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallbackMessage(500);
}
