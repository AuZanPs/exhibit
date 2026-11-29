import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { DocumentStamp } from '@/components/Badges';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/Dialog';
import { UploadIcon } from '@/components/icons';
import { PageHead } from '@/components/PageHead';
import { EmptyState, ErrorState, SkeletonCards } from '@/components/States';
import { useToast } from '@/components/Toast';
import { api, errorMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { usePageTitle } from '@/lib/hooks';
import { kindLabel } from '@/lib/labels';
import { keys, useDeleteDocument, useDocuments, useReprocessDocument } from '@/lib/queries';
import { ACCEPT_ATTR, guessKind, rejectReason, titleFromFilename, uploadDocument } from '@/lib/upload';
import { useWs, wsPath } from '@/lib/workspace';

type Upload = { name: string; progress: number; error: string | null; done: boolean };

export function Evidence() {
  usePageTitle('Evidence');
  const { wid, canEdit } = useWs();
  const docs = useDocuments(wid);
  const qc = useQueryClient();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState(false);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [deleting, setDeleting] = useState<string | null>(null);
  const remove = useDeleteDocument(wid);
  const reprocess = useReprocessDocument(wid);

  async function addFiles(files: FileList | File[]) {
    for (const file of Array.from(files)) {
      const reason = rejectReason(file);
      const index = uploads.length;
      setUploads((u) => [...u, { name: file.name, progress: 0, error: reason, done: false }]);
      if (reason) continue;
      const update = (patch: Partial<Upload>) =>
        setUploads((u) => u.map((x) => (x.name === file.name && !x.done ? { ...x, ...patch } : x)));
      void index;
      try {
        await uploadDocument(
          api.documents.uploadUrl(wid),
          file,
          { title: titleFromFilename(file.name), kind: guessKind(file.name) },
          (p) => update({ progress: p }),
        ).promise;
        update({ progress: 1, done: true });
      } catch (e) {
        update({ error: errorMessage(e) });
      }
      void qc.invalidateQueries({ queryKey: keys.documents(wid) });
    }
  }

  const doomed = docs.data?.find((d) => d.id === deleting);

  return (
    <>
      <PageHead eyebrow="Evidence" title="Evidence library" lede="The documents every answer is drafted from. Quotes are verified against these files." />
      {canEdit ? (
        <div
          className="dropzone"
          data-active={active}
          role="button"
          tabIndex={0}
          aria-label="Upload evidence files"
          onClick={() => input.current?.click()}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setActive(true); }}
          onDragLeave={() => setActive(false)}
          onDrop={(e) => { e.preventDefault(); setActive(false); void addFiles(e.dataTransfer.files); }}
        >
          <span className="dropzone__icon"><UploadIcon /></span>
          <span className="dropzone__title">Drop files or click to upload</span>
          <span className="dropzone__hint">PDF, Word, Markdown, text or CSV · up to 15 MB each</span>
          <input ref={input} type="file" multiple accept={ACCEPT_ATTR} hidden onChange={(e) => e.target.files && void addFiles(e.target.files)} />
        </div>
      ) : null}
      {uploads.length > 0 ? (
        <ul className="upload-list mt-4" aria-live="polite">
          {uploads.map((u, i) => (
            <li key={i} className="upload-item">
              <span className="truncate">{u.name}</span>
              <span className={`mono text-[12px] ${u.error ? 'text-error' : 'text-muted-foreground'}`}>
                {u.error ?? (u.done ? 'Uploaded' : `${Math.round(u.progress * 100)}%`)}
              </span>
              {!u.error ? <span className="upload-item__bar"><span style={{ width: `${u.progress * 100}%` }} /></span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-8">
        {docs.isPending ? (
          <SkeletonCards count={2} lines={2} />
        ) : docs.isError ? (
          <ErrorState error={docs.error} onRetry={() => void docs.refetch()} />
        ) : docs.data.length === 0 ? (
          <EmptyState title="No evidence yet" body="Start with your information security policy and SOC 2 report." />
        ) : (
          <div className="ruled-wrap">
            <table className="ruled">
              <thead>
                <tr><th>Document</th><th>Kind</th><th>Status</th><th className="num">Chunks</th><th className="num">Cited</th><th>Review by</th><th><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {docs.data.map((d) => (
                  <tr key={d.id}>
                    <td><Link to={wsPath(wid, `/evidence/${d.id}`)} className="font-semibold hover:underline">{d.title}</Link>{d.error ? <p className="text-[13px] text-error">{d.error}</p> : null}</td>
                    <td>{kindLabel(d.kind)}</td>
                    <td><DocumentStamp status={d.status} /></td>
                    <td className="num">{d.chunkCount}</td>
                    <td className="num">{d.citedCount}</td>
                    <td className="whitespace-nowrap">{formatDate(d.reviewBy)} {d.stale ? <span className="flag flag--warn">Stale</span> : null}</td>
                    <td className="whitespace-nowrap text-right">
                      <a className="link-button mr-3" href={api.documents.fileUrl(wid, d.id)}>Download</a>
                      {canEdit ? (
                        <>
                          <button type="button" className="link-button mr-3" onClick={() => reprocess.mutate(d.id, { onSuccess: () => toast('Reprocessing') })}>Reprocess</button>
                          <button type="button" className="link-button text-error" onClick={() => setDeleting(d.id)}>Delete</button>
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {doomed ? (
        <ConfirmDialog
          title="Delete this document?"
          body={`“${doomed.title}” will be removed from the index. Answers that cite it keep their quotes.`}
          confirmLabel="Delete"
          danger
          onClose={() => setDeleting(null)}
          onConfirm={() => remove.mutateAsync(doomed.id).then(() => toast('Document deleted'))}
        />
      ) : null}
      <div className="mt-4"><Button variant="ghost" size="sm" onClick={() => void docs.refetch()}>Refresh</Button></div>
    </>
  );
}
