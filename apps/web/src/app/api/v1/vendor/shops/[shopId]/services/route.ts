import { serviceSchema } from '@shortcut/core';
import { route } from '@/server/api';
import { listServices, upsertService } from '@/server/vendor';

export const GET = route<{ shopId: string }>(async ({ user, params }) => ({ services: await listServices(user, params.shopId) }));
export const POST = route<{ shopId: string }>(async ({ user, params, body }) => ({ service: await upsertService(user, params.shopId, await body(serviceSchema)) }));
