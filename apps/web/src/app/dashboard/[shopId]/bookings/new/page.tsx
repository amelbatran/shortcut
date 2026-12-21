import { DateTime } from 'luxon';
import { formatDuration, formatPrice, todayIn } from '@shortcut/core';
import { ActionForm, Submit } from '@/components/ActionForm';
import { loadDashboard } from '@/server/dashboard';
import { db } from '@/server/db';
import { manualBookingAction } from '../../actions';

export const metadata = { title: 'New booking' };

export default async function NewBooking({ params, searchParams }: { params: Promise<{ shopId: string }>; searchParams: Promise<{ date?: string; source?: string; barber?: string }> }) {
  const [{ shopId }, sp] = await Promise.all([params, searchParams]);
  const { shop, membership } = await loadDashboard(shopId);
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
      <h1>{walkIn ? 'Add a walk-in' : 'New booking'}</h1>
      <p className="muted">Shop bookings skip the online notice rules but still can't overlap another booking.</p>
      <div className="card">
        <ActionForm action={manualBookingAction}>
          <input type="hidden" name="shopId" value={shopId} />
          <div className="form-grid">
            <label className="field"><span>Client name</span><input className="input" name="clientName" required maxLength={80} defaultValue={walkIn ? 'Walk-in' : ''} /></label>
            <label className="field"><span>Client phone <span className="muted">(optional)</span></span><input className="input" name="clientPhone" type="tel" /></label>
          </div>
          <label className="field"><span>Service</span>
            <select className="input" name="serviceId" required>{services.map((s) => <option key={s.id} value={s.id}>{s.name} · {formatDuration(s.durationMin)} · {formatPrice(s.priceCents, shop.currency)}</option>)}</select>
          </label>
          <label className="field"><span>Barber</span>
            <select className="input" name="barberId" required defaultValue={sp.barber}>{barbers.map((b) => <option key={b.id} value={b.id}>{b.displayName}</option>)}</select>
          </label>
          <div className="form-grid">
            <label className="field"><span>Date</span><input className="input" type="date" name="date" required defaultValue={sp.date ?? todayIn(shop.timezone)} /></label>
            <label className="field"><span>Start time</span><input className="input" type="time" name="time" step={300} required defaultValue={rounded.toFormat('HH:mm')} /></label>
            <label className="field"><span>Type</span>
              <select className="input" name="source" defaultValue={walkIn ? 'walk_in' : 'phone'}><option value="walk_in">Walk-in</option><option value="phone">Phone</option><option value="manual">Other</option></select>
            </label>
          </div>
          <label className="field"><span>Notes</span><textarea className="input" name="notes" maxLength={500} /></label>
          <div><Submit pending="Adding…">Add booking</Submit></div>
        </ActionForm>
      </div>
    </div>
  );
}
