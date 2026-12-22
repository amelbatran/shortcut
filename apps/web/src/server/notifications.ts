import { createI18n, DEFAULT_LOCALE, reminderSchedule, type I18n, type Locale } from '@shortcut/core';
import { config } from './config';
import { db, type Db } from './db';
import { sendPush, sendSms } from './sms';
import type { BookingView } from './types';

export type BookingEvent = 'created' | 'requested' | 'accepted' | 'declined' | 'cancelled_by_client' | 'cancelled_by_shop' | 'rescheduled';

/** Texts go out in the recipient's language. People without an account get Arabic. */
async function localeOf(sql: Db, userId: string | null): Promise<Locale> {
  if (!userId) return DEFAULT_LOCALE;
  const [u] = await sql<{ locale: Locale }[]>`SELECT locale FROM users WHERE id = ${userId}`;
  return u?.locale ?? DEFAULT_LOCALE;
}

function clientMessage(event: BookingEvent, b: BookingView, i18n: I18n): string | null {
  const { t } = i18n;
  const v = {
    link: `${config.appUrl}/bookings/${b.id}`,
    rebook: `${config.appUrl}/s/${b.shopSlug}`,
    service: b.serviceName,
    barber: b.barberName,
    shop: b.shopName,
    when: i18n.date.long(b.startsAt, b.shopTimezone),
    price: i18n.price(b.priceCents, b.currency),
    paid: i18n.price(b.paidCents, b.currency),
    due: i18n.price(Math.max(0, b.priceCents - b.paidCents), b.currency),
    reason: b.statusReason,
  };
  switch (event) {
    case 'created':
      return b.paidCents > 0
        ? b.paidCents >= b.priceCents
          ? t('Booked and paid: {service} with {barber} at {shop}, {when}. Manage: {link}', v)
          : t('Booked: {service} with {barber} at {shop}, {when}. Paid online: {paid}. Due at the shop: {due}. Manage: {link}', v)
        : t('Booked: {service} with {barber} at {shop}, {when}. {price} at the shop. Manage: {link}', v);
    case 'requested':
      return t("Request sent to {shop} for {when}. We'll text you when they accept. {link}", v);
    case 'accepted':
      return t('{shop} confirmed your {service} on {when}. {link}', v);
    case 'declined':
      return t("{shop} can't take your booking on {when}. Pick another time: {rebook}", v);
    case 'cancelled_by_shop':
      return b.statusReason
        ? t('{shop} cancelled your booking on {when}. Reason: {reason}. Rebook: {rebook}', v)
        : t('{shop} cancelled your booking on {when}. Rebook: {rebook}', v);
    case 'cancelled_by_client':
      return t('Your booking at {shop} on {when} is cancelled.', v);
    case 'rescheduled':
      return t('Moved: your {service} at {shop} is now {when} with {barber}. {link}', v);
  }
}

const STAFF_TITLES: Partial<Record<BookingEvent, string>> = {
  requested: 'New booking request',
  cancelled_by_client: 'Booking cancelled',
  rescheduled: 'Booking moved',
  created: 'New booking',
};

/** Queues texts and pushes for a booking change. Runs inside the caller's transaction (outbox pattern). */
export async function queueBookingNotifications(sql: Db, event: BookingEvent, b: BookingView, now = new Date()): Promise<void> {
  if (b.clientPhone) {
    const text = clientMessage(event, b, createI18n(await localeOf(sql, b.clientId)));
    if (text) await queue(sql, { bookingId: b.id, userId: b.clientId, toPhone: b.clientPhone, type: `booking_${event}`, body: text });
  }

  // Tell the shop's owners and managers (and the barber) about online bookings and client changes.
  const title = STAFF_TITLES[event];
  if (title && b.source !== 'walk_in' && b.source !== 'manual' && b.source !== 'phone') {
    const staff = await sql<{ userId: string; locale: Locale }[]>`
      SELECT m.user_id, u.locale FROM shop_members m
      JOIN users u ON u.id = m.user_id
      LEFT JOIN barbers br ON br.user_id = m.user_id AND br.shop_id = m.shop_id
      WHERE m.shop_id = ${b.shopId} AND (m.role IN ('owner', 'manager') OR br.id = ${b.barberId})`;
    for (const s of staff) {
      const i18n = createI18n(s.locale);
      const body = i18n.t('{title}: {client}, {service} with {barber}, {when}', {
        title: i18n.t(title),
        client: b.clientName || i18n.t('Client'),
        service: b.serviceName,
        barber: b.barberName,
        when: i18n.date.dayTime(b.startsAt, b.shopTimezone),
      });
      await queue(sql, { bookingId: b.id, userId: s.userId, channel: 'push', type: `shop_${event}`, body });
    }
  }

  if (event === 'created' || event === 'accepted' || event === 'rescheduled') await scheduleReminders(sql, b, now);
  if (event === 'declined' || event.startsWith('cancelled')) await cancelReminders(sql, b.id);
}

