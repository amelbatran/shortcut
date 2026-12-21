'use client';

import Link from 'next/link';
import { initials } from '@shortcut/core';
import type { ShopCard as Card } from '@/server/shops';
import { useI18n } from '@/lib/i18n-client';
import { StarIcon } from './icons';

export function ShopTile({ name, index = 0, large }: { name: string; index?: number; large?: boolean }) {
  return <div className={`tile ${large ? 'tile-lg' : ''} t${index % 3}`} aria-hidden>{initials(name)}</div>;
}

export function ShopCard({ shop, index }: { shop: Card; index: number }) {
  const { t, date, price } = useI18n();
  const next = shop.nextFreeAt;
  const isToday = next && date.day(next, shop.timezone) === date.day(new Date(), shop.timezone);
  const km = shop.distanceKm;
  return (
    <Link href={`/s/${shop.slug}`} className="shop-card">
      <ShopTile name={shop.name} index={index} />
      <div className="stack grow" style={{ ['--gap' as string]: '3px' }}>
        <span className="strong" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{shop.name}</span>
        <span className="row small muted" style={{ ['--gap' as string]: '6px' }}>
          {shop.rating ? (
            <>
              <StarIcon /> <span className="strong" style={{ color: 'var(--ink)' }}>{shop.rating.toFixed(1)}</span> ({shop.reviewCount})
            </>
          ) : (
            <span>{t('New')}</span>
          )}
          <span>· {km != null ? t('{d} km', { d: km < 10 ? km.toFixed(1) : Math.round(km) }) : shop.city}</span>
        </span>
        <span className="small ok-text">
          {next
            ? t('Next free: {day} {time}', { day: isToday ? t('Today') : date.day(next, shop.timezone), time: date.time(next, shop.timezone) })
            : t('No free times this week')}
        </span>
      </div>
      {shop.minPriceCents != null ? (
        <span className="small muted" style={{ textAlign: 'end' }}>
          {t('from')}<br />
          <span className="strong" style={{ fontSize: 16, color: 'var(--ink)' }}>{price(shop.minPriceCents, shop.currency)}</span>
        </span>
      ) : null}
    </Link>
  );
}
