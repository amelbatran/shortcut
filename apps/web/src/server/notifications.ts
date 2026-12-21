import { formatInZone, formatPrice, reminderSchedule } from '@shortcut/core';
import { config } from './config';
import { db, type Db } from './db';
import { sendPush, sendSms } from './sms';
import type { BookingView } from './types';

export type BookingEvent = 'created' | 'requested' | 'accepted' | 'declined' | 'cancelled_by_client' | 'cancelled_by_shop' | 'rescheduled';

const when = (b: BookingView) => formatInZone(b.startsAt, b.shopTimezone, "ccc d LLL 'at' h:mm a");

function clientMessage(event: BookingEvent, b: BookingView): string | null {
  const link = `${config.appUrl}/bookings/${b.id}`;
  switch (event) {
    case 'created':
      return `Booked: ${b.serviceName} with ${b.barberName} at ${b.shopName}, ${when(b)}. ${formatPrice(b.priceCents, b.currency)} at the shop. Manage: ${link}`;
    case 'requested':
      return `Request sent to ${b.shopName} for ${when(b)}. We'll text you when they accept. ${link}`;
    case 'accepted':
      return `${b.shopName} confirmed your ${b.serviceName} on ${when(b)}. ${link}`;
    case 'declined':
      return `${b.shopName} can't take your booking on ${when(b)}. Pick another time: ${config.appUrl}/s/${b.shopSlug}`;
    case 'cancelled_by_shop':
      return `${b.shopName} cancelled your booking on ${when(b)}.${b.statusReason ? ` Reason: ${b.statusReason}.` : ''} Rebook: ${config.appUrl}/s/${b.shopSlug}`;
    case 'cancelled_by_client':
      return `Your booking at ${b.shopName} on ${when(b)} is cancelled.`;
    case 'rescheduled':
      return `Moved: your ${b.serviceName} at ${b.shopName} is now ${when(b)} with ${b.barberName}. ${link}`;
  }
}

/** Queues texts and pushes for a booking change. Runs inside the caller's transaction (outbox pattern). */
export async function queueBookingNotifications(sql: Db, event: BookingEvent, b: BookingView, now = new Date()): Promise<void> {
  const text = clientMessage(event, b);
  if (text && b.clientPhone) await queue(sql, { bookingId: b.id, userId: b.clientId, toPhone: b.clientPhone, type: `booking_${event}`, body: text });

  // Tell the shop's owners and managers about online bookings and client changes.
  if ((event === 'created' || event === 'requested' || event === 'cancelled_by_client' || event === 'rescheduled') && b.source !== 'walk_in' && b.source !== 'manual' && b.source !== 'phone') {
    const staff = await sql<{ userId: string }[]>`
      SELECT m.user_id FROM shop_members m
      LEFT JOIN barbers br ON br.user_id = m.user_id AND br.shop_id = m.shop_id
      WHERE m.shop_id = ${b.shopId} AND (m.role IN ('owner', 'manager') OR br.id = ${b.barberId})`;
    const title = event === 'requested' ? 'New booking request' : event === 'cancelled_by_client' ? 'Booking cancelled' : event === 'rescheduled' ? 'Booking moved' : 'New booking';
    for (const s of staff) {
      await queue(sql, { bookingId: b.id, userId: s.userId, channel: 'push', type: `shop_${event}`, body: `${title}: ${b.clientName || 'Client'}, ${b.serviceName} with ${b.barberName}, ${when(b)}` });
    }
  }

  if (event === 'created' || event === 'accepted' || event === 'rescheduled') await scheduleReminders(sql, b, now);
  if (event === 'declined' || event.startsWith('cancelled')) await cancelReminders(sql, b.id);
}

export async function scheduleReminders(sql: Db, b: BookingView, now = new Date()): Promise<void> {
  await cancelReminders(sql, b.id);
  if (!b.clientPhone) return;
  for (const r of reminderSchedule(b.startsAt, now)) {
    const body =
      r.type === 'reminder_24h'
        ? `Reminder: ${b.serviceName} at ${b.shopName} tomorrow, ${formatInZone(b.startsAt, b.shopTimezone, 'h:mm a')}. Need to change it? ${config.appUrl}/bookings/${b.id}`
        : `See you soon: ${b.serviceName} with ${b.barberName} at ${formatInZone(b.startsAt, b.shopTimezone, 'h:mm a')}, ${b.shopAddress}.`;
    await queue(sql, { bookingId: b.id, userId: b.clientId, toPhone: b.clientPhone, type: r.type, body, scheduledFor: r.at });
  }
}

export async function cancelReminders(sql: Db, bookingId: string): Promise<void> {
  await sql`UPDATE notifications SET status = 'skipped' WHERE booking_id = ${bookingId} AND status = 'queued' AND type LIKE 'reminder_%'`;
}

async function queue(
  sql: Db,
  n: { bookingId: string | null; userId: string | null; toPhone?: string; channel?: 'sms' | 'push'; type: string; body: string; scheduledFor?: Date },
): Promise<void> {
  const channel = n.channel ?? 'sms';
  await sql`
    INSERT INTO notifications (booking_id, user_id, to_phone, channel, type, body, scheduled_for)
    VALUES (${n.bookingId}, ${n.userId}, ${n.toPhone ?? ''}, ${channel}, ${n.type}, ${n.body}, ${n.scheduledFor ?? new Date()})`;
  // Every text also goes out as a push to the person's devices, if they have the app.
  if (channel === 'sms' && n.userId) {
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
      const [optedOut] = n.userId ? await pool<{ smsOptIn: boolean }[]>`SELECT sms_opt_in FROM users WHERE id = ${n.userId}` : [];
      if (optedOut && !optedOut.smsOptIn && n.type.startsWith('reminder_')) {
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
