import { SignOutButton } from '@/components/SignOutButton';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Logo } from '@/components/Logo';
import { getCurrentUser } from '@/server/session';
import { listShopsForAdmin, platformStats } from '@/server/admin';
import type { ShopStatus } from '@/server/types';
import { getI18n } from '@/lib/i18n';
import { LangSwitch } from '@/components/LangSwitch';
import { recordPaymentAction, shopStatusAction } from './actions';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Admin') };
}

const BILLING = { trial: 'Free months', paid: 'Paid', due: 'Payment due', overdue: 'Overdue', not_started: '' } as const;

const TABS: (ShopStatus | 'all')[] = ['pending', 'approved', 'suspended', 'rejected', 'all'];

export default async function Admin({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin');
  if (!user.isPlatformAdmin) notFound();
  const status = (TABS as string[]).includes((await searchParams).status ?? '') ? ((await searchParams).status as ShopStatus) : 'pending';
  const [shops, stats, { t, tn, price }] = await Promise.all([listShopsForAdmin(user, status), platformStats(user), getI18n()]);
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  const act = (shopId: string, action: string, label: string, cls = 'btn btn-sm') => (
    <ActionForm action={shopStatusAction} className="row">
      <input type="hidden" name="shopId" value={shopId} />
      <input type="hidden" name="action" value={action} />
      {action === 'reject' || action === 'suspend' ? <input className="input" name="reason" placeholder={t('Reason')} style={{ minHeight: 36, maxWidth: 180 }} /> : null}
      <Submit className={cls}>{label}</Submit>
    </ActionForm>
  );
  return (
    <div className="container page stack" style={{ ['--gap' as string]: '20px' }}>
      <div className="row between"><Link href="/"><Logo small={t('ADMIN')} /></Link><div className="row"><span className="small muted">{user.name || <span className="ltr">{user.phone}</span>}</span><LangSwitch /><SignOutButton /></div></div>
      <div className="row between"><h1>{t('Platform')}</h1><Link className="btn btn-ghost btn-sm" href="/admin/payments">{t('Payments')}</Link></div>
      <div className="stats">
        <div className="stat"><span className="small muted">{t('Live shops')}</span><b>{stats.shops}</b></div>
        <div className="stat"><span className="small muted">{t('Waiting for approval')}</span><b>{stats.pending}</b></div>
        <div className="stat"><span className="small muted">{t('Accounts')}</span><b>{stats.clients}</b></div>
        <div className="stat"><span className="small muted">{t('Bookings, 30 days')}</span><b>{stats.bookings30d}</b><span className="tiny muted">{t('No-show rate {rate}%', { rate: (stats.noShowRate * 100).toFixed(1) })}</span></div>
      </div>
      <div className="chips">{TABS.map((tab) => <Link key={tab} href={`?status=${tab}`} className={`chip ${tab === status ? 'on' : ''}`}>{t(tab)}</Link>)}</div>
      {shops.length === 0 ? <div className="empty">{t('No shops here.')}</div> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>{t('Shop')}</th><th>{t('Owner')}</th><th>{t('City')}</th><th className="num">{t('Barbers')}</th><th className="num">{t('Bookings 30d')}</th><th>{t('Status')}</th><th>{t('Billing')}</th><th>{t('Actions')}</th></tr></thead>
            <tbody>
              {shops.map((s) => (
                <tr key={s.id}>
                  <td><span className="strong">{s.name}</span><br /><span className="tiny muted">/{s.slug} · <span className="ltr">{s.phone}</span></span></td>
                  <td>{s.ownerName}<br /><span className="tiny muted ltr">{s.ownerPhone}</span></td>
                  <td>{s.city}</td>
                  <td className="num">{s.barberCount}</td>
                  <td className="num">{s.bookings30d}</td>
                  <td><span className={`badge badge-${s.status}`}>{t(s.status)}</span></td>
                  <td>
                    {s.billing === 'not_started' ? <span className="tiny muted">{t('Starts on approval')}</span> : (
                      <div className="stack" style={{ ['--gap' as string]: '4px' }}>
                        <span><span className={`badge badge-bill-${s.billing}`}>{t(BILLING[s.billing])}</span></span>
                        <span className="tiny muted">
                          {s.billing === 'trial' ? t('Free until {date}', { date: ymd(s.trialEndsAt!) }) : s.paidThrough ? t('Paid through {date}', { date: s.paidThrough }) : t('Trial ended {date}', { date: ymd(s.trialEndsAt!) })}
                          {' · '}{t('{fee}/month', { fee: price(s.monthlyFeeCents, 'EGP') })}
                        </span>
                        <ActionForm action={recordPaymentAction} className="row">
                          <input type="hidden" name="shopId" value={s.id} />
                          <select className="input" name="months" defaultValue="1" style={{ minHeight: 32, width: 'auto' }} aria-label={t('Months paid')}>
                            {[1, 3, 6, 12].map((m) => <option key={m} value={m}>{tn('{n} months', m)}</option>)}
                          </select>
                          <Submit className="btn btn-sm">{t('Record payment')}</Submit>
                        </ActionForm>
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="row" style={{ ['--gap' as string]: '6px' }}>
                      {s.status === 'pending' ? <>{act(s.id, 'approve', t('Approve'), 'btn btn-sm btn-dark')}{act(s.id, 'reject', t('Reject'), 'btn btn-sm btn-danger')}</> : null}
                      {s.status === 'rejected' ? act(s.id, 'approve', t('Approve')) : null}
                      {s.status === 'approved' ? <>{act(s.id, 'suspend', t('Suspend'), 'btn btn-sm btn-danger')}<Link className="btn btn-sm btn-ghost" href={`/s/${s.slug}`}>{t('View')}</Link></> : null}
                      {s.status === 'suspended' ? act(s.id, 'reinstate', t('Reinstate')) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
