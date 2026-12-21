import {
  assertTransition,
  clientCanChange,
  generateCombinedSlots,
  PAYMENT_HOLD_MINUTES,
  pickBarber,
  requiredOnlineCents,
  resolvePolicy,
  todayIn,
  type BookingStatus,
  type CreateBookingInput,
  type ManualBookingInput,
} from '@shortcut/core';
import { DateTime } from 'luxon';
import { requireShopAccess, requireUser } from './access';
import { loadBarberAvailability } from './availability';
import { db, type Db } from './db';
import { AppError, forbidden, isOverlapError, notFound } from './errors';
import { queueBookingNotifications, type BookingEvent } from './notifications';
import type { Booking, BookingView, Service, Shop, User } from './types';
import { getActiveGateway } from './payments/settings';
import { refundBooking, startBookingPayment } from './payments/service';

const MAX_UPCOMING_PER_CLIENT = 5;

const slotTaken = () => new AppError('slot_taken', 'Sorry, that time was just taken. Pick another one.');

const VIEW = (sql: Db) => sql`
  SELECT bk.*, s.name AS shop_name, s.slug AS shop_slug, s.timezone AS shop_timezone,
    s.address_line || ', ' || s.city AS shop_address,
    br.display_name AS barber_name, sv.name AS service_name, sv.duration_min,
    EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = bk.id) AS has_review
  FROM bookings bk
  JOIN shops s ON s.id = bk.shop_id
  JOIN barbers br ON br.id = bk.barber_id
  JOIN services sv ON sv.id = bk.service_id`;

export async function getBookingView(sql: Db, id: string): Promise<BookingView | null> {
  const [row] = await sql<BookingView[]>`${VIEW(sql)} WHERE bk.id = ${id}`;
  return row ?? null;
}

interface PlaceInput {
  shop: Shop;
  service: Service;
  barberId?: string;
  startsAt: Date;
  excludeBookingId?: string;
  /** Shops can book walk-ins at any free time, ignoring notice and window rules. */
  ignoreClientRules?: boolean;
  now?: Date;
}

/** Re-runs the slot engine for the requested time and returns the barber to book. */
async function chooseBarber(sql: Db, p: PlaceInput): Promise<string> {
  const policy = resolvePolicy(p.shop.policy);
  const date = DateTime.fromJSDate(p.startsAt, { zone: p.shop.timezone }).toISODate()!;
  const barbers = await loadBarberAvailability(sql, p.shop.id, p.service.id, date, p.shop.timezone, {
    barberId: p.barberId,
    excludeBookingId: p.excludeBookingId,
  });
  if (!barbers.length) throw new AppError('bad_request', p.barberId ? 'That barber does not offer this service.' : 'Nobody offers this service right now.');
  const slots = generateCombinedSlots(
    {
      timezone: p.shop.timezone,
      date,
      durationMin: p.service.durationMin,
      bufferMin: p.service.bufferMin,
      stepMin: p.ignoreClientRules ? 5 : policy.slotStepMinutes,
      now: p.now ?? new Date(),
      minLeadMin: p.ignoreClientRules ? 0 : policy.minLeadMinutes,
      maxAdvanceDays: p.ignoreClientRules ? undefined : policy.bookingWindowDays,
    },
    barbers,
  );
  const slot = slots.find((s) => Date.parse(s.startsAt) === p.startsAt.getTime());
  if (!slot) throw slotTaken();
  const counts = Object.fromEntries(barbers.map((b) => [b.barberId, b.bookingsThatDay ?? 0]));
  return pickBarber(slot.barberIds, counts)!;
}

async function loadShopAndService(sql: Db, shopId: string, serviceId: string, requireApproved = true) {
  const [shop] = await sql<Shop[]>`SELECT * FROM shops WHERE id = ${shopId}`;
  if (!shop || (requireApproved && shop.status !== 'approved')) throw notFound('This shop');
  const [service] = await sql<Service[]>`SELECT * FROM services WHERE id = ${serviceId} AND shop_id = ${shop.id} AND active`;
  if (!service) throw notFound('This service');
  return { shop, service };
}

/**
 * A client books online. When the shop asks for payment up front, the slot is
 * held (pending, awaiting payment) and nobody is notified until the gateway
 * says it is paid; the reply carries the payment page to send the client to.
 */
