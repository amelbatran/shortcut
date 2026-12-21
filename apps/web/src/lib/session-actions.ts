'use server';

import { redirect } from 'next/navigation';
import { signOut } from '@/server/auth';
import { clearSessionCookie, currentToken } from '@/server/session';

export async function signOutAction() {
  const token = await currentToken();
  if (token) await signOut(token);
  await clearSessionCookie();
  redirect('/');
}
