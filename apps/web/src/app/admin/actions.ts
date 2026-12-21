'use server';

import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/server/session';
import { recordShopPayment, setShopStatus } from '@/server/admin';
import { safely, str, type ActionState } from '@/lib/actions';
import { getI18n } from '@/lib/i18n';

export async function shopStatusAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const action = str(fd, 'action') as 'approve' | 'reject' | 'suspend' | 'reinstate';
    const shop = await setShopStatus(await getCurrentUser(), str(fd, 'shopId'), action, str(fd, 'reason'));
    revalidatePath('/admin');
    const { t } = await getI18n();
    return t('{name} is now {status}.', { name: shop.name, status: t(shop.status) });
  });
}

export async function recordPaymentAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const months = Number(str(fd, 'months') || '1');
    const r = await recordShopPayment(await getCurrentUser(), str(fd, 'shopId'), { months, note: str(fd, 'note') });
    revalidatePath('/admin');
    const { t } = await getI18n();
    return t('Payment recorded: {start} to {end}.', { start: r.start, end: r.end });
  });
}
