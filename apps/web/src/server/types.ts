import type { BookingStatus, ShopPolicy, ShopRole } from '@shortcut/core';

export interface User {
  id: string;
  phone: string;
  email: string | null;
  name: string;
  isPlatformAdmin: boolean;
  smsOptIn: boolean;
  locale: 'ar' | 'en';
  createdAt: Date;
}

export type ShopStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface Shop {
  id: string;
  name: string;
  slug: string;
  description: string;
  logoImageId: string | null;
  coverImageId: string | null;
  addressLine: string;
  city: string;
  postalCode: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  timezone: string;
  phone: string;
  currency: string;
  status: ShopStatus;
  statusReason: string;
  policy: Partial<ShopPolicy>;
  plan: string;
  createdAt: Date;
  approvedAt: Date | null;
  approvedBy: string | null;
  trialEndsAt: Date | null;
  monthlyFeeCents: number;
  /** Last day covered by a recorded payment, as YYYY-MM-DD. */
  paidThrough: string | null;
}

export interface Service {
  imageId: string | null;
  id: string;
  shopId: string;
  name: string;
  description: string;
  durationMin: number;
  bufferMin: number;
  priceCents: number;
  active: boolean;
  sortOrder: number;
}

export interface Barber {
  id: string;
  shopId: string;
  userId: string | null;
  displayName: string;
  bio: string;
  active: boolean;
  sortOrder: number;
}

export interface Booking {
  id: string;
  shopId: string;
  barberId: string;
  serviceId: string;
  clientId: string | null;
  clientName: string;
  clientPhone: string;
  startsAt: Date;
  endsAt: Date;
  blockedUntil: Date;
  status: BookingStatus;
  source: 'app' | 'web' | 'walk_in' | 'phone' | 'manual';
  priceCents: number;
  currency: string;
  notes: string;
  statusReason: string;
  cancelledBy: 'client' | 'shop' | null;
  /** Online payment: none, awaiting (slot held until holdExpiresAt), paid or refunded. */
  paymentStatus: 'none' | 'awaiting' | 'paid' | 'refunded';
  paidCents: number;
  holdExpiresAt: Date | null;
  statusAfterPayment: 'pending' | 'confirmed' | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A booking joined with the names people need to read it. */
export interface BookingView extends Booking {
  shopName: string;
  shopSlug: string;
  shopTimezone: string;
  shopAddress: string;
  barberName: string;
  serviceName: string;
  durationMin: number;
  hasReview: boolean;
}

export interface Membership {
  shopId: string;
  role: ShopRole;
  /** The barber profile this user has in the shop, if any. */
  barberId: string | null;
}
