import { expect, test } from '@playwright/test';
import { freshPhone, signIn, watchErrors } from './helpers';

test.describe('client', () => {
  test('pages keep side padding on phones @phone', async ({ page }) => {
    for (const path of ['/', '/s/zamalek-barber-house/book', '/login', '/bookings']) {
      await page.goto(path);
      const content = page.locator('.container.page').first();
      const pad = await content.evaluate((e) => parseFloat(getComputedStyle(e).paddingInlineStart));
      expect(pad, path).toBeGreaterThanOrEqual(16);
      const box = (await content.boundingBox())!;
      expect(box.x + box.width, path).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
    }
  });

  test('books a cut from explore to confirmation @phone', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await page.getByText('Zamalek Barber House').first().click();
    await expect(page).toHaveURL(/\/s\/zamalek-barber-house/);
    await page.locator('a[href="/s/zamalek-barber-house/book"]').first().click();
    await expect(page).toHaveURL(/\/book/);

    const pick = async () => {
      await page.locator('.day').nth(1).click();
      await page.locator('.slot').first().waitFor();
      await page.locator('.slot').nth(2).click();
    };
    await pick();
    await page.getByRole('button', { name: /confirm booking/i }).click();

    await signIn(page, freshPhone(), 'E2E Client');
    await expect(page.getByRole('button', { name: /confirm booking/i })).toBeVisible();
    await pick();
    await page.getByRole('button', { name: /confirm booking/i }).click();

    await expect(page).toHaveURL(/\/bookings\/[0-9a-f-]{36}/);
    await expect(page.locator('h1')).toHaveText(/booked/i);
    await expect(page.getByText(/EGP/).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Arabic is the default and lays out right to left', async ({ browser }) => {
    const ctx = await browser.newContext({ locale: 'ar-EG' });
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.getByRole('navigation').first()).toContainText('استكشف');

    // Switch to English and back; the choice sticks across pages.
    await page.getByTestId('lang-switch').first().click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await page.goto('/for-shops');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.getByTestId('lang-switch').first().click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    expect(errors).toEqual([]);
    await ctx.close();
  });

  test('a storefront shows prices in pounds and no billing data', async ({ page, request }) => {
    await page.goto('/s/fade-lab-maadi');
    await expect(page.getByText(/EGP/).first()).toBeVisible();
    const api = await (await request.get('/api/v1/shops/fade-lab-maadi')).json();
    expect(api.shop.monthlyFeeCents).toBeUndefined();
    expect(api.shop.paidThrough).toBeUndefined();
    expect(api.barbers[0].userId).toBeUndefined();
  });
});
