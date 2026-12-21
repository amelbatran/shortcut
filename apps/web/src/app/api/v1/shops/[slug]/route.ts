import { route } from '@/server/api';
import { getStorefront, publicShop } from '@/server/shops';
import { favoriteShopIds } from '@/server/social';

export const GET = route<{ slug: string }>(async ({ params, user }) => {
  const s = await getStorefront(params.slug);
  const favorites = await favoriteShopIds(user);
  return { ...s, shop: publicShop(s.shop), isFavorite: favorites.includes(s.shop.id) };
});
