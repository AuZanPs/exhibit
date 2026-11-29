import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { ExtractiveModel, HashEmbedder, type ChatModel, type Embedder } from '@exhibit/core';
import { formatMicros } from '@exhibit/shared';
import { DEFAULT_AS_OF } from './corpus';
import { REUSE_THRESHOLD, runEval, type EvalRun } from './evaluate';
import { passRateByCategory } from './metrics';
import { OpenAICompatibleChatModel, OpenAICompatibleEmbedder, liveConfigFromEnv } from './openai-compatible';
import { checkThresholds, type Mode, type ThresholdResult } from './thresholds';

const here = dirname(fileURLToPath(import.meta.url));
const pkgDir = join(here, '..');

const USAGE = `Usage: pnpm -F @exhibit/evals eval [--live] [--as-of YYYY-MM-DD] [--reuse 0.88] [--out reports] [--verbose]

  --live      Use an OpenAI-compatible chat model from EXHIBIT_EVAL_BASE_URL,
              EXHIBIT_EVAL_API_KEY and EXHIBIT_EVAL_MODEL (and optionally
              EXHIBIT_EVAL_EMBED_MODEL for embeddings).
  --as-of     Date used to decide which evidence is stale (default ${DEFAULT_AS_OF}).
  --reuse     Answer-library reuse threshold (default ${REUSE_THRESHOLD}).
  --out       Directory for latest.json and latest.md (default reports).
  --verbose   Print every case, not only failures.`;

