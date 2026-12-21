import Link from 'next/link';
import { formatPrice } from '@shortcut/core';
import { loadDashboard } from '@/server/dashboard';
import { listShopBookings } from '@/server/bookings';
import { fmt } from '@/lib/time';

export const metadata = { title: 'Bookings' };

const VIEWS = { upcoming: 'Upcoming', pending: 'Requests', past: 'Past 30 days' } as const;

export default async function Bookings({ params, searchParams }: { params: Promise<{ shopId: string }>; searchParams: Promise<{ view?: string }> }) {
  const [{ shopId }, sp] = await Promise.all([params, searchParams]);
  const { user, shop } = await loadDashboard(shopId);
  const view = (sp.view && sp.view in VIEWS ? sp.view : 'upcoming') as keyof typeof VIEWS;
  const now = new Date();
  const list =
    view === 'past'
      ? (await listShopBookings(user, shopId, { from: new Date(now.getTime() - 30 * 86_400_000), to: now })).reverse()
      : await listShopBookings(user, shopId, { from: now, to: new Date(now.getTime() + 120 * 86_400_000), status: view === 'pending' ? ['pending'] : ['pending', 'confirmed'] });
  return (
    <>
      <h1>Bookings</h1>
      <div className="chips">
        {Object.entries(VIEWS).map(([k, label]) => <Link key={k} href={`?view=${k}`} className={`chip ${k === view ? 'on' : ''}`}>{label}</Link>)}
      </div>
      {list.length === 0 ? <div className="empty">Nothing here.</div> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>When</th><th>Client</th><th>Service</th><th>Barber</th><th>Source</th><th>Status</th><th className="num">Price</th></tr></thead>
            <tbody>
              {list.map((b) => (
                <tr key={b.id}>
                  <td><Link className="link" href={`/dashboard/${shopId}/bookings/${b.id}`}>{fmt.dayTime(b.startsAt, shop.timezone)}</Link></td>
                  <td>{b.clientName || '—'}<br /><span className="tiny muted">{b.clientPhone}</span></td>
                  <td>{b.serviceName}</td>
                  <td>{b.barberName}</td>
                  <td className="small">{b.source.replace('_', '-')}</td>
                  <td><span className={`badge badge-${b.status}`}>{b.status.replace('_', ' ')}</span></td>
                  <td className="num">{formatPrice(b.priceCents, b.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
