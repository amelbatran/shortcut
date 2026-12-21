'use server';

import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/server/session';
import { recordShopPayment, setShopStatus } from '@/server/admin';
import { safely, str, type ActionState } from '@/lib/actions';

export async function shopStatusAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const action = str(fd, 'action') as 'approve' | 'reject' | 'suspend' | 'reinstate';
    const shop = await setShopStatus(await getCurrentUser(), str(fd, 'shopId'), action, str(fd, 'reason'));
    revalidatePath('/admin');
    return `${shop.name} is now ${shop.status}.`;
  });
}

export async function recordPaymentAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const months = Number(str(fd, 'months') || '1');
    const r = await recordShopPayment(await getCurrentUser(), str(fd, 'shopId'), { months, note: str(fd, 'note') });
    revalidatePath('/admin');
    return `Payment recorded: ${r.start} to ${r.end}.`;
  });
}
