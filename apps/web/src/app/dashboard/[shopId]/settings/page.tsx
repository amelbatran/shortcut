import { notFound } from 'next/navigation';
import { can } from '@shortcut/core';
import { ActionForm, Submit } from '@/components/ActionForm';
import { CopyLink } from '@/components/CopyLink';
import { loadDashboard } from '@/server/dashboard';
import { config } from '@/server/config';
import { saveSettingsAction } from '../actions';

export const metadata = { title: 'Shop settings' };

export default async function Settings({ params }: { params: Promise<{ shopId: string }> }) {
  const { shopId } = await params;
  const { shop, membership, policy } = await loadDashboard(shopId);
  if (!can(membership.role, 'shop.edit')) notFound();
  const link = `${config.appUrl}/b/${shop.slug}`;
  return (
    <div className="stack" style={{ maxWidth: 760, ['--gap' as string]: '20px' }}>
      <h1>Shop settings</h1>
      <section className="card stack">
        <h2>Your booking link</h2>
        <p className="small muted">Put it in your Instagram bio, Google profile and texts. Clients book without installing anything.</p>
        <CopyLink url={link} />
      </section>
      <section className="card">
        <ActionForm action={saveSettingsAction}>
          <input type="hidden" name="shopId" value={shopId} />
          <h2>Profile</h2>
          <label className="field"><span>Shop name</span><input className="input" name="name" required defaultValue={shop.name} /></label>
          <label className="field"><span>About</span><textarea className="input" name="description" maxLength={1000} defaultValue={shop.description} /></label>
          <div className="form-grid">
            <label className="field"><span>Street address</span><input className="input" name="addressLine" required defaultValue={shop.addressLine} /></label>
            <label className="field"><span>City</span><input className="input" name="city" required defaultValue={shop.city} /></label>
            <label className="field"><span>Postcode</span><input className="input" name="postalCode" defaultValue={shop.postalCode} /></label>
          </div>
          <div className="form-grid">
            <label className="field"><span>Phone</span><input className="input" name="phone" required defaultValue={shop.phone} /></label>
            <label className="field"><span>Time zone</span><input className="input" name="timezone" required defaultValue={shop.timezone} /></label>
          </div>
          <h2 style={{ marginTop: 12 }}>Booking rules</h2>
          <label className="check"><input type="checkbox" name="autoConfirm" defaultChecked={policy.autoConfirm} />Confirm online bookings automatically (untick to approve each one)</label>
          <div className="form-grid">
            <label className="field"><span>Cancel/change notice (hours)</span><input className="input" type="number" name="cancelWindowHours" min={0} max={168} defaultValue={policy.cancelWindowHours} /></label>
            <label className="field"><span>Minimum notice to book (minutes)</span><input className="input" type="number" name="minLeadMinutes" min={0} step={15} defaultValue={policy.minLeadMinutes} /></label>
            <label className="field"><span>Book up to (days ahead)</span><input className="input" type="number" name="bookingWindowDays" min={1} max={365} defaultValue={policy.bookingWindowDays} /></label>
            <label className="field"><span>Start times every</span>
              <select className="input" name="slotStepMinutes" defaultValue={String(policy.slotStepMinutes)}>{[5, 10, 15, 20, 30, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select>
            </label>
          </div>
          <div><Submit>Save settings</Submit></div>
        </ActionForm>
      </section>
    </div>
  );
}
