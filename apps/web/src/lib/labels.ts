import type {
  Citation,
  Confidence,
  DocumentKind,
  DocumentStatus,
  ItemFlag,
  ItemStatus,
  ModelProfile,
  QuestionnaireStatus,
  YesNo,
} from '@exhibit/shared';

export const ITEM_STATUS: Record<ItemStatus, { label: string; stamp: string }> = {
  pending: { label: 'Pending', stamp: 'pending' },
  drafting: { label: 'Drafting', stamp: 'drafting' },
  drafted: { label: 'Drafted', stamp: 'drafted' },
  needs_review: { label: 'Needs review', stamp: 'review' },
  approved: { label: 'Approved', stamp: 'approved' },
  rejected: { label: 'Rejected', stamp: 'rejected' },
};

export const ITEM_STATUSES: ItemStatus[] = [
  'pending',
  'drafting',
  'drafted',
  'needs_review',
  'approved',
  'rejected',
];

export const QUESTIONNAIRE_STATUS: Record<QuestionnaireStatus, { label: string; stamp: string }> = {
  draft: { label: 'Not started', stamp: 'pending' },
  running: { label: 'Drafting', stamp: 'drafting' },
  paused: { label: 'Paused', stamp: 'review' },
  review: { label: 'In review', stamp: 'drafted' },
  done: { label: 'Done', stamp: 'approved' },
};

export const DOCUMENT_STATUS: Record<DocumentStatus, { label: string; stamp: string }> = {
  queued: { label: 'Queued', stamp: 'pending' },
  processing: { label: 'Processing', stamp: 'drafting' },
  ready: { label: 'Ready', stamp: 'approved' },
  failed: { label: 'Failed', stamp: 'rejected' },
};

export const DOCUMENT_KINDS: { value: DocumentKind; label: string; hint: string }[] = [
  { value: 'policy', label: 'Policy', hint: 'Information security, access control, incident response' },
  { value: 'report', label: 'Report', hint: 'SOC 2, ISO 27001 certificate, pentest summary' },
  { value: 'architecture', label: 'Architecture', hint: 'System diagrams, data flows, infrastructure' },
  { value: 'contract', label: 'Contract', hint: 'DPA, MSA, SLA, subprocessor list' },
  { value: 'other', label: 'Other', hint: 'Anything else your answers can lean on' },
];

export const kindLabel = (kind: DocumentKind) =>
  DOCUMENT_KINDS.find((k) => k.value === kind)?.label ?? 'Other';

export const CONFIDENCE: Record<Confidence, { label: string; hint: string }> = {
  high: { label: 'High', hint: 'Several verified quotes agree, and retrieval scored well.' },
  medium: { label: 'Medium', hint: 'Supported by evidence, but a reviewer should read the quote.' },
  low: { label: 'Low', hint: 'Thin or indirect evidence. Check before you approve.' },
};

export type FlagTone = 'warn' | 'bad' | 'good' | 'neutral';

export const FLAGS: Record<ItemFlag, { label: string; hint: string; tone: FlagTone }> = {
  abstained: {
    label: 'Abstained',
    hint: 'No evidence answered this question, so the agent did not guess. Add a document or answer it yourself.',
    tone: 'warn',
  },
  unsupported_claim: {
    label: 'Unsupported claim',
    hint: 'A quote the model cited was not found word for word in its source, so it was dropped.',
    tone: 'bad',
  },
  stale_evidence: {
    label: 'Stale evidence',
    hint: 'A cited document is past its review-by date. Confirm it is still true.',
    tone: 'warn',
  },
  low_retrieval: {
    label: 'Low retrieval',
    hint: 'Nothing in your evidence library scored well for this question.',
    tone: 'warn',
  },
  reused: {
    label: 'Reused',
    hint: 'Answered from your approved answer library. No model call, no cost.',
    tone: 'good',
  },
  budget_exceeded: {
    label: 'Budget reached',
    hint: 'The monthly AI budget ran out before this item. Raise it in settings to continue.',
    tone: 'bad',
  },
  edited: {
    label: 'Edited',
    hint: 'A reviewer changed the drafted answer.',
    tone: 'neutral',
  },
};

export const ALL_FLAGS = Object.keys(FLAGS) as ItemFlag[];

export const YES_NO: Record<YesNo, string> = {
  yes: 'Yes',
  no: 'No',
  partial: 'Partial',
  na: 'N/A',
};

export const MODEL_PROFILES: { value: ModelProfile; label: string; desc: string }[] = [
  {
    value: 'economy',
    label: 'Economy',
    desc: 'A small, fast model for every question. Cheapest; best for short yes/no sheets.',
  },
  {
    value: 'balanced',
    label: 'Balanced',
    desc: 'Small model first; questions with weak evidence or long answers are routed to a larger model.',
  },
  {
    value: 'quality',
    label: 'Quality',
    desc: 'The larger model for every question. Best wording on narrative answers; costs the most.',
  },
];

/**
 * Exhibit letters: each document gets a letter in the order it is first
 * cited (A, B, … Z, AA), so "Exhibit B" means the same file everywhere on a
 * screen. The number after it counts the quote within one answer.
 */
export function exhibitLetters(citationLists: Citation[][]): Map<string, string> {
  const map = new Map<string, string>();
  for (const list of citationLists) {
    for (const c of list) {
      if (!map.has(c.documentId)) map.set(c.documentId, letterFor(map.size));
    }
  }
  return map;
}

function letterFor(index: number): string {
  let n = index;
  let s = '';
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

export function exhibitLabel(letter: string | undefined, index: number): string {
  return `Exhibit ${letter ?? '?'}-${String(index + 1).padStart(2, '0')}`;
}
