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
  // The mobile app (and its web build) calls the API with a Bearer token from any
  // origin. Cookies are never sent cross-origin, so allowing "*" is safe here.
  async headers() {
    return [
      {
        source: '/api/v1/:path*',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'GET, POST, PUT, PATCH, DELETE, OPTIONS' },
          { key: 'Access-Control-Allow-Headers', value: 'Authorization, Content-Type, X-Client' },
          { key: 'Access-Control-Max-Age', value: '86400' },
        ],
      },
    ];
  },
  async redirects() {
    // Short booking links that shops share, e.g. shortcut.app/b/northside-barber-co
    return [{ source: '/b/:slug', destination: '/s/:slug', permanent: false }];
  },
};

export default config;
