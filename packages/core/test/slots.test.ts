import { describe, expect, it } from 'vitest';
import { generateCombinedSlots, generateSlots, openIntervals, pickBarber } from '../src/slots';
import { formatInZone } from '../src/time';

const NY = 'America/New_York';
const hours = [1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: '09:00', end: '17:00' }));
const before = new Date('2026-01-01T00:00:00Z');
const local = (iso: string) => formatInZone(iso, NY, 'HH:mm');

describe('generateSlots', () => {
  it('generates 15-minute steps inside working hours', () => {
    const slots = generateSlots({ timezone: NY, date: '2026-12-16', durationMin: 30, bufferMin: 0, workingHours: hours, now: before });
    expect(slots[0] && local(slots[0].startsAt)).toBe('09:00');
    expect(local(slots.at(-1)!.startsAt)).toBe('16:30');
    expect(slots).toHaveLength(31);
  });

  it('returns nothing on a closed day', () => {
    // 2026-12-20 is a Sunday
    expect(generateSlots({ timezone: NY, date: '2026-12-20', durationMin: 30, bufferMin: 0, workingHours: hours, now: before })).toEqual([]);
  });

  it('skips slots that overlap bookings, counting the buffer', () => {
    const slots = generateSlots({
      timezone: NY,
      date: '2026-12-16',
      durationMin: 30,
      bufferMin: 15,
      workingHours: hours,
      now: before,
      // Booked 10:00–10:30, blocked until 10:45 with its buffer
      busy: [{ startsAt: '2026-12-16T15:00:00Z', blockedUntil: '2026-12-16T15:45:00Z' }],
    });
    const times = slots.map((s) => local(s.startsAt));
    // New slot needs start..start+45min free: 9:15 ends at 10:00, fits; 9:30 would overlap.
    expect(times).toContain('09:15');
    expect(times).not.toContain('09:30');
    expect(times).not.toContain('10:30');
    expect(times).toContain('10:45');
  });

  it('lets the buffer run past closing time but not the service', () => {
    const slots = generateSlots({ timezone: NY, date: '2026-12-16', durationMin: 45, bufferMin: 15, workingHours: hours, now: before });
    expect(local(slots.at(-1)!.startsAt)).toBe('16:15');
  });

  it('respects minimum notice and booking window', () => {
    const now = new Date('2026-12-16T15:05:00Z'); // 10:05 in New York
    const slots = generateSlots({ timezone: NY, date: '2026-12-16', durationMin: 30, bufferMin: 0, workingHours: hours, now, minLeadMin: 60 });
    expect(local(slots[0]!.startsAt)).toBe('11:15');
    const far = generateSlots({ timezone: NY, date: '2027-03-01', durationMin: 30, bufferMin: 0, workingHours: hours, now, maxAdvanceDays: 30 });
    expect(far).toEqual([]);
  });

  it('applies time off and extra hours', () => {
    const slots = generateSlots({
      timezone: NY,
      date: '2026-12-16',
      durationMin: 60,
      bufferMin: 0,
      workingHours: hours,
      now: before,
      exceptions: [
        { kind: 'time_off', startsAt: '2026-12-16T17:00:00Z', endsAt: '2026-12-16T18:00:00Z' }, // 12–1 PM lunch
        { kind: 'extra_hours', startsAt: '2026-12-16T22:00:00Z', endsAt: '2026-12-17T00:00:00Z' }, // 5–7 PM
      ],
    });
    const times = slots.map((s) => local(s.startsAt));
    expect(times).toContain('11:00');
    expect(times).not.toContain('11:15');
    expect(times).not.toContain('12:00');
    expect(times).toContain('13:00');
    expect(times.at(-1)).toBe('18:00');
  });

  it('handles the spring-forward DST change', () => {
    // 2026-03-08: clocks jump from 2:00 to 3:00 in New York. A shop open 00:00–06:00 has 5 real hours.
    const night = [{ weekday: 7, start: '00:00', end: '06:00' }];
    const slots = generateSlots({ timezone: NY, date: '2026-03-08', durationMin: 60, bufferMin: 0, stepMin: 60, workingHours: night, now: before });
    expect(slots.map((s) => local(s.startsAt))).toEqual(['00:00', '01:00', '03:00', '04:00', '05:00']);
  });

  it('handles the fall-back DST change', () => {
    // 2026-11-01: 1:00–2:00 happens twice. 00:00–04:00 local holds 5 real hours.
    const night = [{ weekday: 7, start: '00:00', end: '04:00' }];
    const slots = generateSlots({ timezone: NY, date: '2026-11-01', durationMin: 60, bufferMin: 0, stepMin: 60, workingHours: night, now: before });
    expect(slots).toHaveLength(5);
  });

  it('keeps working hours in local time across zones', () => {
    const tokyo = generateSlots({ timezone: 'Asia/Tokyo', date: '2026-12-16', durationMin: 30, bufferMin: 0, workingHours: hours, now: before });
    expect(tokyo[0]!.startsAt).toBe('2026-12-16T00:00:00.000Z'); // 09:00 JST
  });

  it('rejects a zero-length service', () => {
    expect(() => generateSlots({ timezone: NY, date: '2026-12-16', durationMin: 0, bufferMin: 0, workingHours: hours })).toThrow();
  });
});

describe('openIntervals', () => {
  it('merges split shifts', () => {
    const split = [
      { weekday: 3, start: '09:00', end: '12:00' },
      { weekday: 3, start: '12:00', end: '15:00' },
    ];
    expect(openIntervals({ timezone: NY, date: '2026-12-16', workingHours: split })).toHaveLength(1);
  });
});

describe('any available barber', () => {
  it('combines slots and lists who is free', () => {
    const combined = generateCombinedSlots(
      { timezone: NY, date: '2026-12-16', durationMin: 60, bufferMin: 0, stepMin: 60, now: before },
      [
        { barberId: 'a', workingHours: [{ weekday: 3, start: '09:00', end: '11:00' }] },
        { barberId: 'b', workingHours: [{ weekday: 3, start: '10:00', end: '12:00' }] },
      ],
    );
    expect(combined.map((s) => [local(s.startsAt), s.barberIds])).toEqual([
      ['09:00', ['a']],
      ['10:00', ['a', 'b']],
      ['11:00', ['b']],
    ]);
  });

  it('picks the least busy barber', () => {
    expect(pickBarber(['a', 'b', 'c'], { a: 3, b: 1, c: 1 })).toBe('b');
    expect(pickBarber([], {})).toBeUndefined();
  });
});
