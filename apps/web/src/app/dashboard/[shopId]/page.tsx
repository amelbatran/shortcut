import Link from 'next/link';
import { DateTime } from 'luxon';
import { initials, todayIn } from '@shortcut/core';
import { loadDashboard } from '@/server/dashboard';
import { listBusyElsewhere, listPendingRequests, listShopBookings, shopDayStats } from '@/server/bookings';
import { db } from '@/server/db';
import { getI18n } from '@/lib/i18n';
import { quickBookingAction } from './actions';
import { ChevronLeft, ChevronRight, PlusIcon } from '@/components/icons';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Calendar') };
}
const HOUR = 72;

export default async function Calendar({ params, searchParams }: { params: Promise<{ shopId: string }>; searchParams: Promise<{ date?: string }> }) {
  const [{ shopId }, sp] = await Promise.all([params, searchParams]);
  const [{ user, shop, membership }, { t, tn, date, price }] = await Promise.all([loadDashboard(shopId), getI18n()]);
  const zone = shop.timezone;
  const today = todayIn(zone);
  const dateParam = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const day = DateTime.fromISO(dateParam, { zone }).startOf('day');
  const from = day.toJSDate();
  const to = day.plus({ days: 1 }).toJSDate();
  const isOwnOnly = membership.role === 'barber';

  const barbers = await db()<{ id: string; displayName: string }[]>`
    SELECT id, display_name FROM barbers WHERE shop_id = ${shopId} AND active
      AND (${isOwnOnly ? membership.barberId : null}::uuid IS NULL OR id = ${isOwnOnly ? membership.barberId : null})
    ORDER BY sort_order, display_name`;
  const ids = barbers.map((b) => b.id);
  const [bookings, busyElsewhere, hours, offs, stats, pending] = await Promise.all([
    listShopBookings(user, shopId, { from, to }),
    listBusyElsewhere(user, shopId, { from, to }),
    db()<{ barberId: string; startMin: number; endMin: number }[]>`
      SELECT barber_id, start_min, end_min FROM working_hours WHERE barber_id = ANY(${ids}) AND weekday = ${day.weekday}`,
    db()<{ barberId: string; startsAt: Date; endsAt: Date; note: string }[]>`
      SELECT barber_id, starts_at, ends_at, note FROM availability_exceptions
      WHERE barber_id = ANY(${ids}) AND kind = 'time_off' AND starts_at < ${to} AND ends_at > ${from}`,
    isOwnOnly ? null : shopDayStats(user, shopId),
    listPendingRequests(user, shopId),
  ]);
  const visible = bookings.filter((b) => b.status !== 'cancelled' && b.status !== 'declined');

  // Show the day's working span, widened to fit any booking outside it.
  const mins = (d: Date) => DateTime.fromJSDate(d).setZone(zone).diff(day, 'minutes').minutes;
  let startH = Math.min(9, ...hours.map((h) => Math.floor(h.startMin / 60)), ...visible.map((b) => Math.floor(mins(b.startsAt) / 60)));
  let endH = Math.max(18, ...hours.map((h) => Math.ceil(h.endMin / 60)), ...visible.map((b) => Math.ceil(mins(b.endsAt) / 60)));
  startH = Math.max(0, startH);
  endH = Math.min(24, endH);
  const span = endH - startH;
  const top = (d: Date) => ((mins(d) - startH * 60) / 60) * HOUR;
  const nowTop = dateParam === today ? top(new Date()) : null;

  const nav = (d: DateTime) => `/dashboard/${shopId}?date=${d.toISODate()}`;
  return (
    <>
      <div className="row" style={{ ['--gap' as string]: '12px' }}>
        <div className="stack grow" style={{ ['--gap' as string]: '2px' }}>
          <h1>{dateParam === today ? t('Today') : date.weekdayLong(from, zone)}</h1>
          <span className="muted">{date.dayMonth(from, zone)}{isOwnOnly ? ` · ${t('your schedule')}` : ''}</span>
        </div>
        <div className="row" style={{ ['--gap' as string]: '4px' }}>
          <Link className="icon-btn" aria-label={t('Previous day')} href={nav(day.minus({ days: 1 }))}><ChevronLeft /></Link>
          {dateParam !== today ? <Link className="btn btn-ghost" href={`/dashboard/${shopId}`}>{t('Today')}</Link> : null}
          <Link className="icon-btn" aria-label={t('Next day')} href={nav(day.plus({ days: 1 }))}><ChevronRight /></Link>
        </div>
        <Link className="btn" href={`/dashboard/${shopId}/bookings/new?date=${dateParam}&source=walk_in`}><PlusIcon size={18} />{t('Walk-in')}</Link>
        <Link className="btn btn-primary" href={`/dashboard/${shopId}/bookings/new?date=${dateParam}&source=phone`}>{t('New booking')}</Link>
      </div>

      {stats ? (
        <div className="stats">
          <div className="stat"><span className="small muted">{t('Bookings today')}</span><b>{stats.bookingsToday}</b><span className="tiny muted">{tn('{n} waiting for approval', stats.pendingCount)}</span></div>
          <div className="stat"><span className="small muted">{t('Booked revenue')}</span><b>{price(stats.revenueTodayCents, shop.currency)}</b><span className="tiny muted">{t('paid at the shop')}</span></div>
          <div className="stat"><span className="small muted">{t('Chairs in use')}</span><b>{Math.round(stats.utilisation * 100)}%</b><span className="tiny muted">{t("of today's working hours")}</span></div>
          <div className="stat"><span className="small muted">{t('No-shows, last 7 days')}</span><b>{stats.noShowsWeek}</b><span className="tiny muted">{t('Completed: {n}', { n: stats.completedWeek })}</span></div>
        </div>
      ) : null}

      <div className="row" style={{ alignItems: 'flex-start', ['--gap' as string]: '24px' }}>
        <section aria-label={t('Calendar')} className="cal-wrap" style={{ flex: '3 1 560px', minWidth: 0 }}>
          {barbers.length === 0 ? (
            <div className="empty" style={{ border: 0 }}>{t('No active barbers yet.')} <Link className="link" href={`/dashboard/${shopId}/staff`}>{t('Add your team')}</Link></div>
          ) : (
            <div className="cal" style={{ ['--cols' as string]: barbers.length, ['--hour' as string]: `${HOUR}px` }}>
              <div className="cal-head">
                <span />
                {barbers.map((b) => (
                  <div key={b.id}>
                    <span className="avatar sm dark">{initials(b.displayName)}</span>
                    <span className="stack" style={{ ['--gap' as string]: '0' }}>
                      <span className="strong">{b.displayName}</span>
                      <span className="tiny muted">{tn('{n} bookings', visible.filter((x) => x.barberId === b.id).length)}</span>
                    </span>
                  </div>
                ))}
              </div>
              <div className="cal-body">
                <div>
                  {Array.from({ length: span }, (_, i) => (
                    <div key={i} className="cal-hour">{date.clock((startH + i) * 60)}</div>
                  ))}
                </div>
                {barbers.map((b) => {
                  const wh = hours.filter((h) => h.barberId === b.id);
                  return (
                    <div key={b.id} className="cal-col" style={{ height: span * HOUR }}>
                      {wh.length === 0 ? <div className="appt off" style={{ top: 2, height: span * HOUR - 4 }}><span className="strong">{t('Not working')}</span></div> : null}
                      {offs.filter((o) => o.barberId === b.id).map((o, i) => {
                        const y = Math.max(0, top(o.startsAt));
                        const bottom = Math.min(span * HOUR, top(o.endsAt));
                        return <div key={i} className="appt off" style={{ top: y + 2, height: Math.max(18, bottom - y - 4) }}><span className="strong">{t('Time off')}</span><span>{o.note}</span></div>;
                      })}
                      {busyElsewhere.filter((x) => x.barberId === b.id).map((x, i) => (
                        <div key={`busy-${i}`} className="appt off busy" title={t('Booked at another shop')} style={{ top: top(x.startsAt) + 2, height: Math.max(18, top(x.endsAt) - top(x.startsAt) - 4) }}>
                          <span className="strong">{t('Busy')}</span><span>{t('At another shop')}</span>
                        </div>
                      ))}
                      {visible.filter((x) => x.barberId === b.id).map((x) => (
                        <Link key={x.id} href={`/dashboard/${shopId}/bookings/${x.id}`} className={`appt ${x.status} ${x.source}`} style={{ top: top(x.startsAt) + 2, height: Math.max(20, top(x.endsAt) - top(x.startsAt) - 4) }}>
                          <span className="strong">{date.time(x.startsAt, zone)} <bdi>{x.clientName}</bdi></span>
                          <span>{x.serviceName}{x.status === 'pending' ? ` · ${t('request')}` : ''}</span>
                        </Link>
                      ))}
                    </div>
                  );
                })}
                {nowTop != null && nowTop > 0 && nowTop < span * HOUR ? <div className="now-line" aria-hidden style={{ top: nowTop }} /> : null}
              </div>
            </div>
          )}
        </section>

        <aside className="stack" style={{ flex: '1 1 280px', minWidth: 0 }}>
          <section className="card stack" style={{ ['--gap' as string]: '12px' }}>
            <h2 style={{ fontSize: 18 }}>{t('Waiting for approval')}</h2>
            {pending.length === 0 ? <p className="small muted">{t('No requests right now.')}</p> : pending.slice(0, 6).map((p) => (
              <div key={p.id} className="stack" style={{ ['--gap' as string]: '8px', padding: 12, borderRadius: 12, background: 'var(--ground)' }}>
                <span><span className="strong">{p.clientName || t('Client')}</span> · {p.serviceName}</span>
                <span className="small muted">{t('{when} with {barber}', { when: date.dayTime(p.startsAt, zone), barber: p.barberName })}</span>
                <form action={quickBookingAction} className="row" style={{ ['--gap' as string]: '8px', flexWrap: 'nowrap' }}>
                  <input type="hidden" name="bookingId" value={p.id} />
                  <button className="btn btn-dark grow" name="action" value="accept">{t('Accept')}</button>
                  <button className="btn btn-ghost grow" name="action" value="decline">{t('Decline')}</button>
                </form>
              </div>
            ))}
          </section>
          <div className="row tiny muted" style={{ ['--gap' as string]: '12px' }}>
            <span className="row" style={{ ['--gap' as string]: '6px' }}><span style={{ width: 12, height: 12, borderRadius: 4, border: '1px solid #d3cdbd', background: '#fff' }} />{t('Online booking')}</span>
            <span className="row" style={{ ['--gap' as string]: '6px' }}><span style={{ width: 12, height: 12, borderRadius: 4, background: 'var(--accent-soft)' }} />{t('Walk-in / phone')}</span>
            <span className="row" style={{ ['--gap' as string]: '6px' }}><span style={{ width: 12, height: 12, borderRadius: 4, background: 'var(--warn-soft)' }} />{t('Request')}</span>
            <span className="row" style={{ ['--gap' as string]: '6px' }}><span style={{ width: 12, height: 12, borderRadius: 4, background: 'var(--ink)' }} />{t('Done')}</span>
          </div>
        </aside>
      </div>
    </>
  );
}
