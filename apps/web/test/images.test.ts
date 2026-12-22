import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';
import { closeSql } from '@shortcut/db';
import { db } from '@/server/db';
import { getImage, removeImage, setImage } from '@/server/images';
import { getStorefront, searchShops } from '@/server/shops';
import { makeShop, makeUser } from './helpers';

afterAll(async () => {
  await closeSql();
});

const photo = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: '#961a0c' } }).jpeg().toBuffer();

describe('salon and service pictures', () => {
  it('crops the logo square and the cover wide, as WebP', async () => {
    const s = await makeShop();
    const logo = await setImage(s.owner, { shopId: s.shopId, kind: 'logo' }, await photo(1200, 800));
    const cover = await setImage(s.owner, { shopId: s.shopId, kind: 'cover' }, await photo(800, 1200));
    const l = await sharp((await getImage(logo)).data).metadata();
    const c = await sharp((await getImage(cover)).data).metadata();
    expect([l.format, l.width, l.height]).toEqual(['webp', 512, 512]);
    expect([c.format, c.width, c.height]).toEqual(['webp', 1600, 900]);
    const front = await getStorefront(s.slug);
    expect(front.shop.logoUrl).toBe(`/api/v1/images/${logo}`);
    expect(front.shop.coverUrl).toBe(`/api/v1/images/${cover}`);
    const card = (await searchShops({ q: 'Test Shop', limit: 100 })).find((x) => x.id === s.shopId)!;
    expect(card.logoUrl).toBe(`/api/v1/images/${logo}`);
  });

  it('replaces the old picture and can remove it', async () => {
    const s = await makeShop();
    const first = await setImage(s.owner, { shopId: s.shopId, kind: 'logo' }, await photo(300, 300));
    const second = await setImage(s.owner, { shopId: s.shopId, kind: 'logo' }, await photo(300, 300));
    await expect(getImage(first)).rejects.toThrow();
    await removeImage(s.owner, { shopId: s.shopId, kind: 'logo' });
    await expect(getImage(second)).rejects.toThrow();
    expect((await getStorefront(s.slug)).shop.logoUrl).toBeNull();
  });

  it('gives services their own photos', async () => {
    const s = await makeShop();
    const id = await setImage(s.owner, { shopId: s.shopId, kind: 'service', serviceId: s.cutId }, await photo(640, 480));
    const svc = (await getStorefront(s.slug)).services.find((x) => x.id === s.cutId)!;
    expect(svc.imageUrl).toBe(`/api/v1/images/${id}`);
    const m = await sharp((await getImage(id)).data).metadata();
    expect([m.width, m.height]).toEqual([800, 800]);
  });

  it('refuses strangers, other salons’ services and files that are not pictures', async () => {
    const s = await makeShop();
    const other = await makeShop();
    const stranger = await makeUser();
    await expect(setImage(stranger, { shopId: s.shopId, kind: 'logo' }, await photo(100, 100))).rejects.toThrow();
    await expect(setImage(s.owner, { shopId: s.shopId, kind: 'service', serviceId: other.cutId }, await photo(100, 100))).rejects.toThrow(/could not be found/);
    await expect(setImage(s.owner, { shopId: s.shopId, kind: 'logo' }, Buffer.from('<svg onload=alert(1)>'))).rejects.toThrow(/not a picture/);
    const [n] = await db()<{ n: number }[]>`SELECT count(*)::int AS n FROM images WHERE shop_id = ${s.shopId}`;
    expect(n!.n).toBe(0);
  });
});
