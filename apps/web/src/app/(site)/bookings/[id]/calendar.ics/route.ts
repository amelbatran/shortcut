import { getCurrentUser } from '@/server/session';
import { getBookingForUser } from '@/server/bookings';
import { config } from '@/server/config';
import { getI18n } from '@/lib/i18n';

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');

/** Calendar file for "Add to calendar". */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, { t }] = await Promise.all([getCurrentUser(), getI18n()]);
  const { booking: b } = await getBookingForUser(user, id).catch(() => ({ booking: null }));
  if (!b) return new Response('Not found', { status: 404 });
  const body = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Shortcut//Bookings//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${b.id}@shortcut`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(b.startsAt)}`, `DTEND:${stamp(b.endsAt)}`,
    `SUMMARY:${esc(t('{service} at {shop}', { service: b.serviceName, shop: b.shopName }))}`, `LOCATION:${esc(b.shopAddress)}`,
    `DESCRIPTION:${esc(t('With {barber}. Manage: {link}', { barber: b.barberName, link: `${config.appUrl}/bookings/${b.id}` }))}`,
    'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', `DESCRIPTION:${esc(t('Haircut in 1 hour'))}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
  return new Response(body, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `attachment; filename="shortcut-booking.ics"` } });
}
