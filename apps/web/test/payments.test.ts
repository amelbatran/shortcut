import { createHmac } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { closeSql } from '@shortcut/db';
import { db } from '@/server/db';
import { cancelByClient, createBooking, getBookingView, listPendingRequests, shopBookingAction } from '@/server/bookings';
import { setHttpForTests, type HttpFetch } from '@/server/payments';
import { paymob, paymobCallbackHmac, PAYMOB_HMAC_FIELDS } from '@/server/payments/paymob';
import { kashier, kashierOrderHash, kashierRedirectSignature, kashierWebhookSignature } from '@/server/payments/kashier';
import { geideaSessionSignature, geideaTimestamp, splitPhone } from '@/server/payments/geidea';
import { listGatewaySettings, saveGatewaySettings, setActiveGateway } from '@/server/payments/settings';
import { handleReturn, handleWebhook, recordPayout, shopBalances, startShopFeePayment, sweepExpiredHolds } from '@/server/payments/service';
import { decryptSecrets, encryptSecrets } from '@/server/payments/secrets';
import { at, makeShop, makeUser } from './helpers';

const KASHIER = { merchantId: 'MID-1-2', apiKey: 'kashier-api-key-123', secretKey: 'kashier-secret-456' };

afterAll(async () => {
  await db()`UPDATE payment_gateways SET is_active = false`;
  await closeSql();
});

describe('gateway signatures', () => {
  it('Paymob: HMAC-SHA512 over the 20 fields in order, booleans as words', () => {
    const obj = {
      amount_cents: 15000, created_at: '2026-12-01T10:00:00', currency: 'EGP', error_occured: false, has_parent_transaction: false, id: 99,
      integration_id: 7, is_3d_secure: true, is_auth: false, is_capture: false, is_refunded: false, is_standalone_payment: true, is_voided: false,
      order: { id: 555 }, owner: 3, pending: false, source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' }, success: true,
    };
    const joined = '150002026-12-01T10:00:00EGPfalsefalse997truefalsefalsefalsetruefalse5553false2346MasterCardcardtrue';
    expect(PAYMOB_HMAC_FIELDS).toHaveLength(20);
    expect(paymobCallbackHmac(obj, 'k')).toBe(createHmac('sha512', 'k').update(joined).digest('hex'));
  });

  it('Kashier: order hash, redirect and webhook signatures', () => {
    expect(kashierOrderHash('key', 'MID-1', 'ord1', '150.00', 'EGP')).toBe(createHmac('sha256', 'key').update('/?payment=MID-1.ord1.150.00.EGP').digest('hex'));
    const q = { paymentStatus: 'SUCCESS', merchantOrderId: 'ord1', amount: '150.00', currency: 'EGP' };
    const canon = 'paymentStatus=SUCCESS&cardDataToken=null&maskedCard=null&merchantOrderId=ord1&orderId=null&cardBrand=null&orderReference=null&transactionId=null&amount=150.00&currency=EGP';
    expect(kashierRedirectSignature('key', q)).toBe(createHmac('sha256', 'key').update(canon).digest('hex'));
    const data = { signatureKeys: ['status', 'merchantOrderId', 'amount'], status: 'SUCCESS', merchantOrderId: "a b(c)", amount: 150 };
    expect(kashierWebhookSignature('key', data)).toBe(createHmac('sha256', 'key').update('amount=150&merchantOrderId=a%20b%28c%29&status=SUCCESS').digest('hex'));
  });

  it('Geidea: timestamp, signature and phone', () => {
    expect(geideaTimestamp(new Date('2026-03-05T00:07:09Z'))).toBe('3/5/2026 12:07:09 AM');
    expect(geideaTimestamp(new Date('2026-12-21T15:30:00Z'))).toBe('12/21/2026 3:30:00 PM');
    expect(geideaSessionSignature('pw', 'pk', '150.00', 'EGP', 'ref', 'ts')).toBe(createHmac('sha256', 'pw').update('pk150.00EGPrefts').digest('base64'));
    expect(splitPhone('+201001234567')).toEqual({ code: '+20', number: '1001234567' });
    expect(splitPhone('+15551234567')).toBeNull();
  });
});

