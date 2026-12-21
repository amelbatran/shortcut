import { DateTime } from 'luxon';

/** Formatting helpers that always show times in the shop's own time zone. */
export const fmt = {
  time: (d: Date | string, zone: string) => toDT(d, zone).toFormat('h:mm a'),
  day: (d: Date | string, zone: string) => toDT(d, zone).toFormat('ccc d LLL'),
  long: (d: Date | string, zone: string) => toDT(d, zone).toFormat("cccc d LLLL 'at' h:mm a"),
  dayTime: (d: Date | string, zone: string) => toDT(d, zone).toFormat('ccc d LLL, h:mm a'),
  dow: (d: Date | string, zone: string) => toDT(d, zone).toFormat('ccc').toUpperCase(),
  dom: (d: Date | string, zone: string) => toDT(d, zone).toFormat('d'),
  monthYear: (d: Date | string, zone: string) => toDT(d, zone).toFormat('LLLL yyyy'),
};

function toDT(d: Date | string, zone: string) {
  return (typeof d === 'string' ? DateTime.fromISO(d) : DateTime.fromJSDate(d)).setZone(zone);
}

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function clock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** Is the shop open right now, by its combined weekly hours? */
export function openNow(hours: { weekday: number; open: number; close: number }[], zone: string, now = new Date()) {
  const local = DateTime.fromJSDate(now).setZone(zone);
  const today = hours.find((h) => h.weekday === local.weekday);
  const minute = local.hour * 60 + local.minute;
  return today ? { open: minute >= today.open && minute < today.close, closesAt: today.close, opensAt: today.open } : { open: false, closesAt: null, opensAt: null };
}
