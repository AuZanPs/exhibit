/**
 * A demo workspace: the Northwind Analytics evidence set and a sample
 * customer questionnaire (the same corpus the eval suite uses), so a new
 * visitor sees the product work in under a minute.
 */
import { PLANS, guessMapping, guessResponseType, isQuestionRow, parseCsv } from '@exhibit/shared';
import { createDb, schema } from '../db';
import type { Env, SessionUser } from '../env';
import { newId } from '../lib/ids';
import { createDocument } from '../routes/documents';
import { createQuestionnaire } from '../routes/questionnaires';
import { DEMO_DOCUMENTS, DEMO_QUESTIONNAIRE_CSV } from './corpus';

export const DEMO_PROFILE =
  'Northwind Analytics is a 35-person B2B product-analytics SaaS. The app runs on Cloudflare Workers with D1 and R2, and a managed Postgres in us-east. Staff sign in with Google Workspace SSO. Customers are mid-market software companies in North America.';

export async function createDemoWorkspace(env: Env, user: SessionUser, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<string> {
  const db = createDb(env.DB);
  const id = newId();
  await db.batch([
    db.insert(schema.workspaces).values({
      id,
      name: 'Northwind Analytics (demo)',
      companyProfile: DEMO_PROFILE,
      isDemo: true,
      monthlyBudgetCents: PLANS.free.aiBudgetCents,
    }),
    db.insert(schema.members).values({ workspaceId: id, userId: user.id, role: 'owner' }),
  ]);

  // Ingest inline so search works the moment the workspace opens.
  for (const d of DEMO_DOCUMENTS) {
    await createDocument(
      env,
      db,
      {
        workspaceId: id,
        title: d.title,
        kind: d.kind,
        mime: 'text/markdown',
        bytes: new TextEncoder().encode(d.text).buffer as ArrayBuffer,
        reviewBy: d.reviewBy,
        uploadedBy: user.id,
      },
      { inline: true },
    );
  }

  const [header, ...rows] = parseCsv(DEMO_QUESTIONNAIRE_CSV);
  if (header) {
    const mapping = guessMapping(header);
    const qi = header.indexOf(mapping.question);
    const si = mapping.section ? header.indexOf(mapping.section) : -1;
    const items = rows
      .filter((r) => isQuestionRow(r[qi] ?? ''))
      .map((r) => ({
        section: si >= 0 ? (r[si] ?? null) : null,
        question: r[qi]!.trim(),
        responseType: guessResponseType(r[qi]!),
        row: Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])),
      }));
    const qid = await createQuestionnaire(db, id, user.id, {
      title: 'Vendor security review',
      customer: 'Contoso Health (sample)',
      dueDate: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
      sourceFormat: 'csv',
      columns: header,
      mapping,
      items,
    });
    const itemIds = (await db.query.items.findMany({ where: (t, { eq }) => eq(t.questionnaireId, qid), columns: { id: true } })).map((r) => r.id);
    ctx.waitUntil(env.RUNS.get(env.RUNS.idFromName(qid)).start(id, qid, itemIds));
  }
  return id;
}
