import { addDays, DEFAULT_POLICY, generateSlots, todayIn, type WorkingHoursRule } from '@shortcut/core';
import type { Sql } from './client';

const TZ = 'America/New_York';

interface ShopSeed {
  name: string;
  slug: string;
  description: string;
  address: string;
  postal: string;
  lat: number;
  lng: number;
  phone: string;
  status: 'approved' | 'pending';
  ownerPhone: string;
  autoConfirm?: boolean;
  services: { name: string; duration: number; buffer: number; price: number; description?: string }[];
  barbers: { name: string; bio: string; phone?: string; daysOff?: number[] }[];
}

export const SEED_PHONES = {
  admin: '+15550000000',
  owner: '+15550000001',
  owner2: '+15550000002',
  barber: '+15550000010',
  client: '+15550000100',
};

const SHOPS: ShopSeed[] = [
  {
    name: 'Northside Barber Co.',
    slug: 'northside-barber-co',
    description: 'Neighbourhood shop on Bedford Avenue since 2014. Fades, classic cuts and hot-towel shaves.',
    address: '214 Bedford Ave',
    postal: '11249',
    lat: 40.7172,
    lng: -73.9573,
    phone: '+17185550101',
    status: 'approved',
    ownerPhone: SEED_PHONES.owner,
    services: [
      { name: 'Classic cut', duration: 30, buffer: 0, price: 3500, description: 'Scissor or clipper cut, wash and style.' },
      { name: 'Skin fade', duration: 45, buffer: 0, price: 4500, description: 'Bald or skin fade blended to your length on top.' },
      { name: 'Beard trim & line-up', duration: 20, buffer: 0, price: 2000 },
      { name: 'Cut + beard', duration: 60, buffer: 0, price: 6000 },
    ],
    barbers: [
      { name: 'Marcus', bio: 'Fades and tapers. 10 years behind the chair.', phone: SEED_PHONES.barber },
      { name: 'Dee', bio: 'Textured cuts, curls and colour.' },
      { name: 'Luis', bio: 'Classic scissor work and hot-towel shaves.', daysOff: [1] },
      { name: 'Sam', bio: 'Kids cuts and quick clean-ups.', daysOff: [3] },
    ],
  },
  {
    name: 'Fade Theory',
    slug: 'fade-theory',
    description: 'Precision fades and designs. Walk-ins welcome when a chair is free.',
    address: '88 Grand St',
    postal: '11211',
    lat: 40.7142,
    lng: -73.9614,
    phone: '+17185550102',
    status: 'approved',
    ownerPhone: SEED_PHONES.owner2,
    autoConfirm: false,
    services: [
      { name: 'Signature fade', duration: 45, buffer: 15, price: 5000 },
      { name: 'Fade + design', duration: 60, buffer: 15, price: 6500 },
      { name: 'Kids cut (under 12)', duration: 30, buffer: 0, price: 3000 },
    ],
    barbers: [
      { name: 'Andre', bio: 'Designs and freestyle parts.' },
      { name: 'Kim', bio: 'Low fades and crops.' },
    ],
  },
  {
    name: 'Bedford Cuts & Shave',
    slug: 'bedford-cuts-and-shave',
    description: 'Old-school barbershop. Straight-razor shaves and gentlemen\u2019s cuts.',
    address: '512 Bedford Ave',
    postal: '11249',
    lat: 40.7086,
    lng: -73.9636,
    phone: '+17185550103',
    status: 'approved',
    ownerPhone: SEED_PHONES.owner,
    services: [
      { name: 'Gentleman\u2019s cut', duration: 30, buffer: 0, price: 3000 },
      { name: 'Straight-razor shave', duration: 30, buffer: 10, price: 3500 },
      { name: 'Cut & shave', duration: 60, buffer: 10, price: 6000 },
    ],
    barbers: [
      { name: 'Tony', bio: 'Forty years of straight-razor shaves.' },
      { name: 'Rafa', bio: 'Classic cuts and beard sculpting.' },
    ],
  },
  {
    name: 'Crown & Clipper',
    slug: 'crown-and-clipper',
    description: 'New shop opening on Metropolitan Avenue.',
    address: '301 Metropolitan Ave',
    postal: '11211',
    lat: 40.7141,
    lng: -73.9551,
    phone: '+17185550104',
    status: 'pending',
    ownerPhone: '+15550000003',
    services: [{ name: 'Haircut', duration: 30, buffer: 0, price: 3000 }],
    barbers: [{ name: 'Jess', bio: '' }],
  },
];

