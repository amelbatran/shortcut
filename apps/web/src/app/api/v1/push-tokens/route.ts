import { z } from 'zod';
import { route } from '@/server/api';
import { registerPushToken } from '@/server/social';

const schema = z.object({ token: z.string().min(10).max(4096), platform: z.string().max(20).default('') });

export const POST = route(async ({ user, body }) => {
  const { token, platform } = await body(schema);
  await registerPushToken(user, token, platform);
  return { ok: true };
});
