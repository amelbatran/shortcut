import { resolvePolicy, clientCanChange } from '@shortcut/core';
import { route } from '@/server/api';
import { getBookingForUser } from '@/server/bookings';
import { db } from '@/server/db';

export const GET = route<{ id: string }>(async ({ user, params }) => {
  const { booking, as } = await getBookingForUser(user, params.id);
  const [shop] = await db()<{ policy: object }[]>`SELECT policy FROM shops WHERE id = ${booking.shopId}`;
  const policy = resolvePolicy(shop?.policy);
  return { booking, as, policy, canChange: as === 'client' && ['pending', 'confirmed'].includes(booking.status) && (booking.status === 'pending' || clientCanChange(booking.startsAt, policy)) };
});