export async function createBooking(
  user: User | null,
  input: CreateBookingInput,
  opts: { source?: 'app' | 'web'; now?: Date } = {},
  pool = db(),
): Promise<BookingView & { checkoutUrl?: string }> {
  const client = requireUser(user);
  let payNow = 0;
  let view: BookingView;
  try {
    view = await pool.begin(async (sql) => {
      const { shop, service } = await loadShopAndService(sql, input.shopId, input.serviceId);
      const [{ count } = { count: 0 }] = await sql<{ count: number }[]>`
        SELECT count(*)::int AS count FROM bookings WHERE client_id = ${client.id} AND status IN ('pending', 'confirmed') AND starts_at > now()`;
      if (count >= MAX_UPCOMING_PER_CLIENT) throw new AppError('policy', 'You can have up to {n} upcoming bookings.', undefined, { n: MAX_UPCOMING_PER_CLIENT });

      const startsAt = new Date(input.startsAt);
      const barberId = await chooseBarber(sql, { shop, service, barberId: input.barberId, startsAt, now: opts.now });
      const policy = resolvePolicy(shop.policy);
      // Payment rules only apply while the platform has a gateway switched on.
      const online = (await getActiveGateway(sql)) !== null;
      const required = online ? requiredOnlineCents(service.priceCents, policy) : 0;
      payNow = required || (online && policy.onlinePayment === 'optional' && input.payOnline ? service.priceCents : 0);
      const afterPayment: BookingStatus = policy.autoConfirm ? 'confirmed' : 'pending';
      const status: BookingStatus = required ? 'pending' : afterPayment;
      const holdUntil = required ? new Date((opts.now ?? new Date()).getTime() + PAYMENT_HOLD_MINUTES * 60_000) : null;
      const endsAt = new Date(startsAt.getTime() + service.durationMin * 60_000);
      const blockedUntil = new Date(endsAt.getTime() + service.bufferMin * 60_000);
      const [row] = await sql<{ id: string }[]>`
        INSERT INTO bookings (shop_id, barber_id, service_id, client_id, client_name, client_phone, starts_at, ends_at, blocked_until,
                              status, source, price_cents, currency, notes, payment_status, hold_expires_at, status_after_payment)
        VALUES (${shop.id}, ${barberId}, ${service.id}, ${client.id}, ${client.name}, ${client.phone}, ${startsAt}, ${endsAt}, ${blockedUntil},
                ${status}, ${opts.source ?? 'web'}, ${service.priceCents}, ${shop.currency}, ${input.notes ?? ''},
                ${required ? 'awaiting' : 'none'}, ${holdUntil}, ${required ? afterPayment : null})
        RETURNING id`;
      const v = (await getBookingView(sql, row!.id))!;
      if (!required) await queueBookingNotifications(sql, status === 'confirmed' ? 'created' : 'requested', v, opts.now);
      return v;
    });
  } catch (err) {
    if (isOverlapError(err)) throw slotTaken();
    throw err;
  }
  if (!payNow) return view;
  try {
    const { checkoutUrl } = await startBookingPayment(client, view.id, { returnTo: opts.source === 'app' ? 'app' : 'web', amountCents: payNow }, pool);
    return { ...view, checkoutUrl };
  } catch (err) {
    if (view.paymentStatus !== 'awaiting') return view; // Optional payment: the booking stands, pay at the shop.
    await pool`UPDATE bookings SET status = 'cancelled', payment_status = 'none', hold_expires_at = NULL, status_reason = 'Payment page failed', updated_at = now() WHERE id = ${view.id}`;
    throw err;
  }
}

/** Shop staff add a walk-in, phone or manual booking. */
export async function createManualBooking(user: User | null, shopId: string, input: ManualBookingInput, opts: { now?: Date } = {}, pool = db()) {
  const m = await requireShopAccess(user, shopId, 'bookings.manage_own', pool);
  if (m.role === 'barber' && m.barberId !== input.barberId) throw forbidden();
  try {
    return await pool.begin(async (sql) => {
      const { shop, service } = await loadShopAndService(sql, shopId, input.serviceId, false);
      const startsAt = new Date(input.startsAt);
      const barberId = await chooseBarber(sql, { shop, service, barberId: input.barberId, startsAt, ignoreClientRules: true, now: opts.now ?? new Date(startsAt.getTime() - 1) });
      const endsAt = new Date(startsAt.getTime() + service.durationMin * 60_000);
      const blockedUntil = new Date(endsAt.getTime() + service.bufferMin * 60_000);
      const [row] = await sql<{ id: string }[]>`
        INSERT INTO bookings (shop_id, barber_id, service_id, client_name, client_phone, starts_at, ends_at, blocked_until,
                              status, source, price_cents, currency, notes)
        VALUES (${shop.id}, ${barberId}, ${service.id}, ${input.clientName}, ${input.clientPhone ?? ''}, ${startsAt}, ${endsAt}, ${blockedUntil},
                'confirmed', ${input.source}, ${service.priceCents}, ${shop.currency}, ${input.notes ?? ''})
        RETURNING id`;
      return (await getBookingView(sql, row!.id))!;
    });
  } catch (err) {
    if (isOverlapError(err)) throw slotTaken();
    throw err;
  }
}

