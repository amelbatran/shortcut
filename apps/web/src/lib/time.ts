import { DateTime } from 'luxon';

/** Is the shop open right now, by its combined weekly hours? */
export function openNow(hours: { weekday: number; open: number; close: number }[], zone: string, now = new Date()) {
  const local = DateTime.fromJSDate(now).setZone(zone);
  const today = hours.find((h) => h.weekday === local.weekday);
  const minute = local.hour * 60 + local.minute;
  return today ? { open: minute >= today.open && minute < today.close, closesAt: today.close, opensAt: today.open } : { open: false, closesAt: null, opensAt: null };
}
