'use client';

import Link from 'next/link';
import { initials } from '@shortcut/core';
import type { ShopCard as Card } from '@/server/shops';
import { useI18n } from '@/lib/i18n-client';

export function ShopTile({ name, index = 0, large, imageUrl }: { name: string; index?: number; large?: boolean; imageUrl?: string | null }) {
  if (imageUrl) return <img className={`tile ${large ? 'tile-lg' : ''}`} src={imageUrl} alt="" />;
  return <div className={`tile ${large ? 'tile-lg' : ''} t${index % 3}`} aria-hidden>{initials(name)}</div>;
}

/** The salon's area and how far away it is: "Maadi - 2.4 km". Just the area when we don't know where you are. */
export function whereLabel(shop: Pick<Card, 'addressLine' | 'city' | 'distanceKm'>, t: (k: string, v?: Record<string, string | number>) => string) {
  const parts = shop.addressLine.split(',').map((p) => p.trim()).filter(Boolean);
  const area = parts.length > 1 ? parts[parts.length - 1]! : shop.city;
  const km = shop.distanceKm;
  return km == null ? area : `${area} - ${t('{d} km', { d: km < 10 ? km.toFixed(1) : Math.round(km) })}`;
}

/** A salon as a card in a grid: cover on top, details below. */
export function ShopCard({ shop, index }: { shop: Card; index: number }) {
  const { t, date, price } = useI18n();
  const next = shop.nextFreeAt;
  const isToday = next && date.day(next, shop.timezone) === date.day(new Date(), shop.timezone);
  const where = whereLabel(shop, t);
  const cover = shop.coverUrl ?? shop.logoUrl;
  return (
    <Link href={`/s/${shop.slug}`} className="shop-tile">
      <div className={`shop-tile-cover t${index % 3}`}>
        {cover ? <img src={cover} alt="" loading="lazy" /> : <span aria-hidden>{initials(shop.name)}</span>}
        {shop.rating ? <span className="shop-tile-rating">★ {shop.rating.toFixed(1)}</span> : null}
        {shop.coverUrl && shop.logoUrl ? <img className="shop-tile-logo" src={shop.logoUrl} alt="" loading="lazy" /> : null}
      </div>
      <div className="shop-tile-body">
        <span className="strong shop-tile-name">{shop.name}</span>
        <span className="small muted">{shop.rating ? where : `${t('New')} · ${where}`}</span>
        <span className="small ok-text strong">
          {next ? `${isToday ? t('Today') : date.day(next, shop.timezone)} ${date.time(next, shop.timezone)}` : t('No free times this week')}
        </span>
        {shop.minPriceCents != null ? <span className="small strong">{t('from')} {price(shop.minPriceCents, shop.currency)}</span> : null}
      </div>
    </Link>
  );
}