export async function listClientBookings(user: User | null, sql: Db = db()) {
  const u = requireUser(user);
  const rows = await sql<BookingView[]>`${VIEW(sql)} WHERE bk.client_id = ${u.id} ORDER BY bk.starts_at DESC LIMIT 200`;
  const now = Date.now();
  const isUpcoming = (b: BookingView) => b.startsAt.getTime() > now - 60 * 60_000 && (b.status === 'pending' || b.status === 'confirmed');
  return { upcoming: rows.filter(isUpcoming).reverse(), past: rows.filter((b) => !isUpcoming(b)) };
}

/** A booking the user may see: their own, or one in a shop they work in. */
export async function getBookingForUser(user: User | null, id: string, sql: Db = db()) {
  const u = requireUser(user);
  const b = await getBookingView(sql, id);
  if (!b) throw notFound('This booking');
  if (b.clientId === u.id) return { booking: b, as: 'client' as const };
  const m = await requireShopAccess(u, b.shopId, 'bookings.view_own', sql).catch(() => null);
  if (m && (m.role !== 'barber' || m.barberId === b.barberId)) return { booking: b, as: 'shop' as const };
  throw notFound('This booking');
}

async function lockBooking(sql: Db, id: string): Promise<Booking> {
  const [b] = await sql<Booking[]>`SELECT * FROM bookings WHERE id = ${id} FOR UPDATE`;
  if (!b) throw notFound('This booking');
  return b;
}

async function shopPolicy(sql: Db, shopId: string) {
  const [s] = await sql<Pick<Shop, 'policy'>[]>`SELECT policy FROM shops WHERE id = ${shopId}`;
  return resolvePolicy(s?.policy);
}

export async function cancelByClient(user: User | null, id: string, opts: { now?: Date } = {}, pool = db()): Promise<BookingView> {
  const u = requireUser(user);
  const view = await pool.begin(async (sql) => {
    const b = await lockBooking(sql, id);
    if (b.clientId !== u.id) throw notFound('This booking');
    assertActive(b);
    const policy = await shopPolicy(sql, b.shopId);
    if (b.status === 'confirmed' && !clientCanChange(b.startsAt, policy, opts.now)) {
      throw new AppError('policy', "This shop needs at least {n} hours' notice to cancel online. Call the shop instead.", undefined, { n: policy.cancelWindowHours });
    }
    const wasHold = b.paymentStatus === 'awaiting';
    await sql`
      UPDATE bookings SET status = 'cancelled', cancelled_by = 'client', hold_expires_at = NULL,
        payment_status = CASE WHEN payment_status = 'awaiting' THEN 'none' ELSE payment_status END, updated_at = now()
      WHERE id = ${id}`;
    if (wasHold) await sql`UPDATE payments SET status = 'expired', updated_at = now() WHERE booking_id = ${id} AND status = 'created'`;
    const v = (await getBookingView(sql, id))!;
    // Nobody was told about an unpaid hold, so there is nobody to tell now.
    if (!wasHold) await queueBookingNotifications(sql, 'cancelled_by_client', v);
    return v;
  });
  return afterCancel(pool, view, 'Cancelled by the client');
}

/** Gives back what was paid online for a booking that is no longer happening. */
async function afterCancel(pool: ReturnType<typeof db>, view: BookingView, reason: string): Promise<BookingView> {
  if (view.paidCents <= 0) return view;
  await refundBooking(view.id, reason, pool);
  return (await getBookingView(pool, view.id))!;
}

