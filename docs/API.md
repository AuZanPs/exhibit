# Exhibit API

All routes are JSON under `/api`, served by the same Worker as the web app.
Types are in `packages/shared/src/types.ts`. Errors are `{ error, message }`
with a 4xx/5xx status. Session is a Better Auth cookie (same origin).

## Auth and account

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| POST | `/api/auth/sign-up/email` | `{ name, email, password }` | Better Auth |
| POST | `/api/auth/sign-in/email` | `{ email, password }` | Better Auth |
| POST | `/api/auth/sign-out` | | Better Auth |
| GET | `/api/me` | | `MeView` (401 when signed out) |
| POST | `/api/workspaces` | `createWorkspaceSchema` | `WorkspaceView` |
| POST | `/api/demo` | | `{ workspaceId }`: creates a demo workspace for the signed-in user with sample evidence and a sample questionnaire already drafted |

Every route below is under `/api/w/:wid` and needs membership. Viewers can read;
editors and owners can write; settings and billing are owner only.

## Workspace

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/` | | `WorkspaceView` |
| PATCH | `/` | `updateWorkspaceSchema` | `WorkspaceView` |
| GET | `/overview` | | `OverviewView` |
| GET | `/usage` | | `UsageSummary` |

## Evidence library

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/documents` | | `{ documents: DocumentView[] }` |
| POST | `/documents` | multipart: `file` (pdf, md, txt, csv, docx up to 15 MB), `title?`, `kind?`, `reviewBy?` | `DocumentView` (status `queued`) |
| POST | `/documents/text` | `{ title, kind, text, reviewBy? }` (paste) | `DocumentView` |
| GET | `/documents/:id` | | `DocumentDetail` |
| PATCH | `/documents/:id` | `updateDocumentSchema` | `DocumentView` |
| POST | `/documents/:id/reprocess` | | `DocumentView` |
| DELETE | `/documents/:id` | | `{ ok: true }` |
| GET | `/documents/:id/file` | | the original file |
| POST | `/search` | `searchSchema` | `SearchResult` (the retrieval playground) |

Document status moves `queued → processing → ready | failed`; poll the list
every few seconds while any document is not settled.

## Answer library

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/answers?q=` | | `{ answers: AnswerView[] }` |
| PATCH | `/answers/:id` | `updateAnswerSchema` | `AnswerView` |
| DELETE | `/answers/:id` | | `{ ok: true }` |

## Questionnaires

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/questionnaires` | | `{ questionnaires: QuestionnaireSummary[] }` |
| POST | `/questionnaires` | `createQuestionnaireSchema` (the web app parses CSV/XLSX in the browser) | `QuestionnaireDetail` |
| GET | `/questionnaires/:id` | | `QuestionnaireDetail` |
| DELETE | `/questionnaires/:id` | | `{ ok: true }` |
| POST | `/questionnaires/:id/run` | `runSchema` | `{ ok: true, queued: number }` |
| POST | `/questionnaires/:id/pause` | | `{ ok: true }` |
| GET | `/questionnaires/:id/stream` | | `text/event-stream` of `RunEvent` (supports `Last-Event-ID`) |
| PATCH | `/questionnaires/:id/items/:itemId` | `updateItemSchema` | `ItemView` |
| POST | `/questionnaires/:id/items/:itemId/redraft` | `redraftSchema` | `ItemView` (drafted synchronously) |
| POST | `/questionnaires/:id/approve` | `{ minConfidence: 'high' \| 'medium' }` | `{ approved: number }` (bulk approve clean drafts) |
| GET | `/questionnaires/:id/export.csv` | | CSV: original columns with answers filled in, plus Evidence and Confidence columns |

## Billing

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/billing` | | `{ plan, status, renewsAt, testMode, providerConfigured }` |
| POST | `/billing/checkout` | `{ plan: 'starter' \| 'team' }` | `{ url }`: hosted checkout (Dodo Payments test mode), or a local simulated checkout page when no key is set |
| POST | `/api/billing/webhook` | Dodo webhook | verifies the signature, updates the plan |

## Public

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/api/quality` | `EvalReport` (the latest committed eval run) |
| GET | `/api/plans` | `Plan[]` |
