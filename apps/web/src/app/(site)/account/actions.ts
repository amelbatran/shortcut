'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireUser } from '@/server/access';
import { deleteAccount, signOut, updateProfile } from '@/server/auth';
import { clearSessionCookie, currentToken, getCurrentUser } from '@/server/session';
import { safely, str, type ActionState } from '@/lib/actions';
import { AppError } from '@/server/errors';

export async function profileAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const user = requireUser(await getCurrentUser());
    const name = str(fd, 'name');
    const email = str(fd, 'email');
    if (!name) throw new AppError('bad_request', 'Enter your name.');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError('bad_request', 'That email does not look right.');
    await updateProfile(user.id, { name, email: email || null, smsOptIn: fd.get('smsOptIn') === 'on' });
    revalidatePath('/', 'layout');
  });
}

export async function signOutAction() {
  const token = await currentToken();
  if (token) await signOut(token);
  await clearSessionCookie();
  redirect('/');
}

export async function deleteAccountAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const result = await safely(async () => {
    if (fd.get('confirm') !== 'on') throw new AppError('bad_request', 'Tick the box to confirm.');
    await deleteAccount(requireUser(await getCurrentUser()).id);
  });
  if (result.error) return result;
  await clearSessionCookie();
  redirect('/');
}
