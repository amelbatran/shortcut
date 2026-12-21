import { verifyCodeSchema } from '@shortcut/core';
import { NextResponse } from 'next/server';
import { route } from '@/server/api';
import { verifyCode } from '@/server/auth';
import { membershipsOf } from '@/server/access';
import { SESSION_COOKIE } from '@/server/session';

/** Web clients get a session cookie; the mobile app keeps the returned token. */
export const POST = route(async ({ req, body, locale }) => {
  const input = await body(verifyCodeSchema);
  const r = await verifyCode({ ...input, locale }, req.headers.get('user-agent') ?? '');
  const res = NextResponse.json({ token: r.token, expiresAt: r.expiresAt, user: r.user, isNew: r.isNew, memberships: await membershipsOf(r.user.id) });
  res.cookies.set(SESSION_COOKIE, r.token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', expires: r.expiresAt });
  return res;
});
