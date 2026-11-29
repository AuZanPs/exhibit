import { Link, useParams } from 'react-router';
import { DocumentStamp } from '@/components/Badges';
import { PageHead } from '@/components/PageHead';
import { ErrorState, SkeletonCards } from '@/components/States';
import { formatBytes, formatDate } from '@/lib/format';
import { usePageTitle } from '@/lib/hooks';
import { kindLabel } from '@/lib/labels';
import { useDocument } from '@/lib/queries';
import { useWs, wsPath } from '@/lib/workspace';

export function EvidenceDetail() {
  const { wid } = useWs();
  const { docId = '' } = useParams();
  const doc = useDocument(wid, docId);
  usePageTitle(doc.data?.title ?? 'Document');
  if (doc.isPending) return <SkeletonCards count={3} />;
  if (doc.isError) return <ErrorState error={doc.error} onRetry={() => void doc.refetch()} />;
  const d = doc.data;
  return (
    <>
      <PageHead
        eyebrow={<Link to={wsPath(wid, '/evidence')}>← Evidence</Link>}
        title={d.title}
        lede={`${kindLabel(d.kind)} · ${formatBytes(d.sizeBytes)} · ${d.pages ?? '—'} pages · ${d.chunkCount} chunks · cited ${d.citedCount} times · review by ${formatDate(d.reviewBy)}`}
        actions={<DocumentStamp status={d.status} />}
      />
      {d.chunks.map((c) => (
        <section key={c.id} className="chunk">
          <span className="chunk__ord">#{String(c.ordinal + 1).padStart(3, '0')}{c.page != null ? ` · p.${c.page}` : ''}</span>
          <div>
            {c.heading ? <h2 className="mb-1 text-[15px]">{c.heading}</h2> : null}
            <p className="chunk__text">{c.text}</p>
          </div>
        </section>
      ))}
    </>
  );
}
