import Link from 'next/link';
import { searchShopsSchema } from '@shortcut/core';
import { ShopCard } from '@/components/ShopCard';
import { NearMe } from '@/components/NearMe';
import { MapIcon, SearchIcon } from '@/components/icons';
import { getCurrentUser } from '@/server/session';
import { listClientBookings } from '@/server/bookings';
import { searchShops } from '@/server/shops';
import { getI18n } from '@/lib/i18n';
import { DAY_FILTERS, SERVICE_FILTERS, exploreHref } from '@/lib/filters';

export const dynamic = 'force-dynamic';

export default async function Explore({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const parsed = searchShopsSchema.safeParse({ ...sp, limit: 30 });
  const input = parsed.success ? parsed.data : { limit: 30 };
  const [user, shops, { t, tn, date }] = await Promise.all([getCurrentUser(), searchShops(input), getI18n()]);
  const next = user ? (await listClientBookings(user)).upcoming[0] : undefined;
  const q = sp.q ?? '';
  const day = parsed.success ? (parsed.data.available ?? '') : '';
  const near = Boolean(sp.lat && sp.lng);

  return (
    <div className="container narrow page stack" style={{ ['--gap' as string]: '18px' }}>
      {next ? (
        <Link href={`/bookings/${next.id}`} className="card-ink row" style={{ ['--gap' as string]: '14px', flexWrap: 'nowrap' }}>
          <div className="date-tile"><small>{date.dow(next.startsAt, next.shopTimezone)}</small><b>{date.dom(next.startsAt, next.shopTimezone)}</b></div>
          <div className="stack" style={{ ['--gap' as string]: '3px' }}>
            <span className="small muted">{t('Your next booking')} · {date.time(next.startsAt, next.shopTimezone)}{next.status === 'pending' ? ` · ${t('waiting for the salon')}` : ''}</span>
            <span className="strong">{t('{service} with {barber}', { service: next.serviceName, barber: next.barberName })}</span>
            <span className="small muted">{next.shopName}</span>
          </div>
        </Link>
      ) : null}

      <h1>{t('Book your next visit')}</h1>
      <form className="search" role="search" action="/">
        <SearchIcon size={18} />
        <label className="sr-only" htmlFor="q">{t('Search salons or services')}</label>
        <input id="q" name="q" defaultValue={q} placeholder={t('Search salons or services')} />
        {day ? <input type="hidden" name="available" value={day} /> : null}
        {sp.lat ? <input type="hidden" name="lat" value={sp.lat} /> : null}
        {sp.lng ? <input type="hidden" name="lng" value={sp.lng} /> : null}
      </form>
      <div className="stack" style={{ ['--gap' as string]: '8px' }}>
        <div className="chips" aria-label={t('When')}>
          {DAY_FILTERS.map((f) => (
            <Link key={f.label} href={exploreHref('/', sp, { available: f.value })} className={`chip ${day === f.value ? 'on' : ''}`} aria-current={day === f.value ? 'true' : undefined}>{t(f.label)}</Link>
          ))}
        </div>
        <div className="chips" aria-label={t('Filters')}>
          {SERVICE_FILTERS.map((f) => (
            <Link key={f.label} href={exploreHref('/', sp, { q: f.q })} className={`chip ${q === f.q ? 'on' : ''}`} aria-current={q === f.q ? 'true' : undefined}>{t(f.label)}</Link>
          ))}
          <NearMe active={near} q={q} />
        </div>
      </div>

      <div className="row between">
        <h2>{q ? t('Salons for "{query}"', { query: q }) : t('Salons near you')}</h2>
        <Link className="btn btn-ghost btn-sm row" style={{ ['--gap' as string]: '6px' }} href={exploreHref('/map', sp, {})}><MapIcon /> {t('Map')}</Link>
      </div>
      {shops.length ? (
        <>
          <span className="small muted" style={{ marginTop: -10 }}>{tn('{n} found', shops.length)}</span>
          <div className="shop-grid">
            {shops.map((s, i) => <ShopCard key={s.id} shop={s} index={i} />)}
          </div>
        </>
      ) : (
        <div className="empty">
          {day ? t('No salons have free times then. Try another day.') : t('No salons match that yet.')} <Link className="link" href="/">{t('Show all')}</Link>
        </div>
      )}
      <p className="small muted center" style={{ marginTop: 24 }}>
        {t('Own a barbershop or salon?')} <Link className="link" href="/for-shops">{t('List it on Shortcut')}</Link>
      </p>
    </div>
  );
}
