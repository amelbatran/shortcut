import { notFound } from 'next/navigation';
import { can } from '@shortcut/core';
import { loadDashboard } from '@/server/dashboard';
import { listClients } from '@/server/vendor';
import { getI18n } from '@/lib/i18n';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Clients') };
}

export default async function Clients({ params }: { params: Promise<{ shopId: string }> }) {
  const { shopId } = await params;
  const [{ user, shop, membership }, { t, date, price }] = await Promise.all([loadDashboard(shopId), getI18n()]);
  if (!can(membership.role, 'bookings.view_all')) notFound();
  const clients = await listClients(user, shopId);
  return (
    <>
      <h1>{t('Clients')}</h1>
      {clients.length === 0 ? <div className="empty">{t('Clients appear here after their first booking.')}</div> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>{t('Name')}</th><th>{t('Phone')}</th><th className="num">{t('Visits')}</th><th className="num">{t('No-shows')}</th><th>{t('Last visit')}</th><th>{t('Next booking')}</th><th className="num">{t('Spent')}</th></tr></thead>
            <tbody>
              {clients.map((c, i) => (
                <tr key={`${c.name}-${c.phone}-${i}`}>
                  <td className="strong">{c.name}</td>
                  <td><span className="ltr">{c.phone || '—'}</span></td>
                  <td className="num">{c.visits}</td>
                  <td className="num">{c.noShows}</td>
                  <td>{c.lastVisit ? date.day(c.lastVisit, shop.timezone) : '—'}</td>
                  <td>{c.nextVisit ? date.dayTime(c.nextVisit, shop.timezone) : '—'}</td>
                  <td className="num">{price(c.spentCents, shop.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
