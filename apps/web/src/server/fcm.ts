import { createSign } from 'node:crypto';

/**
 * Push through Firebase Cloud Messaging (HTTP v1), for the Flutter app.
 * Turned on by FIREBASE_SERVICE_ACCOUNT: the service-account JSON from the
 * Firebase console (Project settings → Service accounts → Generate new private key).
 */
interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ status: number; json: unknown }>;

const realFetch: Fetch = async (url, init) => {
  const res = await fetch(url, init);
  return { status: res.status, json: await res.json().catch(() => ({})) };
};

export function firebaseAccount(raw = process.env.FIREBASE_SERVICE_ACCOUNT): ServiceAccount | null {
  if (!raw?.trim()) return null;
  try {
    const a = JSON.parse(raw) as ServiceAccount;
    return a.project_id && a.client_email && a.private_key ? a : null;
  } catch {
    console.error('FIREBASE_SERVICE_ACCOUNT is not valid JSON; Firebase push is off.');
    return null;
  }
}

const b64url = (s: string | Buffer) => Buffer.from(s).toString('base64url');

/** A signed JWT that Google exchanges for an access token. */
export function serviceAccountJwt(a: ServiceAccount, nowSec = Math.floor(Date.now() / 1000)): string {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({
    iss: a.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: a.token_uri ?? 'https://oauth2.googleapis.com/token',
    iat: nowSec,
    exp: nowSec + 3600,
  }));
  const signature = createSign('RSA-SHA256').update(`${header}.${claims}`).sign(a.private_key);
  return `${header}.${claims}.${b64url(signature)}`;
}

let cached: { email: string; token: string; until: number } | null = null;

async function accessToken(a: ServiceAccount, http: Fetch): Promise<string> {
  if (cached && cached.email === a.client_email && cached.until > Date.now()) return cached.token;
  const res = await http(a.token_uri ?? 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: serviceAccountJwt(a) }).toString(),
  });
  const j = res.json as { access_token?: string; expires_in?: number };
  if (res.status !== 200 || !j.access_token) throw new Error(`Firebase sign-in failed (${res.status})`);
  cached = { email: a.client_email, token: j.access_token, until: Date.now() + Math.max(60, (j.expires_in ?? 3600) - 300) * 1000 };
  return j.access_token;
}

/** Sends one notification to each token. Tokens Firebase no longer knows come back in `invalid`. */
export async function sendFcm(
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, unknown> = {},
  opts: { account?: ServiceAccount | null; http?: Fetch } = {},
): Promise<{ ok: boolean; invalid: string[] }> {
  const account = opts.account === undefined ? firebaseAccount() : opts.account;
  if (!tokens.length || !account) return { ok: !tokens.length, invalid: [] };
  const http = opts.http ?? realFetch;
  // FCM data values must be strings.
  const strData = Object.fromEntries(Object.entries(data).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]));
  try {
    const auth = await accessToken(account, http);
    const results = await Promise.all(
      tokens.map(async (token) => {
        const res = await http(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: {
              token,
              notification: { title, body },
              data: strData,
              android: { priority: 'high', notification: { sound: 'default' } },
              apns: { payload: { aps: { sound: 'default' } } },
            },
          }),
        });
        const code = (res.json as { error?: { status?: string; details?: { errorCode?: string }[] } }).error;
        const gone = res.status === 404 || code?.status === 'NOT_FOUND' || code?.details?.some((d) => d.errorCode === 'UNREGISTERED');
        return { token, ok: res.status === 200, gone };
      }),
    );
    return { ok: results.every((r) => r.ok || r.gone), invalid: results.filter((r) => r.gone).map((r) => r.token) };
  } catch (e) {
    console.error('Firebase push failed:', e instanceof Error ? e.message : e);
    return { ok: false, invalid: [] };
  }
}

export const isExpoToken = (t: string) => /^Expo(nent)?PushToken\[.+\]$/.test(t);
/** FCM registration tokens: long, URL-safe, with a colon after the instance id. */
export const isFcmToken = (t: string) => /^[A-Za-z0-9_-]+:[A-Za-z0-9_-]{20,}$/.test(t) && t.length >= 100 && t.length <= 4096;

export function resetFcmForTests() {
  cached = null;
}
