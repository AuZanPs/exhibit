import type { EvalReport } from '@exhibit/shared';
import { formatMicros } from '@exhibit/shared';
import { formatDate, formatMs, formatPercent } from '@/lib/format';

export type Metric = { key: string; label: string; value: string; note: string };

export function headlineMetrics(report: EvalReport): Metric[] {
  const m = report.metrics;
  return [
    {
      key: 'accuracy',
      label: 'Answer accuracy',
      value: formatPercent(m.answerAccuracy),
      note: 'Drafts a reviewer would accept as written',
    },
    {
      key: 'citations',
      label: 'Citation validity',
      value: formatPercent(m.citationValidity),
      note: 'Quotes found word for word in the source',
    },
    {
      key: 'hallucination',
      label: 'Hallucination rate',
      value: formatPercent(m.hallucinationRate, 1),
      note: 'Answers with a claim no evidence supports',
    },
    {
      key: 'cost',
      label: 'Cost per question',
      value: formatMicros(m.costPerQuestionMicros),
      note: 'Model spend, averaged over the set',
    },
  ];
}

export function allMetrics(report: EvalReport): Metric[] {
  const m = report.metrics;
  return [
    ...headlineMetrics(report),
    {
      key: 'recall',
      label: 'Retrieval recall@5',
      value: formatPercent(m.retrievalRecallAt5),
      note: 'Right passage in the top five results',
    },
    {
      key: 'abstain-p',
      label: 'Abstention precision',
      value: formatPercent(m.abstentionPrecision),
      note: 'Abstentions that were right to abstain',
    },
    {
      key: 'abstain-r',
      label: 'Abstention recall',
      value: formatPercent(m.abstentionRecall),
      note: 'Unanswerable questions it refused to guess',
    },
    {
      key: 'reuse',
      label: 'Reuse rate',
      value: formatPercent(m.reuseRate),
      note: 'Answered from the library, no model call',
    },
    {
      key: 'p50',
      label: 'Latency p50',
      value: formatMs(m.p50LatencyMs),
      note: 'Median time to a cited draft',
    },
    {
      key: 'p95',
      label: 'Latency p95',
      value: formatMs(m.p95LatencyMs),
      note: '95th percentile',
    },
  ];
}

export function QualityFigures({ metrics }: { metrics: Metric[] }) {
  return (
    <dl className="figures m-0">
      {metrics.map((m) => (
        <div key={m.key} className="figure">
          <dt className="label-mono">{m.label}</dt>
          <dd className="m-0 figure__value mono">{m.value}</dd>
          <dd className="m-0 figure__note">{m.note}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ReportMeta({ report }: { report: EvalReport }) {
  return (
    <p className="mono text-[12px] text-muted-foreground">
      {report.dataset.name} · {report.dataset.questions} questions · {report.dataset.documents} documents ·
      model {report.model} · embedder {report.embedder} · run {formatDate(report.generatedAt)}
    </p>
  );
}
