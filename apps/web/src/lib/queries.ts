import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  DocumentView,
  ItemFlag,
  ItemView,
  QuestionnaireDetail,
  UpdateItemInput,
  UpdateWorkspaceInput,
  WorkspaceView,
} from '@exhibit/shared';
import { api, type TextDocumentInput, type UpdateAnswerInput, type UpdateDocumentInput } from './api';

/** Every query key lives here, so invalidation is never a guess. */
export const keys = {
  quality: ['quality'] as const,
  ws: (wid: string) => ['w', wid] as const,
  workspace: (wid: string) => ['w', wid, 'workspace'] as const,
  overview: (wid: string) => ['w', wid, 'overview'] as const,
  usage: (wid: string) => ['w', wid, 'usage'] as const,
  billing: (wid: string) => ['w', wid, 'billing'] as const,
  documents: (wid: string) => ['w', wid, 'documents'] as const,
  document: (wid: string, id: string) => ['w', wid, 'documents', id] as const,
  answers: (wid: string, q = '') => ['w', wid, 'answers', q] as const,
  answersAll: (wid: string) => ['w', wid, 'answers'] as const,
  questionnaires: (wid: string) => ['w', wid, 'questionnaires'] as const,
  questionnaire: (wid: string, id: string) => ['w', wid, 'questionnaire', id] as const,
};

const SETTLED = new Set(['ready', 'failed']);
const unsettled = (docs: DocumentView[] | undefined) =>
  Boolean(docs?.some((d) => !SETTLED.has(d.status)));

/* ─── Public ─────────────────────────────────────────────── */

export function useQuality() {
  return useQuery({ queryKey: keys.quality, queryFn: api.quality, staleTime: 5 * 60_000, retry: 1 });
}

/* ─── Workspace ──────────────────────────────────────────── */

export function useWorkspace(wid: string) {
  return useQuery({ queryKey: keys.workspace(wid), queryFn: () => api.workspace.get(wid) });
}

export function useOverview(wid: string) {
  return useQuery({
    queryKey: keys.overview(wid),
    queryFn: () => api.workspace.overview(wid),
    refetchInterval: (q) =>
      q.state.data?.recent.some((r) => r.status === 'running') || (q.state.data?.documents.processing ?? 0) > 0
        ? 5000
        : false,
  });
}

export function useUsage(wid: string) {
  return useQuery({ queryKey: keys.usage(wid), queryFn: () => api.workspace.usage(wid) });
}

export function useBilling(wid: string, enabled = true) {
  return useQuery({ queryKey: keys.billing(wid), queryFn: () => api.billing.get(wid), enabled });
}

export function useUpdateWorkspace(wid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateWorkspaceInput) => api.workspace.update(wid, input),
    onSuccess: (workspace: WorkspaceView) => {
      qc.setQueryData(keys.workspace(wid), workspace);
      void qc.invalidateQueries({ queryKey: keys.overview(wid) });
      void qc.invalidateQueries({ queryKey: keys.usage(wid) });
      void qc.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

export function useCheckout(wid: string | null) {
  return useMutation({
    mutationFn: (plan: 'starter' | 'team') => {
      if (!wid) throw new Error('Create a workspace first.');
      return api.billing.checkout(wid, plan);
    },
    onSuccess: ({ url }) => {
      // Checkout is a top-level navigation; nothing is framed.
      window.location.assign(url);
    },
  });
}

/* ─── Evidence ───────────────────────────────────────────── */

export function useDocuments(wid: string) {
  return useQuery({
    queryKey: keys.documents(wid),
    queryFn: () => api.documents.list(wid),
    select: (d) => d.documents,
    refetchInterval: (q) => (unsettled(q.state.data?.documents) ? 3000 : false),
  });
}

export function useDocument(wid: string, id: string) {
  return useQuery({
    queryKey: keys.document(wid, id),
    queryFn: () => api.documents.get(wid, id),
    refetchInterval: (q) =>
      q.state.data && !SETTLED.has(q.state.data.status) ? 3000 : false,
  });
}

function useDocumentInvalidation(wid: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: keys.documents(wid) });
    void qc.invalidateQueries({ queryKey: keys.overview(wid) });
  };
}

export function useCreateTextDocument(wid: string) {
  const invalidate = useDocumentInvalidation(wid);
  return useMutation({
    mutationFn: (input: TextDocumentInput) => api.documents.createText(wid, input),
    onSuccess: invalidate,
  });
}

export function useUpdateDocument(wid: string) {
  const qc = useQueryClient();
  const invalidate = useDocumentInvalidation(wid);
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateDocumentInput }) =>
      api.documents.update(wid, id, input),
    onSuccess: (doc) => {
      qc.setQueryData<{ documents: DocumentView[] }>(keys.documents(wid), (old) =>
        old ? { documents: old.documents.map((d) => (d.id === doc.id ? doc : d)) } : old,
      );
      void qc.invalidateQueries({ queryKey: keys.document(wid, doc.id) });
      invalidate();
    },
  });
}

export function useReprocessDocument(wid: string) {
  const qc = useQueryClient();
  const invalidate = useDocumentInvalidation(wid);
  return useMutation({
    mutationFn: (id: string) => api.documents.reprocess(wid, id),
    onSuccess: (doc) => {
      void qc.invalidateQueries({ queryKey: keys.document(wid, doc.id) });
      invalidate();
    },
  });
}

