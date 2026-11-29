import type { DocumentKind, DocumentView } from '@exhibit/shared';
import { ApiError, fallbackMessage, toApiError } from './api';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const ACCEPTED_EXTENSIONS = ['.pdf', '.md', '.markdown', '.txt', '.csv', '.docx'];
export const ACCEPT_ATTR =
  '.pdf,.md,.markdown,.txt,.csv,.docx,application/pdf,text/markdown,text/plain,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Why a file cannot be uploaded, or null when it can. */
export function rejectReason(file: File): string | null {
  const name = file.name.toLowerCase();
  if (!ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext)))
    return 'Use PDF, Word (.docx), Markdown, text or CSV.';
  if (file.size > MAX_UPLOAD_BYTES) return 'Files can be up to 15 MB.';
  if (file.size === 0) return 'This file is empty.';
  return null;
}

/** A first guess at the kind of evidence from its file name. */
export function guessKind(filename: string): DocumentKind {
  const n = filename.toLowerCase();
  if (/soc ?2|iso ?27001|pen ?test|pentest|audit|report|assessment|scan/.test(n)) return 'report';
  if (/architecture|diagram|data ?flow|network|infra/.test(n)) return 'architecture';
  if (/dpa|msa|contract|agreement|terms|sla/.test(n)) return 'contract';
  if (/policy|policies|standard|procedure|plan|handbook/.test(n)) return 'policy';
  return 'other';
}

export function titleFromFilename(filename: string): string {
  return filename
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

/**
 * POST one document as multipart with XHR, for upload progress. Resolves with
 * the API's DocumentView or rejects with an ApiError.
 */
export function uploadDocument(
  url: string,
  file: File,
  fields: { title: string; kind: DocumentKind; reviewBy?: string | null },
  onProgress: (fraction: number) => void,
): { promise: Promise<DocumentView>; abort: () => void } {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<DocumentView>((resolve, reject) => {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('title', fields.title);
    form.append('kind', fields.kind);
    if (fields.reviewBy) form.append('reviewBy', fields.reviewBy);

    xhr.open('POST', url);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      let body: unknown = null;
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        body = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as DocumentView);
      else reject(toApiError(xhr.status, body));
    };
    xhr.onerror = () => reject(new ApiError(0, 'network', fallbackMessage(0)));
    xhr.onabort = () => reject(new ApiError(0, 'aborted', 'Upload cancelled.'));
    xhr.send(form);
  });
  return { promise, abort: () => xhr.abort() };
}
