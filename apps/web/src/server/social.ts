import { requireUser } from './access';
import { db, type Db } from './db';
import { AppError, notFound } from './errors';
import type { User } from './types';
import { isExpoToken, isFcmToken } from './fcm';

export async function createReview(user: User | null, bookingId: string, input: { rating: number; comment?: string }, sql: Db = db()) {
  const u = requireUser(user);
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) throw new AppError('bad_request', 'Pick 1 to 5 stars.');
  const [b] = await sql<{ shopId: string; status: string; clientId: string | null }[]>`SELECT shop_id, status, client_id FROM bookings WHERE id = ${bookingId}`;
  if (!b || b.clientId !== u.id) throw notFound('This booking');
  if (b.status !== 'completed') throw new AppError('conflict', 'You can review a visit once it is completed.');
  const rows = await sql`
    INSERT INTO reviews (booking_id, shop_id, client_id, rating, comment)
    VALUES (${bookingId}, ${b.shopId}, ${u.id}, ${input.rating}, ${(input.comment ?? '').trim().slice(0, 1000)})
    ON CONFLICT (booking_id) DO NOTHING RETURNING id`;
  if (!rows.length) throw new AppError('conflict', 'You already reviewed this visit.');
}

export async function toggleFavorite(user: User | null, shopId: string, sql: Db = db()): Promise<boolean> {
  const u = requireUser(user);
  const removed = await sql`DELETE FROM favorites WHERE user_id = ${u.id} AND shop_id = ${shopId} RETURNING shop_id`;
  if (removed.length) return false;
  await sql`INSERT INTO favorites (user_id, shop_id) SELECT ${u.id}, id FROM shops WHERE id = ${shopId} ON CONFLICT DO NOTHING`;
  return true;
}

export async function favoriteShopIds(user: User | null, sql: Db = db()): Promise<string[]> {
  if (!user) return [];
  return (await sql<{ shopId: string }[]>`SELECT shop_id FROM favorites WHERE user_id = ${user.id}`).map((r) => r.shopId);
}

export async function registerPushToken(user: User | null, token: string, platform: string, sql: Db = db()) {
  const u = requireUser(user);
  if (!isExpoToken(token) && !isFcmToken(token)) throw new AppError('bad_request', 'Not a push token.');
  await sql`
    INSERT INTO push_tokens (token, user_id, platform) VALUES (${token}, ${u.id}, ${platform})
    ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform`;
}