describe('gateway settings', () => {
  it('encrypts secrets, never returns them, and keeps them when left blank', async () => {
    const admin = await makeUser('Admin', { admin: true });
    await saveGatewaySettings(admin, 'kashier', { mode: 'test', values: KASHIER });
    const [row] = await db()<{ secretsEnc: string; publicConfig: Record<string, string> }[]>`SELECT * FROM payment_gateways WHERE id = 'kashier'`;
    expect(row!.secretsEnc).not.toContain(KASHIER.apiKey);
    expect(row!.publicConfig).toEqual({ merchantId: 'MID-1-2' });
    expect(decryptSecrets(row!.secretsEnc)).toEqual({ apiKey: KASHIER.apiKey, secretKey: KASHIER.secretKey });

    await saveGatewaySettings(admin, 'kashier', { mode: 'test', values: { merchantId: 'MID-1-2', apiKey: '', secretKey: '••••-456' } });
    const view = (await listGatewaySettings(admin)).find((g) => g.id === 'kashier')!;
    expect(JSON.stringify(view)).not.toContain(KASHIER.apiKey);
    expect(view.values.apiKey).toBe('••••-123');
    expect(view.missing).toEqual([]);
    expect(view.webhookUrl).toMatch(/\/api\/v1\/payments\/webhook\/kashier$/);
  });

  it('only admins can see or change settings, and an incomplete gateway cannot go live', async () => {
    const someone = await makeUser();
    await expect(listGatewaySettings(someone)).rejects.toMatchObject({ code: 'forbidden' });
    const admin = await makeUser('Admin', { admin: true });
    await expect(setActiveGateway(admin, 'geidea')).rejects.toMatchObject({ code: 'bad_request' });
    expect(encryptSecrets({ a: '1' })).not.toBe(encryptSecrets({ a: '1' }));
  });
});

/** A signed Kashier webhook for one of our payments. */
function kashierWebhook(paymentId: string, amount: number, status = 'SUCCESS', event = 'pay') {
  const data = {
    merchantOrderId: paymentId, kashierOrderId: `ko-${paymentId.slice(0, 8)}`, transactionId: `tx-${paymentId.slice(0, 8)}`,
    status, amount, currency: 'EGP', method: 'card', signatureKeys: ['merchantOrderId', 'kashierOrderId', 'transactionId', 'status', 'amount', 'currency'],
  };
  return { rawBody: JSON.stringify({ event, data }), headers: { 'x-kashier-signature': kashierWebhookSignature(KASHIER.apiKey, data) }, query: {} };
}

