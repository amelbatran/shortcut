import { afterAll, describe, expect, it } from 'vitest';
import { closeSql } from '@shortcut/db';
import { db } from '@/server/db';
import { requestCode, userFromToken, verifyCode, signOut, deleteAccount } from '@/server/auth';
import { inviteStaff, signupShop } from '@/server/vendor';
import { listShopsForAdmin, setShopStatus } from '@/server/admin';
import { searchShops } from '@/server/shops';
import { membershipsOf } from '@/server/access';
import { makeUser } from './helpers';

afterAll(() => closeSql());

const phone = () => `+1555${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;

describe('phone sign-in', () => {
  it('signs in with the texted code and creates the account', async () => {
    const p = phone();
    const { devCode } = await requestCode(p);
    expect(devCode).toMatch(/^\d{6}$/);
    const r = await verifyCode({ phone: p, code: devCode!, name: 'Nia' });
    expect(r.isNew).toBe(true);
    expect(r.user.name).toBe('Nia');
    expect((await userFromToken(r.token))?.id).toBe(r.user.id);
    await signOut(r.token);
    expect(await userFromToken(r.token)).toBeNull();
  });

  it('rejects wrong codes and locks after 5 tries', async () => {
    const p = phone();
    const { devCode } = await requestCode(p);
    const wrong = devCode === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) await expect(verifyCode({ phone: p, code: wrong })).rejects.toMatchObject({ code: 'unauthorized' });
    await expect(verifyCode({ phone: p, code: devCode! })).rejects.toMatchObject({ code: 'unauthorized' });
  });

  it('rate-limits code requests', async () => {
    const p = phone();
    await requestCode(p);
    await expect(requestCode(p)).rejects.toMatchObject({ code: 'rate_limited' });
  });

  it('makes configured phones platform admins', async () => {
    await db()`DELETE FROM otp_codes WHERE phone = '+15559990000'`;
    const { devCode } = await requestCode('+1 555 999 0000');
    const r = await verifyCode({ phone: '+15559990000', code: devCode! });
    expect(r.user.isPlatformAdmin).toBe(true);
  });

  it('turns a staff invite into membership on first sign-in', async () => {
    const owner = await makeUser('Owner Olu');
    const shop = await signupShop(owner, { name: 'Invite Test Cuts', addressLine: '2 Side St', city: 'Brooklyn', postalCode: '', country: 'US', timezone: 'America/New_York', phone: '+17185550199', description: '' });
    const p = phone();
    const r1 = await inviteStaff(owner, shop.id, { phone: p, role: 'barber' });
    expect(r1.added).toBe(false);
    const { devCode } = await requestCode(p);
    const r = await verifyCode({ phone: p, code: devCode!, name: 'New Barber' });
    const ms = await membershipsOf(r.user.id);
    expect(ms.map((m) => [m.shopId, m.role])).toEqual([[shop.id, 'barber']]);
  });

  it('deletes an account and anonymises bookings', async () => {
    const u = await makeUser('Leaving Soon');
    await deleteAccount(u.id);
    const [row] = await db()<{ name: string; deletedAt: Date | null }[]>`SELECT name, deleted_at FROM users WHERE id = ${u.id}`;
    expect(row!.name).toBe('');
    expect(row!.deletedAt).not.toBeNull();
  });
});

describe('vendor onboarding and approval', () => {
  it('a new shop is hidden until an admin approves it', async () => {
    const owner = await makeUser('Owner Pat');
    const name = `Approval Test ${Date.now()}`;
    const shop = await signupShop(owner, { name, addressLine: '3 Side St', city: 'Brooklyn', postalCode: '', country: 'US', timezone: 'America/New_York', phone: '7185550198', description: '' });
    expect(shop.status).toBe('pending');
    expect((await searchShops({ q: name })).length).toBe(0);

    await expect(setShopStatus(owner, shop.id, 'approve')).rejects.toMatchObject({ code: 'forbidden' });
    const admin = await makeUser('Admin', { admin: true });
    expect((await listShopsForAdmin(admin, 'pending')).some((s) => s.id === shop.id)).toBe(true);
    await setShopStatus(admin, shop.id, 'approve');
    // Visible now, though it has no services yet so no "from" price.
    const found = await searchShops({ q: name });
    expect(found.map((s) => s.id)).toEqual([shop.id]);
    await expect(setShopStatus(admin, shop.id, 'reject')).rejects.toMatchObject({ code: 'conflict' });
  });
});