export async function rescheduleByClient(
  user: User | null,
  id: string,
  input: { startsAt: string; barberId?: string },
  opts: { now?: Date } = {},
  pool = db(),
): Promise<BookingView> {
  const u = requireUser(user);
  try {
    return await pool.begin(async (sql) => {
      const b = await lockBooking(sql, id);
      if (b.clientId !== u.id) throw notFound('This booking');
      assertActive(b);
      const { shop, service } = await loadShopAndService(sql, b.shopId, b.serviceId);
      const policy = resolvePolicy(shop.policy);
      if (!clientCanChange(b.startsAt, policy, opts.now)) {
        throw new AppError('policy', "This shop needs at least {n} hours' notice to change a booking online.", undefined, { n: policy.cancelWindowHours });
      }
      const startsAt = new Date(input.startsAt);
      const barberId = await chooseBarber(sql, { shop, service, barberId: input.barberId, startsAt, excludeBookingId: b.id, now: opts.now });
      const endsAt = new Date(startsAt.getTime() + service.durationMin * 60_000);
      const blockedUntil = new Date(endsAt.getTime() + service.bufferMin * 60_000);
      await sql`
        UPDATE bookings SET barber_id = ${barberId}, starts_at = ${startsAt}, ends_at = ${endsAt}, blocked_until = ${blockedUntil}, updated_at = now()
        WHERE id = ${id}`;
      const view = (await getBookingView(sql, id))!;
      await queueBookingNotifications(sql, 'rescheduled', view, opts.now);
      return view;
    });
  } catch (err) {
    if (isOverlapError(err)) throw slotTaken();
    throw err;
  }
}

function assertActive(b: Booking) {
  if (b.status !== 'pending' && b.status !== 'confirmed') throw new AppError('conflict', 'This booking is already {status}.', undefined, { status: b.status.replace('_', ' ') });
}

const ACTION_STATUS = { accept: 'confirmed', decline: 'declined', cancel: 'cancelled', complete: 'completed', no_show: 'no_show' } as const;

/** Shop staff accept, decline, cancel or close out a booking. */
export async function shopBookingAction(
  user: User | null,
  id: string,
  action: keyof typeof ACTION_STATUS,
  reason = '',
  pool = db(),
): Promise<BookingView> {
  const to = ACTION_STATUS[action];
  const view = await pool.begin(async (sql) => {
    const b = await lockBooking(sql, id);
    const m = await requireShopAccess(user, b.shopId, 'bookings.manage_own', sql);
    if (b.paymentStatus === 'awaiting' && action === 'accept') {
      throw new AppError('conflict', 'The client has not paid yet. You can accept it once they do.');
    }
    if (m.role === 'barber' && m.barberId !== b.barberId) throw forbidden();
    try {
      assertTransition(b.status, to);
    } catch {
      throw new AppError('conflict', 'A {from} booking cannot be marked {to}.', undefined, { from: b.status.replace('_', ' '), to: to.replace('_', ' ') });
    }
    if ((to === 'completed' || to === 'no_show') && b.startsAt.getTime() > Date.now()) {
      throw new AppError('conflict', 'You can only close out a booking once it has started.');
    }
    await sql`
      UPDATE bookings SET status = ${to}, status_reason = ${reason}, updated_at = now(),
        cancelled_by = CASE WHEN ${to} = 'cancelled' THEN 'shop' ELSE cancelled_by END
      WHERE id = ${id}`;
    const view = (await getBookingView(sql, id))!;
    const event: BookingEvent | null = to === 'confirmed' ? 'accepted' : to === 'declined' ? 'declined' : to === 'cancelled' ? 'cancelled_by_shop' : null;
    if (event && b.paymentStatus !== 'awaiting') await queueBookingNotifications(sql, event, view);
    if (b.paymentStatus === 'awaiting') {
      await sql`UPDATE bookings SET payment_status = 'none', hold_expires_at = NULL WHERE id = ${id}`;
      await sql`UPDATE payments SET status = 'expired', updated_at = now() WHERE booking_id = ${id} AND status = 'created'`;
    }
    return view;
  });
  return to === 'declined' || to === 'cancelled' ? afterCancel(pool, view, to === 'declined' ? 'Declined by the shop' : 'Cancelled by the shop') : view;
}

/** Bookings in a shop between two instants. Barbers only see their own. */
export async function listShopBookings(
  user: User | null,
  shopId: string,
  range: { from: Date; to: Date; status?: BookingStatus[] },
  sql: Db = db(),
): Promise<BookingView[]> {
  const m = await requireShopAccess(user, shopId, 'bookings.view_own', sql);
  const onlyBarber = m.role === 'barber' ? m.barberId : null;
  if (m.role === 'barber' && !onlyBarber) return [];
  return sql<BookingView[]>`${VIEW(sql)}
    WHERE bk.shop_id = ${shopId} AND bk.starts_at < ${range.to} AND bk.ends_at > ${range.from}
      AND (${onlyBarber}::uuid IS NULL OR bk.barber_id = ${onlyBarber})
      AND (${range.status ?? null}::text[] IS NULL OR bk.status = ANY(${range.status ?? null}::text[]))
    ORDER BY bk.starts_at`;
}

