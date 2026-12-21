import { DateTime } from 'luxon';

/** Is this instant on today's date in the shop's time zone? */
export function isToday(iso: string, zone: string): boolean {
  return DateTime.fromISO(iso).setZone(zone).hasSame(DateTime.now().setZone(zone), 'day');
}
