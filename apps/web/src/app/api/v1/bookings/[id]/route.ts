import { resolvePolicy, clientCanChange } from '@shortcut/core';
import { route } from '@/server/api';
import { getBookingForUser } from '@/server/bookings';
import { db } from '@/server/db';
import { bookingPayments, holdAmountCents } from '@/server/payments/service';
import { onlinePaymentsEnabled } from '@/server/payments/settings';

export const GET = route<{ id: string }>(async ({ user, params }) => {
  const { booking, as } = await getBookingForUser(user, params.id);
  const [shop] = await db()<{ policy: object }[]>`SELECT policy FROM shops WHERE id = ${booking.shopId}`;
  const policy = resolvePolicy(shop?.policy);
  const [payments, online] = await Promise.all([bookingPayments(db(), booking.id), onlinePaymentsEnabled()]);
  const active = booking.status === 'pending' || booking.status === 'confirmed';
  const payment = {
    /** Amount to pay now to keep a held slot (0 when nothing is held). */
    holdAmountCents: booking.paymentStatus === 'awaiting' && active ? await holdAmountCents(db(), booking.id) : 0,
    refundedCents: payments.reduce((sum, p) => sum + p.refundedCents, 0),
    /** The client may pay the rest online now. */
    canPayAhead: as === 'client' && active && booking.paymentStatus !== 'awaiting' && online && policy.onlinePayment !== 'off' && booking.paidCents < booking.priceCents,
  };
  return { booking, as, policy, payment, canChange: as === 'client' && ['pending', 'confirmed'].includes(booking.status) && (booking.status === 'pending' || clientCanChange(booking.startsAt, policy)) };
});
