'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DateTime } from 'luxon';
import { requiredOnlineCents, type OnlinePayment } from '@shortcut/core';
import { api } from '@/lib/client-api';
import { useI18n } from '@/lib/i18n-client';
import { PhoneSignIn } from './PhoneSignIn';
import { ChevronLeft, ChevronRight } from './icons';

interface Props {
  shop: { id: string; name: string; timezone: string; currency: string; bookingWindowDays: number; cancelWindowHours: number; autoConfirm: boolean };
  services: { id: string; name: string; durationMin: number; priceCents: number }[];
  barbers: { id: string; displayName: string; serviceIds: string[] }[];
  initialServiceId?: string;
  initialBarberId?: string;
  signedIn: boolean;
  /** Set to move an existing booking instead of creating one. */
  rescheduleId?: string;
  /** The shop's online payment rule, 'off' when the platform has no gateway switched on. */
  payment?: { mode: OnlinePayment; depositPercent: number };
}

interface Slot {
  startsAt: string;
  endsAt: string;
  barberIds: string[];
}

const ANY = 'any';

export function BookingPicker(p: Props) {
  const router = useRouter();
  const { t, date: fdate, price, duration, tag } = useI18n();
  const zone = p.shop.timezone;
  const today = useMemo(() => DateTime.now().setZone(zone).setLocale(tag).startOf('day'), [zone, tag]);
  const [serviceId, setServiceId] = useState(p.initialServiceId ?? p.services[0]?.id ?? '');
  const [barberId, setBarberId] = useState(p.initialBarberId ?? ANY);
  const [weekOffset, setWeekOffset] = useState(0);
  const [date, setDate] = useState(today.toISODate()!);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [payOnline, setPayOnline] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [signedIn, setSignedIn] = useState(p.signedIn);
  const [askSignIn, setAskSignIn] = useState(false);

  const service = p.services.find((s) => s.id === serviceId);
  const barbersForService = p.barbers.filter((b) => b.serviceIds.includes(serviceId));
  const maxDays = Math.max(1, p.shop.bookingWindowDays);
  const days = Array.from({ length: 7 }, (_, i) => today.plus({ days: weekOffset * 7 + i }));

  useEffect(() => {
    if (barberId !== ANY && !barbersForService.some((b) => b.id === barberId)) setBarberId(ANY);
  }, [serviceId]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    if (!serviceId) return;
    setSlots(null);
    setPicked(null);
    const qs = new URLSearchParams({ serviceId, date });
    if (barberId !== ANY) qs.set('barberId', barberId);
    if (p.rescheduleId) qs.set('excludeBookingId', p.rescheduleId);
    const r = await api<{ slots: Slot[] }>(`/api/v1/shops/${p.shop.id}/availability?${qs}`);
    if (r.ok) setSlots(r.data.slots);
    else {
      setSlots([]);
      setError(r.error);
    }
  }, [serviceId, date, barberId, p.shop.id, p.rescheduleId]);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = useMemo(() => {
    const out: { label: string; slots: Slot[] }[] = [
      { label: t('Morning'), slots: [] },
      { label: t('Afternoon'), slots: [] },
      { label: t('Evening'), slots: [] },
    ];
    for (const s of slots ?? []) {
      const h = DateTime.fromISO(s.startsAt).setZone(zone).hour;
      out[h < 12 ? 0 : h < 17 ? 1 : 2]!.slots.push(s);
    }
    return out.filter((g) => g.slots.length);
  }, [slots, zone, t]);

  async function confirm() {
    if (!picked || !service) return;
    if (!signedIn) return setAskSignIn(true);
    setBusy(true);
    setError(null);
    const body = { startsAt: picked, ...(barberId !== ANY ? { barberId } : {}) };
    const r = p.rescheduleId
      ? await api<{ booking: { id: string; checkoutUrl?: string } }>(`/api/v1/bookings/${p.rescheduleId}/reschedule`, { method: 'POST', body })
      : await api<{ booking: { id: string; checkoutUrl?: string } }>('/api/v1/bookings', { method: 'POST', body: { ...body, shopId: p.shop.id, serviceId, notes, payOnline } });
    if (r.ok && r.data.booking.checkoutUrl) {
      // Off to the gateway's payment page; it sends the client back to the booking.
      window.location.assign(r.data.booking.checkoutUrl);
      return;
    }
    setBusy(false);
    if (!r.ok) {
      if (r.status === 401) return setAskSignIn(true);
      setError(r.error);
      if (r.code === 'slot_taken') void load();
      return;
    }
    router.push(`/bookings/${r.data.booking.id}?${p.rescheduleId ? 'moved' : 'new'}=1`);
    router.refresh();
  }

  const payMode = p.rescheduleId ? 'off' : (p.payment?.mode ?? 'off');
  const payNowCents = service && payMode !== 'off' ? requiredOnlineCents(service.priceCents, { onlinePayment: payMode, depositPercent: p.payment?.depositPercent ?? 30 }) : 0;
  const payNote =
    payMode === 'full'
      ? t('Pay online to book')
      : payMode === 'deposit' && service
        ? t('Pay {amount} now to hold your time, the rest at the salon', { amount: price(payNowCents, p.shop.currency) })
        : payMode === 'optional'
          ? null
          : t('Pay at the salon');

  const pickedLabel = picked ? `${fdate.day(picked, zone)} · ${fdate.time(picked, zone)}` : null;
  const barberLabel = barberId === ANY ? t('Any available') : p.barbers.find((b) => b.id === barberId)?.displayName;

  if (askSignIn) {
    return (
      <div className="card narrow" style={{ margin: '0 auto' }}>
        <PhoneSignIn
          title={t('Sign in to confirm')}
          onDone={() => {
            setSignedIn(true);
            setAskSignIn(false);
            router.refresh();
          }}
        />
      </div>
    );
  }

  return (
    <div className="stack" style={{ ['--gap' as string]: '24px' }}>
      {!p.rescheduleId ? (
        <section className="stack" style={{ ['--gap' as string]: '10px' }}>
          <h2 className="eyebrow">{t('Service')}</h2>
          <div className="chips" role="group" aria-label={t('Service')}>
            {p.services.map((s) => (
              <button key={s.id} type="button" className="chip" aria-pressed={s.id === serviceId} onClick={() => setServiceId(s.id)}>
                <bdi>{s.name}</bdi> · {price(s.priceCents, p.shop.currency)}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section className="stack" style={{ ['--gap' as string]: '10px' }}>
        <h2 className="eyebrow">{t('Stylist')}</h2>
        <div className="chips" role="group" aria-label={t('Stylist')}>
          <button type="button" className="chip" aria-pressed={barberId === ANY} onClick={() => setBarberId(ANY)}>{t('Any available')}</button>
          {barbersForService.map((b) => (
            <button key={b.id} type="button" className="chip" aria-pressed={barberId === b.id} onClick={() => setBarberId(b.id)}>{b.displayName}</button>
          ))}
        </div>
      </section>

      <section className="stack" style={{ ['--gap' as string]: '10px' }}>
        <div className="row between">
          <h2 className="eyebrow">{t('Date')}</h2>
          <div className="row" style={{ ['--gap' as string]: '6px' }}>
            <span className="small strong">{days[0]!.toFormat('LLLL yyyy')}</span>
            <button type="button" className="icon-btn" aria-label={t('Previous week')} disabled={weekOffset === 0} onClick={() => setWeekOffset((w) => w - 1)} style={{ width: 36, height: 36 }}><ChevronLeft size={18} /></button>
            <button type="button" className="icon-btn" aria-label={t('Next week')} disabled={(weekOffset + 1) * 7 >= maxDays} onClick={() => setWeekOffset((w) => w + 1)} style={{ width: 36, height: 36 }}><ChevronRight size={18} /></button>
          </div>
        </div>
        <div className="day-strip">
          {days.map((d) => {
            const iso = d.toISODate()!;
            return (
              <button key={iso} type="button" className="day" aria-pressed={iso === date} disabled={d.diff(today, 'days').days >= maxDays} onClick={() => setDate(iso)} aria-label={d.toFormat('cccc d LLLL')}>
                <small>{d.toFormat('ccc')}</small>
                <b>{d.toFormat('d')}</b>
              </button>
            );
          })}
        </div>
      </section>

      <section className="stack" style={{ ['--gap' as string]: '10px' }} aria-live="polite">
        <h2 className="eyebrow">{t('Available times')}</h2>
        {slots === null ? (
          <p className="muted">{t('Finding free times…')}</p>
        ) : groups.length === 0 ? (
          <div className="empty">{barberId !== ANY ? t('No free times on this day. Try another day or "Any available".') : t('No free times on this day. Try another day.')}</div>
        ) : (
          groups.map((g) => (
            <div key={g.label} className="stack" style={{ ['--gap' as string]: '8px' }}>
              <span className="small muted">{g.label}</span>
              <div className="slot-grid">
                {g.slots.map((s) => (
                  <button key={s.startsAt} type="button" className="slot" aria-pressed={picked === s.startsAt} onClick={() => setPicked(s.startsAt)}>
                    {fdate.time(s.startsAt, zone)}
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </section>

      {!p.rescheduleId ? (
        <label className="field">
          <span>{t('Notes for your stylist')} <span className="muted">{t('(optional)')}</span></span>
          <textarea className="input" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('E.g. number 2 on the sides, keep the length on top')} />
        </label>
      ) : null}

      <div className="summary-bar">
        <div className="stack" style={{ ['--gap' as string]: '10px' }}>
          {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
          <div className="row between small">
            <span className="muted">
              {service ? <><bdi>{service.name}</bdi> · {duration(service.durationMin)} · <bdi>{barberLabel}</bdi></> : t('Pick a service')}
              {pickedLabel ? ` · ${pickedLabel}` : ''}
            </span>
            {service ? <span className="strong">{price(service.priceCents, p.shop.currency)}</span> : null}
          </div>
          <button type="button" className="btn btn-primary btn-block" disabled={!picked || busy} onClick={confirm}>
            {busy
              ? t('Booking…')
              : p.rescheduleId
                ? t('Move booking')
                : payNowCents > 0
                  ? t('Continue to payment · {amount}', { amount: price(payNowCents, p.shop.currency) })
                  : p.shop.autoConfirm
                    ? t('Confirm booking')
                    : t('Request booking')}
          </button>
          {payMode === 'optional' && service ? (
            <label className="row small" style={{ justifyContent: 'center', ['--gap' as string]: '8px' }}>
              <input type="checkbox" checked={payOnline} onChange={(e) => setPayOnline(e.target.checked)} data-testid="pay-online" />
              <span>{t('Pay {amount} online now (card or wallet)', { amount: price(service.priceCents, p.shop.currency) })}</span>
            </label>
          ) : null}
          <span className="tiny muted center">
            {p.shop.cancelWindowHours > 0 ? t('Free cancellation up to {n} hours before', { n: p.shop.cancelWindowHours }) : t('Free cancellation any time')}
            {payNote ? ` · ${payNote}` : payOnline ? '' : ` · ${t('Pay at the salon')}`}
          </span>
        </div>
      </div>
    </div>
  );
}