export function useDeleteDocument(wid: string) {
  const qc = useQueryClient();
  const invalidate = useDocumentInvalidation(wid);
  return useMutation({
    mutationFn: (id: string) => api.documents.remove(wid, id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: keys.documents(wid) });
      const previous = qc.getQueryData<{ documents: DocumentView[] }>(keys.documents(wid));
      qc.setQueryData<{ documents: DocumentView[] }>(keys.documents(wid), (old) =>
        old ? { documents: old.documents.filter((d) => d.id !== id) } : old,
      );
      return { previous };
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.previous) qc.setQueryData(keys.documents(wid), ctx.previous);
    },
    onSettled: invalidate,
  });
}

export function useSearch(wid: string) {
  return useMutation({
    mutationFn: (input: { query: string; rerank: boolean }) => api.search(wid, input),
  });
}

/* ─── Answer library ─────────────────────────────────────── */

export function useAnswers(wid: string, q: string) {
  return useQuery({
    queryKey: keys.answers(wid, q),
    queryFn: () => api.answers.list(wid, q),
    select: (d) => d.answers,
    placeholderData: keepPreviousData,
  });
}

export function useUpdateAnswer(wid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateAnswerInput }) =>
      api.answers.update(wid, id, input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.answersAll(wid) }),
  });
}

export function useDeleteAnswer(wid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.answers.remove(wid, id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.answersAll(wid) });
      void qc.invalidateQueries({ queryKey: keys.overview(wid) });
    },
  });
}

/* ─── Questionnaires ─────────────────────────────────────── */

export function useQuestionnaires(wid: string) {
  return useQuery({
    queryKey: keys.questionnaires(wid),
    queryFn: () => api.questionnaires.list(wid),
    select: (d) => d.questionnaires,
    refetchInterval: (q) =>
      q.state.data?.questionnaires.some((x) => x.status === 'running') ? 5000 : false,
  });
}

export function useQuestionnaire(wid: string, id: string, pollMs: number | false = false) {
  return useQuery({
    queryKey: keys.questionnaire(wid, id),
    queryFn: () => api.questionnaires.get(wid, id),
    refetchInterval: pollMs,
  });
}

export function useDeleteQuestionnaire(wid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.questionnaires.remove(wid, id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.questionnaires(wid) });
      void qc.invalidateQueries({ queryKey: keys.overview(wid) });
    },
  });
}

/** Write one item into a cached questionnaire, without a refetch. */
export function patchCachedItem(
  detail: QuestionnaireDetail | undefined,
  itemId: string,
  patch: (item: ItemView) => ItemView,
): QuestionnaireDetail | undefined {
  if (!detail) return detail;
  return { ...detail, items: detail.items.map((it) => (it.id === itemId ? patch(it) : it)) };
}

function withFlag(flags: ItemFlag[], flag: ItemFlag): ItemFlag[] {
  return flags.includes(flag) ? flags : [...flags, flag];
}

/** Approve, reject or edit one item, shown at once and rolled back if the API refuses. */
export function useUpdateItem(wid: string, qid: string) {
  const qc = useQueryClient();
  const key = keys.questionnaire(wid, qid);
  return useMutation({
    mutationFn: ({ itemId, input }: { itemId: string; input: UpdateItemInput }) =>
      api.questionnaires.updateItem(wid, qid, itemId, input),
    onMutate: async ({ itemId, input }) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<QuestionnaireDetail>(key);
      qc.setQueryData<QuestionnaireDetail>(key, (old) =>
        patchCachedItem(old, itemId, (it) => {
          const edited = input.answer !== undefined && input.answer !== it.answer;
          return {
            ...it,
            ...(input.answer !== undefined ? { answer: input.answer } : {}),
            ...(input.yesNo !== undefined ? { yesNo: input.yesNo } : {}),
            ...(input.status ? { status: input.status } : {}),
            flags: edited ? withFlag(it.flags, 'edited') : it.flags,
          };
        }),
      );
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
    },
    onSuccess: (item) => {
      qc.setQueryData<QuestionnaireDetail>(key, (old) => patchCachedItem(old, item.id, () => item));
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: keys.questionnaires(wid) });
      void qc.invalidateQueries({ queryKey: keys.answersAll(wid) });
    },
  });
}

export function useRedraftItem(wid: string, qid: string) {
  const qc = useQueryClient();
  const key = keys.questionnaire(wid, qid);
  return useMutation({
    mutationFn: ({ itemId, hint }: { itemId: string; hint?: string }) =>
      api.questionnaires.redraft(wid, qid, itemId, hint),
    onMutate: async ({ itemId }) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<QuestionnaireDetail>(key);
      qc.setQueryData<QuestionnaireDetail>(key, (old) =>
        patchCachedItem(old, itemId, (it) => ({ ...it, status: 'drafting', steps: [] })),
      );
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
    },
    onSuccess: (item) => {
      qc.setQueryData<QuestionnaireDetail>(key, (old) => patchCachedItem(old, item.id, () => item));
      void qc.invalidateQueries({ queryKey: keys.usage(wid) });
    },
  });
}
