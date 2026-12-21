import { createI18n, DEFAULT_LOCALE, nextPeriod, resolvePolicy, type GatewayId, type Locale } from '@shortcut/core';
import { requireAdmin, requireShopAccess, requireUser } from '../access';
import { config } from '../config';
import { db, type Db, type Sql } from '../db';
import { AppError, notFound } from '../errors';
import { queueBookingNotifications, queueNotification } from '../notifications';
import type { Booking, BookingView, Shop, User } from '../types';
import { gateways, http } from './index';
import { getActiveGateway, getGatewayConfig, returnUrlFor, webhookUrlFor } from './settings';
import { SignatureError, type IncomingRequest, type PaymentOutcome } from './types';

export type ReturnTo = 'web' | 'app';
export type PaymentStatus = 'created' | 'paid' | 'failed' | 'expired' | 'refunded' | 'refund_failed';

export interface Payment {
  id: string;
  purpose: 'booking' | 'shop_fee';
  bookingId: string | null;
  shopId: string;
  userId: string | null;
  gateway: GatewayId;
  mode: 'test' | 'live';
  amountCents: number;
  currency: string;
  months: number | null;
  status: PaymentStatus;
  refundedCents: number;
  providerTxnId: string;
  providerOrderId: string;
  checkoutUrl: string;
  returnTo: ReturnTo;
  error: string;
  createdAt: Date;
  paidAt: Date | null;
}

const noGateway = () => new AppError('conflict', 'Online payment is not available right now. You can pay at the shop.');

/** The booking's view plus what getBookingView needs; imported lazily to avoid a cycle. */
async function bookingView(sql: Db, id: string): Promise<BookingView> {
  const { getBookingView } = await import('../bookings');
  return (await getBookingView(sql, id))!;
}

/**
 * Records a payment and asks the active gateway for a checkout page. Runs
 * outside any transaction: it calls the gateway over the network.
 */
async function startCheckout(
  pool: Sql,
  p: {
    purpose: Payment['purpose'];
    bookingId?: string | null;
    shopId: string;
    user: User;
    amountCents: number;
    currency: string;
    months?: number;
    returnTo: ReturnTo;
    description: string;
  },
): Promise<{ paymentId: string; checkoutUrl: string }> {
  const active = await getActiveGateway(pool);
  if (!active) throw noGateway();
  const { gateway, cfg } = active;
  const [row] = await pool<{ id: string }[]>`
    INSERT INTO payments (purpose, booking_id, shop_id, user_id, gateway, mode, amount_cents, currency, months, return_to)
    VALUES (${p.purpose}, ${p.bookingId ?? null}, ${p.shopId}, ${p.user.id}, ${gateway.id}, ${cfg.mode}, ${p.amountCents}, ${p.currency},
            ${p.months ?? null}, ${p.returnTo})
    RETURNING id`;
  const paymentId = row!.id;
  try {
    const result = await gateway.createCheckout(
      cfg,
      {
        paymentId,
        amountCents: p.amountCents,
        currency: p.currency,
        description: p.description,
        customer: { name: p.user.name || 'Shortcut client', phone: p.user.phone, email: p.user.email },
        returnUrl: `${returnUrlFor(gateway.id)}?pid=${paymentId}`,
        webhookUrl: webhookUrlFor(gateway.id),
        locale: p.user.locale ?? DEFAULT_LOCALE,
      },
      http,
    );
    await pool`
      UPDATE payments SET checkout_url = ${result.redirectUrl}, provider_order_id = ${result.providerOrderId ?? ''}, updated_at = now()
      WHERE id = ${paymentId}`;
    return { paymentId, checkoutUrl: result.redirectUrl };
  } catch (err) {
    await pool`UPDATE payments SET status = 'failed', error = ${String((err as Error).message).slice(0, 500)}, updated_at = now() WHERE id = ${paymentId}`;
    console.error('[payments] checkout failed', err);
    throw new AppError('conflict', 'We could not open the payment page. Try again in a minute.');
  }
}

