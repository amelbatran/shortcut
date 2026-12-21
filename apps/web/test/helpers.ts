import { randomUUID } from 'node:crypto';
import { DateTime } from 'luxon';
import { db } from '@/server/db';
import type { User } from '@/server/types';

let phoneSeq = Math.floor(Math.random() * 1_000_000);

export async function makeUser(name = 'Test User', opts: { admin?: boolean } = {}): Promise<User> {
  const phone = `+1555${String(phoneSeq++).padStart(7, '0')}`;
  const [u] = await db()<User[]>`INSERT INTO users (phone, name, is_platform_admin) VALUES (${phone}, ${name}, ${opts.admin ?? false}) RETURNING *`;
  return u!;
}

export const TZ = 'America/New_York';

/** An approved shop open every day 09:00–17:00 with two barbers and two services. */
export async function makeShop(opts: { autoConfirm?: boolean; status?: string; bufferMin?: number } = {}) {
  const sql = db();
  const owner = await makeUser('Owner');
  const slug = `shop-${randomUUID().slice(0, 8)}`;
  const policy = { autoConfirm: opts.autoConfirm ?? true, minLeadMinutes: 0, cancelWindowHours: 24, bookingWindowDays: 60, slotStepMinutes: 15 };
  const [shop] = await sql<{ id: string; slug: string }[]>`
    INSERT INTO shops (name, slug, address_line, city, timezone, phone, status, policy)
    VALUES ('Test Shop', ${slug}, '1 Main St', 'Brooklyn', ${TZ}, '+17185550000', ${opts.status ?? 'approved'}, ${sql.json(policy)})
    RETURNING id, slug`;
  await sql`INSERT INTO shop_members (shop_id, user_id, role) VALUES (${shop!.id}, ${owner.id}, 'owner')`;
  const [cut] = await sql<{ id: string }[]>`
    INSERT INTO services (shop_id, name, duration_min, buffer_min, price_cents) VALUES (${shop!.id}, 'Cut', 30, ${opts.bufferMin ?? 0}, 3500) RETURNING id`;
  const [fade] = await sql<{ id: string }[]>`
    INSERT INTO services (shop_id, name, duration_min, buffer_min, price_cents) VALUES (${shop!.id}, 'Fade', 45, 0, 4500) RETURNING id`;
  const barbers: string[] = [];
  for (const name of ['Ann', 'Bob']) {
    const [b] = await sql<{ id: string }[]>`INSERT INTO barbers (shop_id, display_name) VALUES (${shop!.id}, ${name}) RETURNING id`;
    barbers.push(b!.id);
    for (const s of [cut!.id, fade!.id]) await sql`INSERT INTO barber_services (shop_id, barber_id, service_id) VALUES (${shop!.id}, ${b!.id}, ${s})`;
    for (let wd = 1; wd <= 7; wd++) await sql`INSERT INTO working_hours (barber_id, weekday, start_min, end_min) VALUES (${b!.id}, ${wd}, 540, 1020)`;
  }
  return { shopId: shop!.id, slug: shop!.slug, owner, cutId: cut!.id, fadeId: fade!.id, barberIds: barbers as [string, string] };
}

/** A local time a few days ahead in the test zone, as an ISO instant. */
export function at(daysAhead: number, clock: string): string {
  const [h, m] = clock.split(':').map(Number);
  return DateTime.now().setZone(TZ).plus({ days: daysAhead }).set({ hour: h, minute: m, second: 0, millisecond: 0 }).toUTC().toISO()!;
}

export function localDate(daysAhead: number): string {
  return DateTime.now().setZone(TZ).plus({ days: daysAhead }).toISODate()!;
}
