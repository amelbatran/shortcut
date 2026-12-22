import { afterAll, describe, expect, it } from 'vitest';
import { closeSql } from '@shortcut/db';
import { db } from '@/server/db';
import { daysFor, searchShops } from '@/server/shops';
import { makeShop } from './helpers';

afterAll(async () => {
  await closeSql();
});

describe('day filters for shop search', () => {
  it('maps today, tomorrow and the weekend to day offsets', () => {
    expect(daysFor('2026-12-22', 'today')).toEqual([0]);
    expect(daysFor('2026-12-22', 'tomorrow')).toEqual([1]);
    expect(daysFor('2026-12-22', 'weekend')).toEqual([3, 4]); // Tue → Fri, Sat
    expect(daysFor('2026-12-25', 'weekend')).toEqual([0, 1]); // Friday
    expect(daysFor('2026-12-26', 'weekend')).toEqual([0]); // Saturday: just today
    expect(daysFor('2026-12-22')).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('keeps only shops with a free time that day', async () => {
    const open = await makeShop();
    const closed = await makeShop();
    await db()`DELETE FROM working_hours WHERE barber_id = ANY(${closed.barberIds})`;
    const ids = (await searchShops({ q: 'Test Shop', available: 'tomorrow', limit: 100 })).map((s) => s.id);
    expect(ids).toContain(open.shopId);
    expect(ids).not.toContain(closed.shopId);
    const found = (await searchShops({ q: 'Test Shop', available: 'tomorrow', limit: 100 })).find((s) => s.id === open.shopId)!;
    expect(found.nextFreeAt).toBeTruthy();
  });
});
