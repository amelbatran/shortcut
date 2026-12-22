import { expect, type Page } from '@playwright/test';

/** A fictional number nobody else in the demo data uses. */
export const freshPhone = () => `+1555${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;

/** Fills the phone sign-in form; the code is shown on screen (SHOW_DEV_CODES). */
export async function signIn(page: Page, phone: string, name?: string) {
  await page.locator('input[type=tel]').fill(phone);
  const nameInput = page.locator('input[autocomplete=name]');
  if (name && (await nameInput.count())) await nameInput.fill(name);
  const code = page.locator('.alert-warn b');
  // Demo phones are shared between tests; wait out the resend limit when it applies.
  for (let attempt = 0; ; attempt++) {
    await page.locator('form button[type=submit], form button:not([type])').last().click();
    const wait = page.getByRole('alert').filter({ hasText: /Wait (\d+) seconds/ });
    await expect(code.or(wait).first()).toBeVisible();
    if (await code.isVisible()) break;
    const s = Number((await wait.innerText()).match(/Wait (\d+) seconds/)?.[1] ?? 30);
    if (attempt > 1) throw new Error('Still rate limited');
    await page.waitForTimeout((s + 1) * 1000);
  }
  await expect(code).toHaveText(/^\d{6}$/);
  await page.locator('input[autocomplete=one-time-code]').fill(await code.innerText());
  await page.locator('input[autocomplete=one-time-code]').press('Enter');
}

const BLANK_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

/** Collects browser errors so a test can assert the page ran cleanly. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  // Map tiles come from OpenStreetMap; tests answer them locally with a blank tile.
  void page.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: BLANK_PNG }));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text());
  });
  return errors;
}
