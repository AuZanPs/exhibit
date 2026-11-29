import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { ItemStatus, ItemView, RunEvent } from '@exhibit/shared';
import { ConfidenceChip, FlagList, ItemStamp, QuestionnaireStamp, YesNoPill } from '@/components/Badges';
import { Button } from '@/components/Button';
import { ExhibitCard } from '@/components/ExhibitCard';
import { PageHead } from '@/components/PageHead';
import { StatusProgress } from '@/components/Progress';
import { Segmented } from '@/components/Segmented';
import { EmptyState, ErrorState, SkeletonCards } from '@/components/States';
import { useToast } from '@/components/Toast';
import { api, errorMessage } from '@/lib/api';
import { downloadFile, slugify } from '@/lib/download';
import { formatMicros, formatMs, formatShortDate } from '@/lib/format';
import { usePageTitle } from '@/lib/hooks';
import { exhibitLabel, exhibitLetters } from '@/lib/labels';
import { keys, useQuestionnaire, useRedraftItem, useUpdateItem } from '@/lib/queries';
import { useRunStream } from '@/lib/run-stream';
import { exportQuestionnaireXlsx } from '@/lib/spreadsheet';
import { useWs, wsPath } from '@/lib/workspace';

type Filter = 'all' | 'needs_review' | 'drafted' | 'approved' | 'rejected' | 'pending';