export async function scheduleReminders(sql: Db, b: BookingView, now = new Date()): Promise<void> {
  await cancelReminders(sql, b.id);
  if (!b.clientPhone) return;
  const i18n = createI18n(await localeOf(sql, b.clientId));
  const v = {
    service: b.serviceName,
    barber: b.barberName,
    shop: b.shopName,
    time: i18n.date.time(b.startsAt, b.shopTimezone),
    address: b.shopAddress,
    link: `${config.appUrl}/bookings/${b.id}`,
  };
  for (const r of reminderSchedule(b.startsAt, now)) {
    const body =
      r.type === 'reminder_24h'
        ? i18n.t('Reminder: {service} at {shop} tomorrow, {time}. Need to change it? {link}', v)
        : i18n.t('See you soon: {service} with {barber} at {time}, {address}.', v);
    // Reminders are always on. They go out as a push notification; the text is only for people without the app.
    await queue(sql, { bookingId: b.id, userId: b.clientId, channel: 'push', type: r.type, body, scheduledFor: r.at });
    await queue(sql, { bookingId: b.id, userId: b.clientId, toPhone: b.clientPhone, type: r.type, body, scheduledFor: r.at, noPushCopy: true });
  }
}

export async function cancelReminders(sql: Db, bookingId: string): Promise<void> {
  await sql`UPDATE notifications SET status = 'skipped' WHERE booking_id = ${bookingId} AND status = 'queued' AND type LIKE 'reminder_%'`;
}

/** Queues one text (and its push copy). For messages outside the booking events above. */
export const queueNotification = (...args: Parameters<typeof queue>) => queue(...args);

async function queue(
  sql: Db,
  n: { bookingId: string | null; userId: string | null; toPhone?: string; channel?: 'sms' | 'push'; type: string; body: string; scheduledFor?: Date; noPushCopy?: boolean },
): Promise<void> {
  const channel = n.channel ?? 'sms';
  await sql`
    INSERT INTO notifications (booking_id, user_id, to_phone, channel, type, body, scheduled_for)
    VALUES (${n.bookingId}, ${n.userId}, ${n.toPhone ?? ''}, ${channel}, ${n.type}, ${n.body}, ${n.scheduledFor ?? new Date()})`;
  // Every text also goes out as a push to the person's devices, if they have the app.
  if (channel === 'sms' && n.userId && !n.noPushCopy) {
    await sql`
      INSERT INTO notifications (booking_id, user_id, channel, type, body, scheduled_for)
      SELECT ${n.bookingId}, ${n.userId}, 'push', ${n.type}, ${n.body}, ${n.scheduledFor ?? new Date()}
      WHERE EXISTS (SELECT 1 FROM push_tokens WHERE user_id = ${n.userId})`;
  }
}

/** Sends due notifications. Safe to run from several workers: rows are claimed with SKIP LOCKED. */
export async function processDueNotifications(pool = db(), limit = 100): Promise<{ sent: number; failed: number; skipped: number }> {
  const claimed = await pool<{ id: string; userId: string | null; toPhone: string; channel: 'sms' | 'push'; body: string; type: string; bookingId: string | null }[]>`
    UPDATE notifications SET status = 'sending', attempts = attempts + 1
    WHERE id IN (
      SELECT id FROM notifications WHERE status = 'queued' AND scheduled_for <= now()
      ORDER BY scheduled_for LIMIT ${limit} FOR UPDATE SKIP LOCKED)
    RETURNING id, user_id, to_phone, channel, body, type, booking_id`;
  const result = { sent: 0, failed: 0, skipped: 0 };
  for (const n of claimed) {
    // Do not remind about bookings that are no longer active.
    if (n.type.startsWith('reminder_') && n.bookingId) {
      const [b] = await pool<{ status: string }[]>`SELECT status FROM bookings WHERE id = ${n.bookingId}`;
      if (!b || !['pending', 'confirmed'].includes(b.status)) {
        await pool`UPDATE notifications SET status = 'skipped' WHERE id = ${n.id}`;
        result.skipped++;
        continue;
      }
    }
    let ok = true;
    let error = '';
    if (n.channel === 'sms') {
      // A reminder text is skipped when the person has the app: they get the notification instead.
      const [hasApp] = n.userId && n.type.startsWith('reminder_') ? await pool`SELECT 1 FROM push_tokens WHERE user_id = ${n.userId} LIMIT 1` : [];
      if (hasApp) {
        await pool`UPDATE notifications SET status = 'skipped' WHERE id = ${n.id}`;
        result.skipped++;
        continue;
      }
      const r = await sendSms(n.toPhone, n.body);
      ok = r.ok;
      error = r.error ?? '';
    } else {
      const tokens = n.userId ? (await pool<{ token: string }[]>`SELECT token FROM push_tokens WHERE user_id = ${n.userId}`).map((t) => t.token) : [];
      const r = await sendPush(tokens, 'Shortcut', n.body, { bookingId: n.bookingId });
      ok = r.ok;
      if (r.invalid.length) await pool`DELETE FROM push_tokens WHERE token = ANY(${r.invalid})`;
    }
    if (ok) {
      await pool`UPDATE notifications SET status = 'sent', sent_at = now() WHERE id = ${n.id}`;
      result.sent++;
    } else {
      // Retry up to 3 times, backing off 5 minutes each time.
      await pool`
        UPDATE notifications SET error = ${error},
          status = CASE WHEN attempts >= 3 THEN 'failed' ELSE 'queued' END,
          scheduled_for = now() + interval '5 minutes'
        WHERE id = ${n.id}`;
      result.failed++;
    }
  }
  return result;
}
