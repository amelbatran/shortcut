import { route } from '@/server/api';
import { toggleFavorite } from '@/server/social';

export const POST = route<{ shopId: string }>(async ({ user, params }) => ({ favorite: await toggleFavorite(user, params.shopId) }));
