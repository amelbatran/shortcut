import { notFound } from 'next/navigation';
import { can, formatPrice } from '@shortcut/core';
import { loadDashboard } from '@/server/dashboard';
import { listClients } from '@/server/vendor';
import { fmt } from '@/lib/time';

export const metadata = { title: 'Clients' };

export default async function Clients({ params }: { params: Promise<{ shopId: string }> }) {
  const { shopId } = await params;
  const { user, shop, membership } = await loadDashboard(shopId);
  if (!can(membership.role, 'bookings.view_all')) notFound();
  const clients = await listClients(user, shopId);
  return (
    <>
      <h1>Clients</h1>
      {clients.length === 0 ? <div className="empty">Clients appear here after their first booking.</div> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Phone</th><th className="num">Visits</th><th className="num">No-shows</th><th>Last visit</th><th>Next booking</th><th className="num">Spent</th></tr></thead>
            <tbody>
              {clients.map((c, i) => (
                <tr key={`${c.name}-${c.phone}-${i}`}>
                  <td className="strong">{c.name}</td>
                  <td>{c.phone || '—'}</td>
                  <td className="num">{c.visits}</td>
                  <td className="num">{c.noShows}</td>
                  <td>{c.lastVisit ? fmt.day(c.lastVisit, shop.timezone) : '—'}</td>
                  <td>{c.nextVisit ? fmt.dayTime(c.nextVisit, shop.timezone) : '—'}</td>
                  <td className="num">{formatPrice(c.spentCents, shop.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
