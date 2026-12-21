'use server';

import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/server/session';
import { recordShopPayment, setShopStatus } from '@/server/admin';
import { cents, safely, str, type ActionState } from '@/lib/actions';
import { saveGatewaySettings, setActiveGateway } from '@/server/payments/settings';
import { recordPayout, retryRefund } from '@/server/payments/service';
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

export async function saveGatewayAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const id = str(fd, 'gateway');
    const values: Record<string, string> = {};
    fd.forEach((v, k) => {
      if (k.startsWith('f_')) values[k.slice(2)] = String(v);
    });
    await saveGatewaySettings(await getCurrentUser(), id, { mode: str(fd, 'mode') === 'live' ? 'live' : 'test', values });
    revalidatePath('/admin/payments');
    return 'Gateway settings saved.';
  });
}

export async function activeGatewayAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const id = str(fd, 'gateway');
    await setActiveGateway(await getCurrentUser(), id === 'none' ? null : id);
    revalidatePath('/admin/payments');
    return id === 'none' ? 'Online payment is off. Clients pay at the shop.' : 'Online payment is on.';
  });
}

export async function payoutAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    await recordPayout(await getCurrentUser(), str(fd, 'shopId'), { amountCents: cents(fd, 'amount'), reference: str(fd, 'reference') });
    revalidatePath('/admin/payments');
    return 'Payout recorded.';
  });
}

export async function retryRefundAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const r = await retryRefund(await getCurrentUser(), str(fd, 'paymentId'));
    revalidatePath('/admin/payments');
    return r === 'refunded' ? 'Refunded.' : 'The refund failed again. Check the gateway dashboard.';
  });
}
