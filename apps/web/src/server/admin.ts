import { billingState, createI18n, nextPeriod, trialEnd, type BillingState, type Locale } from '@shortcut/core';
import { requireAdmin, requireUser } from './access';
import { db, type Db } from './db';
import { AppError, notFound } from './errors';
import { sendSms } from './sms';
import { config } from './config';
import type { Shop, ShopStatus, User } from './types';

export async function listShopsForAdmin(user: User | null, status: ShopStatus | 'all' = 'all', sql: Db = db()) {
  requireAdmin(user);
  const rows = await sql<(Shop & { ownerName: string; ownerPhone: string; barberCount: number; bookings30d: number })[]>`
    SELECT s.*, coalesce(u.name, '') AS owner_name, coalesce(u.phone, '') AS owner_phone,
      (SELECT count(*)::int FROM barbers b WHERE b.shop_id = s.id AND b.active) AS barber_count,
      (SELECT count(*)::int FROM bookings bk WHERE bk.shop_id = s.id AND bk.created_at > now() - interval '30 days') AS bookings_30d
    FROM shops s
    LEFT JOIN shop_members m ON m.shop_id = s.id AND m.role = 'owner'
    LEFT JOIN users u ON u.id = m.user_id
    WHERE (${status} = 'all' OR s.status = ${status})
    ORDER BY CASE s.status WHEN 'pending' THEN 0 ELSE 1 END, s.created_at DESC`;
  const now = new Date();
  return rows.map((r) => ({ ...r, billing: billingState(r, now) as BillingState }));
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
  if (!rule.from.includes(shop.status)) throw new AppError('conflict', 'This change is not possible for a {status} shop.', undefined, { status: shop.status });
  const admin = requireUser(user);
  // The first approval starts the free months and fixes the shop's fee.
  const firstApproval = rule.to === 'approved' && !shop.approvedAt;
  const now = new Date();
  const [updated] = await sql<Shop[]>`
    UPDATE shops SET status = ${rule.to}, status_reason = ${reason},
      approved_at = CASE WHEN ${firstApproval} THEN ${now} ELSE approved_at END,
      approved_by = CASE WHEN ${firstApproval} THEN ${admin.id}::uuid ELSE approved_by END,
      trial_ends_at = CASE WHEN ${firstApproval} THEN ${trialEnd(now)} ELSE trial_ends_at END,
      monthly_fee_cents = CASE WHEN ${firstApproval} AND monthly_fee_cents = 0 THEN ${config.monthlyFeeCents} ELSE monthly_fee_cents END
    WHERE id = ${shopId} RETURNING *`;
  const [owner] = await sql<{ phone: string; locale: Locale }[]>`
    SELECT u.phone, u.locale FROM shop_members m JOIN users u ON u.id = m.user_id WHERE m.shop_id = ${shopId} AND m.role = 'owner'`;
  if (owner) {
    const { t } = createI18n(owner.locale);
    const v = { shop: shop.name, link: `${config.appUrl}/b/${shop.slug}`, reason };
    const text =
      rule.to === 'approved'
        ? firstApproval
          ? t('{shop} is live on Shortcut, free for your first 3 months. Share your booking link: {link}', v)
          : t('{shop} is live on Shortcut again. Your booking link: {link}', v)
        : rule.to === 'rejected'
          ? reason
            ? t("We couldn't approve {shop} on Shortcut. Reason: {reason}. Reply to this text if you have questions.", v)
            : t("We couldn't approve {shop} on Shortcut. Reply to this text if you have questions.", v)
          : reason
            ? t('{shop} has been paused on Shortcut. Reason: {reason}.', v)
            : t('{shop} has been paused on Shortcut.', v);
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

/**
 * Records a shop's monthly fee, paid outside the app (cash, bank transfer or
 * wallet), and extends the time it is covered.
 */
export async function recordShopPayment(
  user: User | null,
  shopId: string,
  input: { months: number; amountCents?: number; note?: string },
  pool = db(),
) {
  const admin = requireAdmin(user);
  if (!Number.isInteger(input.months) || input.months < 1 || input.months > 12) throw new AppError('bad_request', 'Pay for 1 to 12 months at a time.');
  return pool.begin(async (sql) => {
    const [shop] = await sql<Shop[]>`SELECT * FROM shops WHERE id = ${shopId} FOR UPDATE`;
    if (!shop) throw notFound('This shop');
    if (!shop.trialEndsAt) throw new AppError('conflict', 'This shop has not been approved yet.');
    const period = nextPeriod(shop, input.months);
    const amount = input.amountCents ?? shop.monthlyFeeCents * input.months;
    await sql`
      INSERT INTO shop_payments (shop_id, amount_cents, currency, period_start, period_end, note, recorded_by)
      VALUES (${shopId}, ${amount}, ${config.platformCurrency}, ${period.start}, ${period.end}, ${input.note ?? ''}, ${admin.id})`;
    await sql`UPDATE shops SET paid_through = ${period.end} WHERE id = ${shopId}`;
    return { ...period, amountCents: amount };
  });
}

export async function listShopPayments(user: User | null, shopId: string, sql: Db = db()) {
  requireAdmin(user);
  return sql<{ id: string; amountCents: number; currency: string; periodStart: string; periodEnd: string; note: string; createdAt: Date }[]>`
    SELECT id, amount_cents, currency, period_start::text, period_end::text, note, created_at
    FROM shop_payments WHERE shop_id = ${shopId} ORDER BY period_end DESC`;
}
