import { isoDate } from '@shortcut/core';
import { z } from 'zod';
import { route } from '@/server/api';
import { getAvailability } from '@/server/availability';
import { db } from '@/server/db';
import { notFound } from '@/server/errors';

const q = z.object({ serviceId: z.string().uuid(), date: isoDate, barberId: z.string().uuid().optional(), excludeBookingId: z.string().uuid().optional() });

/** `slug` may also be the shop id. */
export const GET = route<{ slug: string }>(async ({ params, query }) => {
  const input = query(q);
  const isId = /^[0-9a-f-]{36}$/.test(params.slug);
  const [shop] = await db()<{ id: string }[]>`SELECT id FROM shops WHERE ${isId ? db()`id = ${params.slug}` : db()`slug = ${params.slug}`}`;
  if (!shop) throw notFound('This shop');
  return getAvailability({ shopId: shop.id, ...input });
});
