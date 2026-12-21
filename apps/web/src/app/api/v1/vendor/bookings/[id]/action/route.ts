import { bookingActionSchema } from '@shortcut/core';
import { route } from '@/server/api';
import { shopBookingAction } from '@/server/bookings';

export const POST = route<{ id: string }>(async ({ user, params, body }) => {
  const { action, reason } = await body(bookingActionSchema);
  return { booking: await shopBookingAction(user, params.id, action, reason ?? '') };
});
