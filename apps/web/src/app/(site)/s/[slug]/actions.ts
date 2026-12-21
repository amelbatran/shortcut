'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/server/session';
import { toggleFavorite } from '@/server/social';

export async function toggleFavoriteAction(fd: FormData) {
  const user = await getCurrentUser();
  const slug = String(fd.get('slug'));
  if (!user) redirect(`/login?next=/s/${slug}`);
  await toggleFavorite(user, String(fd.get('shopId')));
  revalidatePath(`/s/${slug}`);
  revalidatePath('/saved');
}
