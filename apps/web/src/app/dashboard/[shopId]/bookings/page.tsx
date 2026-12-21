import Link from 'next/link';
import { loadDashboard } from '@/server/dashboard';
import { listShopBookings } from '@/server/bookings';
import { getI18n } from '@/lib/i18n';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Bookings') };
}

const VIEWS = { upcoming: 'Upcoming', pending: 'Requests', past: 'Past 30 days' } as const;

export default async function Bookings({ params, searchParams }: { params: Promise<{ shopId: string }>; searchParams: Promise<{ view?: string }> }) {
  const [{ shopId }, sp] = await Promise.all([params, searchParams]);
  const [{ user, shop }, { t, date, price }] = await Promise.all([loadDashboard(shopId), getI18n()]);
  const view = (sp.view && sp.view in VIEWS ? sp.view : 'upcoming') as keyof typeof VIEWS;
  const now = new Date();
  const list =
    view === 'past'
      ? (await listShopBookings(user, shopId, { from: new Date(now.getTime() - 30 * 86_400_000), to: now })).reverse()
      : await listShopBookings(user, shopId, { from: now, to: new Date(now.getTime() + 120 * 86_400_000), status: view === 'pending' ? ['pending'] : ['pending', 'confirmed'] });
  return (
    <>
      <h1>{t('Bookings')}</h1>
      <div className="chips">
        {Object.entries(VIEWS).map(([k, label]) => <Link key={k} href={`?view=${k}`} className={`chip ${k === view ? 'on' : ''}`}>{t(label)}</Link>)}
      </div>
      {list.length === 0 ? <div className="empty">{t('Nothing here.')}</div> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>{t('When')}</th><th>{t('Client')}</th><th>{t('Service')}</th><th>{t('Barber')}</th><th>{t('Source')}</th><th>{t('Status')}</th><th className="num">{t('Price')}</th></tr></thead>
            <tbody>
              {list.map((b) => (
                <tr key={b.id}>
                  <td><Link className="link" href={`/dashboard/${shopId}/bookings/${b.id}`}>{date.dayTime(b.startsAt, shop.timezone)}</Link></td>
                  <td>{b.clientName || '—'}<br /><span className="tiny muted ltr">{b.clientPhone}</span></td>
                  <td>{b.serviceName}</td>
                  <td>{b.barberName}</td>
                  <td className="small">{t(b.source.replace('_', '-'))}</td>
                  <td><span className={`badge badge-${b.status}`}>{b.paymentStatus === 'awaiting' ? t('Awaiting payment') : t(b.status)}</span>{b.paidCents > 0 ? <span className="tiny muted"> · {t('paid online')}</span> : null}</td>
                  <td className="num">{price(b.priceCents, b.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
