import { route } from '@/server/api';
import { requireUser } from '@/server/access';
import { db } from '@/server/db';
import { searchShops } from '@/server/shops';
import { favoriteShopIds } from '@/server/social';

export const GET = route(async ({ user }) => {
  const ids = await favoriteShopIds(requireUser(user));
  const all = ids.length ? await searchShops({ limit: 50 }, db()) : [];
  return { shops: all.filter((s) => ids.includes(s.id)) };
});
