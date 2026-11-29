// End-to-end smoke test against `wrangler dev` (local models, no account).
//   pnpm -F @exhibit/api dev   # in one terminal
//   pnpm -F @exhibit/api smoke # in another
const BASE = process.env.EXHIBIT_URL ?? 'http://localhost:8787';
let cookie = '';
let passed = 0;

async function api(method, path, body, { raw = false, headers = {} } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      origin: BASE,
      cookie,
      ...(body && !(body instanceof FormData) ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const set = res.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  if (raw) return res;
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 300)}`);
  return json;
}

function check(name, cond, detail = '') {
  if (!cond) throw new Error(`FAIL ${name} ${detail}`);
  passed++;
  console.log(`ok  ${name}${detail ? ` (${detail})` : ''}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const email = `smoke-${Date.now()}@example.com`;
await api('POST', '/api/auth/sign-up/email', { name: 'Smoke Test', email, password: 'correct-horse-battery' });
const me = await api('GET', '/api/me');
check('sign up', me.user.email === email);

const ws = await api('POST', '/api/workspaces', { name: 'Acme Cloud', companyProfile: 'Acme is a 20-person B2B SaaS.' });
const W = `/api/w/${ws.id}`;
check('workspace', ws.role === 'owner' && ws.plan === 'free');

const policy = `# Security Policy

## 3.1 Access control
All employees sign in through Google Workspace SSO with hardware security keys. Access to production is reviewed every quarter by the security lead.

## 3.2 Encryption
Customer data is encrypted at rest with AES-256 by our storage provider. Data in transit uses TLS 1.2 or higher.

## 3.3 Backups
Databases are backed up daily and backups are kept for 35 days.`;
const doc = await api('POST', `${W}/documents/text`, { title: 'Security Policy', kind: 'policy', text: policy });
check('paste document', doc.status === 'queued');

const form = new FormData();
form.set('file', new Blob(['Incident response\n\nWe notify affected customers within 72 hours of confirming a breach.'], { type: 'text/plain' }), 'ir.txt');
form.set('reviewBy', '2025-01-01');
const upload = await api('POST', `${W}/documents`, form);
check('upload document', upload.title === 'ir' && upload.stale === true);

for (let i = 0; i < 30; i++) {
  const { documents } = await api('GET', `${W}/documents`);
  if (documents.every((d) => d.status === 'ready')) break;
  if (documents.some((d) => d.status === 'failed')) throw new Error(JSON.stringify(documents));
  await sleep(500);
}
const detail = await api('GET', `${W}/documents/${doc.id}`);
check('ingested', detail.status === 'ready' && detail.chunks.length >= 3, `${detail.chunks.length} chunks`);

const search = await api('POST', `${W}/search`, { query: 'Is data encrypted at rest?' });
check('hybrid search', search.hits[0]?.heading === '3.2 Encryption', `top: ${search.hits[0]?.heading}`);

const q = await api('POST', `${W}/questionnaires`, {
  title: 'Contoso review',
  customer: 'Contoso',
  dueDate: null,
  sourceFormat: 'csv',
  columns: ['Section', 'Question', 'Answer'],
  mapping: { question: 'Question', section: 'Section', answer: 'Answer', yesNo: null, notes: null },
  items: [
    { section: 'Encryption', question: 'Is customer data encrypted at rest?', responseType: 'yes_no', row: { Section: 'Encryption', Question: 'Is customer data encrypted at rest?', Answer: '' } },
    { section: 'Access', question: 'How often is access to production reviewed?', responseType: 'text', row: { Section: 'Access', Question: 'How often is access to production reviewed?', Answer: '' } },
    { section: 'Certifications', question: 'Do you hold FedRAMP High authorization?', responseType: 'yes_no', row: { Section: 'Certifications', Question: 'Do you hold FedRAMP High authorization?', Answer: '' } },
    { section: 'Incidents', question: 'Do you notify customers of breaches within 72 hours?', responseType: 'yes_no', row: { Section: 'Incidents', Question: 'Do you notify customers of breaches within 72 hours?', Answer: '=cmd' } },
  ],
});
check('create questionnaire', q.total === 4 && q.counts.pending === 4);

// Open the live stream before starting the run.
const events = [];
const ctrl = new AbortController();
const streamDone = (async () => {
  const res = await fetch(`${BASE}${W}/questionnaires/${q.id}/stream`, { headers: { cookie }, signal: ctrl.signal });
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const frame = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const data = frame.split('\n').find((l) => l.startsWith('data: '));
        if (data) events.push(JSON.parse(data.slice(6)));
      }
    }
  } catch {}
})();
await sleep(300);
const run = await api('POST', `${W}/questionnaires/${q.id}/run`, {});
check('run started', run.queued === 4);

