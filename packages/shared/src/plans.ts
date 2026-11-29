import type { PlanId } from './types';

export type Plan = {
  id: PlanId;
  name: string;
  priceUsdMonthly: number;
  questionnairesPerMonth: number | null; // null = unlimited
  documents: number;
  members: number;
  /** Default monthly AI budget for the plan, in US cents. */
  aiBudgetCents: number;
  blurb: string;
};

/**
 * Plans are priced for teams of 10 to 50 people: the tools that do this today
 * start near $10,000 a year. The AI budget is a hard cap the workspace owner
 * can lower; it is what stops a 900-row questionnaire from running up a bill.
 */
export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: 'free',
    name: 'Free',
    priceUsdMonthly: 0,
    questionnairesPerMonth: 2,
    documents: 15,
    members: 2,
    aiBudgetCents: 100,
    blurb: 'Try it on your next security review.',
  },
  starter: {
    id: 'starter',
    name: 'Starter',
    priceUsdMonthly: 49,
    questionnairesPerMonth: 10,
    documents: 100,
    members: 5,
    aiBudgetCents: 1500,
    blurb: 'For a founder or first security hire answering a few reviews a month.',
  },
  team: {
    id: 'team',
    name: 'Team',
    priceUsdMonthly: 149,
    questionnairesPerMonth: null,
    documents: 500,
    members: 15,
    aiBudgetCents: 6000,
    blurb: 'For sales and security teams with reviews every week.',
  },
};

export const planFor = (id: string | null | undefined): Plan =>
  PLANS[(id as PlanId) in PLANS ? (id as PlanId) : 'free'];
