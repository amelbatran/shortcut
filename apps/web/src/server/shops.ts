import { addDays, distanceKm, generateCombinedSlots, resolvePolicy, searchTerms, todayIn, type SearchShopsInput } from '@shortcut/core';
import { loadBarberAvailability } from './availability';
import { db, type Db } from './db';
import { notFound } from './errors';
import type { Barber, Service, Shop } from './types';
import { imageUrl } from './images';

export interface ShopCard {
  id: string;
  name: string;
  slug: string;
  city: string;
  addressLine: string;
  timezone: string;
  latitude: number | null;
  longitude: number | null;
  rating: number | null;
  reviewCount: number;
  minPriceCents: number | null;
  currency: string;
  distanceKm: number | null;
  nextFreeAt: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
}

/** Approved shops for the marketplace, filtered and sorted by distance when a location is given. */
export async function searchShops(input: Partial<SearchShopsInput> = {}, sql: Db = db()): Promise<ShopCard[]> {
  const terms = input.q ? searchTerms(input.q).map((w) => `%${w}%`) : null;
  const city = input.city ? input.city.toLowerCase() : null;
  const rows = await sql<(Omit<ShopCard, 'distanceKm' | 'nextFreeAt' | 'logoUrl' | 'coverUrl'> & { logoImageId: string | null; coverImageId: string | null })[]>`
    SELECT s.id, s.name, s.slug, s.city, s.address_line, s.timezone, s.latitude, s.longitude, s.currency, s.logo_image_id, s.cover_image_id,
      (SELECT round(avg(r.rating)::numeric, 1)::float FROM reviews r WHERE r.shop_id = s.id AND NOT r.hidden) AS rating,
      (SELECT count(*)::int FROM reviews r WHERE r.shop_id = s.id AND NOT r.hidden) AS review_count,
      (SELECT min(price_cents) FROM services sv WHERE sv.shop_id = s.id AND sv.active) AS min_price_cents
    FROM shops s
    WHERE s.status = 'approved'
      AND (${terms}::text[] IS NULL OR lower(s.name) LIKE ANY(${terms}::text[]) OR EXISTS (
        SELECT 1 FROM services sv WHERE sv.shop_id = s.id AND sv.active AND lower(sv.name) LIKE ANY(${terms}::text[])))
      AND (${city}::text IS NULL OR lower(s.city) = ${city})
    ORDER BY s.name
    LIMIT 200`;
  let cards: ShopCard[] = rows.map(({ logoImageId, coverImageId, ...r }) => ({
    ...r,
    logoUrl: imageUrl(logoImageId),
    coverUrl: imageUrl(coverImageId),
    distanceKm:
      input.lat != null && input.lng != null && r.latitude != null && r.longitude != null
        ? distanceKm(input.lat, input.lng, r.latitude, r.longitude)
        : null,
    nextFreeAt: null,
  }));
  if (input.maxPriceCents != null) cards = cards.filter((c) => c.minPriceCents != null && c.minPriceCents <= input.maxPriceCents!);
  if (input.lat != null) cards.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9));
  if (input.available) {
    // Free times decide which shops are in, so work them out before cutting the list.
    await Promise.all(cards.map(async (c) => (c.nextFreeAt = await nextFreeSlot(c.id, sql, new Date(), input.available))));
    return cards.filter((c) => c.nextFreeAt).slice(0, input.limit ?? 20);
  }
  cards = cards.slice(0, input.limit ?? 20);
  await Promise.all(cards.map(async (c) => (c.nextFreeAt = await nextFreeSlot(c.id, sql))));
  return cards;
}

export type AvailableOn = 'today' | 'tomorrow' | 'weekend';

/** Day offsets from today (0 = today) that a day filter covers. Weekend is the coming Friday and Saturday. */
export function daysFor(today: string, on?: AvailableOn): number[] {
  if (on === 'today') return [0];
  if (on === 'tomorrow') return [1];
  const all = [0, 1, 2, 3, 4, 5, 6];
  if (on !== 'weekend') return all;
  const dow = (d: number) => new Date(`${addDays(today, d)}T12:00:00Z`).getUTCDay(); // 5 Fri, 6 Sat
  const first = all.find((d) => dow(d) === 5 || dow(d) === 6)!;
  return dow(first) === 5 ? [first, first + 1] : [first];
}

