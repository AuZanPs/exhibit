import { describe, expect, it } from 'vitest';
import { fromWire } from '../src/lib/ai';
import { planChange, signWebhook, verifyWebhook } from '../src/lib/billing';
import { splitPages } from '../src/lib/extract';

const SECRET = `whsec_${btoa('a-test-signing-secret-of-32-bytes!!')}`;

describe('billing webhooks', () => {
  it('accepts a correctly signed payload and rejects tampering', async () => {
    const body = JSON.stringify({ type: 'subscription.active', data: { metadata: { workspace_id: 'w1', plan: 'team' } } });
    const ts = '1800000000';
    const sig = await signWebhook(SECRET, 'msg_1', ts, body);
    expect(await verifyWebhook(SECRET, { id: 'msg_1', timestamp: ts, signature: sig }, body, 1800000010)).toBe(true);
    expect(await verifyWebhook(SECRET, { id: 'msg_1', timestamp: ts, signature: sig }, body.replace('team', 'starter'), 1800000010)).toBe(false);
    expect(await verifyWebhook(SECRET, { id: 'msg_1', timestamp: ts, signature: sig }, body, 1800009999)).toBe(false);
  });

  it('maps subscription events to plan changes', () => {
    expect(planChange({ type: 'subscription.active', data: { metadata: { plan: 'team' } } })).toEqual({ plan: 'team', status: 'active' });
    expect(planChange({ type: 'subscription.cancelled', data: {} })).toEqual({ plan: 'free', status: 'cancelled' });
    expect(planChange({ type: 'payment.succeeded', data: {} })).toBeNull();
  });
});

describe('model responses', () => {
  const req = { messages: [], tools: [], maxTokens: 10 };
  it('reads OpenAI-style tool calls', () => {
    const r = fromWire(
      { choices: [{ message: { content: null, tool_calls: [{ id: 'c1', function: { name: 'abstain', arguments: '{"reason":"x"}' } }] } }], usage: { prompt_tokens: 5, completion_tokens: 2 } },
      req,
    );
    expect(r.toolCalls).toEqual([{ id: 'c1', name: 'abstain', arguments: { reason: 'x' } }]);
    expect(r.usage).toEqual({ inputTokens: 5, outputTokens: 2 });
  });
  it('reads legacy Workers AI tool calls', () => {
    const r = fromWire({ response: null, tool_calls: [{ name: 'submit_answer', arguments: { answer: 'Yes' } }] }, req);
    expect(r.toolCalls[0]?.name).toBe('submit_answer');
  });
});

describe('page markers', () => {
  it('splits markdown on page comments', () => {
    const pages = splitPages('# Title\n\nIntro\n<!-- page 2 -->\n## Next\n\nMore');
    expect(pages.map((p) => p.page)).toEqual([1, 2]);
  });
});