const CLIENT_NAMES = ['Jay R.', 'Alex P.', 'Omar K.', 'Theo M.', 'Ben S.', 'Nia W.', 'Sam L.', 'Ravi D.', 'Leo F.', 'Max T.', 'Dev A.', 'Kai H.'];
const COMMENTS = ['Best fade in the neighbourhood.', 'Always on time, great chat.', 'Clean shop and a sharp cut.', 'Booked in seconds, in and out in 40 minutes.', ''];

async function upsertUser(sql: Sql, phone: string, name: string, isAdmin = false): Promise<string> {
  const [row] = await sql<{ id: string }[]>`
    INSERT INTO users (phone, name, is_platform_admin) VALUES (${phone}, ${name}, ${isAdmin})
    ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name, is_platform_admin = EXCLUDED.is_platform_admin
    RETURNING id`;
  return row!.id;
}

/** Fills an empty database with demo shops, staff, services, hours and bookings. */
export async function seed(sql: Sql, now = new Date()): Promise<void> {
  const [existing] = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM shops`;
  if (existing && existing.count > 0) return;

  await upsertUser(sql, SEED_PHONES.admin, 'Platform Admin', true);
  const clientId = await upsertUser(sql, SEED_PHONES.client, 'Alex Rivera');
  const owners: Record<string, string> = {
    [SEED_PHONES.owner]: await upsertUser(sql, SEED_PHONES.owner, 'Jordan Hale'),
    [SEED_PHONES.owner2]: await upsertUser(sql, SEED_PHONES.owner2, 'Priya Shah'),
    '+15550000003': await upsertUser(sql, '+15550000003', 'Chris Ng'),
  };
  const barberUser = await upsertUser(sql, SEED_PHONES.barber, 'Marcus Bell');

  const today = todayIn(TZ, now);
  let clientIdx = 0;

  for (const s of SHOPS) {
    const policy = { ...DEFAULT_POLICY, autoConfirm: s.autoConfirm ?? true };
    const [shop] = await sql<{ id: string }[]>`
      INSERT INTO shops (name, slug, description, address_line, city, postal_code, country, latitude, longitude, timezone, phone, status, policy, approved_at)
      VALUES (${s.name}, ${s.slug}, ${s.description}, ${s.address}, 'Brooklyn', ${s.postal}, 'US', ${s.lat}, ${s.lng}, ${TZ}, ${s.phone}, ${s.status},
              ${sql.json(policy)}, ${s.status === 'approved' ? now : null})
      RETURNING id`;
    const shopId = shop!.id;
    await sql`INSERT INTO shop_members (shop_id, user_id, role) VALUES (${shopId}, ${owners[s.ownerPhone]!}, 'owner')`;

    const services: { id: string; duration: number; buffer: number; price: number }[] = [];
    for (const [i, svc] of s.services.entries()) {
      const [row] = await sql<{ id: string }[]>`
        INSERT INTO services (shop_id, name, description, duration_min, buffer_min, price_cents, sort_order)
        VALUES (${shopId}, ${svc.name}, ${svc.description ?? ''}, ${svc.duration}, ${svc.buffer}, ${svc.price}, ${i}) RETURNING id`;
      services.push({ id: row!.id, duration: svc.duration, buffer: svc.buffer, price: svc.price });
    }

    for (const [i, b] of s.barbers.entries()) {
      const userId = b.phone === SEED_PHONES.barber ? barberUser : null;
      const [row] = await sql<{ id: string }[]>`
        INSERT INTO barbers (shop_id, user_id, display_name, bio, sort_order) VALUES (${shopId}, ${userId}, ${b.name}, ${b.bio}, ${i}) RETURNING id`;
      const barberId = row!.id;
      if (userId) await sql`INSERT INTO shop_members (shop_id, user_id, role) VALUES (${shopId}, ${userId}, 'barber')`;
      for (const svc of services) await sql`INSERT INTO barber_services (shop_id, barber_id, service_id) VALUES (${shopId}, ${barberId}, ${svc.id})`;

      const hours: WorkingHoursRule[] = [];
      for (let weekday = 1; weekday <= 6; weekday++) {
        if (b.daysOff?.includes(weekday)) continue;
        hours.push({ weekday, start: '09:00', end: weekday === 6 ? '17:00' : '18:00' });
        await sql`INSERT INTO working_hours (barber_id, weekday, start_min, end_min) VALUES (${barberId}, ${weekday}, 540, ${weekday === 6 ? 1020 : 1080})`;
      }
      if (s.status !== 'approved') continue;

      // Past completed bookings with reviews, then upcoming ones.
      for (let d = -14; d <= 6; d++) {
        const date = addDays(today, d);
        const slots = generateSlots({ timezone: TZ, date, durationMin: 30, bufferMin: 0, stepMin: 30, workingHours: hours, now: new Date(0) });
        const picks = slots.filter((_, idx) => (idx + i + d) % (d < 0 ? 7 : 3) === 0);
        for (const slot of picks) {
          const svc = services[(clientIdx + i) % services.length]!;
          const startsAt = new Date(slot.startsAt);
          if (d >= 0 && startsAt <= now) continue;
          const endsAt = new Date(startsAt.getTime() + svc.duration * 60_000);
          const blockedUntil = new Date(endsAt.getTime() + svc.buffer * 60_000);
          const name = CLIENT_NAMES[clientIdx++ % CLIENT_NAMES.length]!;
          const status = d < 0 ? (clientIdx % 17 === 0 ? 'no_show' : 'completed') : !policy.autoConfirm && clientIdx % 4 === 0 ? 'pending' : 'confirmed';
          const rows = await sql<{ id: string }[]>`
            INSERT INTO bookings (shop_id, barber_id, service_id, client_name, client_phone, starts_at, ends_at, blocked_until, status, source, price_cents, currency)
            SELECT ${shopId}, ${barberId}, ${svc.id}, ${name}, '', ${startsAt}, ${endsAt}, ${blockedUntil}, ${status}, 'web', ${svc.price}, 'USD'
            WHERE NOT EXISTS (
              SELECT 1 FROM bookings WHERE barber_id = ${barberId} AND status IN ('pending', 'confirmed', 'completed', 'no_show')
                AND tstzrange(starts_at, blocked_until) && tstzrange(${startsAt}::timestamptz, ${blockedUntil}::timestamptz))
            RETURNING id`;
          const id = rows[0]?.id;
          if (id && status === 'completed' && clientIdx % 3 === 0) {
            const rating = clientIdx % 11 === 0 ? 4 : 5;
            await sql`INSERT INTO reviews (booking_id, shop_id, rating, comment) VALUES (${id}, ${shopId}, ${rating}, ${COMMENTS[clientIdx % COMMENTS.length]!})`;
          }
        }
      }
    }
  }

  // The demo client: one past visit and one upcoming booking at Northside with Marcus.
  const [north] = await sql<{ id: string }[]>`SELECT id FROM shops WHERE slug = 'northside-barber-co'`;
  const [marcus] = await sql<{ id: string }[]>`SELECT id FROM barbers WHERE shop_id = ${north!.id} AND display_name = 'Marcus'`;
  const [fade] = await sql<{ id: string; durationMin: number; priceCents: number }[]>`
    SELECT id, duration_min, price_cents FROM services WHERE shop_id = ${north!.id} AND name = 'Skin fade'`;
  for (const offset of [-21, 4, 5, 6]) {
    const date = addDays(today, offset);
    const slots = generateSlots({
      timezone: TZ, date, durationMin: fade!.durationMin, bufferMin: 0, now: new Date(0),
      workingHours: [1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: '10:30', end: '11:15' })),
    });
    const slot = slots[0];
    if (!slot) continue;
    const status = offset < 0 ? 'completed' : 'confirmed';
    const inserted = await sql`
      INSERT INTO bookings (shop_id, barber_id, service_id, client_id, client_name, client_phone, starts_at, ends_at, blocked_until, status, source, price_cents, currency)
      SELECT ${north!.id}, ${marcus!.id}, ${fade!.id}, ${clientId}, 'Alex Rivera', ${SEED_PHONES.client}, ${slot.startsAt}, ${slot.endsAt}, ${slot.endsAt}, ${status}, 'app', ${fade!.priceCents}, 'USD'
      WHERE NOT EXISTS (
        SELECT 1 FROM bookings WHERE barber_id = ${marcus!.id} AND status IN ('pending', 'confirmed', 'completed', 'no_show')
          AND tstzrange(starts_at, blocked_until) && tstzrange(${slot.startsAt}::timestamptz, ${slot.endsAt}::timestamptz))
      RETURNING id`;
    if (inserted.length && status === 'confirmed') break;
  }
  await sql`INSERT INTO favorites (user_id, shop_id) VALUES (${clientId}, ${north!.id})`;
}
