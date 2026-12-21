import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 3100);

/**
 * End-to-end tests against the production build and the seeded demo data
 * (`pnpm db:reset`). Sign-in codes are shown on screen (SHOW_DEV_CODES=true).
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  // Sign-in can wait out the 30-second code resend limit on shared demo phones.
  timeout: 120_000,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'en-US',
    timezoneId: 'Africa/Cairo',
    trace: 'off',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] }, grep: /@phone/ },
  ],
  webServer: {
    command: `pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: { SHOW_DEV_CODES: 'true', APP_URL: `http://localhost:${PORT}` },
  },
});
