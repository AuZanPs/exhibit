import { useEffect, useState, type FormEvent } from 'react';
import type { ModelProfile } from '@exhibit/shared';
import { PLANS } from '@exhibit/shared';
import { Button } from '@/components/Button';
import { TextAreaField, TextField } from '@/components/Field';
import { PageHead } from '@/components/PageHead';
import { BarChart } from '@/components/BarChart';
import { ErrorState, InlineError, SkeletonCards } from '@/components/States';
import { useToast } from '@/components/Toast';
import { formatDate, formatMicros, formatShortDate } from '@/lib/format';
import { usePageTitle } from '@/lib/hooks';
import { MODEL_PROFILES } from '@/lib/labels';
import { useBilling, useCheckout, useUpdateWorkspace, useUsage, useWorkspace } from '@/lib/queries';
import { useWs } from '@/lib/workspace';

export function Settings() {
  usePageTitle('Settings');
  const { wid, isOwner } = useWs();
  const ws = useWorkspace(wid);
  const save = useUpdateWorkspace(wid);
  const usage = useUsage(wid);
  const billing = useBilling(wid, isOwner);
  const checkout = useCheckout(wid);
  const toast = useToast();
  const [name, setName] = useState('');
  const [profile, setProfile] = useState('');
  const [model, setModel] = useState<ModelProfile>('balanced');
  const [budget, setBudget] = useState('0');
  const [threshold, setThreshold] = useState(0.92);

  useEffect(() => {
    if (!ws.data) return;
    setName(ws.data.name);
    setProfile(ws.data.companyProfile);
    setModel(ws.data.modelProfile);
    setBudget(String(ws.data.monthlyBudgetCents / 100));
    setThreshold(ws.data.reuseThreshold);
  }, [ws.data]);

  if (ws.isPending) return <SkeletonCards count={3} />;
  if (ws.isError) return <ErrorState error={ws.error} onRetry={() => void ws.refetch()} />;

  function submit(e: FormEvent) {
    e.preventDefault();
    const cents = Math.round(Number(budget) * 100);
    save.mutate(
      { name: name.trim(), companyProfile: profile.trim(), modelProfile: model, monthlyBudgetCents: Number.isFinite(cents) ? cents : 0, reuseThreshold: threshold },
      { onSuccess: () => toast('Settings saved') },
    );
  }

  return (
    <>
      <PageHead eyebrow="Settings" title="Workspace settings" lede={isOwner ? undefined : 'Only the workspace owner can change settings.'} />
      <form className="panel" onSubmit={submit}>
        <fieldset disabled={!isOwner} className="panel__body m-0 flex flex-col gap-5 border-0 p-5">
          <TextField label="Workspace name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          <TextAreaField label="Company profile" value={profile} onChange={(e) => setProfile(e.target.value)} rows={4} maxLength={2000} hint="Given to the AI as context for every answer." />
          <div className="field">
            <span className="field__label">Model profile</span>
            <div className="choice-grid">
              {MODEL_PROFILES.map((p) => (
                <label key={p.value} className="choice">
                  <input type="radio" name="model" checked={model === p.value} onChange={() => setModel(p.value)} />
                  <span><span className="choice__title">{p.label}</span><span className="choice__desc">{p.desc}</span></span>
                </label>
              ))}
            </div>
          </div>
          <label className="field max-w-[240px]">
            <span className="field__label">Monthly AI budget (USD)</span>
            <span className="money-input"><span>$</span><input className="input" type="number" min={0} max={10000} step={1} value={budget} onChange={(e) => setBudget(e.target.value)} /></span>
          </label>
          <label className="field">
            <span className="field__label">Reuse threshold · <span className="mono">{threshold.toFixed(2)}</span></span>
            <input className="range" type="range" min={0.8} max={0.99} step={0.01} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} />
            <span className="field__hint">How similar a new question must be to an approved answer before it is reused without a model call. Higher is stricter.</span>
          </label>
          <InlineError error={save.error} />
          <div><Button type="submit" variant="primary" pending={save.isPending}>Save settings</Button></div>
        </fieldset>
      </form>

      {isOwner ? (
        <section className="panel mt-6">
          <div className="panel__head">
            <h2 className="panel__title">Plan and billing</h2>
            {billing.data?.testMode ? <span className="badge badge--signal">Test mode</span> : null}
          </div>
          <div className="panel__body flex flex-col gap-4">
            {billing.data ? (
              <p>
                {PLANS[billing.data.plan].name} plan · {billing.data.status}
                {billing.data.renewsAt ? ` · renews ${formatDate(billing.data.renewsAt)}` : ''}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {(['starter', 'team'] as const).filter((p) => billing.data?.plan !== p).map((p) => (
                <Button key={p} pending={checkout.isPending && checkout.variables === p} onClick={() => checkout.mutate(p)}>
                  Upgrade to {PLANS[p].name} · ${PLANS[p].priceUsdMonthly}/mo
                </Button>
              ))}
            </div>
            <InlineError error={checkout.error ?? billing.error} />
          </div>
        </section>
      ) : null}

      <section id="usage" className="panel mt-6">
        <div className="panel__head"><h2 className="panel__title">Usage this month</h2></div>
        <div className="panel__body">
          {usage.data ? (
            <>
              <BarChart label="AI cost by day" bars={usage.data.byDay.map((d) => ({ key: d.day, label: formatShortDate(d.day), value: d.costMicros, display: formatMicros(d.costMicros) }))} />
              <table className="ruled mt-4">
                <thead><tr><th>Model</th><th className="num">Calls</th><th className="num">Cost</th></tr></thead>
                <tbody>
                  {usage.data.byModel.map((m) => <tr key={m.model}><td className="mono text-[13px]">{m.model}</td><td className="num">{m.calls}</td><td className="num">{formatMicros(m.costMicros)}</td></tr>)}
                </tbody>
              </table>
            </>
          ) : usage.isError ? <InlineError error={usage.error} /> : <SkeletonCards count={1} />}
        </div>
      </section>

      <section className="panel mt-6">
        <div className="panel__head"><h2 className="panel__title">Danger zone</h2></div>
        <div className="panel__body flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted-foreground">Deleting a workspace removes its evidence, questionnaires and answers. Contact support to delete.</p>
          <Button variant="danger" disabled>Delete workspace</Button>
        </div>
      </section>
    </>
  );
}
