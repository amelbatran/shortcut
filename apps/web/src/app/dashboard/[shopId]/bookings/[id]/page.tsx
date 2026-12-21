import Link from 'next/link';
import { notFound } from 'next/navigation';
import { canTransition, formatDuration, formatPrice } from '@shortcut/core';
import { ActionForm, Submit } from '@/components/ActionForm';
import { BackIcon } from '@/components/icons';
import { loadDashboard } from '@/server/dashboard';
import { getBookingForUser } from '@/server/bookings';
import { fmt } from '@/lib/time';
import { bookingStatusAction } from '../../actions';

export const metadata = { title: 'Booking' };

export default async function ShopBooking({ params }: { params: Promise<{ shopId: string; id: string }> }) {
  const { shopId, id } = await params;
  const { user, shop } = await loadDashboard(shopId);
  const { booking: b, as } = await getBookingForUser(user, id).catch(() => notFound());
  if (as !== 'shop' || b.shopId !== shopId) notFound();
  const started = b.startsAt.getTime() <= Date.now();
  const zone = shop.timezone;
  const button = (action: string, label: string, cls = 'btn btn-ghost') => (
    <ActionForm action={bookingStatusAction} className="stack">
      <input type="hidden" name="bookingId" value={b.id} />
      <input type="hidden" name="action" value={action} />
      {action === 'cancel' || action === 'decline' ? <input className="input" name="reason" placeholder="Reason for the client (optional)" maxLength={300} /> : null}
      <Submit className={cls}>{label}</Submit>
    </ActionForm>
  );
  return (
    <div className="stack narrow" style={{ ['--gap' as string]: '20px', maxWidth: 640 }}>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <Link className="icon-btn" aria-label="Back to calendar" href={`/dashboard/${shopId}?date=${b.startsAt.toISOString().slice(0, 10)}`}><BackIcon /></Link>
        <div className="stack" style={{ ['--gap' as string]: '2px' }}>
          <h1 style={{ fontSize: 24 }}>{b.clientName || 'Client'}</h1>
          <span className="muted">{fmt.long(b.startsAt, zone)}</span>
        </div>
        <span className={`badge badge-${b.status}`} style={{ marginLeft: 'auto' }}>{b.status.replace('_', ' ')}</span>
      </div>
      <div className="card">
        <dl className="dl">
          <dt>Service</dt><dd>{b.serviceName} · {formatDuration(b.durationMin)}</dd>
          <dt>Time</dt><dd>{fmt.time(b.startsAt, zone)} – {fmt.time(b.endsAt, zone)}</dd>
          <dt>Barber</dt><dd>{b.barberName}</dd>
          <dt>Phone</dt><dd>{b.clientPhone ? <a className="link" href={`tel:${b.clientPhone}`}>{b.clientPhone}</a> : '—'}</dd>
          <dt>Price</dt><dd>{formatPrice(b.priceCents, b.currency)}</dd>
          <dt>Booked via</dt><dd>{b.source.replace('_', '-')} · {fmt.dayTime(b.createdAt, zone)}</dd>
          {b.notes ? <><dt>Notes</dt><dd>{b.notes}</dd></> : null}
          {b.statusReason ? <><dt>Reason</dt><dd>{b.statusReason}</dd></> : null}
        </dl>
      </div>
      <div className="grid" style={{ ['--min' as string]: '200px' }}>
        {canTransition(b.status, 'confirmed') ? button('accept', 'Accept request', 'btn btn-dark') : null}
        {canTransition(b.status, 'declined') ? button('decline', 'Decline request') : null}
        {canTransition(b.status, 'completed') && started ? button('complete', 'Mark as done', 'btn btn-dark') : null}
        {canTransition(b.status, 'no_show') && started ? button('no_show', 'Client didn\u2019t show') : null}
        {canTransition(b.status, 'cancelled') && b.status !== 'pending' ? button('cancel', 'Cancel booking', 'btn btn-danger') : null}
      </div>
    </div>
  );
}
