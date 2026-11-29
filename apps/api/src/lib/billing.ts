/**
 * Billing through Dodo Payments (merchant of record, so sales tax and VAT
 * are theirs to file). Test mode unless DODO_LIVE is "true". With no API key
 * set, local dev gets a simulated checkout so the upgrade flow can be shown
 * end to end without an account.
 *
 * Webhooks follow the Standard Webhooks spec: HMAC-SHA256 over
 * `${id}.${timestamp}.${body}` with the base64 secret after "whsec_".
 */
import type { PlanId } from '@exhibit/shared';
import type { Env } from '../env';

export const dodoBase = (env: Env) => (env.DODO_LIVE === 'true' ? 'https://live.dodopayments.com' : 'https://test.dodopayments.com');

export const productFor = (env: Env, plan: PlanId) =>
  plan === 'starter' ? env.DODO_PRODUCT_STARTER : plan === 'team' ? env.DODO_PRODUCT_TEAM : undefined;

export async function createCheckout(
  env: Env,
  input: { plan: PlanId; workspaceId: string; email: string; name: string; returnUrl: string },
): Promise<string> {
  const product = productFor(env, input.plan);
  if (!env.DODO_API_KEY || !product) throw new Error('billing_not_configured');
  const res = await fetch(`${dodoBase(env)}/checkouts`, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.DODO_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      product_cart: [{ product_id: product, quantity: 1 }],
      customer: { email: input.email, name: input.name },
      return_url: input.returnUrl,
      metadata: { workspace_id: input.workspaceId, plan: input.plan },
    }),
  });
  if (!res.ok) throw new Error(`checkout_http_${res.status}`);
  const body = (await res.json()) as { checkout_url?: string };
  if (!body.checkout_url) throw new Error('checkout_no_url');
  return body.checkout_url;
}

export async function verifyWebhook(
  secret: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  body: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > 300) return false;
  const keyBytes = base64ToBytes(secret.startsWith('whsec_') ? secret.slice(6) : secret);
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${timestamp}.${body}`)));
  const expected = bytesToBase64(mac);
  return signature
    .split(' ')
    .map((s) => s.split(',')[1] ?? '')
    .some((candidate) => timingSafeEqual(candidate, expected));
}

export async function signWebhook(secret: string, id: string, timestamp: string, body: string): Promise<string> {
  const keyBytes = base64ToBytes(secret.startsWith('whsec_') ? secret.slice(6) : secret);
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${timestamp}.${body}`)));
  return `v1,${bytesToBase64(mac)}`;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const base64ToBytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const bytesToBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

export type DodoEvent = {
  type: string;
  data: {
    subscription_id?: string;
    customer?: { customer_id?: string };
    metadata?: Record<string, string>;
    next_billing_date?: string;
    status?: string;
  };
};

/** Map a Dodo subscription event to the plan state it implies. */
export function planChange(ev: DodoEvent): { plan?: PlanId; status: 'active' | 'on_hold' | 'cancelled' } | null {
  const plan = ev.data.metadata?.plan as PlanId | undefined;
  switch (ev.type) {
    case 'subscription.active':
    case 'subscription.renewed':
    case 'subscription.plan_changed':
      return { plan: plan === 'starter' || plan === 'team' ? plan : undefined, status: 'active' };
    case 'subscription.on_hold':
    case 'subscription.failed':
      return { status: 'on_hold' };
    case 'subscription.cancelled':
    case 'subscription.expired':
      return { plan: 'free', status: 'cancelled' };
    default:
      return null;
  }
}
