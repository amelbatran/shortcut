import type { NextConfig } from 'next';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// One .env at the repo root serves the web app, scripts and tests.
try {
  process.loadEnvFile(join(root, '.env'));
} catch {
  // No .env file: rely on the real environment (production).
}

const config: NextConfig = {
  transpilePackages: ['@shortcut/core', '@shortcut/db'],
  serverExternalPackages: ['postgres'],
  turbopack: { root },
  poweredByHeader: false,
  async redirects() {
    // Short booking links that shops share, e.g. shortcut.app/b/northside-barber-co
    return [{ source: '/b/:slug', destination: '/s/:slug', permanent: false }];
  },
};

export default config;
