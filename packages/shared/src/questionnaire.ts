import type { ColumnMapping, ResponseType } from './types';

/**
 * Guess which spreadsheet columns hold the question, section and answer.
 * Real questionnaires (SIG Lite, CAIQ, home-grown sheets) name them a dozen
 * ways; the import screen shows the guess and lets the user change it.
 */
export function guessMapping(columns: string[]): ColumnMapping {
  const find = (...patterns: RegExp[]) =>
    columns.find((c) => patterns.some((p) => p.test(c.trim().toLowerCase()))) ?? null;
  const question =
    find(/^question/, /question text/, /^control/, /requirement/, /^query/, /^item$/, /description/) ??
    columns[0] ??
    '';
  const section = find(/^section/, /^domain/, /^category/, /^area/, /^topic/, /^group/);
  const yesNo = find(/yes ?\/ ?no/, /^response$/, /^y\/n/, /^answer \(y/, /^compliant/);
  const answer = find(/^answer/, /^response/, /comment/, /^vendor response/, /explanation/);
  const notes = find(/^notes?$/, /^remarks?/, /^evidence/);
  return {
    question,
    section: section === question ? null : section,
    yesNo: yesNo === question ? null : yesNo,
    answer: answer && answer !== yesNo && answer !== question ? answer : null,
    notes: notes && notes !== answer ? notes : null,
  };
}

/** Yes/no questions start with an auxiliary verb ("Do you…", "Is there…"). */
export function guessResponseType(question: string): ResponseType {
  return /^(do|does|is|are|has|have|can|will|was|were|did|should)\b/i.test(question.trim())
    ? 'yes_no'
    : 'text';
}

/** Rows that are blank or only repeat a header are not questions. */
export function isQuestionRow(text: string): boolean {
  const t = text.trim();
  return t.length >= 8 && /[a-z]/i.test(t);
}

/** RFC 4180 CSV parser (quotes, escaped quotes, CRLF), small and dependency free. */
export function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const text = input.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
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
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const s = v == null ? '' : String(v);
    // Neutralise spreadsheet formula injection in exported cells.
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}
