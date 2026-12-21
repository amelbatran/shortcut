import { requireAdmin } from './access';
import { db, type Db } from './db';
import { AppError, notFound } from './errors';
import { sendSms } from './sms';
import { config } from './config';
import type { Shop, ShopStatus, User } from './types';

export async function listShopsForAdmin(user: User | null, status: ShopStatus | 'all' = 'all', sql: Db = db()) {
  requireAdmin(user);
  return sql<(Shop & { ownerName: string; ownerPhone: string; barberCount: number; bookings30d: number })[]>`
    SELECT s.*, coalesce(u.name, '') AS owner_name, coalesce(u.phone, '') AS owner_phone,
      (SELECT count(*)::int FROM barbers b WHERE b.shop_id = s.id AND b.active) AS barber_count,
      (SELECT count(*)::int FROM bookings bk WHERE bk.shop_id = s.id AND bk.created_at > now() - interval '30 days') AS bookings_30d
    FROM shops s
    LEFT JOIN shop_members m ON m.shop_id = s.id AND m.role = 'owner'
    LEFT JOIN users u ON u.id = m.user_id
    WHERE (${status} = 'all' OR s.status = ${status})
    ORDER BY CASE s.status WHEN 'pending' THEN 0 ELSE 1 END, s.created_at DESC`;
}

const NEXT: Record<'approve' | 'reject' | 'suspend' | 'reinstate', { from: ShopStatus[]; to: ShopStatus }> = {
  approve: { from: ['pending', 'rejected'], to: 'approved' },
  reject: { from: ['pending'], to: 'rejected' },
  suspend: { from: ['approved'], to: 'suspended' },
  reinstate: { from: ['suspended'], to: 'approved' },
};

export async function setShopStatus(user: User | null, shopId: string, action: keyof typeof NEXT, reason = '', sql: Db = db()) {
  requireAdmin(user);
  const [shop] = await sql<Shop[]>`SELECT * FROM shops WHERE id = ${shopId}`;
  if (!shop) throw notFound('This shop');
  const rule = NEXT[action];
  if (!rule.from.includes(shop.status)) throw new AppError('conflict', `A ${shop.status} shop cannot be ${action}d.`);
  const [updated] = await sql<Shop[]>`
    UPDATE shops SET status = ${rule.to}, status_reason = ${reason},
      approved_at = CASE WHEN ${rule.to} = 'approved' THEN coalesce(approved_at, now()) ELSE approved_at END
    WHERE id = ${shopId} RETURNING *`;
  const [owner] = await sql<{ phone: string }[]>`
    SELECT u.phone FROM shop_members m JOIN users u ON u.id = m.user_id WHERE m.shop_id = ${shopId} AND m.role = 'owner'`;
  if (owner) {
    const text =
      rule.to === 'approved'
        ? `${shop.name} is live on Shortcut. Share your booking link: ${config.appUrl}/b/${shop.slug}`
        : rule.to === 'rejected'
          ? `We couldn't approve ${shop.name} on Shortcut.${reason ? ` Reason: ${reason}.` : ''} Reply to this text if you have questions.`
          : `${shop.name} has been paused on Shortcut.${reason ? ` Reason: ${reason}.` : ''}`;
    await sendSms(owner.phone, text);
  }
  return updated!;
}

export async function platformStats(user: User | null, sql: Db = db()) {
  requireAdmin(user);
  const [row] = await sql<{ shops: number; pending: number; clients: number; bookings30d: number; noShowRate: number }[]>`
    SELECT
      (SELECT count(*)::int FROM shops WHERE status = 'approved') AS shops,
      (SELECT count(*)::int FROM shops WHERE status = 'pending') AS pending,
      (SELECT count(*)::int FROM users WHERE deleted_at IS NULL) AS clients,
      (SELECT count(*)::int FROM bookings WHERE created_at > now() - interval '30 days') AS bookings_30d,
      (SELECT coalesce(avg((status = 'no_show')::int)::float, 0) FROM bookings WHERE status IN ('completed', 'no_show') AND starts_at > now() - interval '30 days') AS no_show_rate`;
  return row!;
}

export async function hideReview(user: User | null, reviewId: string, hidden: boolean, sql: Db = db()) {
  requireAdmin(user);
  await sql`UPDATE reviews SET hidden = ${hidden} WHERE id = ${reviewId}`;
}
