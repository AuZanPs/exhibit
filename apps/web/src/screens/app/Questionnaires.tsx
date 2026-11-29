import { Link } from 'react-router';
import { QuestionnaireStamp } from '@/components/Badges';
import { button } from '@/components/button-variants';
import { PageHead } from '@/components/PageHead';
import { StatusProgress } from '@/components/Progress';
import { EmptyState, ErrorState, SkeletonCards } from '@/components/States';
import { formatMicros, formatShortDate } from '@/lib/format';
import { usePageTitle } from '@/lib/hooks';
import { useQuestionnaires } from '@/lib/queries';
import { useWs, wsPath } from '@/lib/workspace';

export function Questionnaires() {
  usePageTitle('Questionnaires');
  const { wid, canEdit } = useWs();
  const list = useQuestionnaires(wid);
  const action = canEdit ? (
    <Link to={wsPath(wid, '/questionnaires/new')} className={button({ variant: 'primary' })}>Import questionnaire</Link>
  ) : null;
  return (
    <>
      <PageHead eyebrow="Questionnaires" title="Security reviews" actions={action} />
      {list.isPending ? (
        <SkeletonCards count={3} lines={2} />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.length === 0 ? (
        <EmptyState title="No questionnaires yet" body="Import a customer's CSV or XLSX, or start with the sample questionnaire.">{action}</EmptyState>
      ) : (
        <div className="panel">
          {list.data.map((q) => (
            <div key={q.id} className="q-row">
              <div className="min-w-0">
                <Link to={wsPath(wid, `/questionnaires/${q.id}`)} className="q-row__title q-row__link">{q.title}</Link>
                <p className="q-row__meta">{q.customer ?? 'No customer'} · {q.total} questions · due {formatShortDate(q.dueDate)} · {formatMicros(q.costMicros)}</p>
              </div>
              <StatusProgress counts={q.counts} total={q.total} thin />
              <QuestionnaireStamp status={q.status} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
