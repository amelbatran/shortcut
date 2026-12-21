import { z } from 'zod';
import { route } from '@/server/api';
import { manualBookingSchema } from '@shortcut/core';
import { createManualBooking, listPendingRequests, listShopBookings } from '@/server/bookings';

const q = z.object({ from: z.string().datetime({ offset: true }).optional(), to: z.string().datetime({ offset: true }).optional(), pending: z.enum(['1']).optional() });

export const GET = route<{ shopId: string }>(async ({ user, params, query }) => {
  const { from, to, pending } = query(q);
  if (pending) return { bookings: await listPendingRequests(user, params.shopId) };
  const start = from ? new Date(from) : new Date(new Date().setHours(0, 0, 0, 0));
  const end = to ? new Date(to) : new Date(start.getTime() + 86_400_000);
  return { bookings: await listShopBookings(user, params.shopId, { from: start, to: end }) };
});

export const POST = route<{ shopId: string }>(async ({ user, params, body }) => ({
  booking: await createManualBooking(user, params.shopId, await body(manualBookingSchema)),
}));
