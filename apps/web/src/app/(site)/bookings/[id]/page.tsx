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
  const active = b.status === 'confirmed' || b.status === 'pending';
  const canChange = active && (b.status === 'pending' || clientCanChange(b.startsAt, policy));
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.shopName}, ${b.shopAddress}`)}`;
  const zone = b.shopTimezone;

  return (
    <div className="container narrow page stack" style={{ ['--gap' as string]: '22px' }}>
      <div className="stack center" style={{ ['--gap' as string]: '12px', paddingTop: 12 }}>
        {active || b.status === 'completed' ? <div className="check-circle"><CheckIcon size={34} /></div> : null}
        <h1>{t(sp.moved ? 'Booking moved' : (HEADLINE[b.status] ?? ''))}</h1>
        <p className="muted small" style={{ maxWidth: 360, margin: '0 auto' }}>
          {b.status === 'confirmed' && t("We'll text you a reminder 24 hours and 2 hours before.")}
          {b.status === 'pending' && t("{shop} reviews new bookings. We'll text you when they accept.", { shop: b.shopName })}
          {b.status === 'cancelled' &&
            (b.cancelledBy === 'shop'
              ? b.statusReason
                ? t('The shop cancelled this booking. Reason: {reason}', { reason: b.statusReason })
                : t('The shop cancelled this booking.')
              : t('You cancelled this booking.'))}
          {b.status === 'declined' && t('Try another time or another barber.')}
        </p>
      </div>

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
          <dt>{t('Barber')}</dt><dd>{b.barberName}</dd>
          <dt>{t('Shop')}</dt><dd><Link className="link" href={`/s/${b.shopSlug}`}>{b.shopName}</Link><br /><span className="muted" style={{ fontWeight: 400 }}>{b.shopAddress}</span></dd>
          <dt>{t('Pay')}</dt><dd>{t('{price} at the shop', { price: price(b.priceCents, b.currency) })}</dd>
          {b.notes ? <><dt>{t('Notes')}</dt><dd>{b.notes}</dd></> : null}
        </dl>
      </div>

      {active ? (
        <div className="grid" style={{ ['--min' as string]: '160px', gap: 10 }}>
          <a className="btn btn-ghost" href={`/bookings/${b.id}/calendar.ics`}><CalendarIcon size={18} />{t('Add to calendar')}</a>
          <a className="btn btn-ghost" href={maps} target="_blank" rel="noreferrer"><PinIcon size={18} />{t('Directions')}</a>
        </div>
      ) : null}

      {active ? (
        canChange ? (
          <div className="row" style={{ justifyContent: 'center', ['--gap' as string]: '12px' }}>
            {b.status === 'confirmed' ? <Link className="btn btn-ghost" href={`/bookings/${b.id}/reschedule`}>{t('Reschedule')}</Link> : null}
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
