import { searchShopsSchema } from '@shortcut/core';
import { route } from '@/server/api';
import { searchShops } from '@/server/shops';

export const GET = route(async ({ query }) => ({ shops: await searchShops(query(searchShopsSchema)) }));
