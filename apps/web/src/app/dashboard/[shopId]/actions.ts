'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { DateTime } from 'luxon';
import {
  barberSchema,
  exceptionSchema,
  inviteSchema,
  manualBookingSchema,
  serviceSchema,
  shopPolicySchema,
  shopUpdateSchema,
  workingHoursSchema,
} from '@shortcut/core';
import { getCurrentUser } from '@/server/session';
import { createManualBooking, shopBookingAction } from '@/server/bookings';
import {
  addException,
  inviteStaff,
  removeException,
  removeMember,
  removeService,
  revokeInvite,
  setHours,
  updateShop,
  upsertBarber,
  upsertService,
} from '@/server/vendor';
import { db } from '@/server/db';
import { AppError } from '@/server/errors';
import { cents, num, safely, str, type ActionState } from '@/lib/actions';

const refresh = (shopId: string) => revalidatePath(`/dashboard/${shopId}`, 'layout');

async function zoneOf(shopId: string) {
  const [s] = await db()<{ timezone: string }[]>`SELECT timezone FROM shops WHERE id = ${shopId}`;
  if (!s) throw new AppError('not_found', 'Shop not found.');
  return s.timezone;
}

/** "2026-12-21" + "14:30" in the shop's zone → ISO instant. */
function localToIso(date: string, time: string, zone: string): string {
  const dt = DateTime.fromISO(`${date}T${time}`, { zone });
  if (!dt.isValid) throw new AppError('bad_request', 'Pick a valid date and time.');
  return dt.toUTC().toISO()!;
}

export async function bookingStatusAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const action = str(fd, 'action') as 'accept' | 'decline' | 'cancel' | 'complete' | 'no_show';
    const b = await shopBookingAction(await getCurrentUser(), str(fd, 'bookingId'), action, str(fd, 'reason'));
    refresh(b.shopId);
    return { accept: 'Accepted. The client gets a text.', decline: 'Declined. The client gets a text.', cancel: 'Cancelled. The client gets a text.', complete: 'Marked as done.', no_show: 'Marked as a no-show.' }[action];
  });
}

/** Plain form version for one-click buttons (no message shown). */
export async function quickBookingAction(fd: FormData) {
  const action = str(fd, 'action') as 'accept' | 'decline';
  const b = await shopBookingAction(await getCurrentUser(), str(fd, 'bookingId'), action);
  refresh(b.shopId);
}

export async function manualBookingAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const shopId = str(fd, 'shopId');
  let date = '';
  const r = await safely(async () => {
    const zone = await zoneOf(shopId);
    date = str(fd, 'date');
    const input = manualBookingSchema.parse({
      serviceId: str(fd, 'serviceId'), barberId: str(fd, 'barberId'), startsAt: localToIso(date, str(fd, 'time'), zone),
      clientName: str(fd, 'clientName'), clientPhone: str(fd, 'clientPhone'), source: str(fd, 'source') || 'walk_in', notes: str(fd, 'notes'),
    });
    await createManualBooking(await getCurrentUser(), shopId, input);
    refresh(shopId);
  });
  if (r.error) return r;
  redirect(`/dashboard/${shopId}?date=${date}`);
}

export async function saveServiceAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const shopId = str(fd, 'shopId');
    const input = serviceSchema.parse({
      name: str(fd, 'name'), description: str(fd, 'description'), durationMin: num(fd, 'durationMin'), bufferMin: num(fd, 'bufferMin') || 0,
      priceCents: cents(fd, 'price'), active: fd.get('active') === 'on',
    });
    await upsertService(await getCurrentUser(), shopId, input, str(fd, 'serviceId') || undefined);
    refresh(shopId);
    return str(fd, 'serviceId') ? 'Service updated.' : 'Service added. Every barber offers it; change that under Staff.';
  });
}

export async function removeServiceAction(fd: FormData) {
  const shopId = str(fd, 'shopId');
  await removeService(await getCurrentUser(), shopId, str(fd, 'serviceId'));
  refresh(shopId);
}

