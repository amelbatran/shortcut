import { DateTime } from 'luxon';

const dt = (iso: string, zone: string) => DateTime.fromISO(iso).setZone(zone);

export const fmt = {
  time: (iso: string, zone: string) => dt(iso, zone).toFormat('h:mm a'),
  day: (iso: string, zone: string) => dt(iso, zone).toFormat('ccc d LLL'),
  dayTime: (iso: string, zone: string) => dt(iso, zone).toFormat('ccc d LLL, h:mm a'),
  dow: (iso: string, zone: string) => dt(iso, zone).toFormat('ccc').toUpperCase(),
  dom: (iso: string, zone: string) => dt(iso, zone).toFormat('d'),
  isToday: (iso: string, zone: string) => dt(iso, zone).hasSame(DateTime.now().setZone(zone), 'day'),
};

export function clock(minutes: number): string {
  return DateTime.fromObject({ hour: Math.floor(minutes / 60) % 24, minute: minutes % 60 }).toFormat('h:mm a');
}
