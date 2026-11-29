import { Link } from 'react-router';
import { QuestionnaireStamp } from '@/components/Badges';
import { BarChart } from '@/components/BarChart';
import { button } from '@/components/button-variants';
import { PageHead } from '@/components/PageHead';
import { Meter, StatusProgress } from '@/components/Progress';
import { ErrorState, SkeletonCards } from '@/components/States';
import { formatMicros, formatPercent, formatShortDate, formatNumber } from '@/lib/format';
import { usePageTitle } from '@/lib/hooks';
import { useOverview } from '@/lib/queries';
import { useWs, wsPath } from '@/lib/workspace';

export function Overview() {
  const { wid, workspace } = useWs();
  usePageTitle(workspace.name);
  const overview = useOverview(wid);
  if (overview.isPending) return <><PageHead eyebrow="Overview" title={workspace.name} /><SkeletonCards count={3} /></>;
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />;
  const { usage, documents, recent, answers } = overview.data;
  const isNew = documents.ready + documents.processing === 0 || recent.length === 0;

  return (
    <>
      <PageHead
        eyebrow="Overview"
        title={workspace.name}
        actions={<Link to={wsPath(wid, '/questionnaires/new')} className={button({ variant: 'primary' })}>Import questionnaire</Link>}
      />
      {isNew ? (
        <section className="panel mb-6" aria-labelledby="start-title">
          <div className="panel__head"><h2 id="start-title" className="panel__title">Get your first answers out</h2></div>
          <ol className="steps">
            {[
              { done: documents.ready > 0, title: 'Upload evidence', body: 'Policies, SOC 2 report, pentest summary.', to: '/evidence', cta: 'Upload' },
              { done: recent.length > 0, title: 'Import a questionnaire', body: 'CSV or XLSX, or try the sample.', to: '/questionnaires/new', cta: 'Import' },
              { done: answers > 0, title: 'Review cited drafts', body: 'Approve, edit or redraft each answer.', to: '/questionnaires', cta: 'Review' },
            ].map((s, i) => (
              <li key={s.title} className="step" data-done={s.done}>
                <span className="step__num">{i + 1}</span>
                <span><span className="step__title block">{s.title}</span><span className="step__body">{s.body}</span></span>
                <Link to={wsPath(wid, s.to)} className={button({ variant: 'outline', size: 'sm' })}>{s.cta}</Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      <dl className="figures m-0">
        <div className="figure">
          <dt className="label-mono">AI budget · {usage.month}</dt>
          <dd className="m-0 figure__value mono">{formatMicros(usage.spentMicros)}<small>of {formatMicros(usage.budgetMicros)}</small></dd>
          <dd className="m-0"><Meter value={usage.spentMicros} max={usage.budgetMicros} label="AI budget used" /></dd>
        </div>
        <div className="figure">
          <dt className="label-mono">Questionnaires this month</dt>
          <dd className="m-0 figure__value mono">{usage.questionnairesThisMonth}<small>{usage.questionnaireLimit == null ? 'unlimited' : `of ${usage.questionnaireLimit}`}</small></dd>
        </div>
        <div className="figure">
          <dt className="label-mono">Evidence</dt>
          <dd className="m-0 figure__value mono">{documents.ready}<small>ready</small></dd>
          <dd className="m-0 figure__note">{documents.processing} processing · {documents.failed} failed · {documents.stale} stale</dd>
        </div>
        <div className="figure">
          <dt className="label-mono">Answer library</dt>
          <dd className="m-0 figure__value mono">{formatNumber(answers)}</dd>
          <dd className="m-0 figure__note">Reuse rate {formatPercent(usage.reuseRate)}</dd>
        </div>
      </dl>
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="panel">
          <div className="panel__head"><h2 className="panel__title">Recent questionnaires</h2></div>
          {recent.length === 0 ? (
            <p className="panel__body text-muted-foreground">Nothing imported yet.</p>
          ) : (
            recent.map((q) => (
              <div key={q.id} className="q-row">
                <div className="min-w-0">
                  <Link to={wsPath(wid, `/questionnaires/${q.id}`)} className="q-row__title q-row__link">{q.title}</Link>
                  <p className="q-row__meta">{q.customer ?? 'No customer'} · due {formatShortDate(q.dueDate)}</p>
                </div>
                <StatusProgress counts={q.counts} total={q.total} thin />
                <QuestionnaireStamp status={q.status} />
              </div>
            ))
          )}
        </section>
        <section className="panel">
          <div className="panel__head"><h2 className="panel__title">AI cost by day</h2></div>
          <div className="panel__body">
            <BarChart
              label="AI cost by day"
              bars={usage.byDay.map((d) => ({ key: d.day, label: formatShortDate(d.day), value: d.costMicros, display: formatMicros(d.costMicros), detail: `${d.items} items` }))}
            />
          </div>
        </section>
      </div>
    </>
  );
}
