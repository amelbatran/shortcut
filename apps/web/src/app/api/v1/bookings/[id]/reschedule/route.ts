import { rescheduleSchema } from '@shortcut/core';
import { route } from '@/server/api';
import { rescheduleByClient } from '@/server/bookings';

export const POST = route<{ id: string }>(async ({ user, params, body }) => ({
  booking: await rescheduleByClient(user, params.id, await body(rescheduleSchema)),
}));
