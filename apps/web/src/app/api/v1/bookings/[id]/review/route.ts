import { z } from 'zod';
import { route } from '@/server/api';
import { createReview } from '@/server/social';

const schema = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().max(1000).optional() });

export const POST = route<{ id: string }>(async ({ user, params, body }) => {
  await createReview(user, params.id, await body(schema));
  return { ok: true };
});
