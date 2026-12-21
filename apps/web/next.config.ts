import type { NextConfig } from 'next';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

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
