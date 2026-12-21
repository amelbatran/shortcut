import { describe, expect, it } from 'vitest';
import { dueAtShopCents, requiredOnlineCents } from '../src/payments';

describe('online payment amounts', () => {
  it('asks nothing up front when payment is off or optional', () => {
    expect(requiredOnlineCents(15000, { onlinePayment: 'off', depositPercent: 30 })).toBe(0);
    expect(requiredOnlineCents(15000, { onlinePayment: 'optional', depositPercent: 30 })).toBe(0);
  });
  it('takes the full price, or a deposit rounded up to a whole pound', () => {
    expect(requiredOnlineCents(15000, { onlinePayment: 'full', depositPercent: 30 })).toBe(15000);
    expect(requiredOnlineCents(15000, { onlinePayment: 'deposit', depositPercent: 30 })).toBe(4500);
    expect(requiredOnlineCents(13000, { onlinePayment: 'deposit', depositPercent: 25 })).toBe(3300);
    expect(requiredOnlineCents(200, { onlinePayment: 'deposit', depositPercent: 10 })).toBe(100);
    expect(requiredOnlineCents(0, { onlinePayment: 'full', depositPercent: 30 })).toBe(0);
  });
  it('works out what is left to pay at the shop', () => {
    expect(dueAtShopCents(15000, 4500)).toBe(10500);
    expect(dueAtShopCents(15000, 15000)).toBe(0);
  });
});
