import { z } from 'zod';
import { route } from '@/server/api';
import { startBookingPayment } from '@/server/payments/service';

const schema = z.object({ returnTo: z.enum(['web', 'app']).optional() });

/** Opens the payment page for a booking. Reply: { paymentId, checkoutUrl }. */
export const POST = route<{ id: string }>(async ({ user, params, body, req }) => {
  const { returnTo } = await body(schema);
  return startBookingPayment(user, params.id, { returnTo: returnTo ?? (req.headers.get('x-client') === 'mobile' ? 'app' : 'web') });
});
