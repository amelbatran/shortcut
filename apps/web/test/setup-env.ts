process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://shortcut:shortcut@localhost:5432/shortcut_test';
process.env.SESSION_SECRET ??= 'test-secret';
process.env.PLATFORM_ADMIN_PHONES = '+15559990000';
(process.env as Record<string, string>).NODE_ENV = 'test';
