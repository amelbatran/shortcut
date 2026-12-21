import {
  parseClock,
  createI18n,
  currencyFor,
  resolvePolicy,
  slugify,
  type BarberInput,
  type ExceptionInput,
  type InviteInput,
  type ServiceInput,
  type ShopSignupInput,
  type ShopUpdateInput,
  type WorkingHoursInput,
} from '@shortcut/core';
import { requireShopAccess, requireUser } from './access';
import { INVITE_CLASH, toPhone } from './auth';
import { db, type Db } from './db';
import { AppError, forbidden, isOverlapError, notFound } from './errors';
import { sendSms } from './sms';
import { config } from './config';
import type { Barber, Service, Shop, User } from './types';

async function uniqueSlug(sql: Db, name: string): Promise<string> {
  const base = slugify(name) || 'shop';
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    const taken = await sql`SELECT 1 FROM shops WHERE slug = ${slug}`;
    if (!taken.length) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/**
 * A shop owner signs up. The shop starts as "pending" until a platform admin
 * approves it. The owner also gets a barber profile, since most owners cut too.
 */
export async function signupShop(user: User | null, input: ShopSignupInput & { ownerCuts?: boolean }, pool = db()): Promise<Shop> {
  const owner = requireUser(user);
  return pool.begin(async (sql) => {
    const phone = toPhone(input.phone);
    const slug = await uniqueSlug(sql, input.name);
    const [shop] = await sql<Shop[]>`
      INSERT INTO shops (name, slug, description, address_line, city, postal_code, country, latitude, longitude, timezone, phone, currency, policy)
      VALUES (${input.name}, ${slug}, ${input.description ?? ''}, ${input.addressLine}, ${input.city}, ${input.postalCode ?? ''}, ${input.country ?? 'EG'},
              ${input.latitude ?? null}, ${input.longitude ?? null}, ${input.timezone}, ${phone}, ${currencyFor(input.country ?? 'EG')}, ${sql.json(resolvePolicy({}))})
      RETURNING *`;
    await sql`INSERT INTO shop_members (shop_id, user_id, role) VALUES (${shop!.id}, ${owner.id}, 'owner')`;
    if (input.ownerCuts !== false) {
      await sql`INSERT INTO barbers (shop_id, user_id, display_name) VALUES (${shop!.id}, ${owner.id}, ${owner.name.split(' ')[0] || 'Owner'})`;
    }
    return shop!;
  });
}

export async function getShopForStaff(user: User | null, shopId: string, sql: Db = db()) {
  const m = await requireShopAccess(user, shopId, 'shop.view', sql);
  const [shop] = await sql<Shop[]>`SELECT * FROM shops WHERE id = ${shopId}`;
  if (!shop) throw notFound('This shop');
  return { shop, membership: m, policy: resolvePolicy(shop.policy) };
}

export async function updateShop(user: User | null, shopId: string, input: ShopUpdateInput, sql: Db = db()): Promise<Shop> {
  await requireShopAccess(user, shopId, 'shop.edit', sql);
  const [current] = await sql<Shop[]>`SELECT * FROM shops WHERE id = ${shopId}`;
  if (!current) throw notFound('This shop');
  const policy = input.policy ? { ...resolvePolicy(current.policy), ...input.policy } : current.policy;
  const [shop] = await sql<Shop[]>`
    UPDATE shops SET
      name = ${input.name ?? current.name},
      description = ${input.description ?? current.description},
      address_line = ${input.addressLine ?? current.addressLine},
      city = ${input.city ?? current.city},
      postal_code = ${input.postalCode ?? current.postalCode},
      country = ${input.country ?? current.country},
      latitude = ${input.latitude !== undefined ? input.latitude : current.latitude},
      longitude = ${input.longitude !== undefined ? input.longitude : current.longitude},
      timezone = ${input.timezone ?? current.timezone},
      phone = ${input.phone ? toPhone(input.phone) : current.phone},
      policy = ${sql.json(policy)}
    WHERE id = ${shopId} RETURNING *`;
  return shop!;
}

/* Services */

export async function listServices(user: User | null, shopId: string, sql: Db = db()) {
  await requireShopAccess(user, shopId, 'shop.view', sql);
  return sql<Service[]>`SELECT * FROM services WHERE shop_id = ${shopId} ORDER BY active DESC, sort_order, name`;
}

export async function upsertService(user: User | null, shopId: string, input: ServiceInput, serviceId?: string, pool = db()): Promise<Service> {
  await requireShopAccess(user, shopId, 'services.manage', pool);
  return pool.begin(async (sql) => {
    if (serviceId) {
      const [svc] = await sql<Service[]>`
        UPDATE services SET name = ${input.name}, description = ${input.description ?? ''}, duration_min = ${input.durationMin},
          buffer_min = ${input.bufferMin ?? 0}, price_cents = ${input.priceCents}, active = ${input.active ?? true}
        WHERE id = ${serviceId} AND shop_id = ${shopId} RETURNING *`;
      if (!svc) throw notFound('This service');
      return svc;
    }
    const [{ next } = { next: 0 }] = await sql<{ next: number }[]>`SELECT coalesce(max(sort_order) + 1, 0)::int AS next FROM services WHERE shop_id = ${shopId}`;
    const [svc] = await sql<Service[]>`
      INSERT INTO services (shop_id, name, description, duration_min, buffer_min, price_cents, active, sort_order)
      VALUES (${shopId}, ${input.name}, ${input.description ?? ''}, ${input.durationMin}, ${input.bufferMin ?? 0}, ${input.priceCents}, ${input.active ?? true}, ${next})
      RETURNING *`;
    // New services are offered by every active barber until the shop says otherwise.
    await sql`
      INSERT INTO barber_services (shop_id, barber_id, service_id)
      SELECT ${shopId}, id, ${svc!.id} FROM barbers WHERE shop_id = ${shopId} AND active`;
    return svc!;
  });
}

/** Services with bookings are hidden instead of deleted so history stays intact. */
export async function removeService(user: User | null, shopId: string, serviceId: string, sql: Db = db()) {
  await requireShopAccess(user, shopId, 'services.manage', sql);
  const used = await sql`SELECT 1 FROM bookings WHERE service_id = ${serviceId} LIMIT 1`;
  if (used.length) await sql`UPDATE services SET active = false WHERE id = ${serviceId} AND shop_id = ${shopId}`;
  else await sql`DELETE FROM services WHERE id = ${serviceId} AND shop_id = ${shopId}`;
}

/* Barbers, members and invites */

export interface StaffRow extends Barber {
  serviceIds: string[];
  phone: string | null;
  role: string | null;
  invitePending: boolean;
}

export async function listStaff(user: User | null, shopId: string, sql: Db = db()) {
  await requireShopAccess(user, shopId, 'shop.view', sql);
  const barbers = await sql<StaffRow[]>`
    SELECT b.*, u.phone, m.role,
      coalesce(array_agg(bs.service_id) FILTER (WHERE bs.service_id IS NOT NULL), '{}') AS service_ids,
      EXISTS (SELECT 1 FROM staff_invites i WHERE i.barber_id = b.id AND i.accepted_at IS NULL AND i.revoked_at IS NULL) AS invite_pending
    FROM barbers b
    LEFT JOIN users u ON u.id = b.user_id
    LEFT JOIN shop_members m ON m.shop_id = b.shop_id AND m.user_id = b.user_id
    LEFT JOIN barber_services bs ON bs.barber_id = b.id
    WHERE b.shop_id = ${shopId}
    GROUP BY b.id, u.phone, m.role
    ORDER BY b.active DESC, b.sort_order, b.display_name`;
  const members = await sql<{ userId: string; name: string; phone: string; role: string }[]>`
    SELECT m.user_id, u.name, u.phone, m.role FROM shop_members m JOIN users u ON u.id = m.user_id
    WHERE m.shop_id = ${shopId} ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END, u.name`;
  const invites = await sql<{ id: string; phone: string; role: string; barberId: string | null; createdAt: Date; lastError: string }[]>`
    SELECT id, phone, role, barber_id, created_at, last_error FROM staff_invites
    WHERE shop_id = ${shopId} AND accepted_at IS NULL AND revoked_at IS NULL ORDER BY created_at DESC`;
  return { barbers, members, invites };
}

export async function upsertBarber(user: User | null, shopId: string, input: BarberInput, barberId?: string, pool = db()): Promise<Barber> {
  await requireShopAccess(user, shopId, 'staff.manage', pool);
  return pool.begin(async (sql) => {
    let barber: Barber | undefined;
    if (barberId) {
      [barber] = await sql<Barber[]>`
        UPDATE barbers SET display_name = ${input.displayName}, bio = ${input.bio ?? ''}, active = ${input.active ?? true}
        WHERE id = ${barberId} AND shop_id = ${shopId} RETURNING *`;
      if (!barber) throw notFound('This barber');
    } else {
      [barber] = await sql<Barber[]>`
        INSERT INTO barbers (shop_id, display_name, bio, active, sort_order)
        VALUES (${shopId}, ${input.displayName}, ${input.bio ?? ''}, ${input.active ?? true},
                (SELECT coalesce(max(sort_order) + 1, 0) FROM barbers WHERE shop_id = ${shopId}))
        RETURNING *`;
      // Start new barbers on the shop's most common hours so they are bookable at once.
      await sql`
        INSERT INTO working_hours (barber_id, weekday, start_min, end_min)
        SELECT ${barber!.id}, weekday, start_min, end_min FROM (
          SELECT DISTINCT ON (wh.weekday) wh.weekday, wh.start_min, wh.end_min, count(*) OVER (PARTITION BY wh.weekday, wh.start_min, wh.end_min) AS n
          FROM working_hours wh JOIN barbers b ON b.id = wh.barber_id
          WHERE b.shop_id = ${shopId} AND b.active AND b.id <> ${barber!.id}
          ORDER BY wh.weekday, n DESC) common`;
    }
    const valid = await sql<{ id: string }[]>`SELECT id FROM services WHERE shop_id = ${shopId} AND id = ANY(${input.serviceIds ?? []})`;
    await sql`DELETE FROM barber_services WHERE barber_id = ${barber!.id}`;
    for (const s of valid) await sql`INSERT INTO barber_services (shop_id, barber_id, service_id) VALUES (${shopId}, ${barber!.id}, ${s.id})`;
    return barber!;
  });
}

export async function inviteStaff(user: User | null, shopId: string, input: InviteInput, pool = db()) {
  const inviter = requireUser(user);
  await requireShopAccess(inviter, shopId, 'staff.manage', pool);
  const phone = toPhone(input.phone);
  const result = await pool.begin(async (sql) => {
    if (input.barberId) {
      const [b] = await sql<Barber[]>`SELECT * FROM barbers WHERE id = ${input.barberId} AND shop_id = ${shopId}`;
      if (!b) throw notFound('This barber');
      if (b.userId) throw new AppError('conflict', '{name} is already linked to an account.', undefined, { name: b.displayName });
    }
    const [shop] = await sql<Shop[]>`SELECT * FROM shops WHERE id = ${shopId}`;
    const [existingUser] = await sql<User[]>`SELECT * FROM users WHERE phone = ${phone} AND deleted_at IS NULL`;
    if (existingUser) {
      // They already have an account: add them straight away.
      await sql`
        INSERT INTO shop_members (shop_id, user_id, role) VALUES (${shopId}, ${existingUser.id}, ${input.role})
        ON CONFLICT (shop_id, user_id) DO NOTHING`;
      if (input.barberId) {
        const clash = await sql`SELECT 1 FROM barbers WHERE shop_id = ${shopId} AND user_id = ${existingUser.id}`;
        if (clash.length) throw new AppError('conflict', 'That person already has a barber profile in this shop.');
        try {
          await sql.savepoint((sp) => sp`UPDATE barbers SET user_id = ${existingUser.id} WHERE id = ${input.barberId!}`);
        } catch (err) {
          if (isOverlapError(err)) throw new AppError('conflict', INVITE_CLASH);
          throw err;
        }
      }
      return { shop: shop!, added: true };
    }
    await sql`
      UPDATE staff_invites SET revoked_at = now()
      WHERE shop_id = ${shopId} AND phone = ${phone} AND accepted_at IS NULL AND revoked_at IS NULL`;
    await sql`
      INSERT INTO staff_invites (shop_id, phone, role, barber_id, invited_by)
      VALUES (${shopId}, ${phone}, ${input.role}, ${input.barberId ?? null}, ${inviter.id})`;
    return { shop: shop!, added: false };
  });
  // The new member has no language on record yet: write in the inviter's.
  const { t } = createI18n(inviter.locale ?? 'ar');
  await sendSms(
    phone,
    t('{who} added you to {shop} on Shortcut. Sign in with this number to see your schedule: {link}', {
      who: inviter.name || t('Your shop'),
      shop: result.shop.name,
      link: `${config.appUrl}/login?next=/dashboard`,
    }),
  );
  return result;
}

export async function revokeInvite(user: User | null, shopId: string, inviteId: string, sql: Db = db()) {
  await requireShopAccess(user, shopId, 'staff.manage', sql);
  await sql`UPDATE staff_invites SET revoked_at = now() WHERE id = ${inviteId} AND shop_id = ${shopId}`;
}

export async function removeMember(user: User | null, shopId: string, userId: string, pool = db()) {
  const actor = requireUser(user);
  const m = await requireShopAccess(actor, shopId, 'staff.manage', pool);
  await pool.begin(async (sql) => {
    const [target] = await sql<{ role: string }[]>`SELECT role FROM shop_members WHERE shop_id = ${shopId} AND user_id = ${userId}`;
    if (!target) throw notFound('This team member');
    if (target.role === 'owner') throw new AppError('conflict', 'The owner cannot be removed.');
    if (target.role === 'manager' && m.role !== 'owner') throw forbidden();
    await sql`DELETE FROM shop_members WHERE shop_id = ${shopId} AND user_id = ${userId}`;
    await sql`UPDATE barbers SET user_id = NULL WHERE shop_id = ${shopId} AND user_id = ${userId}`;
  });
}

/* Hours and time off */

async function requireHoursAccess(user: User | null, shopId: string, barberId: string, sql: Db) {
  const m = await requireShopAccess(user, shopId, 'hours.manage_own', sql);
  if (m.role === 'barber' && m.barberId !== barberId) throw forbidden();
  const [b] = await sql`SELECT 1 FROM barbers WHERE id = ${barberId} AND shop_id = ${shopId}`;
  if (!b) throw notFound('This barber');
}

export async function getHours(user: User | null, shopId: string, barberId: string, sql: Db = db()) {
  await requireHoursAccess(user, shopId, barberId, sql);
  const hours = await sql<{ weekday: number; startMin: number; endMin: number }[]>`
    SELECT weekday, start_min, end_min FROM working_hours WHERE barber_id = ${barberId} ORDER BY weekday, start_min`;
  const exceptions = await sql<{ id: string; startsAt: Date; endsAt: Date; kind: string; note: string }[]>`
    SELECT id, starts_at, ends_at, kind, note FROM availability_exceptions
    WHERE barber_id = ${barberId} AND ends_at > now() ORDER BY starts_at`;
  return { hours, exceptions };
}

export async function setHours(user: User | null, shopId: string, barberId: string, input: WorkingHoursInput, pool = db()) {
  await requireHoursAccess(user, shopId, barberId, pool);
  await pool.begin(async (sql) => {
    await sql`DELETE FROM working_hours WHERE barber_id = ${barberId}`;
    for (const h of input.hours) {
      await sql`INSERT INTO working_hours (barber_id, weekday, start_min, end_min) VALUES (${barberId}, ${h.weekday}, ${parseClock(h.start)}, ${parseClock(h.end)})`;
    }
  });
}

export async function addException(user: User | null, shopId: string, barberId: string, input: ExceptionInput, sql: Db = db()) {
  await requireHoursAccess(user, shopId, barberId, sql);
  const [row] = await sql<{ id: string }[]>`
    INSERT INTO availability_exceptions (barber_id, starts_at, ends_at, kind, note)
    VALUES (${barberId}, ${input.startsAt}, ${input.endsAt}, ${input.kind}, ${input.note ?? ''}) RETURNING id`;
  return row!;
}

export async function removeException(user: User | null, shopId: string, barberId: string, exceptionId: string, sql: Db = db()) {
  await requireHoursAccess(user, shopId, barberId, sql);
  await sql`DELETE FROM availability_exceptions WHERE id = ${exceptionId} AND barber_id = ${barberId}`;
}

/* Clients */

export async function listClients(user: User | null, shopId: string, sql: Db = db()) {
  await requireShopAccess(user, shopId, 'bookings.view_all', sql);
  return sql<{ name: string; phone: string; visits: number; noShows: number; lastVisit: Date | null; nextVisit: Date | null; spentCents: number }[]>`
    SELECT client_name AS name, client_phone AS phone,
      count(*) FILTER (WHERE status = 'completed')::int AS visits,
      count(*) FILTER (WHERE status = 'no_show')::int AS no_shows,
      max(starts_at) FILTER (WHERE status = 'completed') AS last_visit,
      min(starts_at) FILTER (WHERE status IN ('pending', 'confirmed') AND starts_at > now()) AS next_visit,
      coalesce(sum(price_cents) FILTER (WHERE status = 'completed'), 0)::int AS spent_cents
    FROM bookings WHERE shop_id = ${shopId} AND client_name <> ''
    GROUP BY client_name, client_phone
    ORDER BY max(starts_at) DESC LIMIT 500`;
}