describe('paying for bookings (Kashier, test mode)', () => {
  let calls: { url: string; method: string; body?: string }[] = [];
  const fake: HttpFetch = async (url, init) => {
    calls.push({ url, method: init.method, body: init.body });
    return { status: 200, json: { status: 'SUCCESS', response: { status: 'SUCCESS' } } };
  };

  beforeEach(async () => {
    calls = [];
    setHttpForTests(fake);
    const admin = await makeUser('Admin', { admin: true });
    await saveGatewaySettings(admin, 'kashier', { mode: 'test', values: KASHIER });
    await setActiveGateway(admin, 'kashier');
  });
  afterEach(() => setHttpForTests(null));

  async function depositShop(autoConfirm = true) {
    const s = await makeShop({ autoConfirm });
    await db()`UPDATE shops SET currency = 'EGP', policy = policy || ${db().json({ onlinePayment: 'deposit', depositPercent: 30 })} WHERE id = ${s.shopId}`;
    return s;
  }
  const notesFor = (bookingId: string) => db()<{ type: string }[]>`SELECT type FROM notifications WHERE booking_id = ${bookingId} AND channel = 'sms' ORDER BY created_at`;

  it('holds the slot, then confirms and notifies once paid; repeats change nothing', async () => {
    const s = await depositShop();
    const client = await makeUser('Mona Client');
    const b = await createBooking(client, { shopId: s.shopId, serviceId: s.cutId, barberId: s.barberIds[0], startsAt: at(3, '11:00') });
    expect(b.status).toBe('pending');
    expect(b.paymentStatus).toBe('awaiting');
    expect(b.checkoutUrl).toMatch(/^https:\/\/checkout\.kashier\.io\/\?/);
    const url = new URL(b.checkoutUrl!);
    expect(url.searchParams.get('amount')).toBe('11.00'); // 30% of 35.00, rounded up to a whole pound
    expect(url.searchParams.get('mode')).toBe('test');
    expect(await notesFor(b.id)).toEqual([]);
    expect((await listPendingRequests(s.owner, s.shopId)).map((x) => x.id)).not.toContain(b.id);
    await expect(shopBookingAction(s.owner, b.id, 'accept')).rejects.toMatchObject({ code: 'conflict' });

    // The slot is taken while held.
    const other = await makeUser();
    await expect(createBooking(other, { shopId: s.shopId, serviceId: s.cutId, barberId: s.barberIds[0], startsAt: at(3, '11:00') })).rejects.toMatchObject({ code: 'slot_taken' });

    const paymentId = url.searchParams.get('orderId')!;
    await handleWebhook('kashier', kashierWebhook(paymentId, 11));
    await handleWebhook('kashier', kashierWebhook(paymentId, 11));
    const after = (await getBookingView(db(), b.id))!;
    expect(after).toMatchObject({ status: 'confirmed', paymentStatus: 'paid', paidCents: 1100, holdExpiresAt: null });
    expect((await notesFor(b.id)).map((n) => n.type)).toEqual(['booking_created', 'reminder_24h', 'reminder_2h']);
    const [text] = await db()<{ body: string }[]>`SELECT body FROM notifications WHERE booking_id = ${b.id} AND type = 'booking_created' AND channel = 'sms'`;
    expect(text!.body).toMatch(/11\s?ج/);
    expect(text!.body).toMatch(/24\s?ج/);
    const [p] = await db()<{ status: string; providerOrderId: string }[]>`SELECT * FROM payments WHERE id = ${paymentId}`;
    expect(p).toMatchObject({ status: 'paid', providerOrderId: `ko-${paymentId.slice(0, 8)}` });
  });

  it('a shop that confirms by hand gets the request only after payment', async () => {
    const s = await depositShop(false);
    const b = await createBooking(await makeUser(), { shopId: s.shopId, serviceId: s.cutId, startsAt: at(3, '12:00') });
    const pid = new URL(b.checkoutUrl!).searchParams.get('orderId')!;
    await handleWebhook('kashier', kashierWebhook(pid, 11));
    const after = (await getBookingView(db(), b.id))!;
    expect(after).toMatchObject({ status: 'pending', paymentStatus: 'paid' });
    expect((await listPendingRequests(s.owner, s.shopId)).map((x) => x.id)).toContain(b.id);
  });

  it('rejects forged callbacks and wrong amounts', async () => {
    const s = await depositShop();
    const b = await createBooking(await makeUser(), { shopId: s.shopId, serviceId: s.cutId, startsAt: at(3, '13:00') });
    const pid = new URL(b.checkoutUrl!).searchParams.get('orderId')!;
    const forged = kashierWebhook(pid, 11);
    forged.headers['x-kashier-signature'] = 'a'.repeat(64);
    await expect(handleWebhook('kashier', forged)).rejects.toThrow(/signature/);
    await handleWebhook('kashier', kashierWebhook(pid, 1));
    expect((await getBookingView(db(), b.id))!.paymentStatus).toBe('awaiting');
    const [row] = await db()<{ count: number }[]>`SELECT count(*)::int AS count FROM payment_events WHERE verified = false AND gateway = 'kashier'`;
    expect(row!.count).toBeGreaterThan(0);
  });

  it('releases unpaid holds, and refunds money that arrives too late', async () => {
    const s = await depositShop();
    const b = await createBooking(await makeUser(), { shopId: s.shopId, serviceId: s.cutId, barberId: s.barberIds[1], startsAt: at(3, '14:00') });
    const pid = new URL(b.checkoutUrl!).searchParams.get('orderId')!;
    expect(await sweepExpiredHolds(new Date(Date.now() + 16 * 60_000))).toBeGreaterThanOrEqual(1);
    expect((await getBookingView(db(), b.id))!.status).toBe('cancelled');
    // The slot is free again.
    const again = await createBooking(await makeUser(), { shopId: s.shopId, serviceId: s.cutId, barberId: s.barberIds[1], startsAt: at(3, '14:00') });
    expect(again.paymentStatus).toBe('awaiting');

    await handleWebhook('kashier', kashierWebhook(pid, 11));
    const [p] = await db()<{ status: string }[]>`SELECT status FROM payments WHERE id = ${pid}`;
    expect(p!.status).toBe('refunded');
    const refund = calls.find((c) => c.method === 'PUT')!;
    expect(refund.url).toBe(`https://test-fep.kashier.io/v3/orders/ko-${pid.slice(0, 8)}`);
    expect(JSON.parse(refund.body!)).toMatchObject({ apiOperation: 'REFUND', transaction: { amount: 11 } });
  });

  it('refunds a paid booking the client cancels in time, or the shop cancels', async () => {
    const s = await depositShop();
    const client = await makeUser();
    const b = await createBooking(client, { shopId: s.shopId, serviceId: s.cutId, startsAt: at(5, '10:00') });
    await handleWebhook('kashier', kashierWebhook(new URL(b.checkoutUrl!).searchParams.get('orderId')!, 11));
    const cancelled = await cancelByClient(client, b.id);
    expect(cancelled).toMatchObject({ status: 'cancelled', paymentStatus: 'refunded', paidCents: 0 });
    expect((await notesFor(b.id)).map((n) => n.type)).toContain('payment_refunded');

    const b2 = await createBooking(client, { shopId: s.shopId, serviceId: s.cutId, startsAt: at(5, '11:00') });
    await handleWebhook('kashier', kashierWebhook(new URL(b2.checkoutUrl!).searchParams.get('orderId')!, 11));
    expect(await shopBookingAction(s.owner, b2.id, 'cancel', 'Closed for a family event')).toMatchObject({ paymentStatus: 'refunded' });
  });

  it('takes payment rules only while a gateway is on', async () => {
    const s = await depositShop();
    const admin = await makeUser('Admin', { admin: true });
    await setActiveGateway(admin, null);
    const b = await createBooking(await makeUser(), { shopId: s.shopId, serviceId: s.cutId, startsAt: at(6, '10:00') });
    expect(b).toMatchObject({ status: 'confirmed', paymentStatus: 'none' });
    expect(b.checkoutUrl).toBeUndefined();
  });

  it('a signed return sends the payer to their booking, in the app when they came from it', async () => {
    const s = await depositShop();
    const b = await createBooking(await makeUser(), { shopId: s.shopId, serviceId: s.cutId, startsAt: at(6, '12:00') }, { source: 'app' });
    const pid = new URL(b.checkoutUrl!).searchParams.get('orderId')!;
    const q: Record<string, string> = { paymentStatus: 'SUCCESS', merchantOrderId: pid, orderId: 'ko-1', transactionId: 'tx-1', amount: '11.00', currency: 'EGP' };
    q.signature = kashierRedirectSignature(KASHIER.apiKey, q);
    const to = await handleReturn('kashier', { ...q, pid });
    expect(to).toBe(`shortcut://booking/${b.id}?payment=paid`);
    // An unsigned return changes nothing.
    const b2 = await createBooking(await makeUser(), { shopId: s.shopId, serviceId: s.cutId, startsAt: at(6, '13:00') });
    const pid2 = new URL(b2.checkoutUrl!).searchParams.get('orderId')!;
    expect(await handleReturn('kashier', { paymentStatus: 'SUCCESS', merchantOrderId: pid2, pid: pid2, signature: 'x' })).toMatch(/payment=processing$/);
  });

  it('shop fee paid online extends the paid-through date; balances and payouts add up', async () => {
    const s = await depositShop();
    const approvedAt = new Date(Date.now() - 100 * 86_400_000);
    await db()`UPDATE shops SET approved_at = ${approvedAt}, trial_ends_at = ${new Date(Date.now() - 5 * 86_400_000)}, monthly_fee_cents = 50000 WHERE id = ${s.shopId}`;
    const { paymentId, checkoutUrl } = await startShopFeePayment(s.owner, s.shopId, 3);
    expect(new URL(checkoutUrl).searchParams.get('amount')).toBe('1500.00');
    await handleWebhook('kashier', kashierWebhook(paymentId, 1500));
    const [shop] = await db()<{ paidThrough: string }[]>`SELECT paid_through FROM shops WHERE id = ${s.shopId}`;
    expect(shop!.paidThrough).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const b = await createBooking(await makeUser(), { shopId: s.shopId, serviceId: s.cutId, startsAt: at(7, '10:00') });
    await handleWebhook('kashier', kashierWebhook(new URL(b.checkoutUrl!).searchParams.get('orderId')!, 11));
    const admin = await makeUser('Admin', { admin: true });
    const mine = (await shopBalances(admin)).find((x) => x.shopId === s.shopId)!;
    expect(mine).toMatchObject({ collectedCents: 1100, paidOutCents: 0, balanceCents: 1100 });
    await expect(recordPayout(admin, s.shopId, { amountCents: 5000 })).rejects.toMatchObject({ code: 'bad_request' });
    await recordPayout(admin, s.shopId, { amountCents: 1100, reference: 'Instapay 123' });
    expect((await shopBalances(admin)).find((x) => x.shopId === s.shopId)).toMatchObject({ balanceCents: 0 });
  });
});

