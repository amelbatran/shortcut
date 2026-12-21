import Link from 'next/link';
import { can } from '@shortcut/core';
import { Logo } from '@/components/Logo';
import { NavLink } from '@/components/NavLinks';
import { ShopSwitcher } from '@/components/ShopSwitcher';
import { loadDashboard } from '@/server/dashboard';
import { db } from '@/server/db';

export default async function DashboardLayout({ children, params }: { children: React.ReactNode; params: Promise<{ shopId: string }> }) {
  const { shopId } = await params;
  const { shop, membership, memberships, user } = await loadDashboard(shopId);
  const role = membership.role;
  const [{ pending } = { pending: 0 }] = await db()<{ pending: number }[]>`
    SELECT count(*)::int AS pending FROM bookings WHERE shop_id = ${shopId} AND status = 'pending' AND starts_at > now()
      AND (${role === 'barber' ? membership.barberId : null}::uuid IS NULL OR barber_id = ${role === 'barber' ? membership.barberId : null})`;
  const base = `/dashboard/${shopId}`;
  return (
    <div className="dash">
      <aside className="sidebar">
        <Link href="/"><Logo small="FOR SHOPS" /></Link>
        <ShopSwitcher current={shopId} shops={memberships.map((m) => ({ id: m.shopId, name: m.shopName }))} />
        <nav aria-label="Shop">
          <NavLink href={base} exact>Calendar</NavLink>
          <NavLink href={`${base}/bookings`}>Bookings {pending ? <span className="count">{pending}</span> : null}</NavLink>
          {can(role, 'bookings.view_all') ? <NavLink href={`${base}/clients`}>Clients</NavLink> : null}
          {can(role, 'services.manage') ? <NavLink href={`${base}/services`}>Services</NavLink> : null}
          {can(role, 'staff.manage') ? <NavLink href={`${base}/staff`}>Staff</NavLink> : null}
          <NavLink href={`${base}/hours`}>{role === 'barber' ? 'My hours' : 'Hours & time off'}</NavLink>
          {can(role, 'shop.edit') ? <NavLink href={`${base}/settings`}>Shop settings</NavLink> : null}
        </nav>
        <div className="small" style={{ marginTop: 'auto', padding: 12, borderRadius: 12, background: '#1f2226', color: 'var(--muted-on-ink)' }}>
          Signed in as <span style={{ color: '#fff', fontWeight: 600 }}>{user.name || user.phone}</span> ({role}).
          {role === 'barber' ? ' You see your own schedule.' : ''}
        </div>
      </aside>
      <main className="dash-main">
        {shop.status === 'pending' ? <p className="alert alert-warn">Your shop is waiting for approval. Set up services, staff and hours now; clients can book as soon as we approve it.</p> : null}
        {shop.status === 'rejected' ? <p className="alert alert-error">Your shop was not approved{shop.statusReason ? `: ${shop.statusReason}` : ''}. Contact support to discuss it.</p> : null}
        {shop.status === 'suspended' ? <p className="alert alert-error">Your shop is paused and hidden from clients{shop.statusReason ? `: ${shop.statusReason}` : ''}.</p> : null}
        {children}
      </main>
    </div>
  );
}
