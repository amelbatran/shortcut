import { can, type ShopAction } from '@shortcut/core';
import { db, type Db } from './db';
import { AppError, forbidden } from './errors';
import type { Membership, User } from './types';

export function requireUser(user: User | null): User {
  if (!user) throw new AppError('unauthorized', 'Sign in to continue.');
  return user;
}

export function requireAdmin(user: User | null): User {
  const u = requireUser(user);
  if (!u.isPlatformAdmin) throw forbidden();
  return u;
}

export async function membershipsOf(userId: string, sql: Db = db()) {
  return sql<(Membership & { shopName: string; shopSlug: string; shopStatus: string })[]>`
    SELECT m.shop_id, m.role, b.id AS barber_id, s.name AS shop_name, s.slug AS shop_slug, s.status AS shop_status
    FROM shop_members m JOIN shops s ON s.id = m.shop_id
    LEFT JOIN barbers b ON b.shop_id = m.shop_id AND b.user_id = m.user_id
    WHERE m.user_id = ${userId}
    ORDER BY s.name`;
}

/**
 * The single gate for every vendor operation: the user must be a member of
 * the shop with a role that grants the action. Platform admins pass for reads.
 */
export async function requireShopAccess(user: User | null, shopId: string, action: ShopAction, sql: Db = db()): Promise<Membership> {
  const u = requireUser(user);
  const [m] = await sql<Membership[]>`
    SELECT m.shop_id, m.role, b.id AS barber_id FROM shop_members m
    LEFT JOIN barbers b ON b.shop_id = m.shop_id AND b.user_id = m.user_id
    WHERE m.shop_id = ${shopId} AND m.user_id = ${u.id}`;
  if (m && can(m.role, action)) return m;
  if (!m && u.isPlatformAdmin && (action === 'shop.view' || action === 'bookings.view_all')) {
    return { shopId, role: 'manager', barberId: null };
  }
  throw forbidden();
}
