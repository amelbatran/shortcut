import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { normalizePhone } from '@shortcut/core';
import { config } from './config';
import { db, type Db } from './db';
import { AppError } from './errors';
import { sendSms } from './sms';
import type { User } from './types';

const CODE_TTL_MIN = 10;
const MAX_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;
const RESEND_SECONDS = 30;
const SESSION_DAYS = 30;

const hash = (value: string) => createHash('sha256').update(`${config.sessionSecret}:${value}`).digest('hex');

export function toPhone(input: string): string {
  const phone = normalizePhone(input, config.defaultCountryCode);
  if (!phone) throw new AppError('bad_request', 'Enter a valid phone number.');
  return phone;
}

/** Sends a 6-digit sign-in code. In development without SMS, the code is returned for display. */
export async function requestCode(phoneInput: string, sql: Db = db()): Promise<{ phone: string; devCode?: string }> {
  const phone = toPhone(phoneInput);
  const [recent] = await sql<{ count: number; last: Date | null }[]>`
    SELECT count(*)::int AS count, max(created_at) AS last FROM otp_codes
    WHERE phone = ${phone} AND created_at > now() - interval '1 hour'`;
  if (recent && recent.count >= MAX_CODES_PER_HOUR) throw new AppError('rate_limited', 'Too many codes requested. Try again in an hour.');
  if (recent?.last && Date.now() - recent.last.getTime() < RESEND_SECONDS * 1000) {
    throw new AppError('rate_limited', `Wait ${RESEND_SECONDS} seconds before asking for another code.`);
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await sql`
    INSERT INTO otp_codes (phone, code_hash, expires_at)
    VALUES (${phone}, ${hash(`${phone}:${code}`)}, now() + make_interval(mins => ${CODE_TTL_MIN}))`;
  await sendSms(phone, `Your Shortcut code is ${code}. It expires in ${CODE_TTL_MIN} minutes.`);
  return config.exposeDevCodes ? { phone, devCode: code } : { phone };
}

export interface SignInResult {
  user: User;
  token: string;
  expiresAt: Date;
  isNew: boolean;
}

/** Checks a code, creates the account on first sign-in, and opens a session. */
export async function verifyCode(
  input: { phone: string; code: string; name?: string },
  userAgent = '',
  pool = db(),
): Promise<SignInResult> {
  const phone = toPhone(input.phone);
  // The attempt counter is updated outside the sign-in transaction so a wrong
  // code still counts when that transaction is rolled back.
  const [otp] = await pool<{ id: string; codeHash: string; attempts: number }[]>`
    SELECT id, code_hash, attempts FROM otp_codes
    WHERE phone = ${phone} AND consumed_at IS NULL AND expires_at > now()
    ORDER BY created_at DESC LIMIT 1`;
  if (!otp || otp.attempts >= MAX_ATTEMPTS) throw new AppError('unauthorized', 'That code has expired. Ask for a new one.');
  const expected = Buffer.from(otp.codeHash);
  const given = Buffer.from(hash(`${phone}:${input.code}`));
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    await pool`UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ${otp.id}`;
    throw new AppError('unauthorized', 'That code is not right. Check it and try again.');
  }
  return pool.begin(async (sql) => {
    // Consume exactly once, even if the same code is submitted twice at the same moment.
    const consumed = await sql`
      UPDATE otp_codes SET consumed_at = now()
      WHERE id = ${otp.id} AND consumed_at IS NULL AND attempts < ${MAX_ATTEMPTS} RETURNING id`;
    if (!consumed.length) throw new AppError('unauthorized', 'That code has expired. Ask for a new one.');

    const isAdmin = config.adminPhones.includes(phone);
    const name = input.name?.trim() ?? '';
    const existing = await sql<User[]>`SELECT * FROM users WHERE phone = ${phone} AND deleted_at IS NULL`;
    let user: User;
    if (existing[0]) {
      [user] = (await sql<User[]>`
        UPDATE users SET is_platform_admin = is_platform_admin OR ${isAdmin}, name = CASE WHEN name = '' THEN ${name} ELSE name END
        WHERE id = ${existing[0].id} RETURNING *`) as unknown as [User];
    } else {
      [user] = (await sql<User[]>`
        INSERT INTO users (phone, name, is_platform_admin) VALUES (${phone}, ${name}, ${isAdmin})
        ON CONFLICT (phone) DO UPDATE SET deleted_at = NULL, name = EXCLUDED.name
        RETURNING *`) as unknown as [User];
    }
    await acceptInvites(sql, user);

    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
    await sql`INSERT INTO sessions (user_id, token_hash, user_agent, expires_at) VALUES (${user.id}, ${hash(token)}, ${userAgent.slice(0, 200)}, ${expiresAt})`;
    return { user, token, expiresAt, isNew: !existing[0] };
  });
}

