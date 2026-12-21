import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { resolvePolicy } from '@shortcut/core';
import { BookingPicker } from '@/components/BookingPicker';
import { BackIcon } from '@/components/icons';
import { getCurrentUser } from '@/server/session';
import { getBookingForUser } from '@/server/bookings';
import { getStorefrontById } from '@/server/shops';
import { getI18n } from '@/lib/i18n';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Reschedule') };
}

export default async function Reschedule({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, { t, locale }] = await Promise.all([getCurrentUser(), getI18n()]);
  if (!user) redirect(`/login?next=/bookings/${id}/reschedule`);
  const { booking: b, as } = await getBookingForUser(user, id).catch(() => notFound());
  if (as !== 'client' || b.status !== 'confirmed') redirect(`/bookings/${id}`);
  const s = await getStorefrontById(b.shopId);
  const policy = resolvePolicy(s.shop.policy);
  const service = s.services.find((x) => x.id === b.serviceId);
  return (
    <div className="container narrow page stack" style={{ ['--gap' as string]: '22px', paddingBottom: 40 }}>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <Link href={`/bookings/${id}`} className="icon-btn" aria-label={t('Back to booking')}><BackIcon /></Link>
        <div className="stack" style={{ ['--gap' as string]: '2px' }}>
          <h1 style={{ fontSize: 22 }}>{t('Move your {service}', { service: locale === 'en' ? b.serviceName.toLowerCase() : b.serviceName })}</h1>
          <span className="small muted">{b.shopName}</span>
        </div>
      </div>
      {service ? (
        <BookingPicker
          rescheduleId={b.id}
          shop={{ id: s.shop.id, name: s.shop.name, timezone: s.shop.timezone, currency: s.shop.currency, bookingWindowDays: policy.bookingWindowDays, cancelWindowHours: policy.cancelWindowHours, autoConfirm: true }}
          services={[{ id: service.id, name: service.name, durationMin: service.durationMin, priceCents: service.priceCents }]}
          barbers={s.barbers.map(({ id: bid, displayName, serviceIds }) => ({ id: bid, displayName, serviceIds }))}
          initialServiceId={service.id}
          initialBarberId={b.barberId}
          signedIn
        />
      ) : <div className="empty">{t('This service is no longer offered. Cancel and book a new one.')}</div>}
    </div>
  );
}