/** What a booking still owes online: its unpaid hold, or the rest of the price when paying by choice. */
async function amountToPay(sql: Db, b: Booking & { paymentStatus: string; paidCents: number }): Promise<number> {
  if (b.paymentStatus === 'awaiting') {
    const held = await holdAmountCents(sql, b.id);
    if (held) return held;
  }
  return Math.max(0, b.priceCents - b.paidCents);
}

/**
 * Opens the payment page for a booking: to finish a hold, or to pay ahead
 * when the shop allows it.
 */
export async function startBookingPayment(
  user: User | null,
  bookingId: string,
  opts: { returnTo?: ReturnTo; amountCents?: number } = {},
  pool = db(),
) {
  const u = requireUser(user);
  const [b] = await pool<(Booking & { paymentStatus: string; paidCents: number; holdExpiresAt: Date | null; shopName: string; serviceName: string; policy: Shop['policy'] })[]>`
    SELECT bk.*, s.name AS shop_name, s.policy, sv.name AS service_name FROM bookings bk
    JOIN shops s ON s.id = bk.shop_id JOIN services sv ON sv.id = bk.service_id
    WHERE bk.id = ${bookingId}`;
  if (!b || b.clientId !== u.id) throw notFound('This booking');
  if (b.status !== 'pending' && b.status !== 'confirmed') throw new AppError('conflict', 'This booking is already {status}.', undefined, { status: b.status });
  if (b.paymentStatus === 'awaiting' && b.holdExpiresAt && b.holdExpiresAt.getTime() < Date.now()) {
    throw new AppError('conflict', 'The time to pay for this booking ran out. Book again.');
  }
  if (b.paymentStatus !== 'awaiting' && resolvePolicy(b.policy).onlinePayment === 'off') {
    throw new AppError('conflict', 'This shop takes payment at the shop.');
  }
  const amount = opts.amountCents ?? (await amountToPay(pool, b));
  if (amount <= 0) throw new AppError('conflict', 'This booking is already paid.');
  return startCheckout(pool, {
    purpose: 'booking',
    bookingId: b.id,
    shopId: b.shopId,
    user: u,
    amountCents: amount,
    currency: b.currency,
    returnTo: opts.returnTo ?? 'web',
    description: `${b.serviceName} – ${b.shopName}`,
  });
}

/** The shop owner pays the monthly fee online. */
export async function startShopFeePayment(user: User | null, shopId: string, months: number, opts: { returnTo?: ReturnTo } = {}, pool = db()) {
  await requireShopAccess(user, shopId, 'billing.manage', pool);
  const u = requireUser(user);
  if (!Number.isInteger(months) || months < 1 || months > 12) throw new AppError('bad_request', 'Pay for 1 to 12 months at a time.');
  const [shop] = await pool<Shop[]>`SELECT * FROM shops WHERE id = ${shopId}`;
  if (!shop) throw notFound('This shop');
  if (!shop.trialEndsAt) throw new AppError('conflict', 'This shop has not been approved yet.');
  if (shop.monthlyFeeCents <= 0) throw new AppError('conflict', 'This shop has no monthly fee to pay.');
  return startCheckout(pool, {
    purpose: 'shop_fee',
    shopId,
    user: u,
    amountCents: shop.monthlyFeeCents * months,
    currency: config.platformCurrency,
    months,
    returnTo: opts.returnTo ?? 'web',
    description: `Shortcut – ${shop.name} (${months} mo)`,
  });
}

