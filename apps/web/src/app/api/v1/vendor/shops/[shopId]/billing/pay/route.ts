import { z } from 'zod';
import { route } from '@/server/api';
import { startShopFeePayment } from '@/server/payments/service';

const schema = z.object({ months: z.number().int().min(1).max(12), returnTo: z.enum(['web', 'app']).optional() });

/** The owner pays the shop's monthly fee online. Reply: { paymentId, checkoutUrl }. */
export const POST = route<{ shopId: string }>(async ({ user, params, body }) => {
  const { months, returnTo } = await body(schema);
  return startShopFeePayment(user, params.shopId, months, { returnTo });
});
