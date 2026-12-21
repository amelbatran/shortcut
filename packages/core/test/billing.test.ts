import { describe, expect, it } from 'vitest';
import { billingState, nextPeriod, trialEnd } from '../src/billing';

const approved = new Date('2027-01-10T09:00:00Z');
const trial = trialEnd(approved);

describe('shop billing', () => {
  it('gives three months free from approval', () => {
    expect(trial.toISOString()).toBe('2027-04-10T09:00:00.000Z');
    expect(billingState({ trialEndsAt: null, paidThrough: null })).toBe('not_started');
    expect(billingState({ trialEndsAt: trial, paidThrough: null }, new Date('2027-03-01'))).toBe('trial');
  });

  it('is due after the trial, then overdue after the grace period', () => {
    expect(billingState({ trialEndsAt: trial, paidThrough: null }, new Date('2027-04-15'))).toBe('due');
    expect(billingState({ trialEndsAt: trial, paidThrough: null }, new Date('2027-05-01'))).toBe('overdue');
  });

  it('a payment covers the next month without skipping any', () => {
    const p = nextPeriod({ trialEndsAt: trial, paidThrough: null });
    expect(p).toEqual({ start: '2027-04-10', end: '2027-05-09' });
    expect(billingState({ trialEndsAt: trial, paidThrough: p.end }, new Date('2027-05-09T20:00:00Z'))).toBe('paid');
    expect(billingState({ trialEndsAt: trial, paidThrough: p.end }, new Date('2027-05-11'))).toBe('due');
    // Paying late still starts where the last period ended.
    expect(nextPeriod({ trialEndsAt: trial, paidThrough: p.end }, 2)).toEqual({ start: '2027-05-10', end: '2027-07-09' });
  });
});