async function logEvent(sql: Db, e: { paymentId: string | null; gateway: string; kind: 'webhook' | 'return' | 'refund' | 'lookup'; verified: boolean; outcome: string; payload: unknown }) {
  await sql`
    INSERT INTO payment_events (payment_id, gateway, kind, verified, outcome, payload)
    VALUES (${e.paymentId}, ${e.gateway}, ${e.kind}, ${e.verified}, ${e.outcome}, ${sql.json((e.payload ?? {}) as never)})`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Applies a verified gateway result. Idempotent: a payment is marked paid
 * once, however many callbacks say so. Returns what needs a refund afterwards.
 */
async function applyOutcome(pool: Sql, gatewayId: GatewayId, kind: 'webhook' | 'return' | 'lookup', o: PaymentOutcome): Promise<{ payment: Payment | null; refund: boolean }> {
  if (!UUID.test(o.paymentId)) {
    await logEvent(pool, { paymentId: null, gateway: gatewayId, kind, verified: true, outcome: `unknown:${o.status}`, payload: o.raw });
    return { payment: null, refund: false };
  }
  const work = async (sql: Db) => {
    const [p] = await sql<Payment[]>`SELECT * FROM payments WHERE id = ${o.paymentId} FOR UPDATE`;
    await logEvent(sql, { paymentId: p ? p.id : null, gateway: gatewayId, kind, verified: true, outcome: o.status, payload: o.raw });
    if (!p || p.gateway !== gatewayId) return { payment: null, refund: false };
    const ids = { txn: o.providerTxnId || p.providerTxnId, order: o.providerOrderId || p.providerOrderId };

    if (o.status === 'refunded') {
      if (p.status === 'paid') {
        await sql`UPDATE payments SET status = 'refunded', refunded_cents = amount_cents, updated_at = now() WHERE id = ${p.id}`;
      }
      return { payment: p, refund: false };
    }
    if (o.status === 'pending') return { payment: p, refund: false };
    if (o.status === 'failed') {
      if (p.status === 'created') await sql`UPDATE payments SET status = 'failed', error = 'Declined by the gateway', updated_at = now() WHERE id = ${p.id}`;
      return { payment: p, refund: false };
    }

    // Paid.
    if (p.status === 'paid' || p.status === 'refunded' || p.status === 'refund_failed') return { payment: p, refund: false };
    if (o.amountCents !== undefined && o.amountCents !== p.amountCents) {
      await sql`UPDATE payments SET error = ${`Amount mismatch: gateway says ${o.amountCents}`}, updated_at = now() WHERE id = ${p.id}`;
      return { payment: p, refund: false };
    }
    await sql`
      UPDATE payments SET status = 'paid', paid_at = now(), provider_txn_id = ${ids.txn}, provider_order_id = ${ids.order}, error = '', updated_at = now()
      WHERE id = ${p.id}`;

    if (p.purpose === 'shop_fee') {
      const [shop] = await sql<Shop[]>`SELECT * FROM shops WHERE id = ${p.shopId} FOR UPDATE`;
      const period = nextPeriod(shop!, p.months ?? 1);
      await sql`
        INSERT INTO shop_payments (shop_id, amount_cents, currency, period_start, period_end, note, recorded_by, payment_id)
        VALUES (${p.shopId}, ${p.amountCents}, ${p.currency}, ${period.start}, ${period.end}, ${`Paid online (${gateways[gatewayId].name})`}, ${p.userId}, ${p.id})`;
      await sql`UPDATE shops SET paid_through = ${period.end} WHERE id = ${p.shopId}`;
      return { payment: p, refund: false };
    }

    const [b] = await sql<(Booking & { paymentStatus: string; statusAfterPayment: 'pending' | 'confirmed' | null })[]>`
      SELECT * FROM bookings WHERE id = ${p.bookingId} FOR UPDATE`;
    if (!b || (b.status !== 'pending' && b.status !== 'confirmed')) {
      // The hold was released (or the booking cancelled) before the money arrived: give it back.
      return { payment: p, refund: true };
    }
    if (b.paymentStatus === 'awaiting') {
      const next = b.statusAfterPayment ?? 'confirmed';
      await sql`
        UPDATE bookings SET payment_status = 'paid', paid_cents = paid_cents + ${p.amountCents}, status = ${next},
          hold_expires_at = NULL, updated_at = now()
        WHERE id = ${b.id}`;
      const view = await bookingView(sql, b.id);
      await queueBookingNotifications(sql, next === 'confirmed' ? 'created' : 'requested', view);
    } else {
      await sql`UPDATE bookings SET payment_status = 'paid', paid_cents = paid_cents + ${p.amountCents}, updated_at = now() WHERE id = ${b.id}`;
    }
    return { payment: p, refund: false };
  };
  const result = await pool.begin(work);
  if (result.refund && result.payment) await refundPayment(result.payment.id, 'Paid after the booking was released', pool);
  return result;
}

/** A gateway's server-to-server callback. Throws SignatureError for forged ones. */
export async function handleWebhook(gatewayId: string, req: IncomingRequest, pool = db()) {
  const gw = gateways[gatewayId as GatewayId];
  if (!gw) throw notFound('This payment gateway');
  const cfg = await getGatewayConfig(gw.id, pool);
  if (!cfg) throw new SignatureError(gw.id, 'gateway is not set up');
  let outcome: PaymentOutcome | null;
  try {
    outcome = await gw.handleWebhook(cfg, req, http);
  } catch (err) {
    if (err instanceof SignatureError) {
      await logEvent(pool, { paymentId: null, gateway: gw.id, kind: 'webhook', verified: false, outcome: 'rejected', payload: { body: req.rawBody.slice(0, 4000), query: req.query } });
    }
    throw err;
  }
  if (!outcome) return { ok: true, ignored: true };
  await applyOutcome(pool, gw.id, 'webhook', outcome);
  return { ok: true };
}

/** Where to send the payer once they come back from the payment page. */
export function destinationFor(p: Pick<Payment, 'purpose' | 'bookingId' | 'shopId' | 'returnTo'>, status: string): string {
  const q = `payment=${encodeURIComponent(status)}`;
  if (p.purpose === 'booking' && p.bookingId) {
    return p.returnTo === 'app' ? `shortcut://booking/${p.bookingId}?${q}` : `${config.appUrl}/bookings/${p.bookingId}?${q}`;
  }
  return `${config.appUrl}/dashboard/${p.shopId}/settings?${q}#billing`;
}

/** The payer's browser comes back from the gateway. */
export async function handleReturn(gatewayId: string, query: Record<string, string>, pool = db()): Promise<string> {
  const gw = gateways[gatewayId as GatewayId];
  const pid = query.pid ?? '';
  if (!gw || !UUID.test(pid)) return `${config.appUrl}/bookings`;
  const cfg = await getGatewayConfig(gw.id, pool);
  if (cfg) {
    try {
      const outcome = await gw.handleReturn(cfg, query, http);
      // The return is ours only if it names the same payment we sent the payer off with.
      if (outcome && (outcome.paymentId === pid || !outcome.paymentId)) await applyOutcome(pool, gw.id, 'return', { ...outcome, paymentId: pid });
    } catch (err) {
      console.error('[payments] return check failed', err);
    }
  }
  const [p] = await pool<Payment[]>`SELECT * FROM payments WHERE id = ${pid}`;
  if (!p) return `${config.appUrl}/bookings`;
  return destinationFor(p, p.status === 'created' ? 'processing' : p.status);
}

/** Gives a paid payment back in full. Never throws: a failure is recorded for the admin. */
export async function refundPayment(paymentId: string, reason: string, pool = db()): Promise<'refunded' | 'refund_failed' | 'skipped'> {
  const [p] = await pool<Payment[]>`
    UPDATE payments SET status = 'refund_failed', error = 'Refund in progress', updated_at = now()
    WHERE id = ${paymentId} AND status = 'paid' RETURNING *`;
  if (!p) return 'skipped';
  const amount = p.amountCents - p.refundedCents;
  try {
    const cfg = await getGatewayConfig(p.gateway, pool);
    if (!cfg) throw new Error('gateway settings are gone');
    await gateways[p.gateway].refund(
      cfg,
      { amountCents: amount, currency: p.currency, providerTxnId: p.providerTxnId, providerOrderId: p.providerOrderId, paymentId: p.id },
      http,
    );
    await pool.begin(async (sql) => {
      await sql`UPDATE payments SET status = 'refunded', refunded_cents = amount_cents, error = '', updated_at = now() WHERE id = ${p.id}`;
      await logEvent(sql, { paymentId: p.id, gateway: p.gateway, kind: 'refund', verified: true, outcome: 'refunded', payload: { reason, amount } });
      if (p.bookingId) {
        await sql`UPDATE bookings SET payment_status = 'refunded', paid_cents = greatest(0, paid_cents - ${amount}), updated_at = now() WHERE id = ${p.bookingId}`;
        const [b] = await sql<(BookingView & { clientLocale: Locale | null })[]>`
          SELECT bk.id, bk.client_id, bk.client_phone, s.name AS shop_name, u.locale AS client_locale
          FROM bookings bk JOIN shops s ON s.id = bk.shop_id LEFT JOIN users u ON u.id = bk.client_id WHERE bk.id = ${p.bookingId}`;
        if (b?.clientPhone) {
          const i18n = createI18n(b.clientLocale ?? DEFAULT_LOCALE);
          await queueNotification(sql, {
            bookingId: b.id,
            userId: b.clientId,
            toPhone: b.clientPhone,
            type: 'payment_refunded',
            body: i18n.t('We refunded {amount} for your booking at {shop}. It can take a few days to show on your card or wallet.', {
              amount: i18n.price(amount, p.currency),
              shop: b.shopName,
            }),
          });
        }
      }
    });
    return 'refunded';
  } catch (err) {
    const msg = String((err as Error).message).slice(0, 500);
    await pool`UPDATE payments SET status = 'refund_failed', error = ${msg}, updated_at = now() WHERE id = ${p.id}`;
    await logEvent(pool, { paymentId: p.id, gateway: p.gateway, kind: 'refund', verified: false, outcome: 'refund_failed', payload: { reason, error: msg } });
    console.error('[payments] refund failed', err);
    return 'refund_failed';
  }
}

/** Refunds everything paid online for a booking (after a cancellation the client is owed). */
export async function refundBooking(bookingId: string, reason: string, pool = db()) {
  const paid = await pool<{ id: string }[]>`SELECT id FROM payments WHERE booking_id = ${bookingId} AND status = 'paid'`;
  const results = [];
  for (const p of paid) results.push(await refundPayment(p.id, reason, pool));
  return results;
}

/** Admin retries a refund that failed. */
export async function retryRefund(user: User | null, paymentId: string, pool = db()) {
  requireAdmin(user);
  const [p] = await pool<Payment[]>`UPDATE payments SET status = 'paid' WHERE id = ${paymentId} AND status = 'refund_failed' RETURNING *`;
  if (!p) throw new AppError('conflict', 'This payment has no failed refund.');
  return refundPayment(p.id, 'Retried by an admin', pool);
}

/**
 * Releases slots held for payments that never came. Run by the worker every
 * minute. A payment that lands later is refunded automatically.
 */
export async function sweepExpiredHolds(now = new Date(), pool = db()): Promise<number> {
  return pool.begin(async (sql) => {
    const rows = await sql<{ id: string }[]>`
      UPDATE bookings SET status = 'cancelled', payment_status = 'none', hold_expires_at = NULL,
        status_reason = 'Payment not completed', updated_at = now()
      WHERE payment_status = 'awaiting' AND status = 'pending' AND hold_expires_at < ${now}
      RETURNING id`;
    if (rows.length) {
      await sql`UPDATE payments SET status = 'expired', updated_at = now() WHERE booking_id = ANY(${rows.map((r) => r.id)}::uuid[]) AND status = 'created'`;
    }
    return rows.length;
  });
}

// ---- Admin: payments, shop balances and payouts ----

export async function listRecentPayments(user: User | null, limit = 50, sql: Db = db()) {
  requireAdmin(user);
  return sql<(Payment & { shopName: string; userName: string })[]>`
    SELECT p.*, s.name AS shop_name, coalesce(u.name, '') AS user_name FROM payments p
    JOIN shops s ON s.id = p.shop_id LEFT JOIN users u ON u.id = p.user_id
    WHERE p.status <> 'created' OR p.created_at > now() - interval '1 day'
    ORDER BY p.created_at DESC LIMIT ${limit}`;
}

export interface ShopBalance {
  shopId: string;
  shopName: string;
  currency: string;
  collectedCents: number;
  paidOutCents: number;
  balanceCents: number;
}

/** What the platform has collected online for each shop's bookings, less refunds and payouts. */
export async function shopBalances(user: User | null, sql: Db = db()): Promise<ShopBalance[]> {
  requireAdmin(user);
  return sql<ShopBalance[]>`
    WITH collected AS (
      SELECT shop_id, currency, sum(amount_cents - refunded_cents)::int AS cents FROM payments
      WHERE purpose = 'booking' AND status IN ('paid', 'refunded', 'refund_failed') GROUP BY shop_id, currency
    ), paid_out AS (
      SELECT shop_id, currency, sum(amount_cents)::int AS cents FROM shop_payouts GROUP BY shop_id, currency
    )
    SELECT s.id AS shop_id, s.name AS shop_name, coalesce(c.currency, po.currency) AS currency,
      coalesce(c.cents, 0) AS collected_cents, coalesce(po.cents, 0) AS paid_out_cents,
      coalesce(c.cents, 0) - coalesce(po.cents, 0) AS balance_cents
    FROM shops s
    LEFT JOIN collected c ON c.shop_id = s.id
    LEFT JOIN paid_out po ON po.shop_id = s.id AND (c.currency IS NULL OR po.currency = c.currency)
    WHERE c.cents IS NOT NULL OR po.cents IS NOT NULL
    ORDER BY balance_cents DESC, s.name`;
}

export async function recordPayout(user: User | null, shopId: string, input: { amountCents: number; reference?: string }, pool = db()) {
  const admin = requireAdmin(user);
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) throw new AppError('bad_request', 'Enter an amount above zero.');
  return pool.begin(async (sql) => {
    const [shop] = await sql<Shop[]>`SELECT * FROM shops WHERE id = ${shopId} FOR UPDATE`;
    if (!shop) throw notFound('This shop');
    const [bal] = await sql<{ cents: number }[]>`
      SELECT (coalesce((SELECT sum(amount_cents - refunded_cents) FROM payments WHERE shop_id = ${shopId} AND purpose = 'booking'
                         AND status IN ('paid', 'refunded', 'refund_failed')), 0)
            - coalesce((SELECT sum(amount_cents) FROM shop_payouts WHERE shop_id = ${shopId}), 0))::int AS cents`;
    if (input.amountCents > (bal?.cents ?? 0)) throw new AppError('bad_request', 'That is more than this shop is owed.');
    await sql`
      INSERT INTO shop_payouts (shop_id, amount_cents, currency, reference, recorded_by)
      VALUES (${shopId}, ${input.amountCents}, ${shop.currency}, ${input.reference ?? ''}, ${admin.id})`;
  });
}

