export interface ShopPolicy {
  /** Clients may cancel or reschedule up to this many hours before the start. */
  cancelWindowHours: number;
  /** Minimum notice for a new booking, in minutes. */
  minLeadMinutes: number;
  /** How many days ahead clients may book. */
  bookingWindowDays: number;
  /** If false, new bookings wait for the shop to accept them. */
  autoConfirm: boolean;
  /** Granularity of offered start times, in minutes. */
  slotStepMinutes: number;
  /**
   * Online payment for bookings (needs an active gateway on the platform):
   * off, optional (pay now or at the shop), deposit (a share up front) or full.
   */
  onlinePayment: OnlinePayment;
  /** Share of the price paid up front when onlinePayment is 'deposit'. */
  depositPercent: number;
}

export type OnlinePayment = 'off' | 'optional' | 'deposit' | 'full';
export const ONLINE_PAYMENT_OPTIONS: readonly OnlinePayment[] = ['off', 'optional', 'deposit', 'full'];

export const DEFAULT_POLICY: ShopPolicy = {
  cancelWindowHours: 24,
  minLeadMinutes: 60,
  bookingWindowDays: 60,
  autoConfirm: true,
  slotStepMinutes: 15,
  onlinePayment: 'off',
  depositPercent: 30,
};

export function resolvePolicy(raw: Partial<ShopPolicy> | null | undefined): ShopPolicy {
  return { ...DEFAULT_POLICY, ...(raw ?? {}) };
}

/** Whether a client (not the shop) may still cancel or reschedule. */
export function clientCanChange(startsAt: Date, policy: ShopPolicy, now: Date = new Date()): boolean {
  return startsAt.getTime() - now.getTime() >= policy.cancelWindowHours * 3_600_000;
}
