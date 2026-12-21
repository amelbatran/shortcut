import { createBookingSchema } from '@shortcut/core';
import { route } from '@/server/api';
import { createBooking, listClientBookings } from '@/server/bookings';

export const GET = route(async ({ user }) => listClientBookings(user));

export const POST = route(async ({ user, body, req }) => {
  const source = req.headers.get('x-client') === 'mobile' ? 'app' : 'web';
  return { booking: await createBooking(user, await body(createBookingSchema), { source }) };
});
