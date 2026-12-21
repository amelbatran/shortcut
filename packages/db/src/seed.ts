import { addDays, DEFAULT_POLICY, generateSlots, todayIn, trialEnd, type WorkingHoursRule } from '@shortcut/core';
import type { Sql } from './client';

const TZ = 'Africa/Cairo';
const CURRENCY = 'EGP';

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

/**
 * Demo accounts use the fictional US 555 range on purpose: Egypt has no
 * reserved range for made-up numbers, and a configured SMS provider must
 * never text a real person. Type them with the leading +1.
 */
export const SEED_PHONES = {
  admin: '+15550000000',
  owner: '+15550000001',
  owner2: '+15550000002',
  owner3: '+15550000003',
  barber: '+15550000010',
  client: '+15550000100',
};

// Prices are in piastres (1 EGP = 100).
const SHOPS: ShopSeed[] = [
  {
    name: 'Zamalek Barber House',
    slug: 'zamalek-barber-house',
    description: 'Neighbourhood shop on 26th of July Street since 2014. Fades, classic cuts and hot-towel shaves.',
    address: '18 26th of July St, Zamalek',
    postal: '11211',
    lat: 30.0626,
    lng: 31.2197,
    phone: '+20227350101',
    status: 'approved',
    ownerPhone: SEED_PHONES.owner,
    services: [
      { name: 'Classic cut', duration: 30, buffer: 0, price: 15000, description: 'Scissor or clipper cut, wash and style.' },
      { name: 'Skin fade', duration: 45, buffer: 0, price: 20000, description: 'Bald or skin fade blended to your length on top.' },
      { name: 'Beard trim & line-up', duration: 20, buffer: 0, price: 10000 },
      { name: 'Cut + beard', duration: 60, buffer: 0, price: 28000 },
    ],
    barbers: [
      { name: 'Karim', bio: 'Fades and tapers. 10 years behind the chair. Also at Fade Lab on Thursdays.', phone: SEED_PHONES.barber, daysOff: [4] },
      { name: 'Hassan', bio: 'Textured cuts and curls.' },
      { name: 'Omar', bio: 'Classic scissor work and hot-towel shaves.', daysOff: [1] },
      { name: 'Youssef', bio: 'Kids cuts and quick clean-ups.', daysOff: [3] },
    ],
  },
  {
    name: 'Fade Lab Maadi',
    slug: 'fade-lab-maadi',
    description: 'فيد دقيق وتصميمات. نستقبل بدون حجز لو في كرسي فاضي.',
    address: '12 Road 9, Maadi',
    postal: '11431',
    lat: 29.9602,
    lng: 31.2569,
    phone: '+20223580102',
    status: 'approved',
    ownerPhone: SEED_PHONES.owner2,
    autoConfirm: false,
    services: [
      { name: 'فيد سيجنتشر', duration: 45, buffer: 15, price: 25000 },
      { name: 'فيد + تصميم', duration: 60, buffer: 15, price: 32000 },
      { name: 'قصة أطفال (تحت ١٢ سنة)', duration: 30, buffer: 0, price: 12000 },
    ],
    barbers: [
      { name: 'Karim', bio: 'فيد وتابر.', phone: SEED_PHONES.barber },
      { name: 'Mahmoud', bio: 'تصميمات وفرق حر.' },
      { name: 'Tarek', bio: 'لو فيد وكروب.' },
    ],
  },
  {
    name: 'Korba Classic Cuts',
    slug: 'korba-classic-cuts',
    description: 'Old-school barbershop in Heliopolis. Straight-razor shaves and gentlemen\u2019s cuts.',
    address: '45 Baghdad St, Korba, Heliopolis',
    postal: '11341',
    lat: 30.0911,
    lng: 31.3225,
    phone: '+20224150103',
    status: 'approved',
    ownerPhone: SEED_PHONES.owner,
    services: [
      { name: 'Gentleman\u2019s cut', duration: 30, buffer: 0, price: 13000 },
      { name: 'Straight-razor shave', duration: 30, buffer: 10, price: 9000 },
      { name: 'Cut & shave', duration: 60, buffer: 10, price: 20000 },
    ],
    barbers: [
      { name: 'Ahmed', bio: 'Forty years of straight-razor shaves.' },
      { name: 'Mostafa', bio: 'Classic cuts and beard sculpting.' },
    ],
  },
  {
    name: 'Crown & Clipper',
    slug: 'crown-and-clipper',
    description: 'New shop opening on 90th Street, New Cairo.',
    address: '90th St, Fifth Settlement, New Cairo',
    postal: '11835',
    lat: 30.0287,
    lng: 31.4706,
    phone: '+20225600104',
    status: 'pending',
    ownerPhone: SEED_PHONES.owner3,
    services: [{ name: 'Haircut', duration: 30, buffer: 0, price: 15000 }],
    barbers: [{ name: 'Ziad', bio: '' }],
  },
];

