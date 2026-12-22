import { z } from 'zod';
import { isValidTimeZone, parseClock } from './time';

const clock = z.string().refine((v) => {
  try {
    parseClock(v);
    return true;
  } catch {
    return false;
  }
}, 'Use HH:mm');

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const uuid = z.string().uuid();

export const requestCodeSchema = z.object({ phone: z.string().min(6).max(32) });
export const verifyCodeSchema = z.object({
  phone: z.string().min(6).max(32),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
  name: z.string().trim().min(1).max(80).optional(),
});

export const shopPolicySchema = z.object({
  cancelWindowHours: z.number().int().min(0).max(168),
  minLeadMinutes: z.number().int().min(0).max(7 * 24 * 60),
  bookingWindowDays: z.number().int().min(1).max(365),
  autoConfirm: z.boolean(),
  slotStepMinutes: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20), z.literal(30), z.literal(60)]),
  onlinePayment: z.enum(['off', 'optional', 'deposit', 'full']).optional(),
  depositPercent: z.number().int().min(5).max(100).optional(),
});

export const shopSignupSchema = z.object({
  name: z.string().trim().min(2).max(80),
  addressLine: z.string().trim().min(3).max(160),
  city: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().max(20).optional().default(''),
  country: z.string().trim().length(2).toUpperCase().default('EG'),
  timezone: z.string().refine(isValidTimeZone, 'Unknown time zone'),
  phone: z.string().trim().min(6).max(32),
  description: z.string().trim().max(1000).optional().default(''),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
});

export const shopUpdateSchema = shopSignupSchema.partial().extend({ policy: shopPolicySchema.partial().optional() });

export const serviceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional().default(''),
  durationMin: z.number().int().min(5).max(480),
  bufferMin: z.number().int().min(0).max(120).default(0),
  priceCents: z.number().int().min(0).max(1_000_000),
  active: z.boolean().default(true),
});

export const barberSchema = z.object({
  displayName: z.string().trim().min(1).max(60),
  bio: z.string().trim().max(500).optional().default(''),
  active: z.boolean().default(true),
  serviceIds: z.array(uuid).default([]),
});

export const inviteSchema = z.object({
  phone: z.string().min(6).max(32),
  role: z.enum(['manager', 'barber']),
  barberId: uuid.optional(),
});

export const workingHoursSchema = z.object({
  hours: z
    .array(z.object({ weekday: z.number().int().min(1).max(7), start: clock, end: clock }))
    .max(28)
    .refine((rows) => rows.every((r) => parseClock(r.end) > parseClock(r.start)), 'Each end time must be after its start time'),
});

export const exceptionSchema = z
  .object({
    startsAt: z.string().datetime({ offset: true }),
    endsAt: z.string().datetime({ offset: true }),
    kind: z.enum(['time_off', 'extra_hours']),
    note: z.string().trim().max(200).optional().default(''),
  })
  .refine((e) => Date.parse(e.endsAt) > Date.parse(e.startsAt), 'End must be after start');

export const availabilityQuerySchema = z.object({
  serviceId: uuid,
  date: isoDate,
  barberId: uuid.optional(),
});

export const createBookingSchema = z.object({
  shopId: uuid,
  serviceId: uuid,
  /** Omit for "any available barber". */
  barberId: uuid.optional(),
  startsAt: z.string().datetime({ offset: true }),
  notes: z.string().trim().max(500).optional().default(''),
  /** Pay the whole price online now, when the shop offers it as an option. */
  payOnline: z.boolean().optional().default(false),
});

export const manualBookingSchema = z.object({
  serviceId: uuid,
  barberId: uuid,
  startsAt: z.string().datetime({ offset: true }),
  clientName: z.string().trim().min(1).max(80),
  clientPhone: z.string().trim().max(32).optional().default(''),
  source: z.enum(['walk_in', 'phone', 'manual']).default('manual'),
  notes: z.string().trim().max(500).optional().default(''),
});

export const rescheduleSchema = z.object({
  startsAt: z.string().datetime({ offset: true }),
  barberId: uuid.optional(),
});

export const bookingActionSchema = z.object({
  action: z.enum(['cancel', 'accept', 'decline', 'complete', 'no_show']),
  reason: z.string().trim().max(300).optional(),
});

export const searchShopsSchema = z.object({
  q: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  maxPriceCents: z.coerce.number().int().min(0).optional(),
  /** Only shops with a free time on that day (in the shop's own time zone). Weekend is Friday and Saturday. */
  available: z.enum(['today', 'tomorrow', 'weekend']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ShopSignupInput = z.infer<typeof shopSignupSchema>;
export type ShopUpdateInput = z.infer<typeof shopUpdateSchema>;
export type ServiceInput = z.infer<typeof serviceSchema>;
export type BarberInput = z.infer<typeof barberSchema>;
export type InviteInput = z.infer<typeof inviteSchema>;
export type WorkingHoursInput = z.infer<typeof workingHoursSchema>;
export type ExceptionInput = z.infer<typeof exceptionSchema>;
export type CreateBookingInput = z.input<typeof createBookingSchema>;
export type ManualBookingInput = z.infer<typeof manualBookingSchema>;
export type RescheduleInput = z.infer<typeof rescheduleSchema>;
export type BookingActionInput = z.infer<typeof bookingActionSchema>;
export type SearchShopsInput = z.infer<typeof searchShopsSchema>;
