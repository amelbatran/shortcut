import { createHmac } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { freshPhone, signIn, watchErrors } from './helpers';

/** Test-mode Kashier keys made up for this test; the gateway itself is stubbed. */
const KASHIER = { merchantId: 'MID-9-99', apiKey: 'e2e-kashier-api-key', secretKey: 'e2e-kashier-secret' };
const sign = (data: string) => createHmac('sha256', KASHIER.apiKey).update(data).digest('hex');
const rfc3986 = (v: string) => encodeURIComponent(v).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

async function adminSetGateway(page: Page, gateway: 'kashier' | 'none') {
  await page.goto('/admin/payments');
  if (gateway === 'kashier') {
    const card = page.getByTestId('gateway-kashier');
    await card.locator('select[name=mode]').selectOption('test');
    await card.locator('input[name=f_merchantId]').fill(KASHIER.merchantId);
    await card.locator('input[name=f_apiKey]').fill(KASHIER.apiKey);
    await card.locator('input[name=f_secretKey]').fill(KASHIER.secretKey);
    await card.getByRole('button', { name: 'Save Kashier' }).click();
    await expect(card.getByText('Gateway settings saved.')).toBeVisible();
    // Secrets come back masked, never in the page.
    await page.reload();
    expect(await page.content()).not.toContain(KASHIER.apiKey);
  }
  await page.getByTestId('active-gateway').selectOption(gateway);
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText(gateway === 'none' ? 'Online payment is off. Clients pay at the shop.' : 'Online payment is on.')).toBeVisible();
}

test.describe.serial('online payment', () => {
  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage();
    await page.goto('/login?next=/admin/payments');
    await signIn(page, '+15550000000');
    await page.waitForURL((u) => u.pathname === '/admin/payments');
    await adminSetGateway(page, 'none');
    await page.close();
  });

  test('admin turns on Kashier, a shop asks for a deposit, a client pays it', async ({ browser }) => {
    // 1. The platform admin sets up Kashier in test mode.
    const admin = await browser.newPage();
    const adminErrors = watchErrors(admin);
    await admin.goto('/login?next=/admin/payments');
    await signIn(admin, '+15550000000');
    await admin.waitForURL((u) => u.pathname === '/admin/payments');
    await adminSetGateway(admin, 'kashier');

    // 2. The owner of Korba Classic Cuts asks for a 30% deposit.
    const owner = await browser.newPage();
    await owner.goto('/login?next=/dashboard');
    await signIn(owner, '+15550000001');
    await owner.waitForURL((u) => u.pathname.startsWith('/dashboard'));
    await owner.getByRole('link', { name: /Korba Classic Cuts/ }).click();
    await owner.waitForURL(/\/dashboard\/[0-9a-f-]{36}/);
    const base = owner.url().replace(/(\/dashboard\/[0-9a-f-]{36}).*/, '$1');
    await owner.goto(`${base}/settings`);
    await owner.getByTestId('online-payment').selectOption('deposit');
    await owner.locator('input[name=depositPercent]').fill('30');
    await owner.getByRole('button', { name: 'Save settings' }).click();
    await expect(owner.getByText('Shop settings saved.')).toBeVisible();

    // 3. A client books and is sent to the payment page (stubbed: no real gateway in tests).
    const page = await browser.newPage();
    const errors = watchErrors(page);
    let checkout: URL | null = null;
    await page.route('https://checkout.kashier.io/**', async (route) => {
      checkout = new URL(route.request().url());
      await route.fulfill({ contentType: 'text/html', body: '<h1>Kashier test checkout</h1>' });
    });
    await page.goto('/login?next=/s/korba-classic-cuts/book');
    await signIn(page, freshPhone(), 'E2E Payer');
    await page.waitForURL(/\/s\/korba-classic-cuts\/book/);
    await expect(page.getByText(/now to hold your time/)).toBeVisible();
    await page.locator('.day').nth(2).click();
    await page.locator('.slot').first().waitFor();
    await page.locator('.slot').nth(1).click();
    await page.getByRole('button', { name: /Continue to payment/ }).click();
    await expect(page.getByRole('heading', { name: 'Kashier test checkout' })).toBeVisible();

    const url = checkout as URL | null;
    expect(url).not.toBeNull();
    const paymentId = url!.searchParams.get('orderId')!;
    const amount = url!.searchParams.get('amount')!;
    expect(url!.searchParams.get('mode')).toBe('test');
    expect(url!.searchParams.get('hash')).toBe(sign(`/?payment=${KASHIER.merchantId}.${paymentId}.${amount}.EGP`));
    const back = new URL(url!.searchParams.get('merchantRedirect')!);

    // Before paying, the booking page asks for exactly the deposit.
    await page.goto('/bookings');
    await page.locator('a[href^="/bookings/"]').first().click();
    await expect(page.getByTestId('pay-button')).toContainText(amount.replace(/\.00$/, ''));

    // 4. A forged callback is refused; Kashier's signed callback confirms the booking.
    const data = {
      merchantOrderId: paymentId, kashierOrderId: 'e2e-ko-1', transactionId: 'e2e-tx-1', status: 'SUCCESS', amount: Number(amount), currency: 'EGP',
      signatureKeys: ['merchantOrderId', 'kashierOrderId', 'transactionId', 'status', 'amount', 'currency'],
    };
    const sig = sign([...data.signatureKeys].sort().map((k) => `${k}=${rfc3986(String(data[k as keyof typeof data]))}`).join('&'));
    const forged = await page.request.post('/api/v1/payments/webhook/kashier', { data: { event: 'pay', data }, headers: { 'x-kashier-signature': 'f'.repeat(64) } });
    expect(forged.status()).toBe(401);
    const hook = await page.request.post('/api/v1/payments/webhook/kashier', { data: { event: 'pay', data }, headers: { 'x-kashier-signature': sig } });
    expect(hook.status()).toBe(200);

    // 5. The client comes back to their booking, confirmed and part paid.
    await page.goto(`${back.pathname}${back.search}&paymentStatus=SUCCESS&merchantOrderId=${paymentId}`);
    await expect(page).toHaveURL(/\/bookings\/[0-9a-f-]{36}\?payment=paid/);
    await expect(page.locator('h1')).toHaveText(/booked/i);
    await expect(page.getByTestId('pay-summary')).toContainText(/paid online/);
    await expect(page.getByText('Payment received. Thank you!')).toBeVisible();

    // 6. The admin sees the payment and what the shop is owed.
    await admin.goto('/admin/payments');
    await expect(admin.getByRole('row', { name: /Korba Classic Cuts/ }).first()).toBeVisible();
    await expect(admin.getByText('Owed to shops')).toBeVisible();

    // 7. The shop sees the booking as paid online.
    await owner.goto(`${base}/bookings`);
    await expect(owner.getByText('paid online').first()).toBeVisible();

    expect(errors).toEqual([]);
    expect(adminErrors).toEqual([]);
  });
});
