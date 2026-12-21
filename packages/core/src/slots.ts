import { type Interval, mergeIntervals, overlaps, subtractIntervals } from './intervals';
import { localMinutesToEpoch, parseClock, weekdayOf } from './time';

export interface WorkingHoursRule {
  /** ISO weekday: 1 = Monday … 7 = Sunday */
  weekday: number;
  /** "HH:mm" local time */
  start: string;
  /** "HH:mm" local time, may be "24:00" */
  end: string;
}

export interface AvailabilityException {
  startsAt: Date | string;
  endsAt: Date | string;
  kind: 'time_off' | 'extra_hours';
}

/** Something that already occupies the barber's chair, e.g. a booking. */
export interface BusyBlock {
  startsAt: Date | string;
  /** End including any buffer after the appointment. */
  blockedUntil: Date | string;
}

export interface SlotOptions {
  /** IANA zone of the shop, e.g. "America/New_York" */
  timezone: string;
  /** Local date to generate slots for, "YYYY-MM-DD" */
  date: string;
  durationMin: number;
  bufferMin: number;
  /** Granularity of start times; defaults to 15 minutes */
  stepMin?: number;
  workingHours: WorkingHoursRule[];
  exceptions?: AvailabilityException[];
  busy?: BusyBlock[];
  now?: Date;
  /** Minimum notice before a booking, in minutes */
  minLeadMin?: number;
  /** How far ahead clients can book, in days */
  maxAdvanceDays?: number;
}

export interface Slot {
  startsAt: string;
  endsAt: string;
}

const MIN = 60_000;
const toMs = (d: Date | string) => (typeof d === 'string' ? Date.parse(d) : d.getTime());

/** Open working intervals for one barber on a local date, after exceptions. */
export function openIntervals(opts: Pick<SlotOptions, 'timezone' | 'date' | 'workingHours' | 'exceptions'>): Interval[] {
  const { timezone, date } = opts;
  const weekday = weekdayOf(date, timezone);
  const dayStart = localMinutesToEpoch(date, 0, timezone);
  const dayEnd = localMinutesToEpoch(date, 24 * 60, timezone);

  const base: Interval[] = opts.workingHours
    .filter((r) => r.weekday === weekday)
    .map((r) => ({
      start: localMinutesToEpoch(date, parseClock(r.start), timezone),
      end: localMinutesToEpoch(date, parseClock(r.end), timezone),
    }));

  const clip = (i: Interval): Interval => ({ start: Math.max(i.start, dayStart), end: Math.min(i.end, dayEnd) });
  const exceptions = (opts.exceptions ?? []).map((e) => ({ kind: e.kind, i: clip({ start: toMs(e.startsAt), end: toMs(e.endsAt) }) }));
  const extra = exceptions.filter((e) => e.kind === 'extra_hours').map((e) => e.i);
  const off = exceptions.filter((e) => e.kind === 'time_off').map((e) => e.i);

  return subtractIntervals(mergeIntervals([...base, ...extra]), off);
}

/**
 * Bookable start times for one barber on one local date.
 * A slot occupies [start, start + duration + buffer) and must not overlap any
 * busy block. The appointment itself must end by closing time; the buffer
 * may run past it.
 */
export function generateSlots(opts: SlotOptions): Slot[] {
  const step = (opts.stepMin ?? 15) * MIN;
  const duration = opts.durationMin * MIN;
  const buffer = opts.bufferMin * MIN;
  if (duration <= 0) throw new Error('Service duration must be positive');

  const now = (opts.now ?? new Date()).getTime();
  const earliest = now + (opts.minLeadMin ?? 0) * MIN;
  const latest = opts.maxAdvanceDays != null ? now + opts.maxAdvanceDays * 24 * 60 * MIN : Infinity;

  const busy = mergeIntervals((opts.busy ?? []).map((b) => ({ start: toMs(b.startsAt), end: toMs(b.blockedUntil) })));
  const dayStart = localMinutesToEpoch(opts.date, 0, opts.timezone);

  const slots: Slot[] = [];
  for (const open of openIntervals(opts)) {
    // Align candidates to the step, counted from local midnight (9:00, 9:15 …).
    let t = dayStart + Math.ceil((open.start - dayStart) / step) * step;
    for (; t + duration <= open.end; t += step) {
      if (t < earliest || t > latest) continue;
      const occupied = { start: t, end: t + duration + buffer };
      if (busy.some((b) => overlaps(b, occupied))) continue;
      slots.push({ startsAt: new Date(t).toISOString(), endsAt: new Date(t + duration).toISOString() });
    }
  }
  return slots;
}

export interface BarberAvailabilityInput {
  barberId: string;
  workingHours: WorkingHoursRule[];
  exceptions?: AvailabilityException[];
  busy?: BusyBlock[];
  /** Bookings already on that day, used to spread "any barber" bookings fairly. */
  bookingsThatDay?: number;
}

export interface CombinedSlot extends Slot {
  barberIds: string[];
}

/** Slots across several barbers ("Any available"), each listing who is free. */
export function generateCombinedSlots(
  common: Omit<SlotOptions, 'workingHours' | 'exceptions' | 'busy'>,
  barbers: BarberAvailabilityInput[],
): CombinedSlot[] {
  const byStart = new Map<string, CombinedSlot>();
  for (const b of barbers) {
    for (const s of generateSlots({ ...common, workingHours: b.workingHours, exceptions: b.exceptions, busy: b.busy })) {
      const existing = byStart.get(s.startsAt);
      if (existing) existing.barberIds.push(b.barberId);
      else byStart.set(s.startsAt, { ...s, barberIds: [b.barberId] });
    }
  }
  return [...byStart.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** Picks the barber for an "any available" booking: the least busy, then by id for stability. */
export function pickBarber(candidates: string[], bookingsThatDay: Record<string, number>): string | undefined {
  return [...candidates].sort((a, b) => (bookingsThatDay[a] ?? 0) - (bookingsThatDay[b] ?? 0) || a.localeCompare(b))[0];
}
