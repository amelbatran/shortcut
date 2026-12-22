import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { clientCanChange, resolvePolicy } from '@shortcut/core';
import { CalendarIcon, CheckIcon, PinIcon } from '@/components/icons';
import { CancelBooking } from '@/components/CancelBooking';
import { ActionForm, Submit } from '@/components/ActionForm';
import { StarPicker } from '@/components/StarPicker';
import { AppError } from '@/server/errors';
import { getCurrentUser } from '@/server/session';
import { getBookingForUser } from '@/server/bookings';
import { db } from '@/server/db';
import { getI18n } from '@/lib/i18n';
import { reviewAction } from './actions';
import { PayButton, RefreshWhilePending } from '@/components/PayButton';
import { bookingPayments, holdAmountCents } from '@/server/payments/service';
import { onlinePaymentsEnabled } from '@/server/payments/settings';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Booking') };
}

const HEADLINE: Record<string, string> = {
  confirmed: "You're booked",
  pending: 'Request sent',
  cancelled: 'Booking cancelled',
  declined: 'The shop declined',
  completed: 'Thanks for visiting',
  no_show: 'Missed appointment',
};

export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [user, { t, date, price, duration, locale }] = await Promise.all([getCurrentUser(), getI18n()]);
  if (!user) redirect(`/login?next=/bookings/${id}`);
  const result = await getBookingForUser(user, id).catch((e) => {
    if (e instanceof AppError && e.code === 'not_found') notFound();
    throw e;
  });
  const b = result.booking;
  if (result.as === 'shop') redirect(`/dashboard/${b.shopId}/bookings/${b.id}`);
  const [shop] = await db()<{ policy: object; phone: string }[]>`SELECT policy, phone FROM shops WHERE id = ${b.shopId}`;
  const policy = resolvePolicy(shop?.policy);
  const [payments, paymentsOn] = await Promise.all([bookingPayments(db(), b.id), onlinePaymentsEnabled()]);
  const awaiting = b.paymentStatus === 'awaiting' && (b.status === 'pending' || b.status === 'confirmed');
  const holdAmount = awaiting ? await holdAmountCents(db(), b.id) : 0;
  const refunded = payments.reduce((sum, p) => sum + p.refundedCents, 0);
  const active = b.status === 'confirmed' || b.status === 'pending';
  const canPayAhead = active && !awaiting && paymentsOn && policy.onlinePayment !== 'off' && b.paidCents < b.priceCents;
  const due = Math.max(0, b.priceCents - b.paidCents);
  const canChange = active && (b.status === 'pending' || clientCanChange(b.startsAt, policy));
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.shopName}, ${b.shopAddress}`)}`;
  const zone = b.shopTimezone;

  return (
    <div className="container narrow page stack" style={{ ['--gap' as string]: '22px' }}>
      <div className="stack center" style={{ ['--gap' as string]: '12px', paddingTop: 12 }}>
        {(active && !awaiting) || b.status === 'completed' ? <div className="check-circle"><CheckIcon size={34} /></div> : null}
        <h1>{awaiting ? t('Finish paying to book') : t(sp.moved ? 'Booking moved' : (HEADLINE[b.status] ?? ''))}</h1>
        <p className="muted small" style={{ maxWidth: 360, margin: '0 auto' }}>
          {awaiting && b.holdExpiresAt && t("We're holding this time for you until {time}.", { time: date.time(b.holdExpiresAt, zone) })}
          {!awaiting && b.status === 'confirmed' && t("We'll text you a reminder 24 hours and 2 hours before.")}
          {!awaiting && b.status === 'pending' && t("{shop} reviews new bookings. We'll text you when they accept.", { shop: b.shopName })}
          {b.status === 'cancelled' &&
            (b.cancelledBy === 'shop'
              ? b.statusReason
                ? t('The shop cancelled this booking. Reason: {reason}', { reason: b.statusReason })
                : t('The shop cancelled this booking.')
              : t('You cancelled this booking.'))}
          {b.status === 'declined' && t('Try another time or another stylist.')}
        </p>
      </div>

      {sp.payment === 'failed' && (awaiting || canPayAhead) ? <p className="alert alert-error" role="alert">{t('The payment did not go through. You have not been charged. Try again.')}</p> : null}
      {sp.payment === 'processing' && awaiting ? <><p className="alert alert-warn" role="status">{t('Checking your payment with the bank…')}</p><RefreshWhilePending /></> : null}
      {sp.payment === 'paid' && b.paidCents > 0 ? <p className="alert alert-ok" role="status">{t('Payment received. Thank you!')}</p> : null}
      {awaiting ? <PayButton url={`/api/v1/bookings/${b.id}/pay`} label={t('Pay {amount}', { amount: price(holdAmount, b.currency) })} /> : null}

      <div className="card flush">
        <div className="card-ink row" style={{ borderRadius: 0, flexWrap: 'nowrap', ['--gap' as string]: '14px' }}>
          <div className="date-tile" style={{ background: 'var(--ink-2)' }}><small>{date.dow(b.startsAt, zone)}</small><b>{date.dom(b.startsAt, zone)}</b></div>
          <div className="stack" style={{ ['--gap' as string]: '3px' }}>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700 }}>{date.time(b.startsAt, zone)} – {date.time(b.endsAt, zone)}</span>
            <span className="small muted">{date.dayMonth(b.startsAt, zone)}</span>
          </div>
        </div>
        <dl className="dl" style={{ padding: '4px 16px' }}>
          <dt>{t('Service')}</dt><dd>{b.serviceName} · {duration(b.durationMin)}</dd>
          <dt>{t('Stylist')}</dt><dd>{b.barberName}</dd>
          <dt>{t('Shop')}</dt><dd><Link className="link" href={`/s/${b.shopSlug}`}>{b.shopName}</Link><br /><span className="muted" style={{ fontWeight: 400 }}>{b.shopAddress}</span></dd>
          <dt>{t('Pay')}</dt>
          <dd data-testid="pay-summary">
            {b.paidCents >= b.priceCents && b.paidCents > 0
              ? t('Paid online: {paid}', { paid: price(b.paidCents, b.currency) })
              : b.paidCents > 0
                ? t('{paid} paid online · {due} at the salon', { paid: price(b.paidCents, b.currency), due: price(due, b.currency) })
                : awaiting
                  ? t('{now} now · {due} at the salon', { now: price(holdAmount, b.currency), due: price(Math.max(0, b.priceCents - holdAmount), b.currency) })
                  : t('{price} at the salon', { price: price(b.priceCents, b.currency) })}
            {refunded > 0 ? <><br /><span className="muted" style={{ fontWeight: 400 }}>{t('{amount} refunded to you', { amount: price(refunded, b.currency) })}</span></> : null}
          </dd>
          {b.notes ? <><dt>{t('Notes')}</dt><dd>{b.notes}</dd></> : null}
        </dl>
      </div>

      {canPayAhead ? <PayButton className="btn btn-ghost btn-block" url={`/api/v1/bookings/${b.id}/pay`} label={t('Pay {amount} online now', { amount: price(due, b.currency) })} /> : null}

      {active && !awaiting ? (
        <div className="grid" style={{ ['--min' as string]: '160px', gap: 10 }}>
          <a className="btn btn-ghost" href={`/bookings/${b.id}/calendar.ics`}><CalendarIcon size={18} />{t('Add to calendar')}</a>
          <a className="btn btn-ghost" href={maps} target="_blank" rel="noreferrer"><PinIcon size={18} />{t('Directions')}</a>
        </div>
      ) : null}

      {active ? (
        canChange ? (
          <div className="row" style={{ justifyContent: 'center', ['--gap' as string]: '12px' }}>
            {b.status === 'confirmed' && !awaiting ? <Link className="btn btn-ghost" href={`/bookings/${b.id}/reschedule`}>{t('Reschedule')}</Link> : null}
            <CancelBooking id={b.id} />
          </div>
        ) : (
          <p className="alert alert-warn">{t("It's less than {n} hours before your booking, so changes need a call:", { n: policy.cancelWindowHours })} <a className="link ltr" href={`tel:${shop?.phone}`}>{shop?.phone}</a></p>
        )
      ) : null}

      {b.status === 'completed' && !b.hasReview ? (
        <div className="card">
          <ActionForm action={reviewAction}>
            <h2>{t('How was your {service}?', { service: locale === 'en' ? b.serviceName.toLowerCase() : b.serviceName })}</h2>
            <input type="hidden" name="bookingId" value={b.id} />
            <StarPicker name="rating" />
            <label className="field"><span>{t('Anything to add?')} <span className="muted">{t('(optional)')}</span></span><textarea className="input" name="comment" maxLength={1000} /></label>
            <Submit>{t('Post review')}</Submit>
          </ActionForm>
        </div>
      ) : null}

      {!active ? <Link className="btn btn-primary btn-block" href={`/s/${b.shopSlug}/book?service=${b.serviceId}&barber=${b.barberId}`}>{t('Book again')}</Link> : <Link className="btn btn-dark btn-block" href="/bookings">{t('Done')}</Link>}
    </div>
  );
}
