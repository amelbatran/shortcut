import { exceptionSchema, workingHoursSchema } from '@shortcut/core';
import { z } from 'zod';
import { route } from '@/server/api';
import { addException, getHours, removeException, setHours } from '@/server/vendor';

type P = { shopId: string; barberId: string };
export const GET = route<P>(async ({ user, params }) => getHours(user, params.shopId, params.barberId));
export const PUT = route<P>(async ({ user, params, body }) => {
  await setHours(user, params.shopId, params.barberId, await body(workingHoursSchema));
  return { ok: true };
});
export const POST = route<P>(async ({ user, params, body }) => ({ exception: await addException(user, params.shopId, params.barberId, await body(exceptionSchema)) }));
export const DELETE = route<P>(async ({ user, params, query }) => {
  const { id } = query(z.object({ id: z.string().uuid() }));
  await removeException(user, params.shopId, params.barberId, id);
  return { ok: true };
});
