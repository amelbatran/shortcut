export const BOOKING_STATUSES = ['pending', 'confirmed', 'cancelled', 'declined', 'completed', 'no_show'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Statuses that hold the barber's time (enforced in the database too). */
export const ACTIVE_STATUSES: readonly BookingStatus[] = ['pending', 'confirmed'];

const TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  pending: ['confirmed', 'declined', 'cancelled'],
  confirmed: ['cancelled', 'completed', 'no_show'],
  cancelled: [],
  declined: [],
  completed: [],
  no_show: [],
};

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: BookingStatus, to: BookingStatus): void {
  if (!canTransition(from, to)) throw new Error(`A ${from} booking cannot become ${to}`);
}

export type ReminderType = 'reminder_24h' | 'reminder_2h';

/** Reminder send times for a booking, skipping ones already in the past. */
export function reminderSchedule(startsAt: Date, now: Date = new Date()): { type: ReminderType; at: Date }[] {
  const plan: [ReminderType, number][] = [
    ['reminder_24h', 24],
    ['reminder_2h', 2],
  ];
  return plan
    .map(([type, hours]) => ({ type, at: new Date(startsAt.getTime() - hours * 3_600_000) }))
    .filter((r) => r.at.getTime() > now.getTime());
}
