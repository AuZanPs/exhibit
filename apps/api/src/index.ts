/**
 * Exhibit API: Hono on Cloudflare Workers.
 *
 *   /api/auth/*                     Better Auth (email and password)
 *   /api/me, /api/workspaces        account
 *   /api/demo                       a demo workspace with sample evidence
 *   /api/w/:wid/*                   workspace: evidence, search, answers,
 *                                   questionnaires, usage, billing
 *   /api/billing/webhook            Dodo Payments webhooks
 *   /api/plans, /api/quality        public
 *
 * The queue consumer ingests uploaded evidence (lib/ingest.ts). Each
 * questionnaire run is a RunCoordinator Durable Object (run-coordinator.ts).
 */
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { createDb } from './db';
import type { AppEnv, Env, IngestJob } from './env';
import { createAuth } from './lib/auth';
import { fail, limit } from './lib/http';
import { handleIngestBatch } from './lib/ingest';
import account from './routes/account';
import answers from './routes/answers';
import { billingPublic, workspaceBilling } from './routes/billing';
import documents from './routes/documents';
import publicRoutes from './routes/public';
import questionnaires from './routes/questionnaires';
import workspace from './routes/workspace';

const app = new Hono<AppEnv>();

app.use('*', secureHeaders({ crossOriginResourcePolicy: 'same-origin' }));

// Session for every API request except auth itself and the payment webhook.
app.use('/api/*', async (c, next) => {
  c.set('user', null);
  if (!c.req.path.startsWith('/api/auth/') && c.req.path !== '/api/billing/webhook') {
    const auth = createAuth(createDb(c.env.DB), c.env);
    const session = await auth.api.getSession({ headers: c.req.raw.headers }).catch(() => null);
    if (session?.user) c.set('user', { id: session.user.id, name: session.user.name, email: session.user.email });
  }
  await next();
});

// Model-backed routes are rate limited per user on top of the AI budget.
app.use('/api/w/:wid/search', async (c, next) => {
  await limit(c, 'PUBLIC_LIMIT', `search:${c.get('user')?.id ?? 'anon'}`);
  await next();
});

app.on(['GET', 'POST'], '/api/auth/*', async (c) => {
  if (c.req.method === 'POST') await limit(c, 'AUTH_LIMIT', 'auth');
  return createAuth(createDb(c.env.DB), c.env).handler(c.req.raw);
});

app.get('/healthz', (c) => c.text('ok'));
app.get('/api/health', (c) => c.json({ ok: true }));

app.route('/api', publicRoutes);
app.route('/api', account);
app.route('/api/billing', billingPublic);
app.route('/api/w/:wid', workspace);
app.route('/api/w/:wid', documents);
app.route('/api/w/:wid', answers);
app.route('/api/w/:wid', questionnaires);
app.route('/api/w/:wid', workspaceBilling);

app.all('/api/*', () => fail(404, 'not_found'));

app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse();
  console.error('unhandled', c.req.method, c.req.path, String(err));
  return c.json({ error: 'server_error', message: 'Something went wrong. Try again.' }, 500);
});

export default {
  fetch: app.fetch,
  async queue(batch: MessageBatch<IngestJob>, env: Env) {
    await handleIngestBatch(batch, env);
  },
} satisfies ExportedHandler<Env, IngestJob>;

export { RunCoordinator } from './run-coordinator';
export { app };
