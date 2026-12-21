import { serviceSchema } from '@shortcut/core';
import { route } from '@/server/api';
import { removeService, upsertService } from '@/server/vendor';

type P = { shopId: string; serviceId: string };
export const PUT = route<P>(async ({ user, params, body }) => ({ service: await upsertService(user, params.shopId, await body(serviceSchema), params.serviceId) }));
export const DELETE = route<P>(async ({ user, params }) => {
  await removeService(user, params.shopId, params.serviceId);
  return { ok: true };
});
