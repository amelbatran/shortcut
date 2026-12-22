import Link from 'next/link';
import { searchShopsSchema } from '@shortcut/core';
import { ShopMap } from '@/components/ShopMap';
import { SearchIcon } from '@/components/icons';
import { searchShops } from '@/server/shops';
import { getI18n } from '@/lib/i18n';
import { DAY_FILTERS, SERVICE_FILTERS, exploreHref } from '@/lib/filters';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Map') };
}

export default async function MapPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const parsed = searchShopsSchema.safeParse({ ...sp, limit: 100 });
  const [shops, { t }] = await Promise.all([searchShops(parsed.success ? parsed.data : { limit: 100 }), getI18n()]);
  const q = sp.q ?? '';
  const day = parsed.success ? (parsed.data.available ?? '') : '';
  return (
    <div className="map-page">
      <div className="map-top">
        <form className="search" role="search" action="/map">
          <SearchIcon size={18} />
          <label className="sr-only" htmlFor="mq">{t('Search salons or services')}</label>
          <input id="mq" name="q" defaultValue={q} placeholder={t('Search salons or services')} />
          {day ? <input type="hidden" name="available" value={day} /> : null}
        </form>
        <div className="chips" aria-label={t('When')}>
          {DAY_FILTERS.map((f) => (
            <Link key={f.label} href={exploreHref('/map', sp, { available: f.value })} className={`chip ${day === f.value ? 'on' : ''}`}>{t(f.label)}</Link>
          ))}
        </div>
        <div className="chips" aria-label={t('Filters')}>
          {SERVICE_FILTERS.map((f) => (
            <Link key={f.label} href={exploreHref('/map', sp, { q: f.q })} className={`chip ${q === f.q ? 'on' : ''}`}>{t(f.label)}</Link>
          ))}
        </div>
        {shops.length === 0 ? <p className="card small">{day ? t('No salons have free times then. Try another day.') : t('No salons match that yet.')}</p> : null}
      </div>
      <ShopMap shops={shops} focus={sp.focus} listHref={exploreHref('/', sp, {})} locateHref={exploreHref('/map', sp, { lat: '', lng: '' })} />
    </div>
  );
}
