import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MAX_ITEMS, guessMapping, guessResponseType, isQuestionRow, type ColumnMapping } from '@exhibit/shared';
import { Button } from '@/components/Button';
import { TextField } from '@/components/Field';
import { PageHead } from '@/components/PageHead';
import { InlineError } from '@/components/States';
import { api } from '@/lib/api';
import { usePageTitle } from '@/lib/hooks';
import { keys } from '@/lib/queries';
import { columnNames, detectHeaderRow, parsePasted, readSpreadsheet, type ParsedBook } from '@/lib/spreadsheet';
import { useWs, wsPath } from '@/lib/workspace';

const OPTIONAL: { key: keyof ColumnMapping; label: string }[] = [
  { key: 'section', label: 'Section' },
  { key: 'yesNo', label: 'Yes/No' },
  { key: 'answer', label: 'Answer' },
  { key: 'notes', label: 'Notes' },
];

export function ImportWizard() {
  usePageTitle('Import questionnaire');
  const { wid } = useWs();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [book, setBook] = useState<ParsedBook | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [title, setTitle] = useState('');
  const [customer, setCustomer] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [paste, setPaste] = useState('');
  const [readError, setReadError] = useState<unknown>(null);

  const sheet = book?.sheets[sheetIndex];
  const parsed = useMemo(() => {
    if (!sheet) return null;
    const h = detectHeaderRow(sheet.rows);
    const columns = columnNames(sheet.rows[h] ?? []);
    const rows = sheet.rows.slice(h + 1).map((r) => Object.fromEntries(columns.map((c, i) => [c, (r[i] ?? '').slice(0, 8000)])));
    return { columns, rows };
  }, [sheet]);

  function load(next: ParsedBook, name: string) {
    setBook(next);
    setSheetIndex(0);
    const first = next.sheets[0];
    if (!first) return setReadError(new Error('That file has no rows.'));
    setMapping(guessMapping(columnNames(first.rows[detectHeaderRow(first.rows)] ?? [])));
    setTitle(name.replace(/\.[a-z0-9]+$/i, '').slice(0, 160));
    setReadError(null);
  }

  const items = useMemo(() => {
    if (!parsed || !mapping) return [];
    let section: string | null = null;
    return parsed.rows.flatMap((row) => {
      if (mapping.section && row[mapping.section]) section = row[mapping.section]!.slice(0, 200);
      const question = (row[mapping.question] ?? '').trim();
      if (!isQuestionRow(question)) return [];
      return [{ section, question: question.slice(0, 4000), responseType: guessResponseType(question), row }];
    });
  }, [parsed, mapping]);

  const create = useMutation({
    mutationFn: () =>
      api.questionnaires.create(wid, {
        title: title.trim(),
        customer: customer.trim() || null,
        dueDate: dueDate || null,
        sourceFormat: book?.format ?? 'csv',
        columns: parsed!.columns,
        mapping: mapping!,
        items,
      }),
    onSuccess: (q) => {
      void qc.invalidateQueries({ queryKey: keys.questionnaires(wid) });
      navigate(wsPath(wid, `/questionnaires/${q.id}`));
    },
  });

  async function onFile(file: File) {
    try {
      load(await readSpreadsheet(file), file.name);
    } catch (e) {
      setReadError(e);
    }
  }

  async function useSample() {
    try {
      const res = await fetch('/samples/sample-questionnaire.csv');
      load(parsePasted(await res.text()), 'Sample security questionnaire');
    } catch (e) {
      setReadError(e);
    }
  }

  return (
    <>
      <PageHead eyebrow="Import" title="Import a questionnaire" lede="The file is parsed in your browser. Only the detected questions are sent." />
      <section className="panel">
        <div className="panel__body flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="dropzone min-h-0 flex-1 cursor-pointer py-6">
              <span className="dropzone__title">Choose a CSV or XLSX file</span>
              <input type="file" accept=".csv,.xlsx,.xls,.xlsm" className="sr-only" onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])} />
            </label>
            <Button variant="outline" onClick={() => void useSample()}>Use a sample questionnaire</Button>
          </div>
          <label className="field">
            <span className="field__label">Or paste rows from a spreadsheet</span>
            <textarea className="input" rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} />
          </label>
          {paste.trim() ? <div><Button size="sm" onClick={() => load(parsePasted(paste), 'Pasted questionnaire')}>Use pasted rows</Button></div> : null}
          <InlineError error={readError} />
        </div>
      </section>

      {book && parsed && mapping ? (
        <section className="panel mt-6">
          <div className="panel__body flex flex-col gap-4">
            {book.sheets.length > 1 ? (
              <label className="field">
                <span className="field__label">Sheet</span>
                <select className="input" value={sheetIndex} onChange={(e) => setSheetIndex(Number(e.target.value))}>
                  {book.sheets.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}
                </select>
              </label>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-5">
              <label className="field">
                <span className="field__label">Question</span>
                <select className="input" value={mapping.question} onChange={(e) => setMapping({ ...mapping, question: e.target.value })}>
                  {parsed.columns.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              {OPTIONAL.map(({ key, label }) => (
                <label key={key} className="field">
                  <span className="field__label">{label}</span>
                  <select className="input" value={mapping[key] ?? ''} onChange={(e) => setMapping({ ...mapping, [key]: e.target.value || null })}>
                    <option value="">None</option>
                    {parsed.columns.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <p className="mono text-[12px] text-muted-foreground">{items.length} questions detected{items.length > MAX_ITEMS ? ` · limit is ${MAX_ITEMS}` : ''}</p>
            <div className="ruled-wrap max-h-[360px] overflow-y-auto">
              <table className="ruled preview-table">
                <thead><tr><th>#</th><th>Section</th><th>Question</th><th>Type</th></tr></thead>
                <tbody>
                  {items.slice(0, 200).map((it, i) => (
                    <tr key={i}><td className="num">{i + 1}</td><td>{it.section ?? '—'}</td><td>{it.question}</td><td className="mono text-[12px]">{it.responseType === 'yes_no' ? 'Yes/No' : 'Text'}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} />
              <TextField label="Customer" value={customer} onChange={(e) => setCustomer(e.target.value)} maxLength={120} />
              <TextField label="Due date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <InlineError error={create.error} />
            <div>
              <Button
                variant="primary"
                pending={create.isPending}
                disabled={items.length === 0 || items.length > MAX_ITEMS || title.trim().length < 2}
                onClick={() => create.mutate()}
              >
                Import {items.length} questions
              </Button>
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
