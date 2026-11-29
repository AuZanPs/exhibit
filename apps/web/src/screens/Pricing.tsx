import { Link } from 'react-router';
import { Button } from '@/components/Button';
import { button } from '@/components/button-variants';
import { CheckIcon } from '@/components/icons';
import { PageHead } from '@/components/PageHead';
import { InlineError } from '@/components/States';
import { useMe, usePageTitle } from '@/lib/hooks';
import { PLAN_LIST, planFeatures } from '@/lib/plans';
import { useCheckout } from '@/lib/queries';

export function Pricing() {
  usePageTitle('Pricing');
  const me = useMe();
  const owned = me.data?.workspaces.find((w) => w.role === 'owner') ?? null;
  const checkout = useCheckout(owned?.id ?? null);

  return (
    <div className="page-col">
      <PageHead
        eyebrow="Pricing"
        title="Simple plans. A hard cap on AI spend."
        lede="Every plan includes verified citations, the answer library and CSV/XLSX export. The monthly AI budget is a ceiling you can lower at any time."
      />
      <div className="plans">
        {PLAN_LIST.map((plan) => {
          const current = owned?.plan === plan.id;
          return (
            <section key={plan.id} className="plan" data-featured={plan.id === 'starter'} aria-labelledby={`plan-${plan.id}`}>
              <div>
                <p className="label-mono" id={`plan-${plan.id}`}>
                  {plan.name}
                </p>
                <p className="plan__price mt-3">
                  ${plan.priceUsdMonthly}
                  <small>per month</small>
                </p>
                <p className="mt-3 text-sm text-muted-foreground">{plan.blurb}</p>
              </div>
              <ul className="plan__list">
                {planFeatures(plan).map((f) => (
                  <li key={f}>
                    <CheckIcon size={16} />
                    {f}
                  </li>
                ))}
              </ul>
              <div className="mt-auto">
                {!me.data ? (
                  <Link to="/signup" className={button({ variant: plan.id === 'starter' ? 'primary' : 'outline', block: true })}>
                    {plan.id === 'free' ? 'Start free' : `Start with ${plan.name}`}
                  </Link>
                ) : current ? (
                  <Button block disabled>
                    Current plan
                  </Button>
                ) : plan.id === 'free' ? (
                  <Link to="/app" className={button({ variant: 'outline', block: true })}>
                    Open Exhibit
                  </Link>
                ) : owned ? (
                  <Button
                    block
                    variant={plan.id === 'starter' ? 'primary' : 'outline'}
                    pending={checkout.isPending && checkout.variables === plan.id}
                    onClick={() => checkout.mutate(plan.id as 'starter' | 'team')}
                  >
                    Upgrade to {plan.name}
                  </Button>
                ) : (
                  <Link to="/onboarding" className={button({ variant: 'outline', block: true })}>
                    Create a workspace first
                  </Link>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <div className="mt-4">
        <InlineError error={checkout.error} />
      </div>
      <p className="mt-8 text-sm text-muted-foreground">
        Prices in US dollars, billed monthly. Cancel any time from workspace settings.
      </p>
    </div>
  );
}
