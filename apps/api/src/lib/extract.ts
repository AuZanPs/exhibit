/**
 * Text extraction for uploaded evidence. PDFs go through unpdf (pdf.js built
 * for workers) page by page so citations can name a page; Markdown and text
 * honour `<!-- page N -->` markers and form feeds; CSV becomes one line per
 * row with its headers, which reads well for control matrices.
 */
import type { PageText } from '@exhibit/core';
import { parseCsv } from '@exhibit/shared';

export const ACCEPTED: Record<string, string> = {
  'application/pdf': 'pdf',
  'text/markdown': 'md',
  'text/x-markdown': 'md',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'text/html': 'html',
};

export function mimeFor(name: string, declared: string): string | null {
  if (ACCEPTED[declared]) return declared;
  const ext = name.toLowerCase().split('.').pop() ?? '';
  return (
    { pdf: 'application/pdf', md: 'text/markdown', markdown: 'text/markdown', txt: 'text/plain', csv: 'text/csv', html: 'text/html', htm: 'text/html' }[ext] ??
    null
  );
}

export async function extractPages(bytes: ArrayBuffer, mime: string): Promise<PageText[]> {
  if (mime === 'application/pdf') {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const { text } = await extractText(pdf, { mergePages: false });
    return (text as string[]).map((t, i) => ({ page: i + 1, text: t }));
  }
  const raw = new TextDecoder().decode(bytes);
  if (mime === 'text/csv') {
    const [header, ...rows] = parseCsv(raw);
    if (!header) return [];
    return [{ page: null, text: rows.map((r) => header.map((h, i) => `${h}: ${r[i] ?? ''}`).join('; ')).join('\n\n') }];
  }
  const text = mime === 'text/html' ? htmlToText(raw) : raw;
  return splitPages(text);
}

export function splitPages(text: string): PageText[] {
  const parts = text.split(/<!--\s*page\s+(\d+)\s*-->|\f/i);
  // split() with a capture group interleaves page numbers.
  const pages: PageText[] = [];
  let page: number | null = null;
  let auto = 1;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part === undefined) {
      continue;
    }
    if (i % 2 === 1) {
      page = Number(part);
      continue;
    }
    if (part.trim()) pages.push({ page: page ?? (parts.length > 1 ? auto : null), text: part });
    auto++;
  }
  return pages.length ? pages : [{ page: null, text }];
}

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<h([1-6])[^>]*>/gi, (_, n) => `\n\n${'#'.repeat(Number(n))} `)
    .replace(/<\/(p|div|li|h[1-6]|tr|br)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"');
}
