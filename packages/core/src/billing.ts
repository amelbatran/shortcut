import { DateTime } from 'luxon';

/** Shops use Shortcut free for this many months after approval. */
export const TRIAL_MONTHS = 3;
/** Days after the paid period ends before a shop counts as overdue. */
export const GRACE_DAYS = 14;

export type BillingState = 'not_started' | 'trial' | 'paid' | 'due' | 'overdue';

export interface BillingInput {
  trialEndsAt: Date | null;
  /** Last day covered by a recorded payment (ISO date or Date at UTC midnight). */
  paidThrough: string | Date | null;
}

const isoDate = (d: string | Date) => (typeof d === 'string' ? d.slice(0, 10) : DateTime.fromJSDate(d, { zone: 'utc' }).toISODate()!);

/** The moment the shop's free or paid time runs out. */
export function coveredUntil(b: BillingInput): Date | null {
  if (!b.trialEndsAt) return null;
  const paidEnd = b.paidThrough ? DateTime.fromISO(isoDate(b.paidThrough), { zone: 'utc' }).plus({ days: 1 }).toJSDate() : null;
  return paidEnd && paidEnd > b.trialEndsAt ? paidEnd : b.trialEndsAt;
}

export function billingState(b: BillingInput, now = new Date()): BillingState {
  const until = coveredUntil(b);
  if (!until || !b.trialEndsAt) return 'not_started';
  if (now < until) return now < b.trialEndsAt ? 'trial' : 'paid';
  return now.getTime() - until.getTime() < GRACE_DAYS * 86_400_000 ? 'due' : 'overdue';
}

export function trialEnd(approvedAt: Date): Date {
  return DateTime.fromJSDate(approvedAt, { zone: 'utc' }).plus({ months: TRIAL_MONTHS }).toJSDate();
}

/**
 * The period a payment covers: one or more months starting the day after the
 * current paid period (or the trial) ends. A late payment does not skip months.
 */
export function nextPeriod(b: BillingInput, months = 1): { start: string; end: string } {
  const until = coveredUntil(b);
  if (!until) throw new Error('Billing has not started for this shop');
  const start = DateTime.fromJSDate(until, { zone: 'utc' }).startOf('day');
  return { start: start.toISODate()!, end: start.plus({ months }).minus({ days: 1 }).toISODate()! };
}
