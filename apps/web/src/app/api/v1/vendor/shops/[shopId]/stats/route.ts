import { route } from '@/server/api';
import { shopDayStats } from '@/server/bookings';

export const GET = route<{ shopId: string }>(async ({ user, params }) => shopDayStats(user, params.shopId));
