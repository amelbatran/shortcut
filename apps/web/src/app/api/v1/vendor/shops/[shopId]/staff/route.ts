import { barberSchema, inviteSchema } from '@shortcut/core';
import { z } from 'zod';
import { route } from '@/server/api';
import { inviteStaff, listStaff, upsertBarber } from '@/server/vendor';

export const GET = route<{ shopId: string }>(async ({ user, params }) => listStaff(user, params.shopId));

const body = z.discriminatedUnion('kind', [
  barberSchema.extend({ kind: z.literal('barber'), barberId: z.string().uuid().optional() }),
  inviteSchema.extend({ kind: z.literal('invite') }),
]);

export const POST = route<{ shopId: string }>(async ({ user, params, body: read }) => {
  const input = await read(body);
  if (input.kind === 'invite') return inviteStaff(user, params.shopId, input);
  return { barber: await upsertBarber(user, params.shopId, input, input.barberId) };
});
