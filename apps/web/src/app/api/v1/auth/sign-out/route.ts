import { NextResponse } from 'next/server';
import { route } from '@/server/api';
import { signOut } from '@/server/auth';
import { SESSION_COOKIE } from '@/server/session';

export const POST = route(async ({ token }) => {
  if (token) await signOut(token);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
});
