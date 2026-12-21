'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { isLocale } from '@shortcut/core';
import { LOCALE_COOKIE } from '@/lib/i18n';
import { getCurrentUser } from '@/server/session';
import { updateProfile } from '@/server/auth';

/** Saves the language choice in a cookie and, when signed in, on the account (for texts). */
export async function setLocaleAction(fd: FormData): Promise<void> {
  const locale = fd.get('locale');
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: '/', sameSite: 'lax', maxAge: 400 * 86_400 });
  const user = await getCurrentUser();
  if (user) await updateProfile(user.id, { locale });
  revalidatePath('/', 'layout');
}