async function main(): Promise<number> {
  const { values } = parseArgs({
    // pnpm forwards a literal `--` before script arguments.
    args: process.argv.slice(2).filter((a) => a !== '--'),
    options: {
      live: { type: 'boolean', default: false },
      'as-of': { type: 'string', default: DEFAULT_AS_OF },
      reuse: { type: 'string' },
      out: { type: 'string', default: 'reports' },
      verbose: { type: 'boolean', short: 'v', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  const asOf = values['as-of'];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) throw new Error(`--as-of must be YYYY-MM-DD, got "${asOf}".`);
  const reuseThreshold = values.reuse ? Number(values.reuse) : REUSE_THRESHOLD;
  if (!(reuseThreshold > 0 && reuseThreshold <= 1)) throw new Error('--reuse must be a number in (0, 1].');

  const mode: Mode = values.live ? 'live' : 'offline';
  let model: ChatModel = new ExtractiveModel();
  let embedder: Embedder = new HashEmbedder();
  if (mode === 'live') {
    const cfg = liveConfigFromEnv();
    model = new OpenAICompatibleChatModel(cfg);
    if (cfg.embedModel) embedder = new OpenAICompatibleEmbedder({ ...cfg, model: cfg.embedModel });
  }

  console.log(`Exhibit eval · ${mode} · model ${model.id} · embedder ${embedder.id} · evidence as of ${asOf}\n`);
  const started = performance.now();
  const run = await runEval({
    dataDir: join(pkgDir, 'data'),
    model,
    embedder,
    asOf,
    reuseThreshold,
    onCase: mode === 'live' ? (o, i, n) => process.stdout.write(`\r  ${i + 1}/${n} ${o.case.id}   `) : undefined,
  });
  if (mode === 'live') process.stdout.write('\n\n');

  const checks = checkThresholds(run.report.metrics, mode);
  const outDir = join(pkgDir, values.out);
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, 'latest.json'), `${JSON.stringify(run.report, null, 2)}\n`);
  await writeFile(join(outDir, 'latest.md'), renderMarkdown(run, checks, mode, asOf));

  printConsole(run, checks, values.verbose);
  const failed = checks.filter((c) => !c.ok);
  console.log(
    `\nWrote ${relative(process.cwd(), join(outDir, 'latest.json'))} and latest.md in ${Math.round(performance.now() - started)} ms.`,
  );
  if (failed.length) {
    console.error(`\nFAIL: ${failed.map((f) => `${f.metric} ${fmt(f.metric, f.actual)} (needs ${f.op} ${fmt(f.metric, f.value)})`).join('; ')}`);
    return 1;
  }
  console.log('\nAll thresholds met.');
  return 0;
}

const LABELS: Record<ThresholdResult['metric'], string> = {
  retrievalRecallAt5: 'Retrieval recall@5',
  answerAccuracy: 'Answer accuracy',
  citationValidity: 'Citation validity',
  abstentionPrecision: 'Abstention precision',
  abstentionRecall: 'Abstention recall',
  hallucinationRate: 'Hallucination rate',
  reuseRate: 'Library reuse rate',
  costPerQuestionMicros: 'Cost per question',
  p50LatencyMs: 'Latency p50',
  p95LatencyMs: 'Latency p95',
};

function fmt(metric: ThresholdResult['metric'], v: number): string {
  if (metric === 'costPerQuestionMicros') return v === 0 ? '$0' : `${formatMicros(v)} (${v} µ$)`;
  if (metric === 'p50LatencyMs' || metric === 'p95LatencyMs') return `${v} ms`;
  return `${(v * 100).toFixed(1)}%`;
}

function metricRows(run: EvalRun, checks: ThresholdResult[]) {
  return (Object.keys(LABELS) as ThresholdResult['metric'][]).map((m) => {
    const check = checks.find((c) => c.metric === m);
    return {
      label: LABELS[m],
      value: fmt(m, run.report.metrics[m]),
      gate: check ? `${check.op} ${fmt(m, check.value)}` : '',
      status: check ? (check.ok ? 'ok' : 'FAIL') : '',
    };
  });
}

function printConsole(run: EvalRun, checks: ThresholdResult[], verbose: boolean) {
  const rows = metricRows(run, checks);
  const w = [24, 14, 14];
  console.log(`${'Metric'.padEnd(w[0]!)}${'Value'.padStart(w[1]!)}${'Gate'.padStart(w[2]!)}  Status`);
  console.log('-'.repeat(w[0]! + w[1]! + w[2]! + 8));
  for (const r of rows) console.log(`${r.label.padEnd(w[0]!)}${r.value.padStart(w[1]!)}${r.gate.padStart(w[2]!)}  ${r.status}`);

  console.log('\nBy category');
  for (const c of passRateByCategory(run.outcomes)) {
    console.log(`  ${c.category.padEnd(12)} ${String(c.passed).padStart(2)}/${String(c.total).padEnd(3)} passed`);
  }
  const passed = run.report.cases.filter((c) => c.pass).length;
  console.log(`  ${'total'.padEnd(12)} ${String(passed).padStart(2)}/${run.report.cases.length}`);

  const shown = verbose ? run.report.cases : run.report.cases.filter((c) => !c.pass);
  if (shown.length) {
    console.log(verbose ? '\nCases' : '\nFailed cases');
    for (const c of shown) {
      console.log(`  ${c.pass ? 'pass' : 'FAIL'} ${c.id}  ${c.question}`);
      console.log(`       expected: ${c.expected}`);
      console.log(`       got:      ${c.got}`);
      for (const n of c.notes) console.log(`       - ${n}`);
    }
  }
}

function renderMarkdown(run: EvalRun, checks: ThresholdResult[], mode: Mode, asOf: string): string {
  const r = run.report;
  const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const lines = [
    `# Eval report: ${r.dataset.name}`,
    '',
    `Generated ${r.generatedAt} in ${mode} mode. Model \`${r.model}\`, embedder \`${r.embedder}\`. ${r.dataset.questions} questions over ${r.dataset.documents} evidence documents; documents past their review date on ${asOf} count as stale.`,
    '',
    '| Metric | Value | Gate | Status |',
    '| --- | ---: | ---: | --- |',
    ...metricRows(run, checks).map((m) => `| ${m.label} | ${m.value} | ${m.gate} | ${m.status} |`),
    '',
    '## Pass rate by category',
    '',
    '| Category | Passed |',
    '| --- | ---: |',
    ...passRateByCategory(run.outcomes).map((c) => `| ${c.category} | ${c.passed}/${c.total} |`),
    '',
    '## Cases',
    '',
    '| ID | Result | Question | Expected | Got |',
    '| --- | --- | --- | --- | --- |',
    ...r.cases.map((c) => `| ${c.id} | ${c.pass ? 'pass' : '**fail**'} | ${esc(c.question)} | ${esc(c.expected)} | ${esc(c.got)} |`),
    '',
  ];
  const failed = r.cases.filter((c) => !c.pass);
  if (failed.length) {
    lines.push('## Failure notes', '');
    for (const c of failed) lines.push(`- **${c.id}**: ${esc(c.notes.join('; '))}`);
    lines.push('');
  }
  return lines.join('\n');
}

main().then(
  (code) => process.exit(code),
  (err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(2);
  },
);
