import Link from 'next/link';
import { notFound } from 'next/navigation';
import { canTransition } from '@shortcut/core';
import { ActionForm, Submit } from '@/components/ActionForm';
import { BackIcon } from '@/components/icons';
import { loadDashboard } from '@/server/dashboard';
import { getBookingForUser } from '@/server/bookings';
import { getI18n } from '@/lib/i18n';
import { bookingStatusAction } from '../../actions';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Booking') };
}

export default async function ShopBooking({ params }: { params: Promise<{ shopId: string; id: string }> }) {
  const { shopId, id } = await params;
  const [{ user, shop }, { t, date, price, duration }] = await Promise.all([loadDashboard(shopId), getI18n()]);
  const { booking: b, as } = await getBookingForUser(user, id).catch(() => notFound());
  if (as !== 'shop' || b.shopId !== shopId) notFound();
  const started = b.startsAt.getTime() <= Date.now();
  const zone = shop.timezone;
  const button = (action: string, label: string, cls = 'btn btn-ghost') => (
    <ActionForm action={bookingStatusAction} className="stack">
      <input type="hidden" name="bookingId" value={b.id} />
      <input type="hidden" name="action" value={action} />
      {action === 'cancel' || action === 'decline' ? <input className="input" name="reason" placeholder={t('Reason for the client (optional)')} maxLength={300} /> : null}
      <Submit className={cls}>{label}</Submit>
    </ActionForm>
  );
  return (
    <div className="stack narrow" style={{ ['--gap' as string]: '20px', maxWidth: 640 }}>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <Link className="icon-btn" aria-label={t('Back to calendar')} href={`/dashboard/${shopId}?date=${b.startsAt.toISOString().slice(0, 10)}`}><BackIcon /></Link>
        <div className="stack" style={{ ['--gap' as string]: '2px' }}>
          <h1 style={{ fontSize: 24 }}>{b.clientName || t('Client')}</h1>
          <span className="muted">{date.long(b.startsAt, zone)}</span>
        </div>
        <span className={`badge badge-${b.paymentStatus === 'awaiting' ? 'pending' : b.status}`} style={{ marginInlineStart: 'auto' }}>{b.paymentStatus === 'awaiting' ? t('Awaiting payment') : t(b.status)}</span>
      </div>
      <div className="card">
        <dl className="dl">
          <dt>{t('Service')}</dt><dd>{b.serviceName} · {duration(b.durationMin)}</dd>
          <dt>{t('Time')}</dt><dd>{date.time(b.startsAt, zone)} – {date.time(b.endsAt, zone)}</dd>
          <dt>{t('Barber')}</dt><dd>{b.barberName}</dd>
          <dt>{t('Phone')}</dt><dd>{b.clientPhone ? <a className="link ltr" href={`tel:${b.clientPhone}`}>{b.clientPhone}</a> : '—'}</dd>
          <dt>{t('Price')}</dt>
          <dd>
            {price(b.priceCents, b.currency)}
            {b.paymentStatus === 'awaiting' ? <><br /><span className="muted" style={{ fontWeight: 400 }}>{t('The client is paying online. The time is held for them until then.')}</span></> : null}
            {b.paidCents > 0 ? <><br /><span className="muted" style={{ fontWeight: 400 }}>{t('{paid} paid online · {due} at the shop', { paid: price(b.paidCents, b.currency), due: price(Math.max(0, b.priceCents - b.paidCents), b.currency) })}</span></> : null}
            {b.paymentStatus === 'refunded' ? <><br /><span className="muted" style={{ fontWeight: 400 }}>{t('Online payment refunded')}</span></> : null}
          </dd>
          <dt>{t('Booked via')}</dt><dd>{t(b.source.replace('_', '-'))} · {date.dayTime(b.createdAt, zone)}</dd>
          {b.notes ? <><dt>{t('Notes')}</dt><dd>{b.notes}</dd></> : null}
          {b.statusReason ? <><dt>{t('Reason')}</dt><dd>{b.statusReason}</dd></> : null}
        </dl>
      </div>
      <div className="grid" style={{ ['--min' as string]: '200px' }}>
        {canTransition(b.status, 'confirmed') && b.paymentStatus !== 'awaiting' ? button('accept', t('Accept request'), 'btn btn-dark') : null}
        {canTransition(b.status, 'declined') ? button('decline', t('Decline request')) : null}
        {canTransition(b.status, 'completed') && started ? button('complete', t('Mark as done'), 'btn btn-dark') : null}
        {canTransition(b.status, 'no_show') && started ? button('no_show', t('Client didn\u2019t show')) : null}
        {canTransition(b.status, 'cancelled') && b.status !== 'pending' ? button('cancel', t('Cancel booking'), 'btn btn-danger') : null}
      </div>
    </div>
  );
}