/** Online payments for one booking, for the booking page. */
export async function bookingPayments(sql: Db, bookingId: string) {
  return sql<Pick<Payment, 'id' | 'status' | 'amountCents' | 'currency' | 'refundedCents' | 'createdAt' | 'gateway'>[]>`
    SELECT id, status, amount_cents, currency, refunded_cents, created_at, gateway FROM payments
    WHERE booking_id = ${bookingId} AND status <> 'created' ORDER BY created_at`;
}

/** What a client must pay to keep a held slot: the amount of the booking's latest payment attempt. */
export async function holdAmountCents(sql: Db, bookingId: string): Promise<number> {
  const [last] = await sql<{ amountCents: number }[]>`
    SELECT amount_cents FROM payments WHERE booking_id = ${bookingId} AND purpose = 'booking' ORDER BY created_at DESC LIMIT 1`;
  return last?.amountCents ?? 0;
}

/** The shop's own view of its online takings. */
export async function shopPaymentSummary(user: User | null, shopId: string, sql: Db = db()) {
  await requireShopAccess(user, shopId, 'billing.manage', sql);
  const [row] = await sql<{ collectedCents: number; paidOutCents: number }[]>`
    SELECT
      coalesce((SELECT sum(amount_cents - refunded_cents) FROM payments WHERE shop_id = ${shopId} AND purpose = 'booking'
                AND status IN ('paid', 'refunded', 'refund_failed')), 0)::int AS collected_cents,
      coalesce((SELECT sum(amount_cents) FROM shop_payouts WHERE shop_id = ${shopId}), 0)::int AS paid_out_cents`;
  return { ...row!, balanceCents: row!.collectedCents - row!.paidOutCents };
}