export function Review() {
  const { wid, canEdit } = useWs();
  const { qid = '' } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [budgetPaused, setBudgetPaused] = useState(false);

  const detail = useQuestionnaire(wid, qid);
  const running = detail.data?.status === 'running';
  const stream = useRunStream(wid, qid, running, (e: RunEvent) => {
    if (e.type === 'run.finished') toast('Drafting finished');
    if (e.type === 'run.paused' && e.reason === 'budget') setBudgetPaused(true);
    if (e.type === 'run.error') toast(e.message, { tone: 'error' });
  });
  usePageTitle(detail.data?.title ?? 'Review');

  const items = detail.data?.items ?? [];
  const counts = useMemo(() => {
    const c: Record<ItemStatus, number> = { pending: 0, drafting: 0, drafted: 0, needs_review: 0, approved: 0, rejected: 0 };
    for (const it of items) c[it.status]++;
    return c;
  }, [items]);
  const letters = useMemo(() => exhibitLetters(items.map((i) => i.citations)), [items]);
  const shown = items.filter(
    (it) =>
      (filter === 'all' || it.status === filter) &&
      (!search.trim() || `${it.question} ${it.answer ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())),
  );

  if (detail.isPending) return <SkeletonCards count={4} />;
  if (detail.isError) return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const q = detail.data;
  const refresh = () => void qc.invalidateQueries({ queryKey: keys.questionnaire(wid, qid) });

  async function act(fn: () => Promise<unknown>, ok?: string) {
    try {
      await fn();
      if (ok) toast(ok);
      refresh();
    } catch (e) {
      toast(errorMessage(e), { tone: 'error' });
    }
  }

  return (
    <>
      <PageHead
        eyebrow={<Link to={wsPath(wid, '/questionnaires')}>← Questionnaires</Link>}
        title={q.title}
        lede={`${q.customer ?? 'No customer'} · due ${formatShortDate(q.dueDate)} · ${q.total} questions · ${formatMicros(stream.progress?.costMicros ?? q.costMicros)} so far`}
        actions={
          <>
            <QuestionnaireStamp status={q.status} />
            {canEdit ? (
              running ? (
                <Button onClick={() => void act(() => api.questionnaires.pause(wid, qid), 'Paused')}>Pause</Button>
              ) : (
                <Button variant="primary" onClick={() => void act(() => api.questionnaires.run(wid, qid), 'Drafting started')}>
                  Run
                </Button>
              )
            ) : null}
            {canEdit ? (
              <Button onClick={() => void act(() => api.questionnaires.approve(wid, qid, 'high').then((r) => toast(`Approved ${r.approved} answers`)))}>
                Approve all high-confidence
              </Button>
            ) : null}
            <Button onClick={() => void downloadFile(api.questionnaires.exportCsvUrl(wid, qid), `${slugify(q.title)}.csv`).catch((e) => toast(errorMessage(e), { tone: 'error' }))}>
              Export CSV
            </Button>
            <Button onClick={() => void exportQuestionnaireXlsx(q).catch((e) => toast(errorMessage(e), { tone: 'error' }))}>Export XLSX</Button>
          </>
        }
      />
      <StatusProgress counts={counts} total={q.total} legend label="Review progress" />
      {budgetPaused || items.some((i) => i.flags.includes('budget_exceeded')) ? (
        <div className="banner mt-4" role="status">
          <span className="banner__body">The monthly AI budget was reached, so drafting paused.</span>
          <Link to={wsPath(wid, '/settings')} className="link-button min-h-0">Raise the budget</Link>
        </div>
      ) : null}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Segmented<Filter>
          label="Filter by status"
          mode="toggle"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All', count: items.length },
            { value: 'needs_review', label: 'Needs review', count: counts.needs_review },
            { value: 'drafted', label: 'Drafted', count: counts.drafted },
            { value: 'approved', label: 'Approved', count: counts.approved },
            { value: 'rejected', label: 'Rejected', count: counts.rejected },
            { value: 'pending', label: 'Pending', count: counts.pending },
          ]}
        />
        <label className="sr-only" htmlFor="review-search">Search questions</label>
        <input id="review-search" className="input input--sm max-w-[260px]" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="mt-4 flex flex-col gap-3" aria-live="polite">
        {shown.length === 0 ? <EmptyState title="Nothing here" body="No questions match this filter." /> : null}
        {shown.map((it) => (
          <ItemCard key={it.id} item={it} letters={letters} wid={wid} qid={qid} canEdit={canEdit} liveSteps={stream.traces[it.id]?.length ?? 0} />
        ))}
      </div>
    </>
  );
}

function ItemCard({
  item,
  letters,
  wid,
  qid,
  canEdit,
  liveSteps,
}: {
  item: ItemView;
  letters: Map<string, string>;
  wid: string;
  qid: string;
  canEdit: boolean;
  liveSteps: number;
}) {
  const update = useUpdateItem(wid, qid);
  const redraft = useRedraftItem(wid, qid);
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.answer ?? '');
  const onError = (e: unknown) => toast(errorMessage(e), { tone: 'error' });

  return (
    <article className="panel">
      <div className="panel__body flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="label-mono">Q-{String(item.ordinal + 1).padStart(3, '0')}{item.section ? ` · ${item.section}` : ''}</span>
          <span className="ml-auto flex items-center gap-2">
            <ConfidenceChip level={item.confidence} score={item.confidenceScore} />
            <ItemStamp status={item.status} />
          </span>
        </div>
        <h2 className="text-[16px]">{item.question}</h2>
        {item.status === 'drafting' ? (
          <p className="mono text-[12px] text-muted-foreground">Drafting… {liveSteps} steps</p>
        ) : editing ? (
          <textarea className="input" rows={5} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Answer" />
        ) : (
          <div className="flex gap-3">
            {item.responseType === 'yes_no' ? <YesNoPill value={item.yesNo} /> : null}
            <p className="answer-text">{item.answer ?? <span className="text-muted-foreground">No answer yet.</span>}</p>
          </div>
        )}
        <FlagList flags={item.flags} />
        {item.citations.length > 0 ? (
          <div className="exhibit-grid">
            {item.citations.map((c, i) => (
              <ExhibitCard key={`${c.chunkId}-${i}`} citation={c} label={exhibitLabel(letters.get(c.documentId), i)} href={wsPath(wid, `/evidence/${c.documentId}`)} />
            ))}
          </div>
        ) : null}
        {item.rationale ? <p className="text-[14px] text-muted-foreground">{item.rationale}</p> : null}
        <div className="flex flex-wrap items-center gap-2">
          <span className="mono text-[12px] text-muted-foreground">{formatMicros(item.costMicros)} · {formatMs(item.latencyMs)}{item.model ? ` · ${item.model}` : ''}</span>
          {canEdit ? (
            <span className="ml-auto flex flex-wrap gap-2">
              {editing ? (
                <>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
                  <Button size="sm" variant="primary" pending={update.isPending} onClick={() => update.mutate({ itemId: item.id, input: { answer: draft } }, { onSuccess: () => setEditing(false), onError })}>Save</Button>
                </>
              ) : (
                <>
                  <Button size="sm" variant="primary" disabled={item.status === 'approved' || !item.answer} onClick={() => update.mutate({ itemId: item.id, input: { status: 'approved' } }, { onError })}>Approve</Button>
                  <Button size="sm" onClick={() => { setDraft(item.answer ?? ''); setEditing(true); }}>Edit</Button>
                  <Button size="sm" onClick={() => update.mutate({ itemId: item.id, input: { status: 'rejected' } }, { onError })}>Reject</Button>
                  <Button size="sm" variant="ghost" pending={redraft.isPending} onClick={() => redraft.mutate({ itemId: item.id }, { onError })}>Redraft</Button>
                </>
              )}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
