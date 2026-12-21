import { z } from 'zod';
import { route } from '@/server/api';
import { setShopStatus } from '@/server/admin';

const schema = z.object({ action: z.enum(['approve', 'reject', 'suspend', 'reinstate']), reason: z.string().max(300).optional() });

export const POST = route<{ shopId: string }>(async ({ user, params, body }) => {
  const { action, reason } = await body(schema);
  return { shop: await setShopStatus(user, params.shopId, action, reason ?? '') };
});
