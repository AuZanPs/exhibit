import { createId } from '@paralleldrive/cuid2';

export const newId = () => createId();

/** First instant of the current UTC month, in ms. */
export function monthStart(now = new Date()): number {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
}

export const today = (now = new Date()) => now.toISOString().slice(0, 10);