/** Earliest bookable start for the shop's shortest service over the next week, or on the days `on` names. */
export async function nextFreeSlot(shopId: string, sql: Db = db(), now = new Date(), on?: AvailableOn): Promise<string | null> {
  const [ctx] = await sql<{ timezone: string; policy: Shop['policy']; serviceId: string; durationMin: number; bufferMin: number }[]>`
    SELECT s.timezone, s.policy, sv.id AS service_id, sv.duration_min, sv.buffer_min
    FROM shops s JOIN services sv ON sv.shop_id = s.id AND sv.active
    WHERE s.id = ${shopId} ORDER BY sv.duration_min, sv.price_cents LIMIT 1`;
  if (!ctx) return null;
  const policy = resolvePolicy(ctx.policy);
  const today = todayIn(ctx.timezone, now);
  for (const d of daysFor(today, on)) {
    if (d >= policy.bookingWindowDays) break;
    const date = addDays(today, d);
    const barbers = await loadBarberAvailability(sql, shopId, ctx.serviceId, date, ctx.timezone);
    const slots = generateCombinedSlots(
      { timezone: ctx.timezone, date, durationMin: ctx.durationMin, bufferMin: ctx.bufferMin, stepMin: policy.slotStepMinutes, now, minLeadMin: policy.minLeadMinutes, maxAdvanceDays: policy.bookingWindowDays },
      barbers,
    );
    if (slots[0]) return slots[0].startsAt;
  }
  return null;
}

export type PublicShop = ReturnType<typeof publicShop>;

export interface Storefront {
  shop: PublicShop;
  services: (Service & { imageUrl: string | null })[];
  barbers: (Omit<Barber, 'userId'> & { serviceIds: string[] })[];
  rating: number | null;
  reviewCount: number;
  reviews: { id: string; rating: number; comment: string; createdAt: Date; clientName: string }[];
  hours: { weekday: number; open: number; close: number }[];
}

/** Everything the public shop page shows. Only approved shops are public unless `includeUnapproved`. */
export async function getStorefront(slug: string, opts: { includeUnapproved?: boolean } = {}, sql: Db = db()): Promise<Storefront> {
  const [shop] = await sql<Shop[]>`SELECT * FROM shops WHERE slug = ${slug}`;
  if (!shop || (shop.status !== 'approved' && !opts.includeUnapproved)) throw notFound('This shop');
  return storefrontFor(shop, sql);
}

export async function getStorefrontById(id: string, sql: Db = db()): Promise<Storefront> {
  const [shop] = await sql<Shop[]>`SELECT * FROM shops WHERE id = ${id} AND status = 'approved'`;
  if (!shop) throw notFound('This shop');
  return storefrontFor(shop, sql);
}

async function storefrontFor(shop: Shop, sql: Db): Promise<Storefront> {
  const [services, barbers, links, summary, reviews, hours] = await Promise.all([
    sql<Service[]>`SELECT * FROM services WHERE shop_id = ${shop.id} AND active ORDER BY sort_order, name`,
    sql<Barber[]>`SELECT * FROM barbers WHERE shop_id = ${shop.id} AND active ORDER BY sort_order, display_name`,
    sql<{ barberId: string; serviceId: string }[]>`SELECT barber_id, service_id FROM barber_services WHERE shop_id = ${shop.id}`,
    sql<{ rating: number | null; count: number }[]>`
      SELECT round(avg(rating)::numeric, 1)::float AS rating, count(*)::int AS count FROM reviews WHERE shop_id = ${shop.id} AND NOT hidden`,
    sql<Storefront['reviews']>`
      SELECT r.id, r.rating, r.comment, r.created_at, coalesce(nullif(split_part(u.name, ' ', 1), ''), nullif(b.client_name, ''), 'Client') AS client_name
      FROM reviews r JOIN bookings b ON b.id = r.booking_id LEFT JOIN users u ON u.id = r.client_id
      WHERE r.shop_id = ${shop.id} AND NOT r.hidden AND r.comment <> ''
      ORDER BY r.created_at DESC LIMIT 20`,
    sql<{ weekday: number; open: number; close: number }[]>`
      SELECT wh.weekday, min(wh.start_min)::int AS open, max(wh.end_min)::int AS close
      FROM working_hours wh JOIN barbers b ON b.id = wh.barber_id AND b.active
      WHERE b.shop_id = ${shop.id} GROUP BY wh.weekday ORDER BY wh.weekday`,
  ]);
  return {
    shop: publicShop(shop),
    services: services.map((sv) => ({ ...sv, imageUrl: imageUrl(sv.imageId) })),
    barbers: barbers.map(({ userId: _u, ...b }) => ({ ...b, serviceIds: links.filter((l) => l.barberId === b.id).map((l) => l.serviceId) })),
    rating: summary[0]?.rating ?? null,
    reviewCount: summary[0]?.count ?? 0,
    reviews,
    hours,
  };
}

/** Public, client-safe view of a shop (no billing fields). */
export function publicShop(shop: Shop) {
  const { plan: _plan, statusReason: _r, approvedBy: _a, trialEndsAt: _t, monthlyFeeCents: _f, paidThrough: _p, ...rest } = shop;
  return { ...rest, policy: resolvePolicy(shop.policy), logoUrl: imageUrl(shop.logoImageId), coverUrl: imageUrl(shop.coverImageId) };
}
