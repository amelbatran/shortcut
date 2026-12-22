import { notFound } from 'next/navigation';
import { billingState, can } from '@shortcut/core';
import { getI18n } from '@/lib/i18n';
import { ActionForm, Submit } from '@/components/ActionForm';
import { CopyLink } from '@/components/CopyLink';
import { loadDashboard } from '@/server/dashboard';
import { config } from '@/server/config';
import { saveSettingsAction } from '../actions';
import { PayButton } from '@/components/PayButton';
import { ImageUpload } from '@/components/ImageUpload';
import { imageUrl } from '@/server/images';
import { onlinePaymentsEnabled } from '@/server/payments/settings';
import { shopPaymentSummary } from '@/server/payments/service';
import { getCurrentUser } from '@/server/session';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Shop settings') };
}

const BILLING_LABEL = { trial: 'Free months', paid: 'Paid', due: 'Payment due', overdue: 'Overdue' } as const;

export default async function Settings({ params, searchParams }: { params: Promise<{ shopId: string }>; searchParams: Promise<{ payment?: string }> }) {
  const [{ shopId }, sp] = await Promise.all([params, searchParams]);
  const [{ shop, membership, policy }, { t, date, price }, paymentsOn] = await Promise.all([loadDashboard(shopId), getI18n(), onlinePaymentsEnabled()]);
  if (!can(membership.role, 'shop.edit')) notFound();
  const owner = can(membership.role, 'billing.manage');
  const takings = owner ? await shopPaymentSummary(await getCurrentUser(), shopId) : null;
  const link = `${config.appUrl}/b/${shop.slug}`;
  const billing = billingState(shop);
  const day = (d: Date | string) => (typeof d === 'string' ? date.dayMonth(`${d}T12:00:00Z`, 'UTC') : date.dayMonth(d, shop.timezone));
  const BILLING_TEXT = {
    trial: shop.trialEndsAt ? t('Free until {date}.', { date: day(shop.trialEndsAt) }) : '',
    paid: shop.paidThrough ? t('Paid through {date}.', { date: day(shop.paidThrough) }) : '',
    due: paymentsOn ? t('Your monthly payment is due.') : t('Your monthly payment is due. Contact Shortcut to pay.'),
    overdue: t('Your monthly payment is overdue. Pay soon to keep your shop visible to clients.'),
    not_started: t('Your 3 free months start when we approve your shop.'),
  };
  const uploadText = { choose: t('Choose photo'), change: t('Change photo'), remove: t('Remove photo'), uploading: t('Uploading…'), failed: t('Upload failed. Try again.') };
  return (
    <div className="stack" style={{ maxWidth: 760, ['--gap' as string]: '20px' }}>
      <h1>{t('Shop settings')}</h1>
      <section className="card stack">
        <h2>{t('Your booking link')}</h2>
        <p className="small muted">{t('Put it in your Instagram bio, Google profile and texts. Clients book without installing anything.')}</p>
        <CopyLink url={link} />
      </section>
      {membership.role !== 'barber' ? (
        <section className="card stack" aria-label={t('Billing')} id="billing">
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
          {sp.payment === 'paid' ? <p className="alert alert-ok" role="status">{t('Payment received. Thank you!')}</p> : null}
          {sp.payment === 'failed' ? <p className="alert alert-error" role="alert">{t('The payment did not go through. You have not been charged. Try again.')}</p> : null}
          {sp.payment === 'processing' ? <p className="alert alert-warn" role="status">{t('Checking your payment with the bank…')}</p> : null}
          {owner && paymentsOn && shop.monthlyFeeCents > 0 && billing !== 'not_started' ? (
            <div className="row" style={{ ['--gap' as string]: '8px' }}>
              {[1, 3, 12].map((m) => (
                <div key={m}>
                  <PayButton className={m === 1 ? 'btn btn-dark btn-sm' : 'btn btn-ghost btn-sm'} url={`/api/v1/vendor/shops/${shopId}/billing/pay`} body={{ months: m }}
                    label={t('Pay {months} · {amount}', { months: t(m === 1 ? '1 month' : m === 3 ? '3 months' : '12 months'), amount: price(shop.monthlyFeeCents * m, 'EGP') })} />
                </div>
              ))}
            </div>
          ) : null}
          {takings && takings.collectedCents > 0 ? (
            <p className="small muted">
              {t('Paid online by your clients: {collected}. Sent to you: {paid}. Still to come: {balance}.', {
                collected: price(takings.collectedCents, shop.currency),
                paid: price(takings.paidOutCents, shop.currency),
                balance: price(takings.balanceCents, shop.currency),
              })}
            </p>
          ) : null}
        </section>
      ) : null}
      <section className="card stack" aria-labelledby="photos">
        <h2 id="photos">{t('Photos')}</h2>
        <ImageUpload
          endpoint={`/api/v1/vendor/shops/${shopId}/images/logo`}
          url={imageUrl(shop.logoImageId)}
          shape="square"
          label={t('Profile picture')}
          text={{ ...uploadText, hint: t('Square works best, like your logo or shop sign.') }}
        />
        <ImageUpload
          endpoint={`/api/v1/vendor/shops/${shopId}/images/cover`}
          url={imageUrl(shop.coverImageId)}
          shape="wide"
          label={t('Cover photo')}
          text={{ ...uploadText, hint: t('A wide photo of your place. It shows at the top of your page and on your card.') }}
        />
      </section>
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
          {owner ? (
            <>
              <h2 style={{ marginTop: 12 }}>{t('Online payment')}</h2>
              {!paymentsOn ? <p className="small muted">{t('Online payment is not switched on for Shortcut yet. Clients pay at the shop.')}</p> : null}
              <div className="form-grid">
                <label className="field"><span>{t('Clients pay')}</span>
                  <select className="input" name="onlinePayment" defaultValue={policy.onlinePayment} data-testid="online-payment">
                    <option value="off">{t('At the shop')}</option>
                    <option value="optional">{t('At the shop or online, as they like')}</option>
                    <option value="deposit">{t('A deposit online to book, the rest at the shop')}</option>
                    <option value="full">{t('The full price online to book')}</option>
                  </select>
                </label>
                <label className="field"><span>{t('Deposit (% of the price)')}</span><input className="input" type="number" name="depositPercent" min={5} max={100} defaultValue={policy.depositPercent} /></label>
              </div>
              <p className="tiny muted">{t('Paid bookings that are cancelled in time, declined or cancelled by you are refunded automatically. Money paid online is sent to you by Shortcut.')}</p>
            </>
          ) : null}
          <div><Submit>{t('Save settings')}</Submit></div>
        </ActionForm>
      </section>
    </div>
  );
}
