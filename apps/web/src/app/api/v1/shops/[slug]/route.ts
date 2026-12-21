import { route } from '@/server/api';
import { getStorefront } from '@/server/shops';
import { favoriteShopIds } from '@/server/social';
import { onlinePaymentsEnabled } from '@/server/payments/settings';

export const GET = route<{ slug: string }>(async ({ params, user }) => {
  const s = await getStorefront(params.slug);
  const [favorites, onlinePayments] = await Promise.all([favoriteShopIds(user), onlinePaymentsEnabled()]);
  return { ...s, isFavorite: favorites.includes(s.shop.id), onlinePayments };
});
