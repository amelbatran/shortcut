import { afterAll, describe, expect, it } from 'vitest';
import { closeSql } from '@shortcut/db';
import { db } from '@/server/db';
import { createBooking, shopBookingAction } from '@/server/bookings';
import { processDueNotifications } from '@/server/notifications';
import { at, makeShop, makeUser } from './helpers';

afterAll(() => closeSql());

describe('notification worker', () => {
  it('sends due messages and skips reminders for cancelled bookings', async () => {
    const s = await makeShop();
    const c = await makeUser();
    const b = await createBooking(c, { shopId: s.shopId, serviceId: s.cutId, startsAt: at(3, '10:00'), notes: '' });
    await db()`UPDATE notifications SET scheduled_for = now() - interval '1 minute' WHERE booking_id = ${b.id}`;
    await shopBookingAction(s.owner, b.id, 'cancel', 'Closed for repairs');
    // Put one stale reminder back in the queue to prove the worker double-checks status.
    await db()`UPDATE notifications SET status = 'queued' WHERE booking_id = ${b.id} AND type = 'reminder_2h'`;
    const r = await processDueNotifications();
    expect(r.sent).toBeGreaterThanOrEqual(2);
    const rows = await db()<{ type: string; status: string }[]>`SELECT type, status FROM notifications WHERE booking_id = ${b.id} AND channel = 'sms'`;
    const byType = Object.fromEntries(rows.map((x) => [x.type, x.status]));
    expect(byType.booking_created).toBe('sent');
    expect(byType.booking_cancelled_by_shop).toBe('sent');
    expect(byType.reminder_2h).toBe('skipped');
    expect(byType.reminder_24h).toBe('skipped');
  });

  it('always reminds: a notification for app users, a text for everyone else', async () => {
    const s = await makeShop();
    const withApp = await makeUser();
    const webOnly = await makeUser();
    await db()`INSERT INTO push_tokens (user_id, token, platform) VALUES (${withApp.id}, ${'ExponentPushToken[test-' + withApp.id + ']'}, 'ios')`;
    // Even someone who once turned reminders off still gets them.
    await db()`UPDATE users SET sms_opt_in = false WHERE id IN (${withApp.id}, ${webOnly.id})`;
    const a = await createBooking(withApp, { shopId: s.shopId, serviceId: s.cutId, startsAt: at(3, '10:00'), notes: '' });
    const w = await createBooking(webOnly, { shopId: s.shopId, serviceId: s.cutId, startsAt: at(3, '11:00'), notes: '' });
    await db()`UPDATE notifications SET scheduled_for = now() - interval '1 minute' WHERE booking_id IN (${a.id}, ${w.id})`;
    await processDueNotifications();
    const rows = await db()<{ bookingId: string; channel: string; status: string }[]>`
      SELECT booking_id, channel, status FROM notifications WHERE booking_id IN (${a.id}, ${w.id}) AND type = 'reminder_24h'`;
    const status = (id: string, ch: string) => rows.find((r) => r.bookingId === id && r.channel === ch)?.status;
    expect(status(a.id, 'push')).toBe('sent');
    expect(status(a.id, 'sms')).toBe('skipped');
    expect(status(w.id, 'sms')).toBe('sent');
  });
});
