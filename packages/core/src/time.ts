import { DateTime } from 'luxon';

/** "HH:mm" → minutes after midnight. Accepts "24:00" for end of day. */
export function parseClock(value: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!m) throw new Error(`Invalid time "${value}", expected HH:mm`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min !== 0)) throw new Error(`Invalid time "${value}"`);
  return h * 60 + min;
}

export function formatClock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Validates an IANA time zone name. */
export function isValidTimeZone(zone: string): boolean {
  return DateTime.now().setZone(zone).isValid;
}

/** Start of a local calendar day ("YYYY-MM-DD") in a zone, as a Luxon DateTime. */
export function localDayStart(date: string, zone: string): DateTime {
  const d = DateTime.fromISO(date, { zone });
  if (!d.isValid) throw new Error(`Invalid date "${date}" or zone "${zone}"`);
  return d.startOf('day');
}

/**
 * Wall-clock minutes on a local date → UTC epoch ms. Handles DST: a wall time
 * that does not exist (spring forward) is shifted forward by Luxon, and an
 * ambiguous one (fall back) resolves to the first occurrence.
 */
export function localMinutesToEpoch(date: string, minutes: number, zone: string): number {
  const day = localDayStart(date, zone);
  if (minutes >= 24 * 60) return day.plus({ days: 1 }).toMillis();
  return day.set({ hour: Math.floor(minutes / 60), minute: minutes % 60 }).toMillis();
}

/** ISO weekday 1 (Monday) … 7 (Sunday) of a local date. */
export function weekdayOf(date: string, zone: string): number {
  return localDayStart(date, zone).weekday;
}

/** Today's date ("YYYY-MM-DD") in a zone. */
export function todayIn(zone: string, now: Date = new Date()): string {
  return DateTime.fromJSDate(now, { zone }).toISODate()!;
}

export function addDays(date: string, days: number): string {
  return DateTime.fromISO(date).plus({ days }).toISODate()!;
}

/** Formats an instant in the shop's zone, e.g. "Sat 19 Dec, 10:30 AM". */
export function formatInZone(iso: string | Date, zone: string, format = 'ccc d LLL, h:mm a'): string {
  const dt = typeof iso === 'string' ? DateTime.fromISO(iso) : DateTime.fromJSDate(iso);
  return dt.setZone(zone).toFormat(format);
}
