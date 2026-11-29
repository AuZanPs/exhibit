import { PLANS, type PlanId } from '@exhibit/shared';
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { createDb, schema } from '../db';
import type { AppEnv } from '../env';
import { requireWorkspace } from '../lib/access';
import { createCheckout, planChange, verifyWebhook, type DodoEvent } from '../lib/billing';
import { fail, parseJson, publicOrigin } from '../lib/http';

/** Owner-only billing for a workspace, mounted under /api/w/:wid. */
export const workspaceBilling = new Hono<AppEnv>();

workspaceBilling.get('/billing', async (c) => {
  const { workspace } = await requireWorkspace(c);
  return c.json({
    plan: workspace.plan,
    status: workspace.planStatus,
    renewsAt: workspace.planRenewsAt?.toISOString() ?? null,
    testMode: c.env.DODO_LIVE !== 'true',
    providerConfigured: !!c.env.DODO_API_KEY,
  });
});

workspaceBilling.post('/billing/checkout', async (c) => {
  const { workspace } = await requireWorkspace(c, 'owner');
  const user = c.get('user')!;
  const { plan } = await parseJson(c, z.object({ plan: z.enum(['starter', 'team']) }));
  const origin = publicOrigin(c);
  if (!c.env.DODO_API_KEY) {
    if (c.env.ALLOW_DEV_BILLING !== 'true') fail(503, 'billing_unavailable', 'Billing is not set up on this deployment yet.');
    return c.json({ url: `${origin}/api/billing/simulate?w=${encodeURIComponent(workspace.id)}&plan=${plan}` });
  }
  let url: string;
  try {
    url = await createCheckout(c.env, {
      plan,
      workspaceId: workspace.id,
      email: user.email,
      name: user.name,
      returnUrl: `${origin}/w/${workspace.id}/settings?checkout=done`,
    });
  } catch (err) {
    console.error('checkout failed', String(err));
    fail(503, 'checkout_failed', 'Checkout is unavailable right now. Try again in a minute.');
  }
  return c.json({ url });
});

/** Webhook and the local simulated checkout, mounted under /api/billing. */
export const billingPublic = new Hono<AppEnv>();

billingPublic.post('/webhook', async (c) => {
  if (!c.env.DODO_WEBHOOK_SECRET) fail(503, 'billing_unavailable');
  const body = await c.req.text();
  const ok = await verifyWebhook(
    c.env.DODO_WEBHOOK_SECRET,
    {
      id: c.req.header('webhook-id') ?? null,
      timestamp: c.req.header('webhook-timestamp') ?? null,
      signature: c.req.header('webhook-signature') ?? null,
    },
    body,
  );
  if (!ok) fail(401, 'invalid_signature');
  const id = c.req.header('webhook-id')!;
  const db = createDb(c.env.DB);
  const seen = await db.query.billingEvents.findFirst({ where: eq(schema.billingEvents.id, id) });
  if (seen) return c.json({ received: true, duplicate: true });

  const event = JSON.parse(body) as DodoEvent;
  const workspaceId = event.data.metadata?.workspace_id ?? null;
  const change = planChange(event);
  if (workspaceId && change) {
    const ws = await db.query.workspaces.findFirst({ where: eq(schema.workspaces.id, workspaceId) });
    if (ws) {
      const plan = change.plan ?? ws.plan;
      await db
        .update(schema.workspaces)
        .set({
          plan,
          planStatus: change.status,
          planRenewsAt: event.data.next_billing_date ? new Date(event.data.next_billing_date) : ws.planRenewsAt,
          billingCustomerId: event.data.customer?.customer_id ?? ws.billingCustomerId,
          billingSubscriptionId: event.data.subscription_id ?? ws.billingSubscriptionId,
          // Raise the AI budget to the new plan's default, never lower a custom one.
          monthlyBudgetCents: Math.max(ws.monthlyBudgetCents, PLANS[plan].aiBudgetCents),
          updatedAt: new Date(),
        })
        .where(eq(schema.workspaces.id, workspaceId));
    }
  }
  await db.insert(schema.billingEvents).values({ id, type: event.type, workspaceId });
  return c.json({ received: true });
});

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

billingPublic.get('/simulate', async (c) => {
  if (c.env.ALLOW_DEV_BILLING !== 'true' || c.env.DODO_API_KEY) fail(404, 'not_found');
  const w = escapeHtml(c.req.query('w') ?? '');
  const p = PLANS[(c.req.query('plan') ?? 'starter') as PlanId] ?? PLANS.starter;
  return c.html(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test checkout · Exhibit</title>
<style>body{font:16px/1.5 Inter,system-ui,sans-serif;background:#f7f7f8;color:#0f1216;display:grid;place-items:center;min-height:100vh;margin:0}
main{background:#fff;border:1px solid #dee0e2;border-radius:12px;padding:32px;max-width:420px;width:calc(100% - 32px)}
.tag{font:500 12px 'IBM Plex Mono',monospace;letter-spacing:.08em;color:#b2410a;text-transform:uppercase}
button{font:inherit;background:#0f1216;color:#fff;border:0;border-radius:8px;padding:12px 18px;width:100%;cursor:pointer;margin-top:16px}
a{color:inherit}</style></head><body><main><div class="tag">Test mode · no card is charged</div>
<h1>Exhibit ${p.name}</h1><p>$${p.priceUsdMonthly} per month. This simulated checkout stands in for Dodo Payments until an API key is set.</p>
<form method="post" action="/api/billing/simulate"><input type="hidden" name="w" value="${w}"><input type="hidden" name="plan" value="${p.id}">
<button type="submit">Complete test payment</button></form><p><a href="/w/${w}/settings">Cancel</a></p></main></body></html>`);
});

billingPublic.post('/simulate', async (c) => {
  if (c.env.ALLOW_DEV_BILLING !== 'true' || c.env.DODO_API_KEY) fail(404, 'not_found');
  const form = await c.req.formData();
  const wid = String(form.get('w') ?? '');
  const plan = String(form.get('plan')) as PlanId;
  if (!(plan in PLANS)) fail(400, 'invalid_input');
  const user = c.get('user');
  if (!user) fail(401, 'unauthorized', 'Sign in first.');
  const db = createDb(c.env.DB);
  const member = await db.query.members.findFirst({
    where: and(eq(schema.members.workspaceId, wid), eq(schema.members.userId, user.id)),
  });
  if (!member || member.role !== 'owner') fail(403, 'forbidden');
  const ws = await db.query.workspaces.findFirst({ where: eq(schema.workspaces.id, wid) });
  await db
    .update(schema.workspaces)
    .set({
      plan,
      planStatus: 'active',
      planRenewsAt: new Date(Date.now() + 30 * 86_400_000),
      monthlyBudgetCents: Math.max(ws?.monthlyBudgetCents ?? 0, PLANS[plan].aiBudgetCents),
      updatedAt: new Date(),
    })
    .where(eq(schema.workspaces.id, wid));
  return c.redirect(`/w/${encodeURIComponent(wid)}/settings?checkout=done`, 303);
});
