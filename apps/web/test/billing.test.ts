import { afterAll, describe, expect, it } from 'vitest';
import { closeSql } from '@shortcut/db';
import { listShopsForAdmin, listShopPayments, recordShopPayment, setShopStatus } from '@/server/admin';
import { getStorefront } from '@/server/shops';
import { makeShop, makeUser } from './helpers';

afterAll(() => closeSql());

describe('shop billing', () => {
  it('approval starts three free months; payments extend the paid time', async () => {
    const admin = await makeUser('Admin', { admin: true });
    const s = await makeShop({ status: 'pending' });
    const shop = await setShopStatus(admin, s.shopId, 'approve');
    expect(shop.approvedBy).toBe(admin.id);
    const months = (shop.trialEndsAt!.getTime() - shop.approvedAt!.getTime()) / 86_400_000;
    expect(months).toBeGreaterThan(88);
    expect(months).toBeLessThan(93);
    expect(shop.monthlyFeeCents).toBe(50_000);

    const row = (await listShopsForAdmin(admin)).find((x) => x.id === s.shopId)!;
    expect(row.billing).toBe('trial');

    const paid = await recordShopPayment(admin, s.shopId, { months: 2, note: 'Cash' });
    expect(paid.amountCents).toBe(100_000);
    expect(paid.start).toBe(shop.trialEndsAt!.toISOString().slice(0, 10));
    const again = await recordShopPayment(admin, s.shopId, { months: 1 });
    expect(again.start > paid.end).toBe(true);
    expect((await listShopPayments(admin, s.shopId)).map((p) => p.periodEnd)).toEqual([again.end, paid.end]);
  });

  it('re-approving a suspended shop does not restart the free months', async () => {
    const admin = await makeUser('Admin', { admin: true });
    const s = await makeShop({ status: 'pending' });
    const first = await setShopStatus(admin, s.shopId, 'approve');
    await setShopStatus(admin, s.shopId, 'suspend', 'Unpaid');
    const back = await setShopStatus(admin, s.shopId, 'reinstate');
    expect(back.trialEndsAt!.getTime()).toBe(first.trialEndsAt!.getTime());
  });

  it('only admins record payments, and billing never reaches the public', async () => {
    const s = await makeShop();
    await expect(recordShopPayment(s.owner, s.shopId, { months: 1 })).rejects.toMatchObject({ code: 'forbidden' });
    const front = await getStorefront(s.slug);
    expect(front!.shop).not.toHaveProperty('monthlyFeeCents');
    expect(front!.shop).not.toHaveProperty('paidThrough');
  });
});
