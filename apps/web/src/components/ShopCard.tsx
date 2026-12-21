import Link from 'next/link';
import { formatDistance, formatPrice, initials } from '@shortcut/core';
import type { ShopCard as Card } from '@/server/shops';
import { fmt } from '@/lib/time';
import { StarIcon } from './icons';

export function ShopTile({ name, index = 0, large }: { name: string; index?: number; large?: boolean }) {
  return <div className={`tile ${large ? 'tile-lg' : ''} t${index % 3}`} aria-hidden>{initials(name)}</div>;
}

export function ShopCard({ shop, index }: { shop: Card; index: number }) {
  const next = shop.nextFreeAt;
  const isToday = next && fmt.day(next, shop.timezone) === fmt.day(new Date(), shop.timezone);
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
            <span>New</span>
          )}
          <span>· {shop.distanceKm != null ? formatDistance(shop.distanceKm) : shop.city}</span>
        </span>
        <span className="small ok-text">
          {next ? `Next free: ${isToday ? 'Today' : fmt.day(next, shop.timezone)} ${fmt.time(next, shop.timezone)}` : 'No free times this week'}
        </span>
      </div>
      {shop.minPriceCents != null ? (
        <span className="small muted" style={{ textAlign: 'right' }}>
          from<br />
          <span className="strong" style={{ fontSize: 16, color: 'var(--ink)' }}>{formatPrice(shop.minPriceCents, shop.currency)}</span>
        </span>
      ) : null}
    </Link>
  );
}
