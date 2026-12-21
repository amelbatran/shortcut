import Link from 'next/link';
import { searchShopsSchema } from '@shortcut/core';
import { ShopCard } from '@/components/ShopCard';
import { NearMe } from '@/components/NearMe';
import { SearchIcon } from '@/components/icons';
import { getCurrentUser } from '@/server/session';
import { listClientBookings } from '@/server/bookings';
import { searchShops } from '@/server/shops';
import { getI18n } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

/** The "cheap" filter: under 200 EGP. */
const UNDER = 20_000;

const FILTERS = [
  { label: 'All', q: '' },
  { label: 'Fade', q: 'fade' },
  { label: 'Beard', q: 'beard' },
  { label: 'Shave', q: 'shave' },
  { label: 'Kids', q: 'kids' },
];

export default async function Explore({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const parsed = searchShopsSchema.safeParse({ ...sp, limit: 30 });
  const input = parsed.success ? parsed.data : { limit: 30 };
  const [user, shops, { t, tn, date, price }] = await Promise.all([getCurrentUser(), searchShops(input), getI18n()]);
  const next = user ? (await listClientBookings(user)).upcoming[0] : undefined;
  const q = sp.q ?? '';
  const near = sp.lat && sp.lng ? `&lat=${sp.lat}&lng=${sp.lng}` : '';
  const maxPrice = sp.maxPriceCents;

  return (
    <div className="container narrow page stack" style={{ ['--gap' as string]: '18px' }}>
      <h1>{t('Book your next cut')}</h1>
      <form className="search" role="search" action="/">
        <SearchIcon size={18} />
        <label className="sr-only" htmlFor="q">{t('Search shops or services')}</label>
        <input id="q" name="q" defaultValue={q} placeholder={t('Search shops or services')} />
        {sp.lat ? <input type="hidden" name="lat" value={sp.lat} /> : null}
        {sp.lng ? <input type="hidden" name="lng" value={sp.lng} /> : null}
      </form>
      <div className="chips" aria-label={t('Filters')}>
        {FILTERS.map((f) => (
          <Link key={f.label} href={`/?q=${f.q}${near}`} className={`chip ${q === f.q && !maxPrice ? 'on' : ''}`}>{t(f.label)}</Link>
        ))}
        <Link href={`/?q=${q}${near}&maxPriceCents=${UNDER}`} className={`chip ${maxPrice === String(UNDER) ? 'on' : ''}`}>{t('Under {price}', { price: price(UNDER, 'EGP') })}</Link>
        <NearMe active={Boolean(near)} q={q} />
      </div>

      {next ? (
        <Link href={`/bookings/${next.id}`} className="card-ink row" style={{ ['--gap' as string]: '14px', flexWrap: 'nowrap' }}>
          <div className="date-tile"><small>{date.dow(next.startsAt, next.shopTimezone)}</small><b>{date.dom(next.startsAt, next.shopTimezone)}</b></div>
          <div className="stack" style={{ ['--gap' as string]: '3px' }}>
            <span className="small muted">{t('Your next booking')} · {date.time(next.startsAt, next.shopTimezone)}{next.status === 'pending' ? ` · ${t('waiting for the shop')}` : ''}</span>
            <span className="strong">{t('{service} with {barber}', { service: next.serviceName, barber: next.barberName })}</span>
            <span className="small muted">{next.shopName}</span>
          </div>
        </Link>
      ) : null}

      <div className="row between">
        <h2>{q ? t('Shops for "{q}"', { q }) : near ? t('Shops near you') : t('Shops')}</h2>
        <span className="small muted">{tn('{n} found', shops.length)}</span>
      </div>
      {shops.length ? (
        <div className="stack" style={{ ['--gap' as string]: '10px' }}>
          {shops.map((s, i) => <ShopCard key={s.id} shop={s} index={i} />)}
        </div>
      ) : (
        <div className="empty">{t('No shops match that yet.')} <Link className="link" href="/">{t('Show all shops')}</Link></div>
      )}
      <p className="small muted center" style={{ marginTop: 24 }}>
        {t('Own a barbershop?')} <Link className="link" href="/for-shops">{t('List it on Shortcut')}</Link>
      </p>
    </div>
  );
}
