import { DateTime } from 'luxon';
import { todayIn } from '@shortcut/core';
import { getI18n } from '@/lib/i18n';
import { ActionForm, Submit } from '@/components/ActionForm';
import { loadDashboard } from '@/server/dashboard';
import { db } from '@/server/db';
import { manualBookingAction } from '../../actions';

export async function generateMetadata() {
  return { title: (await getI18n()).t('New booking') };
}

export default async function NewBooking({ params, searchParams }: { params: Promise<{ shopId: string }>; searchParams: Promise<{ date?: string; source?: string; barber?: string }> }) {
  const [{ shopId }, sp] = await Promise.all([params, searchParams]);
  const [{ shop, membership }, { t, price, duration }] = await Promise.all([loadDashboard(shopId), getI18n()]);
  const own = membership.role === 'barber' ? membership.barberId : null;
  const [services, barbers] = await Promise.all([
    db()<{ id: string; name: string; durationMin: number; priceCents: number }[]>`SELECT id, name, duration_min, price_cents FROM services WHERE shop_id = ${shopId} AND active ORDER BY sort_order`,
    db()<{ id: string; displayName: string }[]>`SELECT id, display_name FROM barbers WHERE shop_id = ${shopId} AND active AND (${own}::uuid IS NULL OR id = ${own}) ORDER BY sort_order`,
  ]);
  const now = DateTime.now().setZone(shop.timezone);
  const rounded = now.set({ minute: Math.ceil(now.minute / 5) * 5, second: 0 });
  const walkIn = sp.source !== 'phone';
  return (
    <div className="stack" style={{ maxWidth: 640 }}>
      <h1>{walkIn ? t('Add a walk-in') : t('New booking')}</h1>
      <p className="muted">{t("Shop bookings skip the online notice rules but still can't overlap another booking.")}</p>
      <div className="card">
        <ActionForm action={manualBookingAction}>
          <input type="hidden" name="shopId" value={shopId} />
          <div className="form-grid">
            <label className="field"><span>{t('Client name')}</span><input className="input" name="clientName" required maxLength={80} defaultValue={walkIn ? t('Walk-in') : ''} /></label>
            <label className="field"><span>{t('Client phone')} <span className="muted">({t('optional')})</span></span><input className="input" name="clientPhone" type="tel" dir="ltr" /></label>
          </div>
          <label className="field"><span>{t('Service')}</span>
            <select className="input" name="serviceId" required>{services.map((s) => <option key={s.id} value={s.id}>{s.name} · {duration(s.durationMin)} · {price(s.priceCents, shop.currency)}</option>)}</select>
          </label>
          <label className="field"><span>{t('Barber')}</span>
            <select className="input" name="barberId" required defaultValue={sp.barber}>{barbers.map((b) => <option key={b.id} value={b.id}>{b.displayName}</option>)}</select>
          </label>
          <div className="form-grid">
            <label className="field"><span>{t('Date')}</span><input className="input" type="date" name="date" required defaultValue={sp.date ?? todayIn(shop.timezone)} /></label>
            <label className="field"><span>{t('Start time')}</span><input className="input" type="time" name="time" step={300} required defaultValue={rounded.toFormat('HH:mm')} /></label>
            <label className="field"><span>{t('Type')}</span>
              <select className="input" name="source" defaultValue={walkIn ? 'walk_in' : 'phone'}><option value="walk_in">{t('Walk-in')}</option><option value="phone">{t('Phone')}</option><option value="manual">{t('Other')}</option></select>
            </label>
          </div>
          <label className="field"><span>{t('Notes')}</span><textarea className="input" name="notes" maxLength={500} /></label>
          <div><Submit pending={t('Adding…')}>{t('Add booking')}</Submit></div>
        </ActionForm>
      </div>
    </div>
  );
}
