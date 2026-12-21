import { route } from '@/server/api';
import { cancelByClient } from '@/server/bookings';

export const POST = route<{ id: string }>(async ({ user, params }) => ({ booking: await cancelByClient(user, params.id) }));
