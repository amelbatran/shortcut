import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createI18n } from '@shortcut/core';
import { currentLocale } from './i18n';

const BASE = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const TOKEN_KEY = 'shortcut.session';

let token: string | null = null;

/** SecureStore on devices; localStorage on web (development only). */
export const tokenStore = {
  async load() {
    token = Platform.OS === 'web' ? globalThis.localStorage?.getItem(TOKEN_KEY) ?? null : await SecureStore.getItemAsync(TOKEN_KEY);
    return token;
  },
  async save(value: string | null) {
    token = value;
    if (Platform.OS === 'web') {
      if (value) globalThis.localStorage?.setItem(TOKEN_KEY, value);
      else globalThis.localStorage?.removeItem(TOKEN_KEY);
    } else if (value) await SecureStore.setItemAsync(TOKEN_KEY, value);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  },
};

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: opts.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        'X-Client': 'mobile',
        'Accept-Language': currentLocale(),
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      credentials: 'omit',
    });
  } catch {
    throw new ApiError(createI18n(currentLocale()).t('Cannot reach Shortcut. Check your connection.'), 0);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(json?.error?.message ?? `Request failed (${res.status})`, res.status, json?.error?.code);
  return json as T;
}

/* Response shapes (dates arrive as ISO strings). */

export interface User { id: string; phone: string; name: string; email: string | null; isPlatformAdmin: boolean; smsOptIn: boolean; locale: 'ar' | 'en' }
export interface Membership { shopId: string; role: 'owner' | 'manager' | 'barber'; barberId: string | null; shopName: string; shopSlug: string; shopStatus: string }
export interface ShopCard { id: string; name: string; slug: string; city: string; timezone: string; rating: number | null; reviewCount: number; minPriceCents: number | null; currency: string; distanceKm: number | null; nextFreeAt: string | null }
export interface Service { id: string; name: string; description: string; durationMin: number; priceCents: number }
export interface Barber { id: string; displayName: string; bio: string; serviceIds: string[] }
export interface Policy { cancelWindowHours: number; minLeadMinutes: number; bookingWindowDays: number; autoConfirm: boolean; slotStepMinutes: number; onlinePayment?: 'off' | 'optional' | 'deposit' | 'full'; depositPercent?: number }
export interface Storefront {
  shop: { id: string; name: string; slug: string; description: string; addressLine: string; city: string; timezone: string; phone: string; currency: string; policy: Policy };
  services: Service[];
  barbers: Barber[];
  /** Whether the platform takes online payments right now. */
  onlinePayments?: boolean;
  rating: number | null;
  reviewCount: number;
  reviews: { id: string; rating: number; comment: string; clientName: string }[];
  hours: { weekday: number; open: number; close: number }[];
  isFavorite: boolean;
}
export interface Slot { startsAt: string; endsAt: string; barberIds: string[] }
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'declined' | 'completed' | 'no_show';
export interface Booking {
  id: string; shopId: string; barberId: string; serviceId: string; clientName: string; clientPhone: string;
  startsAt: string; endsAt: string; status: BookingStatus; source: string; priceCents: number; currency: string; notes: string; statusReason: string;
  shopName: string; shopSlug: string; shopTimezone: string; shopAddress: string; barberName: string; serviceName: string; durationMin: number; hasReview: boolean;
  paymentStatus?: 'none' | 'awaiting' | 'paid' | 'refunded'; paidCents?: number; holdExpiresAt?: string | null; checkoutUrl?: string;
}
export interface BookingPayment { holdAmountCents: number; refundedCents: number; canPayAhead: boolean }
