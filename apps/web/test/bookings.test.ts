import { afterAll, describe, expect, it } from 'vitest';
import { closeSql } from '@shortcut/db';
import { db } from '@/server/db';
import { getAvailability } from '@/server/availability';
import {
  cancelByClient,
  createBooking,
  createManualBooking,
  getBookingForUser,
  listClientBookings,
  listShopBookings,
  rescheduleByClient,
  shopBookingAction,
} from '@/server/bookings';
import { at, localDate, makeShop, makeUser } from './helpers';

afterAll(() => closeSql());

describe('booking flow', () => {
  it('books a free slot and queues confirmation and reminders', async () => {
    const s = await makeShop();
    const client = await makeUser('Client One');
    const b = await createBooking(client, { shopId: s.shopId, serviceId: s.cutId, barberId: s.barberIds[0], startsAt: at(3, '10:00'), notes: '' });
    expect(b.status).toBe('confirmed');
    expect(b.barberName).toBe('Ann');
    const notes = await db()<{ type: string }[]>`SELECT type FROM notifications WHERE booking_id = ${b.id} AND channel = 'sms' ORDER BY type`;
    expect(notes.map((n) => n.type)).toEqual(['booking_created', 'reminder_24h', 'reminder_2h']);
  });

  it('removes a booked time from availability', async () => {
    const s = await makeShop();
    const client = await makeUser();
    const startsAt = at(3, '11:00');
    await createBooking(client, { shopId: s.shopId, serviceId: s.cutId, barberId: s.barberIds[0], startsAt, notes: '' });
    const a = await getAvailability({ shopId: s.shopId, serviceId: s.cutId, date: localDate(3), barberId: s.barberIds[0] });
    expect(a.slots.map((x) => x.startsAt)).not.toContain(new Date(startsAt).toISOString());
    const any = await getAvailability({ shopId: s.shopId, serviceId: s.cutId, date: localDate(3) });
    expect(any.slots.find((x) => x.startsAt === new Date(startsAt).toISOString())?.barberIds).toEqual([s.barberIds[1]]);
  });

  it('refuses a double booking, even when two requests race', async () => {
    const s = await makeShop();
    const [c1, c2] = [await makeUser(), await makeUser()];
    const startsAt = at(4, '14:00');
    const results = await Promise.allSettled([
      createBooking(c1, { shopId: s.shopId, serviceId: s.cutId, barberId: s.barberIds[0], startsAt, notes: '' }),
      createBooking(c2, { shopId: s.shopId, serviceId: s.fadeId, barberId: s.barberIds[0], startsAt, notes: '' }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failure = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(failure.reason.code).toBe('slot_taken');
  });

  it('the database itself refuses overlapping active bookings', async () => {
    const s = await makeShop();
    const insert = (start: string, end: string) => db()`
      INSERT INTO bookings (shop_id, barber_id, service_id, client_name, starts_at, ends_at, blocked_until, status, source, price_cents, currency)
      VALUES (${s.shopId}, ${s.barberIds[0]}, ${s.cutId}, 'x', ${start}, ${end}, ${end}, 'confirmed', 'manual', 0, 'USD')`;
    await insert(at(5, '10:00'), at(5, '10:30'));
    await expect(insert(at(5, '10:15'), at(5, '10:45'))).rejects.toMatchObject({ code: '23P01' });
    await insert(at(5, '10:30'), at(5, '11:00')); // touching is fine
  });

  it('assigns "any available" to the least busy barber', async () => {
    const s = await makeShop();
    const client = await makeUser();
    await createBooking(client, { shopId: s.shopId, serviceId: s.cutId, barberId: s.barberIds[0], startsAt: at(6, '09:00'), notes: '' });
    const b = await createBooking(await makeUser(), { shopId: s.shopId, serviceId: s.cutId, startsAt: at(6, '13:00'), notes: '' });
    expect(b.barberId).toBe(s.barberIds[1]);
  });

  it('refuses times outside working hours or not on the slot grid', async () => {
    const s = await makeShop();
    const c = await makeUser();
    await expect(createBooking(c, { shopId: s.shopId, serviceId: s.cutId, startsAt: at(3, '20:00'), notes: '' })).rejects.toMatchObject({ code: 'slot_taken' });
    await expect(createBooking(c, { shopId: s.shopId, serviceId: s.cutId, startsAt: at(3, '10:07'), notes: '' })).rejects.toMatchObject({ code: 'slot_taken' });
  });

  it('respects the service buffer', async () => {
    const s = await makeShop({ bufferMin: 15 });
    await createBooking(await makeUser(), { shopId: s.shopId, serviceId: s.cutId, barberId: s.barberIds[0], startsAt: at(3, '10:00'), notes: '' });
    await expect(
      createBooking(await makeUser(), { shopId: s.shopId, serviceId: s.cutId, barberId: s.barberIds[0], startsAt: at(3, '10:30'), notes: '' }),
    ).rejects.toMatchObject({ code: 'slot_taken' });
  });

  it('does not let clients book pending or unapproved shops', async () => {
    const s = await makeShop({ status: 'pending' });
    await expect(createBooking(await makeUser(), { shopId: s.shopId, serviceId: s.cutId, startsAt: at(3, '10:00'), notes: '' })).rejects.toMatchObject({ code: 'not_found' });
  });

  it('requires sign-in', async () => {
    const s = await makeShop();
    await expect(createBooking(null, { shopId: s.shopId, serviceId: s.cutId, startsAt: at(3, '10:00'), notes: '' })).rejects.toMatchObject({ code: 'unauthorized' });
  });
});

describe('approval, cancel and reschedule', () => {
  it('leaves bookings pending when the shop approves manually', async () => {
    const s = await makeShop({ autoConfirm: false });
    const client = await makeUser();
    const b = await createBooking(client, { shopId: s.shopId, serviceId: s.cutId, startsAt: at(3, '10:00'), notes: '' });
    expect(b.status).toBe('pending');
    const accepted = await shopBookingAction(s.owner, b.id, 'accept');
    expect(accepted.status).toBe('confirmed');
    await expect(shopBookingAction(s.owner, b.id, 'accept')).rejects.toMatchObject({ code: 'conflict' });
  });

  it('lets clients cancel inside the policy window only', async () => {
    const s = await makeShop();
    const client = await makeUser();
    const far = await createBooking(client, { shopId: s.shopId, serviceId: s.cutId, startsAt: at(5, '10:00'), notes: '' });
    expect((await cancelByClient(client, far.id)).status).toBe('cancelled');
    const soon = await createBooking(client, { shopId: s.shopId, serviceId: s.cutId, startsAt: at(5, '12:00'), notes: '' });
    const justBefore = new Date(new Date(soon.startsAt).getTime() - 2 * 3_600_000);
    await expect(cancelByClient(client, soon.id, { now: justBefore })).rejects.toMatchObject({ code: 'policy' });
    const reminders = await db()<{ status: string }[]>`SELECT status FROM notifications WHERE booking_id = ${far.id} AND type LIKE 'reminder_%'`;
    expect(reminders.every((r) => r.status === 'skipped')).toBe(true);
  });

  it('frees the slot after cancellation', async () => {
    const s = await makeShop();
    const startsAt = at(4, '15:00');
    const c = await makeUser();
    const b = await createBooking(c, { shopId: s.shopId, serviceId: s.cutId, barberId: s.barberIds[0], startsAt, notes: '' });
    await cancelByClient(c, b.id);
    const again = await createBooking(await makeUser(), { shopId: s.shopId, serviceId: s.cutId, barberId: s.barberIds[0], startsAt, notes: '' });
    expect(again.status).toBe('confirmed');
  });

  it('reschedules, including onto a time overlapping its own old slot', async () => {
    const s = await makeShop();
    const c = await makeUser();
    const b = await createBooking(c, { shopId: s.shopId, serviceId: s.fadeId, barberId: s.barberIds[0], startsAt: at(5, '10:00'), notes: '' });
    const moved = await rescheduleByClient(c, b.id, { startsAt: at(5, '10:15'), barberId: s.barberIds[0] });
    expect(new Date(moved.startsAt).toISOString()).toBe(new Date(at(5, '10:15')).toISOString());
    const other = await makeUser();
    await expect(rescheduleByClient(other, b.id, { startsAt: at(5, '11:00') })).rejects.toMatchObject({ code: 'not_found' });
  });

  it('lists bookings for the client', async () => {
    const s = await makeShop();
    const c = await makeUser();
    await createBooking(c, { shopId: s.shopId, serviceId: s.cutId, startsAt: at(3, '16:00'), notes: '' });
    const list = await listClientBookings(c);
    expect(list.upcoming).toHaveLength(1);
    expect(list.upcoming[0]!.shopName).toBe('Test Shop');
  });
});

describe('shop side and tenant isolation', () => {
  it('adds a walk-in for now', async () => {
    const s = await makeShop();
    const b = await createManualBooking(s.owner, s.shopId, {
      serviceId: s.cutId, barberId: s.barberIds[1], startsAt: at(3, '12:05'), clientName: 'Walk-in Will', clientPhone: '', source: 'walk_in', notes: '',
    });
    expect(b.source).toBe('walk_in');
  });

  it('keeps one shop out of another shop\u2019s bookings', async () => {
    const a = await makeShop();
    const other = await makeShop();
    const c = await makeUser();
    const b = await createBooking(c, { shopId: a.shopId, serviceId: a.cutId, startsAt: at(3, '10:00'), notes: '' });
    await expect(listShopBookings(other.owner, a.shopId, { from: new Date(), to: new Date(Date.now() + 9e8) })).rejects.toMatchObject({ code: 'forbidden' });
    await expect(shopBookingAction(other.owner, b.id, 'cancel')).rejects.toMatchObject({ code: 'forbidden' });
    await expect(getBookingForUser(other.owner, b.id)).rejects.toMatchObject({ code: 'not_found' });
    await expect(
      createManualBooking(other.owner, a.shopId, { serviceId: a.cutId, barberId: a.barberIds[0], startsAt: at(3, '12:00'), clientName: 'x', clientPhone: '', source: 'manual', notes: '' }),
    ).rejects.toMatchObject({ code: 'forbidden' });
    // A service from shop B cannot be used to book in shop A.
    await expect(createBooking(c, { shopId: a.shopId, serviceId: other.cutId, startsAt: at(3, '11:00'), notes: '' })).rejects.toMatchObject({ code: 'not_found' });
  });

  it('shows barbers only their own bookings', async () => {
    const s = await makeShop();
    const barberUser = await makeUser('Barber Ann');
    await db()`INSERT INTO shop_members (shop_id, user_id, role) VALUES (${s.shopId}, ${barberUser.id}, 'barber')`;
    await db()`UPDATE barbers SET user_id = ${barberUser.id} WHERE id = ${s.barberIds[0]}`;
    const c = await makeUser();
    const mine = await createBooking(c, { shopId: s.shopId, serviceId: s.cutId, barberId: s.barberIds[0], startsAt: at(3, '10:00'), notes: '' });
    const theirs = await createBooking(c, { shopId: s.shopId, serviceId: s.cutId, barberId: s.barberIds[1], startsAt: at(3, '10:00'), notes: '' });
    const list = await listShopBookings(barberUser, s.shopId, { from: new Date(), to: new Date(Date.now() + 9e8) });
    expect(list.map((b) => b.id)).toEqual([mine.id]);
    await expect(shopBookingAction(barberUser, theirs.id, 'cancel')).rejects.toMatchObject({ code: 'forbidden' });
    expect((await shopBookingAction(barberUser, mine.id, 'cancel', 'Sick')).status).toBe('cancelled');
  });
});
