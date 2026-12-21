import type { ShopPolicy } from './policy';

export type GatewayId = 'paymob' | 'kashier' | 'geidea';
export const GATEWAYS: readonly GatewayId[] = ['paymob', 'kashier', 'geidea'];
export const GATEWAY_NAMES: Record<GatewayId, string> = { paymob: 'Paymob', kashier: 'Kashier', geidea: 'Geidea' };

/** Minutes a slot stays held while the client pays. */
export const PAYMENT_HOLD_MINUTES = 15;

/**
 * What a client must pay online to book, in minor units. Zero means nothing up
 * front (pay at the shop, or pay online by choice when the shop allows it).
 */
export function requiredOnlineCents(priceCents: number, policy: Pick<ShopPolicy, 'onlinePayment' | 'depositPercent'>): number {
  if (priceCents <= 0) return 0;
  if (policy.onlinePayment === 'full') return priceCents;
  if (policy.onlinePayment === 'deposit') {
    const pct = Math.min(100, Math.max(1, Math.round(policy.depositPercent)));
    // Round up to a whole pound so the amount reads cleanly.
    return Math.min(priceCents, Math.max(100, Math.ceil((priceCents * pct) / 100 / 100) * 100));
  }
  return 0;
}

/** Whether the client may pay online at all for this shop. */
export function canPayOnline(policy: Pick<ShopPolicy, 'onlinePayment'>): boolean {
  return policy.onlinePayment !== 'off';
}

/** What is left to pay at the shop. */
export function dueAtShopCents(priceCents: number, paidCents: number): number {
  return Math.max(0, priceCents - paidCents);
}
