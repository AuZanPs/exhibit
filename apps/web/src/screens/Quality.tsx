import { PageHead } from '@/components/PageHead';
import { QualityFigures, ReportMeta, allMetrics } from '@/components/QualityFigures';
import { ErrorState, SkeletonCards } from '@/components/States';
import { usePageTitle } from '@/lib/hooks';
import { useQuality } from '@/lib/queries';

export function Quality() {
  usePageTitle('Quality report');
  const quality = useQuality();
  return (
    <div className="page-col">
      <PageHead
        eyebrow="Quality report"
        title="How well Exhibit answers, measured."
        lede="The latest evaluation run against a fixed set of questionnaire questions and a sample company's evidence. Every case is listed below, including the ones it gets wrong."
      />
      {quality.isPending ? (
        <SkeletonCards count={2} />
      ) : quality.isError ? (
        <ErrorState error={quality.error} title="The report did not load" onRetry={() => void quality.refetch()} />
      ) : (
        <>
          <QualityFigures metrics={allMetrics(quality.data)} />
          <div className="mt-3">
            <ReportMeta report={quality.data} />
          </div>
          <h2 className="section-title mt-12">Cases</h2>
          <div className="ruled-wrap mt-4">
            <table className="ruled">
              <thead>
                <tr>
                  <th>Result</th>
                  <th>Question</th>
                  <th>Expected</th>
                  <th>Got</th>
                </tr>
              </thead>
              <tbody>
                {quality.data.cases.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <span className={`stamp ${c.pass ? 'stamp--approved' : 'stamp--rejected'}`}>{c.pass ? 'Pass' : 'Fail'}</span>
                    </td>
                    <td className="min-w-[240px]">
                      {c.question}
                      {c.notes.length > 0 ? <p className="mt-1 text-[13px] text-muted-foreground">{c.notes.join(' · ')}</p> : null}
                    </td>
                    <td className="min-w-[180px] text-muted-foreground">{c.expected}</td>
                    <td className="min-w-[180px]">{c.got}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
