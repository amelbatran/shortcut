import { notFound } from 'next/navigation';
import { billingState, can } from '@shortcut/core';
import { getI18n } from '@/lib/i18n';
import { ActionForm, Submit } from '@/components/ActionForm';
import { CopyLink } from '@/components/CopyLink';
import { loadDashboard } from '@/server/dashboard';
import { config } from '@/server/config';
import { saveSettingsAction } from '../actions';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Shop settings') };
}

const BILLING_LABEL = { trial: 'Free months', paid: 'Paid', due: 'Payment due', overdue: 'Overdue' } as const;

export default async function Settings({ params }: { params: Promise<{ shopId: string }> }) {
  const { shopId } = await params;
  const [{ shop, membership, policy }, { t, date, price }] = await Promise.all([loadDashboard(shopId), getI18n()]);
  if (!can(membership.role, 'shop.edit')) notFound();
  const link = `${config.appUrl}/b/${shop.slug}`;
  const billing = billingState(shop);
  const day = (d: Date | string) => (typeof d === 'string' ? date.dayMonth(`${d}T12:00:00Z`, 'UTC') : date.dayMonth(d, shop.timezone));
  const BILLING_TEXT = {
    trial: shop.trialEndsAt ? t('Free until {date}.', { date: day(shop.trialEndsAt) }) : '',
    paid: shop.paidThrough ? t('Paid through {date}.', { date: day(shop.paidThrough) }) : '',
    due: t('Your monthly payment is due. Contact Shortcut to pay.'),
    overdue: t('Your monthly payment is overdue. Pay soon to keep your shop visible to clients.'),
    not_started: t('Your 3 free months start when we approve your shop.'),
  };
  return (
    <div className="stack" style={{ maxWidth: 760, ['--gap' as string]: '20px' }}>
      <h1>{t('Shop settings')}</h1>
      <section className="card stack">
        <h2>{t('Your booking link')}</h2>
        <p className="small muted">{t('Put it in your Instagram bio, Google profile and texts. Clients book without installing anything.')}</p>
        <CopyLink url={link} />
      </section>
      {membership.role !== 'barber' ? (
        <section className="card stack" aria-label={t('Billing')}>
          <div className="row between">
            <h2>{t('Billing')}</h2>
            {billing !== 'not_started' ? <span className={`badge badge-bill-${billing}`}>{t(BILLING_LABEL[billing])}</span> : null}
          </div>
          <p>{BILLING_TEXT[billing]}</p>
          <p className="small muted">
            {shop.monthlyFeeCents
              ? t('After the free months: {fee} a month. No commission on bookings.', { fee: price(shop.monthlyFeeCents, 'EGP') })
              : t('No commission on bookings.')}
          </p>
        </section>
      ) : null}
      <section className="card">
        <ActionForm action={saveSettingsAction}>
          <input type="hidden" name="shopId" value={shopId} />
          <h2>{t('Shop profile')}</h2>
          <label className="field"><span>{t('Shop name')}</span><input className="input" name="name" required defaultValue={shop.name} /></label>
          <label className="field"><span>{t('About')}</span><textarea className="input" name="description" maxLength={1000} defaultValue={shop.description} /></label>
          <div className="form-grid">
            <label className="field"><span>{t('Street address')}</span><input className="input" name="addressLine" required defaultValue={shop.addressLine} /></label>
            <label className="field"><span>{t('City')}</span><input className="input" name="city" required defaultValue={shop.city} /></label>
            <label className="field"><span>{t('Postcode')}</span><input className="input" name="postalCode" defaultValue={shop.postalCode} /></label>
          </div>
          <div className="form-grid">
            <label className="field"><span>{t('Phone')}</span><input className="input" name="phone" required defaultValue={shop.phone} dir="ltr" /></label>
            <label className="field"><span>{t('Time zone')}</span><input className="input" name="timezone" required defaultValue={shop.timezone} dir="ltr" /></label>
          </div>
          <h2 style={{ marginTop: 12 }}>{t('Booking rules')}</h2>
          <label className="check"><input type="checkbox" name="autoConfirm" defaultChecked={policy.autoConfirm} />{t('Confirm online bookings automatically (untick to approve each one)')}</label>
          <div className="form-grid">
            <label className="field"><span>{t('Cancel/change notice (hours)')}</span><input className="input" type="number" name="cancelWindowHours" min={0} max={168} defaultValue={policy.cancelWindowHours} /></label>
            <label className="field"><span>{t('Minimum notice to book (minutes)')}</span><input className="input" type="number" name="minLeadMinutes" min={0} step={15} defaultValue={policy.minLeadMinutes} /></label>
            <label className="field"><span>{t('Book up to (days ahead)')}</span><input className="input" type="number" name="bookingWindowDays" min={1} max={365} defaultValue={policy.bookingWindowDays} /></label>
            <label className="field"><span>{t('Start times every')}</span>
              <select className="input" name="slotStepMinutes" defaultValue={String(policy.slotStepMinutes)}>{[5, 10, 15, 20, 30, 60].map((m) => <option key={m} value={m}>{t('{n} min', { n: m })}</option>)}</select>
            </label>
          </div>
          <div><Submit>{t('Save settings')}</Submit></div>
        </ActionForm>
      </section>
    </div>
  );
}
