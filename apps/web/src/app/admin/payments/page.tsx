import { SignOutButton } from '@/components/SignOutButton';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ActionForm, Submit } from '@/components/ActionForm';
import { CopyLink } from '@/components/CopyLink';
import { LangSwitch } from '@/components/LangSwitch';
import { Logo } from '@/components/Logo';
import { getI18n } from '@/lib/i18n';
import { getCurrentUser } from '@/server/session';
import { listGatewaySettings } from '@/server/payments/settings';
import { listRecentPayments, shopBalances } from '@/server/payments/service';
import { activeGatewayAction, payoutAction, retryRefundAction, saveGatewayAction } from '../actions';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Payments') };
}

const STATUS_BADGE: Record<string, string> = { paid: 'approved', created: 'pending', failed: 'rejected', expired: 'suspended', refunded: 'suspended', refund_failed: 'rejected' };

export default async function AdminPayments() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/payments');
  if (!user.isPlatformAdmin) notFound();
  const [gateways, payments, balances, { t, price, date }] = await Promise.all([listGatewaySettings(user), listRecentPayments(user), shopBalances(user), getI18n()]);
  const active = gateways.find((g) => g.isActive);

  return (
    <div className="container page stack" style={{ ['--gap' as string]: '20px' }}>
      <div className="row between"><Link href="/admin"><Logo small={t('ADMIN')} /></Link><div className="row"><LangSwitch /><SignOutButton /></div></div>
      <div className="row between"><h1>{t('Payments')}</h1><Link className="btn btn-ghost btn-sm" href="/admin">{t('Shops')}</Link></div>

      <section className="card stack" aria-label={t('Active gateway')}>
        <h2>{t('Active gateway')}</h2>
        <p className="small muted">
          {active
            ? t('Clients and shops pay through {name} ({mode} mode).', { name: active.name, mode: t(active.mode) })
            : t('Online payment is off. Clients pay at the shop, and shop rules that ask for payment are ignored.')}
        </p>
        <ActionForm action={activeGatewayAction} className="row">
          <select className="input" name="gateway" defaultValue={active?.id ?? 'none'} style={{ width: 'auto' }} aria-label={t('Active gateway')} data-testid="active-gateway">
            <option value="none">{t('Off: pay at the shop')}</option>
            {gateways.map((g) => <option key={g.id} value={g.id} disabled={g.missing.length > 0}>{g.name}{g.missing.length ? ` (${t('not set up')})` : ''}</option>)}
          </select>
          <Submit className="btn btn-dark">{t('Apply')}</Submit>
        </ActionForm>
      </section>

      <div className="grid" style={{ ['--min' as string]: '320px', gap: 16 }}>
        {gateways.map((g) => (
          <section key={g.id} className="card stack" aria-label={g.name} data-testid={`gateway-${g.id}`}>
            <div className="row between">
              <h2>{g.name}</h2>
              {g.isActive ? <span className="badge badge-approved">{t('Active')}</span> : g.missing.length ? <span className="badge badge-pending">{t('Not set up')}</span> : <span className="badge">{t('Ready')}</span>}
            </div>
            <ActionForm action={saveGatewayAction}>
              <input type="hidden" name="gateway" value={g.id} />
              <label className="field"><span>{t('Mode')}</span>
                <select className="input" name="mode" defaultValue={g.mode}><option value="test">{t('Test: no real money')}</option><option value="live">{t('Live: real payments')}</option></select>
              </label>
              {g.fields.map((f) => (
                <label key={f.key} className="field">
                  <span>{t(f.label)}{f.required ? '' : ` ${t('(optional)')}`}</span>
                  <input
                    className="input"
                    name={`f_${f.key}`}
                    dir="ltr"
                    autoComplete="off"
                    type={f.secret ? 'password' : 'text'}
                    defaultValue={f.secret ? '' : g.values[f.key]}
                    placeholder={f.secret ? (g.values[f.key] ?? '') : (f.placeholder ?? '')}
                  />
                  <span className="tiny muted">{t(f.help)}{f.secret && g.values[f.key] ? ` ${t('Saved. Leave empty to keep it.')}` : ''}</span>
                </label>
              ))}
              <div className="stack" style={{ ['--gap' as string]: '6px' }}>
                <span className="small strong">{t('Callback URL (paste in the {name} dashboard)', { name: g.name })}</span>
                <CopyLink url={g.webhookUrl} />
                <span className="small strong">{t('Return URL')}</span>
                <CopyLink url={g.returnUrl} />
              </div>
              <div><Submit>{t('Save {name}', { name: g.name })}</Submit></div>
            </ActionForm>
          </section>
        ))}
      </div>

      <section className="card stack">
        <h2>{t('Owed to shops')}</h2>
        <p className="small muted">{t('Money clients paid online, less refunds and what you have already sent. Send it by bank transfer or wallet, then record it here.')}</p>
        {balances.length === 0 ? <div className="empty">{t('Nothing yet.')}</div> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('Shop')}</th><th className="num">{t('Collected')}</th><th className="num">{t('Sent')}</th><th className="num">{t('Owed')}</th><th>{t('Record a payout')}</th></tr></thead>
              <tbody>
                {balances.map((b) => (
                  <tr key={b.shopId}>
                    <td className="strong">{b.shopName}</td>
                    <td className="num">{price(b.collectedCents, b.currency)}</td>
                    <td className="num">{price(b.paidOutCents, b.currency)}</td>
                    <td className="num strong">{price(b.balanceCents, b.currency)}</td>
                    <td>
                      {b.balanceCents > 0 ? (
                        <ActionForm action={payoutAction} className="row">
                          <input type="hidden" name="shopId" value={b.shopId} />
                          <input className="input" name="amount" inputMode="decimal" defaultValue={(b.balanceCents / 100).toFixed(2)} style={{ minHeight: 32, width: 110 }} aria-label={t('Amount')} dir="ltr" />
                          <input className="input" name="reference" placeholder={t('Reference')} style={{ minHeight: 32, width: 150 }} />
                          <Submit className="btn btn-sm">{t('Record')}</Submit>
                        </ActionForm>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card stack">
        <h2>{t('Recent payments')}</h2>
        {payments.length === 0 ? <div className="empty">{t('No payments yet.')}</div> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('When')}</th><th>{t('Shop')}</th><th>{t('For')}</th><th>{t('Gateway')}</th><th className="num">{t('Amount')}</th><th>{t('Status')}</th><th /></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="small">{date.dayTime(p.createdAt, 'Africa/Cairo')}</td>
                    <td>{p.shopName}<br /><span className="tiny muted">{p.userName}</span></td>
                    <td className="small">{p.purpose === 'booking' ? t('Booking') : t('Monthly fee')}</td>
                    <td className="small">{p.gateway}{p.mode === 'test' ? ` · ${t('test')}` : ''}</td>
                    <td className="num">{price(p.amountCents, p.currency)}</td>
                    <td>
                      <span className={`badge badge-${STATUS_BADGE[p.status] ?? 'pending'}`}>{t(p.status.replace('_', ' '))}</span>
                      {p.error ? <><br /><span className="tiny muted">{p.error}</span></> : null}
                    </td>
                    <td>
                      {p.status === 'refund_failed' ? (
                        <ActionForm action={retryRefundAction} className="row"><input type="hidden" name="paymentId" value={p.id} /><Submit className="btn btn-sm">{t('Retry refund')}</Submit></ActionForm>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
