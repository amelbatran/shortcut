import { shopUpdateSchema } from '@shortcut/core';
import { route } from '@/server/api';
import { getShopForStaff, updateShop } from '@/server/vendor';

export const GET = route<{ shopId: string }>(async ({ user, params }) => getShopForStaff(user, params.shopId));
export const PATCH = route<{ shopId: string }>(async ({ user, params, body }) => ({ shop: await updateShop(user, params.shopId, await body(shopUpdateSchema)) }));
