import { z } from 'zod';
import { route } from '@/server/api';
import { listShopsForAdmin, platformStats } from '@/server/admin';

export const GET = route(async ({ user, query }) => {
  const { status } = query(z.object({ status: z.enum(['all', 'pending', 'approved', 'rejected', 'suspended']).default('all') }));
  return { shops: await listShopsForAdmin(user, status), stats: await platformStats(user) };
});
