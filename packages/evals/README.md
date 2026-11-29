# @exhibit/evals

The evaluation suite for Exhibit's answering pipeline. It runs `draftAnswer`
from `@exhibit/core` over a golden dataset and writes an `EvalReport`
(`reports/latest.json`), which the API serves from `GET /api/quality` and the
web app renders at `/quality`.

## Dataset

`data/` describes a fictional vendor, **Northwind Analytics**: a 35-person B2B
product analytics SaaS on Cloudflare Workers, D1 and R2 with managed
PostgreSQL in AWS us-east-1.

- `docs/*.md`: seven evidence documents (security policy, incident response,
  BC/DR, SOC 2 summary, 2025 penetration test, privacy and data processing,
  vendor management and SDLC). Sections are numbered and `<!-- page N -->`
  lines mark page breaks, so citations carry a heading and a page.
- `documents.json`: title, kind and review date per document. The pentest
  summary is past its review date, so answers citing it must be flagged stale.
- `questions.json`: 48 cases. 25 straightforward, 6 where the true answer is
  "no" (customer-managed keys, EU residency, SOC 2 Privacy criteria, FedRAMP,
  Okta, training on customer data), 3 on stale evidence, 8 the documents never
  cover (the agent must abstain), and 6 near-duplicates of earlier questions
  that exercise answer-library reuse.
- `sample-questionnaire.csv`: the same questions as a customer spreadsheet
  (`ID, Section, Question, Yes/No, Comments`), used by the API's demo seed.

## What it measures

| Metric | Meaning |
| --- | --- |
| `retrievalRecallAt5` | Answerable cases where a top-5 chunk comes from a source document |
| `answerAccuracy` | Answerable cases with the right yes/no and every key fact in the answer or its citations; abstaining counts as wrong |
| `citationValidity` | Returned citations whose quote is found in the cited chunk, rechecked independently |
| `abstentionPrecision` / `abstentionRecall` | Abstention quality, with "must abstain" as the positive class |
| `hallucinationRate` | Cases answered that should have been abstained on, or answered with no verified citation, over all cases |
| `reuseRate` | Cases answered from the approved answer library (cases that pass are approved as the run goes) |
| `costPerQuestionMicros`, `p50LatencyMs`, `p95LatencyMs` | Spend and speed |

Retrieval is an in-memory version of the API's hybrid search: cosine over
embeddings, a BM25 index (k1 1.2, b 0.75), reciprocal rank fusion, then a
rerank that blends lexical relevance with vector similarity.

## Running

```sh
pnpm install --filter @exhibit/evals...
pnpm -F @exhibit/evals eval            # offline: hash embedder + extractive model
pnpm -F @exhibit/evals eval -- --verbose
pnpm -F @exhibit/evals test
pnpm -F @exhibit/evals typecheck
```

Offline mode needs no network and is deterministic apart from latency. The
run exits with code 1 when a metric falls below the gates in
`src/thresholds.ts`, which sit just under the offline baseline so CI catches
regressions in retrieval, grounding or abstention.

Live mode uses any OpenAI-compatible chat completions endpoint:

```sh
EXHIBIT_EVAL_BASE_URL=https://api.openai.com/v1 \
EXHIBIT_EVAL_API_KEY=... \
EXHIBIT_EVAL_MODEL=gpt-5-mini \
pnpm -F @exhibit/evals eval -- --live
```

Set `EXHIBIT_EVAL_EMBED_MODEL` to embed with the same endpoint's
`/embeddings` route; otherwise the hash embedder is kept. A live model is held
to the same quality gates as the baseline. Costs use the price table in
`@exhibit/core`; a model missing from it is billed at the fallback rate.

Other flags: `--as-of YYYY-MM-DD` (staleness date, default 2026-11-29),
`--reuse 0.85` (library reuse threshold), `--out <dir>`.
