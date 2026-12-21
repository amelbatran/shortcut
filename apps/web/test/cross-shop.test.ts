import { afterAll, describe, expect, it } from 'vitest';
import { closeSql } from '@shortcut/db';
import { db } from '@/server/db';
import { getAvailability } from '@/server/availability';
import { createBooking, listBusyElsewhere, listShopBookings } from '@/server/bookings';
import { requestCode, verifyCode } from '@/server/auth';
import { inviteStaff } from '@/server/vendor';
import { membershipsOf } from '@/server/access';
import { at, localDate, makeShop, makeUser } from './helpers';

afterAll(() => closeSql());

/** Two shops where the first barber of each is the same person. */
async function sharedBarber() {
  const a = await makeShop();
  const b = await makeShop();
  const person = await makeUser('Sami Two-Shops');
  await db()`UPDATE barbers SET user_id = ${person.id} WHERE id IN (${a.barberIds[0]}, ${b.barberIds[0]})`;
  return { a, b, person };
}

describe('one calendar per person across shops', () => {
  it('hides a time booked at the other shop', async () => {
    const { a, b } = await sharedBarber();
    const client = await makeUser();
    const startsAt = at(3, '12:00');
    await createBooking(client, { shopId: a.shopId, serviceId: a.cutId, barberId: a.barberIds[0], startsAt, notes: '' });
    const avail = await getAvailability({ shopId: b.shopId, serviceId: b.cutId, date: localDate(3), barberId: b.barberIds[0] });
    const times = avail.slots.map((s) => s.startsAt);
    expect(times).not.toContain(new Date(startsAt).toISOString());
    // 30 minutes earlier would run into the other booking too.
    expect(times).not.toContain(new Date(new Date(startsAt).getTime() - 15 * 60_000).toISOString());
    expect(times).toContain(new Date(new Date(startsAt).getTime() + 30 * 60_000).toISOString());
  });

  it('refuses a booking that clashes with the other shop, even in a race', async () => {
    const { a, b } = await sharedBarber();
    const [c1, c2] = [await makeUser(), await makeUser()];
    const startsAt = at(4, '15:00');
    const results = await Promise.allSettled([
      createBooking(c1, { shopId: a.shopId, serviceId: a.cutId, barberId: a.barberIds[0], startsAt, notes: '' }),
      createBooking(c2, { shopId: b.shopId, serviceId: b.cutId, barberId: b.barberIds[0], startsAt, notes: '' }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason.code).toBe('slot_taken');
  });

  it('shows the other shop only a busy block, never its booking', async () => {
    const { a, b } = await sharedBarber();
    const client = await makeUser('Private Client');
    const booked = await createBooking(client, { shopId: a.shopId, serviceId: a.cutId, barberId: a.barberIds[0], startsAt: at(5, '10:00'), notes: '' });
    const range = { from: new Date(Date.now()), to: new Date(Date.now() + 10 * 86_400_000) };
    const busy = await listBusyElsewhere(b.owner, b.shopId, range);
    expect(busy).toHaveLength(1);
    expect(Object.keys(busy[0]!).sort()).toEqual(['barberId', 'endsAt', 'startsAt']);
    expect(busy[0]!.barberId).toBe(b.barberIds[0]);
    const theirs = await listShopBookings(b.owner, b.shopId, range);
    expect(theirs.map((x) => x.id)).not.toContain(booked.id);
    // The shop where it was booked sees no busy block of its own.
    expect(await listBusyElsewhere(a.owner, a.shopId, range)).toHaveLength(0);
  });

  it('keeps an invite open when linking would double-book the person', async () => {
    const a = await makeShop();
    const b = await makeShop();
    const phone = `+1555${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;
    const person = (await verifyCode({ phone, code: (await requestCode(phone)).devCode!, name: 'Rana' })).user;
    await inviteStaff(a.owner, a.shopId, { phone, role: 'barber', barberId: a.barberIds[0] });
    // Shop B booked its unlinked profile at the time the person already works at shop A.
    const startsAt = at(6, '11:00');
    await createBooking(await makeUser(), { shopId: a.shopId, serviceId: a.cutId, barberId: a.barberIds[0], startsAt, notes: '' });
    await createBooking(await makeUser(), { shopId: b.shopId, serviceId: b.cutId, barberId: b.barberIds[0], startsAt, notes: '' });

    await expect(inviteStaff(b.owner, b.shopId, { phone, role: 'barber', barberId: b.barberIds[0] })).rejects.toMatchObject({ code: 'conflict' });
    const [row] = await db()<{ userId: string | null }[]>`SELECT user_id FROM barbers WHERE id = ${b.barberIds[0]}`;
    expect(row!.userId).toBeNull();
    expect((await membershipsOf(person.id)).map((m) => m.shopId)).toEqual([a.shopId]);
  });

  it('a new barber with clashing bookings can still sign in; the invite waits', async () => {
    const a = await makeShop();
    const b = await makeShop();
    const phone = `+1555${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;
    await inviteStaff(a.owner, a.shopId, { phone, role: 'barber', barberId: a.barberIds[0] });
    await inviteStaff(b.owner, b.shopId, { phone, role: 'barber', barberId: b.barberIds[0] });
    const startsAt = at(6, '13:00');
    await createBooking(await makeUser(), { shopId: a.shopId, serviceId: a.cutId, barberId: a.barberIds[0], startsAt, notes: '' });
    await createBooking(await makeUser(), { shopId: b.shopId, serviceId: b.cutId, barberId: b.barberIds[0], startsAt, notes: '' });

    const r = await verifyCode({ phone, code: (await requestCode(phone)).devCode!, name: 'Karim' });
    const shops = (await membershipsOf(r.user.id)).map((m) => m.shopId);
    expect(shops).toHaveLength(1);
    const open = await db()<{ lastError: string }[]>`
      SELECT last_error FROM staff_invites WHERE phone = ${phone} AND accepted_at IS NULL AND revoked_at IS NULL`;
    expect(open).toHaveLength(1);
    expect(open[0]!.lastError).toMatch(/another shop/);
  });
});

describe('search', () => {
  it('finds Arabic service names from an English word and back', async () => {
    const { searchShops } = await import('@/server/shops');
    const s = await makeShop();
    await db()`INSERT INTO services (shop_id, name, duration_min, price_cents) VALUES (${s.shopId}, 'فيد سيجنتشر', 45, 25000)`;
    expect((await searchShops({ q: 'fade', limit: 200 })).map((x) => x.id)).toContain(s.shopId);
    expect((await searchShops({ q: 'فيد', limit: 200 })).map((x) => x.id)).toContain(s.shopId);
  });
});
