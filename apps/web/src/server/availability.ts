import {
  addDays,
  generateCombinedSlots,
  localDayStart,
  resolvePolicy,
  type BarberAvailabilityInput,
  type CombinedSlot,
} from '@shortcut/core';
import { db, type Db } from './db';
import { AppError, notFound } from './errors';
import type { Service, Shop } from './types';

const fmtClock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Loads hours, exceptions and existing bookings for every active barber who
 * offers the service, for one local date. `excludeBookingId` frees the time of
 * a booking being rescheduled.
 */
export async function loadBarberAvailability(
  sql: Db,
  shopId: string,
  serviceId: string,
  date: string,
  timezone: string,
  opts: { barberId?: string; excludeBookingId?: string } = {},
): Promise<BarberAvailabilityInput[]> {
  const from = localDayStart(addDays(date, -1), timezone).toJSDate();
  const to = localDayStart(addDays(date, 2), timezone).toJSDate();
  const barbers = await sql<{ id: string }[]>`
    SELECT b.id FROM barbers b JOIN barber_services bs ON bs.barber_id = b.id AND bs.service_id = ${serviceId}
    WHERE b.shop_id = ${shopId} AND b.active AND (${opts.barberId ?? null}::uuid IS NULL OR b.id = ${opts.barberId ?? null})
    ORDER BY b.sort_order`;
  if (!barbers.length) return [];
  const ids = barbers.map((b) => b.id);
  const [hours, exceptions, busy] = await Promise.all([
    sql<{ barberId: string; weekday: number; startMin: number; endMin: number }[]>`
      SELECT barber_id, weekday, start_min, end_min FROM working_hours WHERE barber_id = ANY(${ids})`,
    sql<{ barberId: string; startsAt: Date; endsAt: Date; kind: 'time_off' | 'extra_hours' }[]>`
      SELECT barber_id, starts_at, ends_at, kind FROM availability_exceptions
      WHERE barber_id = ANY(${ids}) AND starts_at < ${to} AND ends_at > ${from}`,
    // The person's bookings at every shop count, not only this shop's.
    sql<{ barberId: string; startsAt: Date; blockedUntil: Date; here: boolean }[]>`
      SELECT b.id AS barber_id, bk.starts_at, bk.blocked_until, bk.shop_id = b.shop_id AS here
      FROM barbers b JOIN bookings bk
        ON bk.barber_id = b.id OR (b.user_id IS NOT NULL AND bk.barber_user_id = b.user_id)
      WHERE b.id = ANY(${ids}) AND bk.status IN ('pending', 'confirmed')
        AND bk.starts_at < ${to} AND bk.blocked_until > ${from}
        AND (${opts.excludeBookingId ?? null}::uuid IS NULL OR bk.id <> ${opts.excludeBookingId ?? null})`,
  ]);
  return ids.map((id) => ({
    barberId: id,
    workingHours: hours.filter((h) => h.barberId === id).map((h) => ({ weekday: h.weekday, start: fmtClock(h.startMin), end: fmtClock(h.endMin) })),
    exceptions: exceptions.filter((e) => e.barberId === id),
    busy: busy.filter((b) => b.barberId === id),
    bookingsThatDay: busy.filter((b) => b.barberId === id && b.here).length,
  }));
}

export interface AvailabilityResult {
  timezone: string;
  date: string;
  service: Pick<Service, 'id' | 'name' | 'durationMin' | 'priceCents'>;
  slots: CombinedSlot[];
}

export async function getAvailability(
  input: { shopId: string; serviceId: string; date: string; barberId?: string; excludeBookingId?: string; now?: Date },
  sql: Db = db(),
): Promise<AvailabilityResult> {
  const [shop] = await sql<Pick<Shop, 'id' | 'timezone' | 'policy' | 'status'>[]>`
    SELECT id, timezone, policy, status FROM shops WHERE id = ${input.shopId}`;
  if (!shop || shop.status !== 'approved') throw notFound('This shop');
  const [service] = await sql<Service[]>`SELECT * FROM services WHERE id = ${input.serviceId} AND shop_id = ${shop.id} AND active`;
  if (!service) throw notFound('This service');
  if (input.barberId) {
    const ok = await sql`SELECT 1 FROM barber_services bs JOIN barbers b ON b.id = bs.barber_id
      WHERE bs.barber_id = ${input.barberId} AND bs.service_id = ${service.id} AND b.active AND b.shop_id = ${shop.id}`;
    if (!ok.length) throw new AppError('bad_request', 'That barber does not offer this service.');
  }
  const policy = resolvePolicy(shop.policy);
  const barbers = await loadBarberAvailability(sql, shop.id, service.id, input.date, shop.timezone, {
    barberId: input.barberId,
    excludeBookingId: input.excludeBookingId,
  });
  const slots = generateCombinedSlots(
    {
      timezone: shop.timezone,
      date: input.date,
      durationMin: service.durationMin,
      bufferMin: service.bufferMin,
      stepMin: policy.slotStepMinutes,
      now: input.now ?? new Date(),
      minLeadMin: policy.minLeadMinutes,
      maxAdvanceDays: policy.bookingWindowDays,
    },
    barbers,
  );
  return {
    timezone: shop.timezone,
    date: input.date,
    service: { id: service.id, name: service.name, durationMin: service.durationMin, priceCents: service.priceCents },
    slots,
  };
}
