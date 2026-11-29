import { useState } from 'react';
import { YesNoPill } from '@/components/Badges';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/Dialog';
import { ExhibitCard } from '@/components/ExhibitCard';
import { PageHead } from '@/components/PageHead';
import { EmptyState, ErrorState, SkeletonCards } from '@/components/States';
import { useToast } from '@/components/Toast';
import { formatDate } from '@/lib/format';
import { useDebounced, usePageTitle } from '@/lib/hooks';
import { exhibitLabel, exhibitLetters } from '@/lib/labels';
import { useAnswers, useDeleteAnswer, useUpdateAnswer } from '@/lib/queries';
import { useWs, wsPath } from '@/lib/workspace';

export function Answers() {
  usePageTitle('Answer library');
  const { wid, canEdit } = useWs();
  const [q, setQ] = useState('');
  const answers = useAnswers(wid, useDebounced(q, 250));
  const remove = useDeleteAnswer(wid);
  const update = useUpdateAnswer(wid);
  const toast = useToast();
  const [deleting, setDeleting] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const letters = exhibitLetters((answers.data ?? []).map((a) => a.citations));

  return (
    <>
      <PageHead eyebrow="Answer library" title="Approved answers" lede="Reused automatically when a new question is close enough, with no model call." />
      <label htmlFor="ans-q" className="sr-only">Search answers</label>
      <input id="ans-q" className="input mb-6" placeholder="Search answers" value={q} onChange={(e) => setQ(e.target.value)} />
      {answers.isPending ? (
        <SkeletonCards count={3} />
      ) : answers.isError ? (
        <ErrorState error={answers.error} onRetry={() => void answers.refetch()} />
      ) : answers.data.length === 0 ? (
        <EmptyState title={q ? 'No matching answers' : 'The library is empty'} body="Approve answers in a questionnaire and they appear here." />
      ) : (
        <div className="flex flex-col gap-3">
          {answers.data.map((a) => (
            <article key={a.id} className="panel">
              <div className="panel__body flex flex-col gap-3">
                <h2 className="text-[16px]">{a.question}</h2>
                {editing?.id === a.id ? (
                  <textarea className="input" rows={4} value={editing.text} onChange={(e) => setEditing({ id: a.id, text: e.target.value })} aria-label="Answer" />
                ) : (
                  <div className="flex gap-3">{a.yesNo ? <YesNoPill value={a.yesNo} /> : null}<p className="answer-text">{a.answer}</p></div>
                )}
                {a.citations.length > 0 ? (
                  <div className="exhibit-grid">
                    {a.citations.map((c, i) => <ExhibitCard key={i} citation={c} label={exhibitLabel(letters.get(c.documentId), i)} href={wsPath(wid, `/evidence/${c.documentId}`)} />)}
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mono text-[12px] text-muted-foreground">Used {a.usedCount}× · approved by {a.approvedBy} · {formatDate(a.approvedAt)}</span>
                  {canEdit ? (
                    <span className="ml-auto flex gap-2">
                      {editing?.id === a.id ? (
                        <>
                          <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                          <Button size="sm" variant="primary" pending={update.isPending} onClick={() => update.mutate({ id: a.id, input: { answer: editing.text } }, { onSuccess: () => { setEditing(null); toast('Answer saved'); } })}>Save</Button>
                        </>
                      ) : (
                        <>
                          <Button size="sm" onClick={() => setEditing({ id: a.id, text: a.answer })}>Edit</Button>
                          <Button size="sm" variant="ghost" onClick={() => setDeleting(a.id)}>Delete</Button>
                        </>
                      )}
                    </span>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {deleting ? (
        <ConfirmDialog title="Delete this answer?" body="It will no longer be reused in new questionnaires." confirmLabel="Delete" danger onClose={() => setDeleting(null)} onConfirm={() => remove.mutateAsync(deleting).then(() => toast('Answer deleted'))} />
      ) : null}
    </>
  );
}
