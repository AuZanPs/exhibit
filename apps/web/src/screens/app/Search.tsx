import { useState, type FormEvent } from 'react';
import { keywords } from '@exhibit/shared';
import { Button } from '@/components/Button';
import { Highlight } from '@/components/Highlight';
import { PageHead } from '@/components/PageHead';
import { EmptyState, InlineError } from '@/components/States';
import { usePageTitle } from '@/lib/hooks';
import { useSearch } from '@/lib/queries';
import { useWs } from '@/lib/workspace';

function Score({ label, value, fill, lead }: { label: string; value: string; fill: number; lead?: boolean }) {
  return (
    <div className={`score${lead ? ' score--lead' : ''}`}>
      <span className="score__row"><span>{label}</span><span className="score__value">{value}</span></span>
      <span className="score__track"><span className="score__fill block" style={{ width: `${Math.max(0, Math.min(1, fill)) * 100}%` }} /></span>
    </div>
  );
}

export function Search() {
  usePageTitle('Retrieval playground');
  const { wid } = useWs();
  const [query, setQuery] = useState('');
  const search = useSearch(wid);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (query.trim().length >= 2) search.mutate({ query: query.trim(), rerank: true });
  };
  const result = search.data;
  const terms = result ? keywords(result.query) : [];
  const maxFused = Math.max(0.0001, ...(result?.hits.map((h) => h.fusedScore) ?? []));
  return (
    <>
      <PageHead eyebrow="Retrieval playground" title="See exactly what the AI will see" lede="Type a questionnaire question. These are the passages the agent would read, with every score that ranked them." />
      <form onSubmit={submit} className="flex gap-2">
        <label htmlFor="q" className="sr-only">Question</label>
        <input id="q" className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Is customer data encrypted at rest?" />
        <Button type="submit" variant="primary" pending={search.isPending}>Search</Button>
      </form>
      <div className="mt-4"><InlineError error={search.error} /></div>
      {result ? (
        <div className="mt-6" aria-live="polite">
          <p className="mono text-[12px] text-muted-foreground">{result.hits.length} hits · {result.ms} ms · {result.reranked ? 'reranked' : 'not reranked'}</p>
          {result.hits.length === 0 ? <EmptyState title="No passages matched" body="Upload evidence that covers this topic." /> : null}
          {result.hits.map((h, i) => (
            <article key={h.chunkId} className="hit">
              <span className="hit__rank">{String(i + 1).padStart(2, '0')}</span>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold">{h.documentTitle}<span className="exhibit__meta ml-2">{[h.heading, h.page != null ? `p. ${h.page}` : null].filter(Boolean).join(' · ')}</span></p>
                <p className="hit__text"><Highlight text={h.text} terms={terms} /></p>
                <div className="scores mt-3">
                  <Score label="Vector" value={h.vectorScore?.toFixed(3) ?? '—'} fill={h.vectorScore ?? 0} />
                  <Score label="Keyword" value={h.keywordRank != null ? `#${h.keywordRank}` : '—'} fill={h.keywordRank ? 1 / h.keywordRank : 0} />
                  <Score label="Fused" value={h.fusedScore.toFixed(4)} fill={h.fusedScore / maxFused} />
                  <Score label="Rerank" value={h.rerankScore?.toFixed(3) ?? '—'} fill={h.rerankScore ?? 0} lead />
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </>
  );
}