/** Requests waiting for the shop. Slots held for an unpaid client are not requests yet. */
export async function listPendingRequests(user: User | null, shopId: string, sql: Db = db()) {
  const rows = await listShopBookings(user, shopId, { from: new Date(), to: new Date(Date.now() + 400 * 86_400_000), status: ['pending'] }, sql);
  return rows.filter((b) => b.paymentStatus !== 'awaiting');
}

/** Figures for the shop dashboard's top row. */
export async function shopDayStats(user: User | null, shopId: string, sql: Db = db(), now = new Date()) {
  const m = await requireShopAccess(user, shopId, 'bookings.view_all', sql);
  const [shop] = await sql<Pick<Shop, 'timezone'>[]>`SELECT timezone FROM shops WHERE id = ${m.shopId}`;
  const zone = shop!.timezone;
  const day = DateTime.fromISO(todayIn(zone, now), { zone });
  const from = day.toJSDate();
  const to = day.plus({ days: 1 }).toJSDate();
  const weekAgo = day.minus({ days: 7 }).toJSDate();
  const weekday = day.weekday;
  const [today] = await sql<{ bookings: number; revenue: number; bookedMin: number }[]>`
    SELECT count(*)::int AS bookings, coalesce(sum(price_cents), 0)::int AS revenue,
      coalesce(sum(extract(epoch FROM ends_at - starts_at) / 60), 0)::int AS booked_min
    FROM bookings WHERE shop_id = ${shopId} AND starts_at >= ${from} AND starts_at < ${to}
      AND status IN ('pending', 'confirmed', 'completed')`;
  const [open] = await sql<{ openMin: number }[]>`
    SELECT coalesce(sum(wh.end_min - wh.start_min), 0)::int AS open_min FROM working_hours wh
    JOIN barbers b ON b.id = wh.barber_id AND b.active WHERE b.shop_id = ${shopId} AND wh.weekday = ${weekday}`;
  const [week] = await sql<{ noShows: number; completed: number }[]>`
    SELECT count(*) FILTER (WHERE status = 'no_show')::int AS no_shows, count(*) FILTER (WHERE status = 'completed')::int AS completed
    FROM bookings WHERE shop_id = ${shopId} AND starts_at >= ${weekAgo} AND starts_at < ${to}`;
  const [pending] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count FROM bookings WHERE shop_id = ${shopId} AND status = 'pending' AND payment_status <> 'awaiting' AND starts_at > now()`;
  return {
    bookingsToday: today!.bookings,
    revenueTodayCents: today!.revenue,
    utilisation: open!.openMin ? Math.min(1, today!.bookedMin / open!.openMin) : 0,
    noShowsWeek: week!.noShows,
    completedWeek: week!.completed,
    pendingCount: pending!.count,
  };
}

/**
 * Time this shop's barbers are booked at other shops. Only the time range
 * crosses over: never the client, the service or the other shop's name.
 */
export async function listBusyElsewhere(
  user: User | null,
  shopId: string,
  range: { from: Date; to: Date },
  sql: Db = db(),
): Promise<{ barberId: string; startsAt: Date; endsAt: Date }[]> {
  const m = await requireShopAccess(user, shopId, 'bookings.view_own', sql);
  const onlyBarber = m.role === 'barber' ? m.barberId : null;
  if (m.role === 'barber' && !onlyBarber) return [];
  return sql<{ barberId: string; startsAt: Date; endsAt: Date }[]>`
    SELECT b.id AS barber_id, bk.starts_at, bk.blocked_until AS ends_at
    FROM barbers b JOIN bookings bk ON bk.barber_user_id = b.user_id AND bk.shop_id <> b.shop_id
    WHERE b.shop_id = ${shopId} AND b.user_id IS NOT NULL
      AND (${onlyBarber}::uuid IS NULL OR b.id = ${onlyBarber})
      AND bk.status IN ('pending', 'confirmed') AND bk.starts_at < ${range.to} AND bk.blocked_until > ${range.from}
    ORDER BY bk.starts_at`;
}
