import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ActionForm, Submit } from '@/components/ActionForm';
import { Logo } from '@/components/Logo';
import { getCurrentUser } from '@/server/session';
import { listShopsForAdmin, platformStats } from '@/server/admin';
import type { ShopStatus } from '@/server/types';
import { shopStatusAction } from './actions';

export const metadata = { title: 'Admin' };

const TABS: (ShopStatus | 'all')[] = ['pending', 'approved', 'suspended', 'rejected', 'all'];

export default async function Admin({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin');
  if (!user.isPlatformAdmin) notFound();
  const status = (TABS as string[]).includes((await searchParams).status ?? '') ? ((await searchParams).status as ShopStatus) : 'pending';
  const [shops, stats] = await Promise.all([listShopsForAdmin(user, status), platformStats(user)]);
  const act = (shopId: string, action: string, label: string, cls = 'btn btn-sm') => (
    <ActionForm action={shopStatusAction} className="row">
      <input type="hidden" name="shopId" value={shopId} />
      <input type="hidden" name="action" value={action} />
      {action === 'reject' || action === 'suspend' ? <input className="input" name="reason" placeholder="Reason" style={{ minHeight: 36, maxWidth: 180 }} /> : null}
      <Submit className={cls}>{label}</Submit>
    </ActionForm>
  );
  return (
    <div className="container page stack" style={{ ['--gap' as string]: '20px' }}>
      <div className="row between"><Link href="/"><Logo small="ADMIN" /></Link><span className="small muted">{user.name || user.phone}</span></div>
      <h1>Platform</h1>
      <div className="stats">
        <div className="stat"><span className="small muted">Live shops</span><b>{stats.shops}</b></div>
        <div className="stat"><span className="small muted">Waiting for approval</span><b>{stats.pending}</b></div>
        <div className="stat"><span className="small muted">Accounts</span><b>{stats.clients}</b></div>
        <div className="stat"><span className="small muted">Bookings, 30 days</span><b>{stats.bookings30d}</b><span className="tiny muted">No-show rate {(stats.noShowRate * 100).toFixed(1)}%</span></div>
      </div>
      <div className="chips">{TABS.map((t) => <Link key={t} href={`?status=${t}`} className={`chip ${t === status ? 'on' : ''}`}>{t}</Link>)}</div>
      {shops.length === 0 ? <div className="empty">No shops here.</div> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Shop</th><th>Owner</th><th>City</th><th className="num">Barbers</th><th className="num">Bookings 30d</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {shops.map((s) => (
                <tr key={s.id}>
                  <td><span className="strong">{s.name}</span><br /><span className="tiny muted">/{s.slug} · {s.phone}</span></td>
                  <td>{s.ownerName}<br /><span className="tiny muted">{s.ownerPhone}</span></td>
                  <td>{s.city}</td>
                  <td className="num">{s.barberCount}</td>
                  <td className="num">{s.bookings30d}</td>
                  <td><span className={`badge badge-${s.status}`}>{s.status}</span></td>
                  <td>
                    <div className="row" style={{ ['--gap' as string]: '6px' }}>
                      {s.status === 'pending' ? <>{act(s.id, 'approve', 'Approve', 'btn btn-sm btn-dark')}{act(s.id, 'reject', 'Reject', 'btn btn-sm btn-danger')}</> : null}
                      {s.status === 'rejected' ? act(s.id, 'approve', 'Approve') : null}
                      {s.status === 'approved' ? <>{act(s.id, 'suspend', 'Suspend', 'btn btn-sm btn-danger')}<Link className="btn btn-sm btn-ghost" href={`/s/${s.slug}`}>View</Link></> : null}
                      {s.status === 'suspended' ? act(s.id, 'reinstate', 'Reinstate') : null}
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
