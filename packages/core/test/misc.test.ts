import { describe, expect, it } from 'vitest';
import { mergeIntervals, subtractIntervals } from '../src/intervals';
import { assertTransition, canTransition, reminderSchedule } from '../src/booking';
import { clientCanChange, DEFAULT_POLICY, resolvePolicy } from '../src/policy';
import { can } from '../src/roles';
import { formatDuration, formatPrice, initials, normalizePhone, slugify } from '../src/format';
import { parseClock } from '../src/time';
import { createBookingSchema, workingHoursSchema } from '../src/schemas';

describe('intervals', () => {
  it('merges and subtracts', () => {
    expect(mergeIntervals([{ start: 5, end: 8 }, { start: 1, end: 3 }, { start: 2, end: 5 }])).toEqual([{ start: 1, end: 8 }]);
    expect(subtractIntervals([{ start: 0, end: 10 }], [{ start: 3, end: 5 }, { start: 8, end: 12 }])).toEqual([
      { start: 0, end: 3 },
      { start: 5, end: 8 },
    ]);
  });
});

describe('booking status', () => {
  it('allows only valid transitions', () => {
    expect(canTransition('pending', 'confirmed')).toBe(true);
    expect(canTransition('confirmed', 'completed')).toBe(true);
    expect(canTransition('cancelled', 'confirmed')).toBe(false);
    expect(() => assertTransition('completed', 'cancelled')).toThrow();
  });

  it('schedules reminders that are still in the future', () => {
    const start = new Date('2026-12-19T15:30:00Z');
    expect(reminderSchedule(start, new Date('2026-12-10T00:00:00Z')).map((r) => r.type)).toEqual(['reminder_24h', 'reminder_2h']);
    expect(reminderSchedule(start, new Date('2026-12-19T10:00:00Z')).map((r) => r.type)).toEqual(['reminder_2h']);
  });
});

describe('policy', () => {
  it('fills defaults and checks the cancel window', () => {
    expect(resolvePolicy({ cancelWindowHours: 2 })).toEqual({ ...DEFAULT_POLICY, cancelWindowHours: 2 });
    const start = new Date('2026-12-19T15:00:00Z');
    expect(clientCanChange(start, DEFAULT_POLICY, new Date('2026-12-18T14:00:00Z'))).toBe(true);
    expect(clientCanChange(start, DEFAULT_POLICY, new Date('2026-12-18T16:00:00Z'))).toBe(false);
  });
});

describe('roles', () => {
  it('limits barbers to their own work', () => {
    expect(can('owner', 'billing.manage')).toBe(true);
    expect(can('manager', 'billing.manage')).toBe(false);
    expect(can('barber', 'bookings.view_all')).toBe(false);
    expect(can('barber', 'bookings.manage_own')).toBe(true);
  });
});

describe('format', () => {
  it('formats money, duration, names', () => {
    expect(formatPrice(3500, 'USD', 'en-US')).toBe('$35');
    expect(formatPrice(3550, 'USD', 'en-US')).toBe('$35.50');
    expect(formatPrice(15000).replace(/\s/g, ' ')).toBe('EGP 150');
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(90)).toBe('1 h 30 min');
    expect(slugify('Bedford Cuts & Shave!')).toBe('bedford-cuts-and-shave');
    expect(initials('Northside Barber Co.')).toBe('NB');
  });

  it('normalises phone numbers', () => {
    expect(normalizePhone('010 1234 5678')).toBe('+201012345678');
    expect(normalizePhone('+20 10 1234 5678')).toBe('+201012345678');
    expect(normalizePhone('(555) 123-4567', '1')).toBe('+15551234567');
    expect(normalizePhone('1 555 123 4567', '1')).toBe('+15551234567');
    expect(normalizePhone('+44 7700 900123')).toBe('+447700900123');
    expect(normalizePhone('07700 900123', '44')).toBe('+447700900123');
    expect(normalizePhone('abc')).toBeNull();
  });

  it('parses clock times', () => {
    expect(parseClock('09:30')).toBe(570);
    expect(parseClock('24:00')).toBe(1440);
    expect(() => parseClock('25:00')).toThrow();
  });
});

describe('schemas', () => {
  it('validates input', () => {
    expect(workingHoursSchema.safeParse({ hours: [{ weekday: 1, start: '10:00', end: '09:00' }] }).success).toBe(false);
    expect(workingHoursSchema.safeParse({ hours: [{ weekday: 1, start: '09:00', end: '17:00' }] }).success).toBe(true);
    expect(createBookingSchema.safeParse({ shopId: 'x', serviceId: 'y', startsAt: 'z' }).success).toBe(false);
  });
});
