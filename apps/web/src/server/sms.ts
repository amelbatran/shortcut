import { config } from './config';
import { isExpoToken, sendFcm } from './fcm';

export interface SmsResult {
  ok: boolean;
  error?: string;
}

/** Sends a text through Twilio, or logs it when Twilio is not configured. */
export async function sendSms(to: string, body: string): Promise<SmsResult> {
  if (!config.smsConfigured) {
    if (process.env.NODE_ENV !== 'test') console.log(`[sms → ${to}] ${body}`);
    return { ok: true };
  }
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const auth = Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: to, From: process.env.TWILIO_FROM_NUMBER!, Body: body }),
    });
    if (!res.ok) return { ok: false, error: `Twilio ${res.status}: ${(await res.text()).slice(0, 300)}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Sends Expo push notifications. Tokens Expo reports as invalid are returned so they can be removed. */
export async function sendPush(tokens: string[], title: string, body: string, data: Record<string, unknown> = {}) {
  if (!tokens.length) return { ok: true, invalid: [] as string[] };
  if (process.env.NODE_ENV === 'test') return { ok: true, invalid: [] as string[] };
  // The Expo app registers Expo tokens; the Flutter app registers Firebase ones.
  const expo = tokens.filter(isExpoToken);
  const fcm = tokens.filter((t) => !isExpoToken(t));
  const [a, b] = await Promise.all([sendExpo(expo, title, body, data), sendFcm(fcm, title, body, data)]);
  return { ok: a.ok && b.ok, invalid: [...a.invalid, ...b.invalid] };
}

async function sendExpo(tokens: string[], title: string, body: string, data: Record<string, unknown>) {
  if (!tokens.length) return { ok: true, invalid: [] as string[] };
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(tokens.map((to) => ({ to, title, body, data, sound: 'default' }))),
    });
    const json = (await res.json().catch(() => ({}))) as { data?: { status: string; details?: { error?: string } }[] };
    const invalid = (json.data ?? []).flatMap((r, i) => (r.details?.error === 'DeviceNotRegistered' ? [tokens[i]!] : []));
    return { ok: res.ok, invalid };
  } catch {
    return { ok: false, invalid: [] as string[] };
  }
}