/** Cairo shops open late. Friday opens after the midday prayer. */
const dayHours = (weekday: number) => (weekday === 5 ? { start: 14 * 60, end: 23 * 60 } : { start: 11 * 60, end: 23 * 60 });
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const CLIENT_NAMES = ['Ahmed S.', 'Omar K.', 'Youssef M.', 'Mohamed A.', 'Ali H.', 'Seif T.', 'Hamza R.', 'Adham N.', 'Karim F.', 'Mazen E.', 'Nour E.', 'Ziad W.'];
const COMMENTS = ['Best fade in Cairo.', 'أحسن حلاق في المنطقة، دايماً في الميعاد.', 'Clean shop and a sharp cut.', 'حجزت في ثواني وخلصت في ٤٠ دقيقة.', ''];

async function upsertUser(sql: Sql, phone: string, name: string, isAdmin = false, locale: 'ar' | 'en' = 'ar'): Promise<string> {
  const [row] = await sql<{ id: string }[]>`
    INSERT INTO users (phone, name, is_platform_admin, locale) VALUES (${phone}, ${name}, ${isAdmin}, ${locale})
    ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name, is_platform_admin = EXCLUDED.is_platform_admin, locale = EXCLUDED.locale
    RETURNING id`;
  return row!.id;
}

/** Fills an empty database with demo shops, staff, services, hours and bookings. */
export async function seed(sql: Sql, now = new Date()): Promise<void> {
  const [existing] = await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM shops`;
  if (existing && existing.count > 0) return;

  const adminId = await upsertUser(sql, SEED_PHONES.admin, 'Platform Admin', true);
  const clientId = await upsertUser(sql, SEED_PHONES.client, 'Mostafa Adel', false, 'ar');
  const owners: Record<string, string> = {
    [SEED_PHONES.owner]: await upsertUser(sql, SEED_PHONES.owner, 'Hesham Nabil', false, 'en'),
    [SEED_PHONES.owner2]: await upsertUser(sql, SEED_PHONES.owner2, 'Dina Fawzy'),
    [SEED_PHONES.owner3]: await upsertUser(sql, SEED_PHONES.owner3, 'Sherif Gamal'),
  };
  // Works at two shops with one calendar: Zamalek most days, Fade Lab on Thursdays.
  const barberUser = await upsertUser(sql, SEED_PHONES.barber, 'Karim Saad');

  const today = todayIn(TZ, now);
  let clientIdx = 0;

  for (const s of SHOPS) {
    const policy = { ...DEFAULT_POLICY, autoConfirm: s.autoConfirm ?? true };
    const approved = s.status === 'approved';
    // Approved five weeks ago, so the demo shops are still in their free months.
    const approvedAt = new Date(now.getTime() - 35 * 86_400_000);
    const [shop] = await sql<{ id: string }[]>`
      INSERT INTO shops (name, slug, description, address_line, city, postal_code, country, latitude, longitude, timezone, phone, currency, status, policy,
                         approved_at, approved_by, trial_ends_at, monthly_fee_cents)
      VALUES (${s.name}, ${s.slug}, ${s.description}, ${s.address}, 'Cairo', ${s.postal}, 'EG', ${s.lat}, ${s.lng}, ${TZ}, ${s.phone}, ${CURRENCY}, ${s.status},
              ${sql.json(policy)}, ${approved ? approvedAt : null}, ${approved ? adminId : null},
              ${approved ? trialEnd(approvedAt) : null}, ${approved ? 50_000 : 0})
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
      // The two-shop barber works at Fade Lab on Thursdays only.
      const shared = userId && s.slug === 'fade-lab-maadi';
      for (let weekday = 1; weekday <= 7; weekday++) {
        if (b.daysOff?.includes(weekday) || (shared && weekday !== 4)) continue;
        const h = dayHours(weekday);
        hours.push({ weekday, start: clock(h.start), end: clock(h.end) });
        await sql`INSERT INTO working_hours (barber_id, weekday, start_min, end_min) VALUES (${barberId}, ${weekday}, ${h.start}, ${h.end})`;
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
            SELECT ${shopId}, ${barberId}, ${svc.id}, ${name}, '', ${startsAt}, ${endsAt}, ${blockedUntil}, ${status}, 'web', ${svc.price}, ${CURRENCY}
            WHERE NOT EXISTS (
              SELECT 1 FROM bookings WHERE (barber_id = ${barberId} OR barber_user_id = ${userId}) AND status IN ('pending', 'confirmed', 'completed', 'no_show')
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

  // The demo client: one past visit and one upcoming booking at Zamalek with Karim.
  const [north] = await sql<{ id: string }[]>`SELECT id FROM shops WHERE slug = 'zamalek-barber-house'`;
  const [marcus] = await sql<{ id: string }[]>`SELECT id FROM barbers WHERE shop_id = ${north!.id} AND display_name = 'Karim'`;
  const [fade] = await sql<{ id: string; durationMin: number; priceCents: number }[]>`
    SELECT id, duration_min, price_cents FROM services WHERE shop_id = ${north!.id} AND name = 'Skin fade'`;
  for (const offset of [-21, 4, 5, 6]) {
    const date = addDays(today, offset);
    const slots = generateSlots({
      timezone: TZ, date, durationMin: fade!.durationMin, bufferMin: 0, now: new Date(0),
      workingHours: [1, 2, 3, 5, 6, 7].map((weekday) => ({ weekday, start: '18:30', end: '19:15' })),
    });
    const slot = slots[0];
    if (!slot) continue;
    const status = offset < 0 ? 'completed' : 'confirmed';
    const inserted = await sql`
      INSERT INTO bookings (shop_id, barber_id, service_id, client_id, client_name, client_phone, starts_at, ends_at, blocked_until, status, source, price_cents, currency)
      SELECT ${north!.id}, ${marcus!.id}, ${fade!.id}, ${clientId}, 'Mostafa Adel', ${SEED_PHONES.client}, ${slot.startsAt}, ${slot.endsAt}, ${slot.endsAt}, ${status}, 'app', ${fade!.priceCents}, ${CURRENCY}
      WHERE NOT EXISTS (
        SELECT 1 FROM bookings WHERE (barber_id = ${marcus!.id} OR barber_user_id = ${barberUser}) AND status IN ('pending', 'confirmed', 'completed', 'no_show')
          AND tstzrange(starts_at, blocked_until) && tstzrange(${slot.startsAt}::timestamptz, ${slot.endsAt}::timestamptz))
      RETURNING id`;
    if (inserted.length && status === 'confirmed') break;
  }
  await sql`INSERT INTO favorites (user_id, shop_id) VALUES (${clientId}, ${north!.id})`;
}
