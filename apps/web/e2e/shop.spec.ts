import { expect, test } from '@playwright/test';
import { signIn, watchErrors } from './helpers';

const tomorrow = () => {
  const d = new Date(Date.now() + 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(d);
};

test.describe('shop staff and admin', () => {
  test('an owner can sign out from the dashboard', async ({ page }) => {
    await page.goto('/login?next=/dashboard');
    await signIn(page, '+15550000003'); // its own demo owner, so other tests keep their sign-in quota
    // One shop opens its dashboard straight away; several show a picker first.
    await page.locator('.sidebar, .shop-card').first().waitFor();
    if (await page.locator('.shop-card').count()) await page.locator('.shop-card').first().click();
    await page.locator('.sidebar').getByRole('button', { name: 'Sign out' }).click();
    await page.waitForURL((u) => u.pathname === '/');
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
    await page.goto('/dashboard');
    await page.waitForURL(/\/login/);
  });

  test('an owner works through the dashboard pages', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/login?next=/dashboard');
    await signIn(page, '+15550000001');
    await page.waitForURL((u) => u.pathname.startsWith('/dashboard'));
    await page.getByRole('link', { name: /Zamalek Barber House/ }).click();
    await page.waitForURL(/\/dashboard\/[0-9a-f-]{36}/);
    const base = page.url().replace(/(\/dashboard\/[0-9a-f-]{36}).*/, '$1');
    await expect(page.locator('.cal-col').first()).toBeVisible();
    for (const sub of ['bookings', 'services', 'staff', 'hours', 'clients', 'settings']) {
      const res = await page.goto(`${base}/${sub}`);
      expect(res?.status(), sub).toBe(200);
      await expect(page.locator('h1')).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test("a shop sees a shared barber's other bookings only as busy time", async ({ page }) => {
    await page.goto('/login?next=/dashboard');
    await signIn(page, '+15550000002'); // Dina, owner of Fade Lab Maadi only
    await page.waitForURL(/\/dashboard\/[0-9a-f-]{36}/);
    const base = page.url().replace(/(\/dashboard\/[0-9a-f-]{36}).*/, '$1');
    await page.goto(`${base}?date=${tomorrow()}`);
    const busy = page.locator('.appt.busy');
    await expect(busy.first()).toBeVisible();
    await expect(busy.first()).toContainText('At another shop');
    // No client names or links leak from the other shop.
    expect(await busy.first().locator('a').count()).toBe(0);
  });

  test('a platform admin records a monthly payment', async ({ page }) => {
    await page.goto('/login?next=/admin');
    await signIn(page, '+15550000000');
    await page.waitForURL((u) => u.pathname === '/admin');
    await page.goto('/admin?status=approved');
    const row = page.locator('tr', { hasText: 'Korba Classic Cuts' });
    await expect(row).toContainText(/Free/);
    await row.getByRole('button', { name: /record payment/i }).click();
    await expect(row.getByRole('status')).toContainText(/Payment recorded/);
  });
});
