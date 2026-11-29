# Exhibit

**Answer security questionnaires in an afternoon, with the evidence attached.**

Every B2B deal above a certain size comes with a vendor security questionnaire:
a 150-row spreadsheet (SIG Lite, CAIQ or the buyer's own) that someone on a
small team spends days filling in. The tools that automate it start near
$10,000 a year. Exhibit is built for the 10 to 50 person SaaS company that
can't justify that.

Upload your evidence (security policy, SOC 2 report, pentest summary,
architecture notes). Import the questionnaire. An agent drafts every answer
from your documents, quotes the exact passage it relied on, and tells you how
sure it is. You review, approve and export the sheet back to the buyer.
Approved answers go into a library and are reused next time for free.

## What makes it trustworthy

- **Verified citations.** Every quote the model gives is checked against the
  chunk it names. A quote that isn't in your document is dropped, and an
  answer left with no proof goes to review instead of to the customer.
- **It abstains.** When the evidence is silent the agent says so rather than
  inventing a control. A wrong security answer can become a contract term.
- **Stale evidence is flagged.** Documents carry a review-by date; answers that
  cite an expired pentest report are marked.
- **Measured.** A golden dataset and eval suite (`packages/evals`) report
  retrieval recall, answer accuracy, citation validity and hallucination rate
  on every change. The latest run is published on the `/quality` page.

## Architecture

```
apps/web     Astro static shell + React 19 SPA (Tailwind 4, TanStack Query)
apps/api     Cloudflare Worker (Hono): API, queue consumer, Durable Object
packages/core     the answering agent, chunker, fusion, citation checks (pure TS)
packages/shared   API contract, plans, zod schemas, CSV helpers
packages/evals    golden dataset, offline and live eval runner
```

**Ingestion.** Uploads land in R2 and a Queue message. The consumer extracts
text (PDF via unpdf, Markdown, HTML, CSV), chunks by numbered section headings
with page numbers, writes chunks to D1 and an FTS5 index, embeds them with
`@cf/baai/bge-m3` and upserts them into Vectorize, namespaced per workspace.

**Retrieval.** Hybrid search: dense vectors (Vectorize) and BM25 (D1 FTS5)
merged with reciprocal rank fusion, then reranked with
`@cf/baai/bge-reranker-base`. The `/search` playground shows each signal.

**The agent** (`packages/core/src/agent.ts`), one question at a time:

1. Reuse an approved library answer when a question is a near-duplicate (no
   model call).
2. Retrieve evidence and hand it to the model as labelled exhibits.
3. Tool loop: `search_evidence`, `submit_answer` (with quotes) or `abstain`,
   with a step limit and a token limit.
4. Verify every quote against its chunk; drop the unproven ones.
5. Score confidence from model, retrieval and citation signals.

**Runs.** Each questionnaire is a `RunCoordinator` Durable Object. It works
through the queue from an alarm with bounded concurrency, persists each
draft, and streams progress to every open tab over server-sent events with
replay on reconnect (`Last-Event-ID`).

**Cost controls.** Every model, embedding and rerank call is metered in
microdollars against a monthly budget per workspace; a run pauses when the
budget is spent. Model routing sends short yes/no questions to a small model
and open-ended ones to a larger one. Library reuse makes repeat questions
free. Workers AI calls can go through AI Gateway for logs and caching.

**Models.** Workers AI by default (Qwen 3.8 27B, GLM-5.2 for the quality
profile), or any OpenAI-compatible endpoint via `LLM_BASE_URL`. With no AI
binding, local models (hashing embedder, lexical reranker, extractive
answerer) keep the whole app working offline and the tests deterministic.

**Billing.** Dodo Payments subscriptions (Free, $49 Starter, $149 Team) in
test mode, webhook signatures verified (Standard Webhooks) and idempotent.
Locally a simulated checkout stands in until keys are set.

## Run it locally

Needs Node 22 and pnpm 10. No Cloudflare account needed.

```sh
pnpm install
cp apps/api/.dev.vars.example apps/api/.dev.vars
pnpm db:migrate
pnpm dev            # web on :5173, API on :8787
```

Sign up, then choose **Explore a demo workspace** to get a sample company's
evidence and a 48-question questionnaire.

```sh
pnpm test                    # unit tests
pnpm typecheck
pnpm eval                    # offline eval run, writes packages/evals/reports
pnpm -F @exhibit/api smoke   # end-to-end against wrangler dev
```

## Deploy

See the production section of `apps/api/wrangler.toml` for the D1, R2, Queue
and Vectorize resources to create, then `pnpm -F @exhibit/api deploy`. Set the
secrets listed there with `wrangler secret put`.

## API

`docs/API.md`.
