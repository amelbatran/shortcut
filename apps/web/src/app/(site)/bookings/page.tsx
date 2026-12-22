import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/server/session';
import { listClientBookings } from '@/server/bookings';
import type { BookingView } from '@/server/types';
import { getI18n } from '@/lib/i18n';
import type { I18n } from '@shortcut/core';

export async function generateMetadata() {
  return { title: (await getI18n()).t('My bookings') };
}

const LABEL: Record<string, string> = { pending: 'Waiting for shop', confirmed: 'Confirmed', cancelled: 'Cancelled', declined: 'Declined', completed: 'Completed', no_show: 'Missed' };

function Row({ b, i18n: { t, date, price } }: { b: BookingView; i18n: I18n }) {
  return (
    <Link href={`/bookings/${b.id}`} className="shop-card">
      <div className="date-tile" style={b.status === 'confirmed' || b.status === 'pending' ? undefined : { background: 'var(--line)', color: 'var(--ink)' }}>
        <small>{date.dow(b.startsAt, b.shopTimezone)}</small><b>{date.dom(b.startsAt, b.shopTimezone)}</b>
      </div>
      <div className="stack grow" style={{ ['--gap' as string]: '3px' }}>
        <span className="strong">{t('{service} with {barber}', { service: b.serviceName, barber: b.barberName })}</span>
        <span className="small muted">{b.shopName} · {date.day(b.startsAt, b.shopTimezone)} · {date.time(b.startsAt, b.shopTimezone)}</span>
        <span><span className={`badge badge-${b.status}`}>{t(LABEL[b.status] ?? b.status)}</span></span>
      </div>
      <span className="strong">{price(b.priceCents, b.currency)}</span>
    </Link>
  );
}

export default async function MyBookings() {
  const [user, i18n] = await Promise.all([getCurrentUser(), getI18n()]);
  const { t } = i18n;
  if (!user) redirect('/login?next=/bookings');
  const { upcoming, past } = await listClientBookings(user);
  return (
    <div className="container narrow page stack" style={{ ['--gap' as string]: '20px' }}>
      <h1>{t('My bookings')}</h1>
      <section className="stack" style={{ ['--gap' as string]: '10px' }}>
        <h2>{t('Upcoming')}</h2>
        {upcoming.length ? upcoming.map((b) => <Row key={b.id} b={b} i18n={i18n} />) : <div className="empty">{t('Nothing booked.')} <Link className="link" href="/">{t('Find a salon')}</Link></div>}
      </section>
      {past.length ? (
        <section className="stack" style={{ ['--gap' as string]: '10px' }}>
          <h2>{t('Past')}</h2>
          {past.map((b) => <Row key={b.id} b={b} i18n={i18n} />)}
        </section>
      ) : null}
    </div>
  );
}
