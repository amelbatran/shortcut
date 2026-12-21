import Link from 'next/link';
import { notFound } from 'next/navigation';
import { resolvePolicy } from '@shortcut/core';
import { BookingPicker } from '@/components/BookingPicker';
import { BackIcon } from '@/components/icons';
import { AppError } from '@/server/errors';
import { getCurrentUser } from '@/server/session';
import { getStorefront } from '@/server/shops';
import { onlinePaymentsEnabled } from '@/server/payments/settings';
import { getI18n } from '@/lib/i18n';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Book') };
}

export default async function BookPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ service?: string; barber?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const s = await getStorefront(slug).catch((e) => {
    if (e instanceof AppError && e.code === 'not_found') notFound();
    throw e;
  });
  const [user, { t }, paymentsOn] = await Promise.all([getCurrentUser(), getI18n(), onlinePaymentsEnabled()]);
  const policy = resolvePolicy(s.shop.policy);
  const barber = s.barbers.find((b) => b.id === sp.barber);
  const serviceId = sp.service ?? (barber ? s.services.find((x) => barber.serviceIds.includes(x.id))?.id : undefined);

  return (
    <div className="container narrow page stack" style={{ ['--gap' as string]: '22px', paddingBottom: 40 }}>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <Link href={`/s/${s.shop.slug}`} className="icon-btn" aria-label={t('Back to {shop}', { shop: s.shop.name })}><BackIcon /></Link>
        <div className="stack" style={{ ['--gap' as string]: '2px' }}>
          <h1 style={{ fontSize: 22 }}>{t('Book at {shop}', { shop: s.shop.name })}</h1>
          <span className="small muted">{s.shop.addressLine}, {s.shop.city} · {t('times shown in shop time')}</span>
        </div>
      </div>
      {s.services.length === 0 ? (
        <div className="empty">{t('This shop is not taking online bookings yet.')}</div>
      ) : (
        <BookingPicker
          shop={{ id: s.shop.id, name: s.shop.name, timezone: s.shop.timezone, currency: s.shop.currency, bookingWindowDays: policy.bookingWindowDays, cancelWindowHours: policy.cancelWindowHours, autoConfirm: policy.autoConfirm }}
          services={s.services.map(({ id, name, durationMin, priceCents }) => ({ id, name, durationMin, priceCents }))}
          barbers={s.barbers.map(({ id, displayName, serviceIds }) => ({ id, displayName, serviceIds }))}
          initialServiceId={serviceId}
          initialBarberId={barber?.id}
          signedIn={Boolean(user)}
          payment={{ mode: paymentsOn ? policy.onlinePayment : 'off', depositPercent: policy.depositPercent }}
        />
      )}
    </div>
  );
}
