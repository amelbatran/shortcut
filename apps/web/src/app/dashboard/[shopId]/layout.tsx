import { SignOutButton } from '@/components/SignOutButton';
import Link from 'next/link';
import { can } from '@shortcut/core';
import { Logo } from '@/components/Logo';
import { NavLink } from '@/components/NavLinks';
import { ShopSwitcher } from '@/components/ShopSwitcher';
import { LangSwitch } from '@/components/LangSwitch';
import { loadDashboard } from '@/server/dashboard';
import { db } from '@/server/db';
import { getI18n } from '@/lib/i18n';

export default async function DashboardLayout({ children, params }: { children: React.ReactNode; params: Promise<{ shopId: string }> }) {
  const { shopId } = await params;
  const [{ shop, membership, memberships, user }, { t }] = await Promise.all([loadDashboard(shopId), getI18n()]);
  const role = membership.role;
  const [{ pending } = { pending: 0 }] = await db()<{ pending: number }[]>`
    SELECT count(*)::int AS pending FROM bookings WHERE shop_id = ${shopId} AND status = 'pending' AND starts_at > now()
      AND (${role === 'barber' ? membership.barberId : null}::uuid IS NULL OR barber_id = ${role === 'barber' ? membership.barberId : null})`;
  const base = `/dashboard/${shopId}`;
  return (
    <div className="dash">
      <aside className="sidebar">
        <Link href="/"><Logo small={t('FOR SHOPS')} /></Link>
        <ShopSwitcher current={shopId} shops={memberships.map((m) => ({ id: m.shopId, name: m.shopName }))} />
        <nav aria-label={t('Shop')}>
          <NavLink href={base} exact>{t('Calendar')}</NavLink>
          <NavLink href={`${base}/bookings`}>{t('Bookings')} {pending ? <span className="count">{pending}</span> : null}</NavLink>
          {can(role, 'bookings.view_all') ? <NavLink href={`${base}/clients`}>{t('Clients')}</NavLink> : null}
          {can(role, 'services.manage') ? <NavLink href={`${base}/services`}>{t('Services')}</NavLink> : null}
          {can(role, 'staff.manage') ? <NavLink href={`${base}/staff`}>{t('Staff')}</NavLink> : null}
          <NavLink href={`${base}/hours`}>{role === 'barber' ? t('My hours') : t('Hours & time off')}</NavLink>
          {can(role, 'shop.edit') ? <NavLink href={`${base}/settings`}>{t('Shop settings')}</NavLink> : null}
        </nav>
        <div className="stack" style={{ marginTop: 'auto', ['--gap' as string]: '8px' }}>
          <LangSwitch className="btn btn-sm" />
          <SignOutButton className="btn btn-sm btn-ink-ghost" />
          <div className="small" style={{ padding: 12, borderRadius: 12, background: '#262524', color: 'var(--muted-on-ink)' }}>
            {t('Signed in as')} <span style={{ color: 'var(--on-ink)', fontWeight: 600 }}>{user.name || <span className="ltr">{user.phone}</span>}</span> ({t(role)}).
            {role === 'barber' ? ` ${t('You see your own schedule.')}` : ''}
          </div>
        </div>
      </aside>
      <main className="dash-main">
        {shop.status === 'pending' ? <p className="alert alert-warn">{t('Your shop is waiting for approval. Set up services, staff and hours now; clients can book as soon as we approve it.')}</p> : null}
        {shop.status === 'rejected' ? (
          <p className="alert alert-error">
            {shop.statusReason ? t('Your shop was not approved: {reason}. Contact support to discuss it.', { reason: shop.statusReason }) : t('Your shop was not approved. Contact support to discuss it.')}
          </p>
        ) : null}
        {shop.status === 'suspended' ? (
          <p className="alert alert-error">
            {shop.statusReason ? t('Your shop is paused and hidden from clients: {reason}.', { reason: shop.statusReason }) : t('Your shop is paused and hidden from clients.')}
          </p>
        ) : null}
        {children}
      </main>
    </div>
  );
}
