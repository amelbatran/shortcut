'use server';

import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/server/session';
import { setShopStatus } from '@/server/admin';
import { safely, str, type ActionState } from '@/lib/actions';

export async function shopStatusAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const action = str(fd, 'action') as 'approve' | 'reject' | 'suspend' | 'reinstate';
    const shop = await setShopStatus(await getCurrentUser(), str(fd, 'shopId'), action, str(fd, 'reason'));
    revalidatePath('/admin');
    return `${shop.name} is now ${shop.status}.`;
  });
}
