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
});
