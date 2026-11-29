import { parseCsv, type QuestionnaireDetail } from '@exhibit/shared';
import { CONFIDENCE, ITEM_STATUS, YES_NO, exhibitLabel, exhibitLetters } from './labels';
import { saveBlob, slugify } from './download';

/**
 * Spreadsheets are read and written in the browser: the file never leaves
 * the user's machine until they confirm the import, and only the parsed
 * questions are sent. SheetJS is loaded on demand, so pages that never touch
 * a spreadsheet never download it.
 */

export type Sheet = { name: string; rows: string[][] };
export type ParsedBook = { format: 'csv' | 'xlsx'; sheets: Sheet[] };

const MAX_ROWS = 5000;
const MAX_COLUMNS = 60;

function clean(rows: unknown[][]): string[][] {
  const out: string[][] = [];
  for (const row of rows.slice(0, MAX_ROWS)) {
    const cells = row.map((c) => (c == null ? '' : String(c).replace(/\r\n?/g, '\n').trim()));
    if (cells.some((c) => c !== '')) out.push(cells);
  }
  const width = Math.min(
    MAX_COLUMNS,
    out.reduce((w, r) => {
      let last = r.length - 1;
      while (last >= 0 && r[last] === '') last--;
      return Math.max(w, last + 1);
    }, 0),
  );
  return out.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ''));
}

/** Tab-separated text (a copy from Excel or Google Sheets), quotes respected. */
export function parseTsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (quoted) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === '') quoted = true;
    else if (ch === '\t') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Pasted rows: tab-separated when copied from a spreadsheet, CSV otherwise. */
export function parsePasted(text: string): ParsedBook {
  const rows = text.includes('\t') ? parseTsv(text) : parseCsv(text);
  return { format: 'csv', sheets: [{ name: 'Pasted rows', rows: clean(rows) }] };
}

export async function readSpreadsheet(file: File): Promise<ParsedBook> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || name.endsWith('.txt') || file.type === 'text/csv') {
    const text = await file.text();
    const rows = name.endsWith('.txt') && text.includes('\t') ? parseTsv(text) : parseCsv(text);
    return { format: 'csv', sheets: [{ name: file.name, rows: clean(rows) }] };
  }
  if (name.endsWith('.xlsx') || name.endsWith('.xlsm') || name.endsWith('.xls')) {
    const XLSX = await import('xlsx');
    const book = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false, dense: true });
    const sheets: Sheet[] = book.SheetNames.map((sheetName) => {
      const sheet = book.Sheets[sheetName];
      const rows = sheet
        ? XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '', blankrows: false })
        : [];
      return { name: sheetName, rows: clean(rows) };
    }).filter((s) => s.rows.length > 0);
    return { format: 'xlsx', sheets };
  }
  throw new Error('Use a CSV or Excel (.xlsx) file.');
}

/**
 * Real questionnaires often open with a title block. The header is the first
 * row (of the first 20) that fills most of the columns the sheet uses.
 */
export function detectHeaderRow(rows: string[][]): number {
  const sample = rows.slice(0, 20);
  const filled = sample.map((r) => r.filter((c) => c !== '').length);
  const most = Math.max(0, ...filled);
  const need = Math.max(2, Math.ceil(most * 0.6));
  const index = filled.findIndex((n) => n >= need);
  return index < 0 ? 0 : index;
}

/** Column names from the header row: never empty, never repeated, at most 200 characters. */
export function columnNames(header: string[]): string[] {
  const seen = new Map<string, number>();
  return header.map((raw, i) => {
    const base = (raw.replace(/\s+/g, ' ').trim() || `Column ${i + 1}`).slice(0, 190);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base} (${count + 1})`;
  });
}

/**
 * Build an XLSX the customer can send back: their columns in their order,
 * the answer and yes/no columns filled, and two columns added for the
 * evidence behind each answer and its confidence.
 */
export async function exportQuestionnaireXlsx(detail: QuestionnaireDetail): Promise<void> {
  const XLSX = await import('xlsx');
  const { mapping } = detail;
  const columns = detail.columns.length > 0 ? [...detail.columns] : [mapping.question];
  const answerCol = mapping.answer ?? 'Answer';
  if (!columns.includes(answerCol)) columns.push(answerCol);
  const evidenceCol = 'Exhibit evidence';
  const confidenceCol = 'Exhibit confidence';
  const header = [...columns, evidenceCol, confidenceCol];

  const items = [...detail.items].sort((a, b) => a.ordinal - b.ordinal);
  const letters = exhibitLetters(items.map((i) => i.citations));

  const rows = items.map((item) => {
    const cells: Record<string, string> = { ...(item.row ?? {}) };
    cells[mapping.question] = item.question;
    if (mapping.section && item.section) cells[mapping.section] = item.section;
    const answered = item.status !== 'pending' && item.status !== 'rejected' && item.status !== 'drafting';
    if (answered) {
      const yn = item.yesNo ? YES_NO[item.yesNo] : '';
      if (mapping.yesNo) cells[mapping.yesNo] = yn;
      const text = item.answer ?? '';
      cells[answerCol] = !mapping.yesNo && yn && text ? `${yn}. ${text}` : text || yn;
    }
    const evidence = answered
      ? item.citations
          .filter((c) => c.verified)
          .map((c, i) => {
            const where = [c.documentTitle, c.heading, c.page ? `p. ${c.page}` : null]
              .filter(Boolean)
              .join(', ');
            return `${exhibitLabel(letters.get(c.documentId), i)} (${where}): "${c.quote}"`;
          })
          .join('\n')
      : '';
    const confidence =
      answered && item.confidence
        ? `${CONFIDENCE[item.confidence].label} · ${ITEM_STATUS[item.status].label}`
        : ITEM_STATUS[item.status].label;
    return [...columns.map((c) => cells[c] ?? ''), evidence, confidence];
  });

  const sheet = XLSX.utils.aoa_to_sheet([header, ...rows]);
  sheet['!cols'] = header.map((h) => {
    if (h === mapping.question || h === answerCol || h === evidenceCol) return { wch: 60 };
    if (h === confidenceCol) return { wch: 22 };
    return { wch: Math.min(30, Math.max(10, h.length + 2)) };
  });
  sheet['!autofilter'] = { ref: `A1:${XLSX.utils.encode_col(header.length - 1)}1` };
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Answers');
  const data: ArrayBuffer = XLSX.write(book, { type: 'array', bookType: 'xlsx' });
  saveBlob(
    new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${slugify(detail.title, 'questionnaire')}-answers.xlsx`,
  );
}