export async function saveBarberAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const shopId = str(fd, 'shopId');
    const input = barberSchema.parse({
      displayName: str(fd, 'displayName'), bio: str(fd, 'bio'), active: fd.get('active') === 'on', serviceIds: fd.getAll('serviceIds').map(String),
    });
    await upsertBarber(await getCurrentUser(), shopId, input, str(fd, 'barberId') || undefined);
    refresh(shopId);
    return str(fd, 'barberId') ? 'Saved.' : 'Barber added with the shop\u2019s usual hours. Adjust them under Hours.';
  });
}

export async function inviteAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const shopId = str(fd, 'shopId');
    const input = inviteSchema.parse({ phone: str(fd, 'phone'), role: str(fd, 'role'), barberId: str(fd, 'barberId') || undefined });
    const r = await inviteStaff(await getCurrentUser(), shopId, input);
    refresh(shopId);
    return r.added ? 'They already had an account and are now on your team.' : 'Invite sent by text. They join when they sign in with that number.';
  });
}

export async function revokeInviteAction(fd: FormData) {
  const shopId = str(fd, 'shopId');
  await revokeInvite(await getCurrentUser(), shopId, str(fd, 'inviteId'));
  refresh(shopId);
}

export async function removeMemberAction(fd: FormData) {
  const shopId = str(fd, 'shopId');
  await removeMember(await getCurrentUser(), shopId, str(fd, 'userId'));
  refresh(shopId);
}

export async function saveHoursAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const shopId = str(fd, 'shopId');
    const hours = [1, 2, 3, 4, 5, 6, 7].flatMap((wd) =>
      fd.get(`open-${wd}`) === 'on' ? [{ weekday: wd, start: str(fd, `start-${wd}`), end: str(fd, `end-${wd}`) }] : [],
    );
    await setHours(await getCurrentUser(), shopId, str(fd, 'barberId'), workingHoursSchema.parse({ hours }));
    refresh(shopId);
    return 'Hours saved. New bookings follow them right away.';
  });
}

export async function addExceptionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const shopId = str(fd, 'shopId');
    const zone = await zoneOf(shopId);
    const allDay = fd.get('allDay') === 'on';
    const from = str(fd, 'fromDate');
    const to = str(fd, 'toDate') || from;
    const startsAt = allDay ? DateTime.fromISO(from, { zone }).startOf('day').toUTC().toISO()! : localToIso(from, str(fd, 'fromTime'), zone);
    const endsAt = allDay ? DateTime.fromISO(to, { zone }).plus({ days: 1 }).startOf('day').toUTC().toISO()! : localToIso(to, str(fd, 'toTime'), zone);
    const input = exceptionSchema.parse({ startsAt, endsAt, kind: str(fd, 'kind') || 'time_off', note: str(fd, 'note') });
    await addException(await getCurrentUser(), shopId, str(fd, 'barberId'), input);
    refresh(shopId);
    return input.kind === 'time_off' ? 'Time off added. Those times are no longer bookable.' : 'Extra hours added.';
  });
}

export async function removeExceptionAction(fd: FormData) {
  const shopId = str(fd, 'shopId');
  await removeException(await getCurrentUser(), shopId, str(fd, 'barberId'), str(fd, 'exceptionId'));
  refresh(shopId);
}

export async function saveSettingsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const shopId = str(fd, 'shopId');
    const policy = shopPolicySchema.parse({
      cancelWindowHours: num(fd, 'cancelWindowHours'), minLeadMinutes: num(fd, 'minLeadMinutes'), bookingWindowDays: num(fd, 'bookingWindowDays'),
      autoConfirm: fd.get('autoConfirm') === 'on', slotStepMinutes: num(fd, 'slotStepMinutes'),
      ...(fd.has('onlinePayment') ? { onlinePayment: str(fd, 'onlinePayment'), depositPercent: num(fd, 'depositPercent') } : {}),
    });
    const input = shopUpdateSchema.parse({
      name: str(fd, 'name'), description: str(fd, 'description'), addressLine: str(fd, 'addressLine'), city: str(fd, 'city'),
      postalCode: str(fd, 'postalCode'), phone: str(fd, 'phone'), timezone: str(fd, 'timezone'), policy,
    });
    await updateShop(await getCurrentUser(), shopId, input);
    refresh(shopId);
    return 'Shop settings saved.';
  });
}