/** Turns open staff invites for this phone into shop memberships. */
async function acceptInvites(sql: Db, user: User): Promise<void> {
  const invites = await sql<{ id: string; shopId: string; role: string; barberId: string | null }[]>`
    SELECT id, shop_id, role, barber_id FROM staff_invites
    WHERE phone = ${user.phone} AND accepted_at IS NULL AND revoked_at IS NULL`;
  for (const inv of invites) {
    await sql`
      INSERT INTO shop_members (shop_id, user_id, role) VALUES (${inv.shopId}, ${user.id}, ${inv.role})
      ON CONFLICT (shop_id, user_id) DO NOTHING`;
    if (inv.barberId) {
      await sql`UPDATE barbers SET user_id = ${user.id} WHERE id = ${inv.barberId} AND shop_id = ${inv.shopId} AND user_id IS NULL`;
    }
    await sql`UPDATE staff_invites SET accepted_at = now() WHERE id = ${inv.id}`;
  }
}

export async function userFromToken(token: string | undefined | null, sql: Db = db()): Promise<User | null> {
  if (!token) return null;
  const rows = await sql<User[]>`
    SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${hash(token)} AND s.expires_at > now() AND u.deleted_at IS NULL`;
  return rows[0] ?? null;
}

export async function signOut(token: string, sql: Db = db()): Promise<void> {
  await sql`DELETE FROM sessions WHERE token_hash = ${hash(token)}`;
}

export async function updateProfile(userId: string, input: { name?: string; email?: string | null; smsOptIn?: boolean }, sql: Db = db()) {
  const [user] = await sql<User[]>`
    UPDATE users SET
      name = coalesce(${input.name ?? null}, name),
      email = CASE WHEN ${input.email !== undefined} THEN ${input.email ?? null} ELSE email END,
      sms_opt_in = coalesce(${input.smsOptIn ?? null}, sms_opt_in)
    WHERE id = ${userId} RETURNING *`;
  return user!;
}

/**
 * Deletes a client's personal data. Bookings stay for the shop's records but
 * lose the link to the person; their name and phone are blanked out.
 */
export async function deleteAccount(userId: string, pool = db()): Promise<void> {
  await pool.begin(async (sql) => {
    const owned = await sql`SELECT 1 FROM shop_members WHERE user_id = ${userId} AND role = 'owner'`;
    if (owned.length) throw new AppError('conflict', 'You own a shop. Transfer or close it before deleting your account.');
    await sql`UPDATE bookings SET status = 'cancelled', cancelled_by = 'client', status_reason = 'Account deleted', updated_at = now()
              WHERE client_id = ${userId} AND status IN ('pending', 'confirmed') AND starts_at > now()`;
    await sql`UPDATE bookings SET client_name = 'Deleted client', client_phone = '', client_id = NULL WHERE client_id = ${userId}`;
    await sql`DELETE FROM sessions WHERE user_id = ${userId}`;
    await sql`DELETE FROM shop_members WHERE user_id = ${userId}`;
    await sql`UPDATE users SET deleted_at = now(), name = '', email = NULL, phone = ${'+1999' + String(Date.now()).slice(-10)} WHERE id = ${userId}`;
  });
}