let full;
for (let i = 0; i < 60; i++) {
  full = await api('GET', `${W}/questionnaires/${q.id}`);
  if (full.status === 'review') break;
  await sleep(500);
}
await sleep(300);
ctrl.abort();
await streamDone;
check('run finished', full.status === 'review', full.status);
check('stream events', events.some((e) => e.type === 'item.step') && events.some((e) => e.type === 'run.finished'), `${events.length} events`);

const byQ = Object.fromEntries(full.items.map((it) => [it.question, it]));
const enc = byQ['Is customer data encrypted at rest?'];
check('grounded answer', enc.yesNo === 'yes' && enc.citations[0]?.verified && enc.citations[0]?.heading === '3.2 Encryption');
const fed = byQ['Do you hold FedRAMP High authorization?'];
check('abstains without evidence', fed.status === 'needs_review' && fed.flags.includes('abstained'));
const ir = byQ['Do you notify customers of breaches within 72 hours?'];
check('stale evidence flagged', ir.flags.includes('stale_evidence') && ir.status === 'needs_review');

const approved = await api('PATCH', `${W}/questionnaires/${q.id}/items/${enc.id}`, { status: 'approved' });
check('approve', approved.status === 'approved');
const { answers } = await api('GET', `${W}/answers`);
check('saved to library', answers.length === 1);

const edited = await api('PATCH', `${W}/questionnaires/${q.id}/items/${fed.id}`, { answer: 'No. We do not hold FedRAMP authorization.', yesNo: 'no' });
check('edit marks edited', edited.flags.includes('edited'));

const redraft = await api('POST', `${W}/questionnaires/${q.id}/items/${byQ['How often is access to production reviewed?'].id}/redraft`, { hint: 'Mention the security lead.' });
check('redraft', redraft.answer && redraft.citations.length > 0);

// A second questionnaire reuses the approved answer without a model call.
const q2 = await api('POST', `${W}/questionnaires`, {
  title: 'Second review',
  sourceFormat: 'paste',
  columns: ['Question'],
  mapping: { question: 'Question', section: null, answer: null, yesNo: null, notes: null },
  items: [{ section: null, question: 'Is customer data encrypted at rest?', responseType: 'yes_no', row: { Question: 'Is customer data encrypted at rest?' } }],
});
await api('POST', `${W}/questionnaires/${q2.id}/run`, {});
let reused;
for (let i = 0; i < 40; i++) {
  reused = (await api('GET', `${W}/questionnaires/${q2.id}`)).items[0];
  if (reused.status !== 'pending' && reused.status !== 'drafting') break;
  await sleep(400);
}
check('library reuse', reused.source === 'library' && reused.flags.includes('reused') && reused.costMicros === 0);

const csvRes = await api('GET', `${W}/questionnaires/${q.id}/export.csv`, null, { raw: true });
const csv = await csvRes.text();
check('export csv', csvRes.ok && csv.includes('Exhibit evidence') && csv.includes('3.2 Encryption'));

const bulk = await api('POST', `${W}/questionnaires/${q.id}/approve`, { minConfidence: 'medium' });
check('bulk approve', typeof bulk.approved === 'number');

const overview = await api('GET', `${W}/overview`);
check('overview', overview.documents.ready === 2 && overview.answers >= 1 && overview.usage.itemsReused >= 1);

const checkout = await api('POST', `${W}/billing/checkout`, { plan: 'starter' });
check('checkout url', checkout.url.includes('/api/billing/simulate'));
const sim = new URLSearchParams({ w: ws.id, plan: 'starter' });
const simRes = await api('POST', '/api/billing/simulate', null, { raw: true, headers: { 'content-type': 'application/x-www-form-urlencoded' } }).catch(() => null);
void simRes;
const pay = await fetch(`${BASE}/api/billing/simulate`, { method: 'POST', headers: { cookie, origin: BASE, 'content-type': 'application/x-www-form-urlencoded' }, body: sim, redirect: 'manual' });
check('simulated payment', pay.status === 303);
const after = await api('GET', `${W}`);
check('plan upgraded', after.plan === 'starter' && after.monthlyBudgetCents >= 1500);

const wh = await fetch(`${BASE}/api/billing/webhook`, { method: 'POST', body: '{}', headers: { 'webhook-id': 'x', 'webhook-timestamp': '1', 'webhook-signature': 'v1,bad' } });
check('webhook rejects bad signature', wh.status === 401 || wh.status === 503, String(wh.status));

const other = await api('POST', '/api/workspaces', { name: 'Other' });
const leak = await api('POST', `/api/w/${other.id}/search`, { query: 'encrypted at rest' });
check('tenant isolation', leak.hits.length === 0);

const demo = await api('POST', '/api/demo');
const demoDocs = await api('GET', `/api/w/${demo.workspaceId}/documents`);
check('demo workspace', demoDocs.documents.length === 7 && demoDocs.documents.every((d) => d.status === 'ready'));

const quality = await api('GET', '/api/quality');
check('quality report', typeof quality === 'object');

console.log(`\n${passed} checks passed`);
