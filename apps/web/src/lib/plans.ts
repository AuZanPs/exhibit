import { PLANS, type Plan } from '@exhibit/shared';
import { formatCents, formatNumber } from './format';

export const PLAN_LIST: Plan[] = [PLANS.free, PLANS.starter, PLANS.team];

/** What a plan includes, in the order a buyer reads it. */
export function planFeatures(plan: Plan): string[] {
  return [
    plan.questionnairesPerMonth == null
      ? 'Unlimited questionnaires'
      : `${formatNumber(plan.questionnairesPerMonth)} questionnaires a month`,
    `${formatNumber(plan.documents)} evidence documents`,
    `${formatNumber(plan.members)} team ${plan.members === 1 ? 'member' : 'members'}`,
    `${formatCents(plan.aiBudgetCents)} monthly AI budget included`,
    'Verified citations on every answer',
    'Answer library with automatic reuse',
    plan.id === 'free' ? 'CSV and XLSX import and export' : 'Priority email support',
  ];
}
