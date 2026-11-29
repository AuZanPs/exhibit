import { PLANS, type EvalReport } from '@exhibit/shared';
import { Hono } from 'hono';
import type { AppEnv } from '../env';
import report from '../demo/eval-report.json';

const app = new Hono<AppEnv>();

app.get('/plans', (c) => c.json(Object.values(PLANS)));

/** The latest committed eval run (packages/evals/reports/latest.json, copied by demo:build). */
app.get('/quality', (c) => {
  c.header('cache-control', 'public, max-age=300');
  return c.json(report as unknown as EvalReport);
});

export default app;
