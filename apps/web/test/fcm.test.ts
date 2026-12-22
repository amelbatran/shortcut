import { generateKeyPairSync, createVerify } from 'node:crypto';
import { describe, expect, it, beforeEach } from 'vitest';
import { firebaseAccount, isExpoToken, isFcmToken, resetFcmForTests, sendFcm, serviceAccountJwt, type Fetch } from '@/server/fcm';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const account = { project_id: 'shortcut-test', client_email: 'push@shortcut-test.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
const fcmToken = 'dXk3Zm9vYmFy:' + 'A'.repeat(140);

describe('Firebase push', () => {
  beforeEach(() => resetFcmForTests());

  it('reads the service account and rejects junk', () => {
    expect(firebaseAccount(JSON.stringify(account))?.project_id).toBe('shortcut-test');
    expect(firebaseAccount('')).toBeNull();
    expect(firebaseAccount('{"project_id":"x"}')).toBeNull();
  });

  it('signs a JWT Google can verify', () => {
    const [h, c, s] = serviceAccountJwt(account, 1000).split('.');
    expect(JSON.parse(Buffer.from(c!, 'base64url').toString())).toMatchObject({ iss: account.client_email, iat: 1000, exp: 4600 });
    expect(createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, Buffer.from(s!, 'base64url'))).toBe(true);
  });

  it('tells the token kinds apart', () => {
    expect(isExpoToken('ExponentPushToken[abc]')).toBe(true);
    expect(isFcmToken(fcmToken)).toBe(true);
    expect(isFcmToken('ExponentPushToken[abc]')).toBe(false);
    expect(isFcmToken('short:abc')).toBe(false);
  });

  it('sends each token and reports the ones Firebase forgot', async () => {
    const seen: string[] = [];
    const http: Fetch = async (url, init) => {
      seen.push(url);
      if (url.includes('oauth2')) return { status: 200, json: { access_token: 'tok', expires_in: 3600 } };
      expect(init.headers.Authorization).toBe('Bearer tok');
      const msg = JSON.parse(init.body).message;
      expect(msg.data).toEqual({ bookingId: 'b1' });
      return msg.token === 'gone'
        ? { status: 404, json: { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } } }
        : { status: 200, json: { name: 'projects/x/messages/1' } };
    };
    const r = await sendFcm(['live', 'gone'], 'Shortcut', 'Booked', { bookingId: 'b1', none: null }, { account, http });
    expect(r).toEqual({ ok: true, invalid: ['gone'] });
    expect(seen.filter((u) => u.includes('oauth2'))).toHaveLength(1);
    expect(seen.filter((u) => u.includes('/v1/projects/shortcut-test/messages:send'))).toHaveLength(2);
  });

  it('does nothing without a service account', async () => {
    expect(await sendFcm([fcmToken], 't', 'b', {}, { account: null })).toEqual({ ok: false, invalid: [] });
  });
});