describe('Paymob and Geidea checkouts', () => {
  afterEach(() => setHttpForTests(null));

  it('Paymob: creates an intention and verifies the callback', async () => {
    const cfg = { mode: 'test' as const, values: { secretKey: 'sk_test_abc', publicKey: 'egy_pk_test_x', hmacSecret: 'hm', integrationIds: '11, 12' } };
    let sent: { url: string; headers?: Record<string, string>; body?: string } | null = null;
    const res = await paymob.createCheckout(
      cfg,
      { paymentId: 'pid-1', amountCents: 15000, currency: 'EGP', description: 'Cut', customer: { name: 'Mona Adel', phone: '+201001234567' }, returnUrl: 'https://x/r', webhookUrl: 'https://x/w', locale: 'ar' },
      async (url, init) => ((sent = { url, headers: init.headers, body: init.body }), { status: 201, json: { client_secret: 'cs_1', intention_order_id: 77 } }),
    );
    expect(sent!.url).toBe('https://accept.paymob.com/v1/intention/');
    expect(sent!.headers!.Authorization).toBe('Token sk_test_abc');
    expect(JSON.parse(sent!.body!)).toMatchObject({ amount: 15000, payment_methods: [11, 12], special_reference: 'pid-1', billing_data: { first_name: 'Mona', last_name: 'Adel' } });
    expect(res.redirectUrl).toBe('https://accept.paymob.com/unifiedcheckout/?publicKey=egy_pk_test_x&clientSecret=cs_1');
    expect(paymob.validate({ mode: 'live', values: cfg.values })).toContain('The secret key is not a live key.');

    const obj = { amount_cents: 15000, id: 5, success: true, pending: false, order: { id: 77, merchant_order_id: 'pid-1' }, source_data: {} };
    const ok = await paymob.handleWebhook(cfg, { rawBody: JSON.stringify({ type: 'TRANSACTION', obj }), headers: {}, query: { hmac: paymobCallbackHmac(obj, 'hm') } }, async () => ({ status: 200, json: null }));
    expect(ok).toMatchObject({ paymentId: 'pid-1', status: 'paid', amountCents: 15000, providerTxnId: '5', providerOrderId: '77' });
    await expect(paymob.handleWebhook(cfg, { rawBody: JSON.stringify({ type: 'TRANSACTION', obj }), headers: {}, query: { hmac: 'nope' } }, async () => ({ status: 200, json: null }))).rejects.toThrow(/HMAC/);
  });

  it('Geidea: signs the session and trusts only its own order lookup', async () => {
    const { geidea } = await import('@/server/payments/geidea');
    const cfg = { mode: 'test' as const, values: { publicKey: 'pk', apiPassword: 'pw' } };
    const seen: string[] = [];
    const http: HttpFetch = async (url, init) => {
      seen.push(`${init.method} ${url}`);
      if (url.includes('/session')) {
        const body = JSON.parse(init.body!);
        expect(body.signature).toBe(geideaSessionSignature('pw', 'pk', '150.00', 'EGP', 'pid-2', body.timestamp));
        expect(init.headers!.Authorization).toBe(`Basic ${Buffer.from('pk:pw').toString('base64')}`);
        return { status: 200, json: { responseCode: '000', session: { id: 'sess-9' } } };
      }
      return { status: 200, json: { order: { orderId: 'go-1', status: 'Success', detailedStatus: 'Paid', totalAmount: 150 } } };
    };
    const res = await geidea.createCheckout(cfg, { paymentId: 'pid-2', amountCents: 15000, currency: 'EGP', description: 'Cut', customer: { name: 'Mona', phone: '+201001234567' }, returnUrl: 'r', webhookUrl: 'w', locale: 'en' }, http);
    expect(res.redirectUrl).toBe('https://www.merchant.geidea.net/hpp/checkout/?sess-9');
    // The callback body claims nothing we use except the reference; the lookup decides.
    const out = await geidea.handleWebhook(cfg, { rawBody: JSON.stringify({ order: { merchantReferenceId: 'pid-2', status: 'Failed' } }), headers: {}, query: {} }, http);
    expect(out).toMatchObject({ paymentId: 'pid-2', status: 'paid', amountCents: 15000, providerOrderId: 'go-1' });
    expect(seen.at(-1)).toBe('GET https://api.merchant.geidea.net/pgw/api/v1/direct/order?MerchantReferenceId=pid-2');
  });

  it('Kashier builds a signed checkout link', async () => {
    const res = await kashier.createCheckout(
      { mode: 'live', values: KASHIER },
      { paymentId: 'p3', amountCents: 2550, currency: 'EGP', description: 'x', customer: { name: 'A', phone: '' }, returnUrl: 'https://r', webhookUrl: 'https://w', locale: 'ar' },
      async () => ({ status: 200, json: null }),
    );
    const u = new URL(res.redirectUrl);
    expect(u.searchParams.get('hash')).toBe(kashierOrderHash(KASHIER.apiKey, 'MID-1-2', 'p3', '25.50', 'EGP'));
    expect(u.searchParams.get('mode')).toBe('live');
    expect(u.searchParams.get('display')).toBe('ar');
  });
});
