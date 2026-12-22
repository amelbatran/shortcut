import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { initials } from '@shortcut/core';
import { ShopTile } from '@/components/ShopCard';
import { BackIcon, HeartIcon, ScissorsIcon } from '@/components/icons';
import { MapPreview } from '@/components/MapPreview';
import { AppError } from '@/server/errors';
import { getCurrentUser } from '@/server/session';
import { getStorefront, type Storefront } from '@/server/shops';
import { favoriteShopIds } from '@/server/social';
import { openNow } from '@/lib/time';
import { getI18n } from '@/lib/i18n';
import { toggleFavoriteAction } from './actions';

async function load(slug: string): Promise<Storefront> {
  try {
    return await getStorefront(slug);
  } catch (e) {
    if (e instanceof AppError && e.code === 'not_found') notFound();
    throw e;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const [{ shop }, { t }] = await Promise.all([load((await params).slug), getI18n()]);
  return { title: shop.name, description: shop.description || t('Book at {shop}, {city}.', { shop: shop.name, city: shop.city }) };
}

export default async function ShopPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await load(slug);
  const [user, { t, tn, date, price, duration }] = await Promise.all([getCurrentUser(), getI18n()]);
  const isFav = (await favoriteShopIds(user)).includes(s.shop.id);
  const status = openNow(s.hours, s.shop.timezone);

  const book = (q = '') => `/s/${s.shop.slug}/book${q}`;
  const avatarBg = ['dark', 't1', 't2'];

  return (
    <>
      <section className="salon-cover">
        {s.shop.coverUrl ? <img src={s.shop.coverUrl} alt="" /> : null}
        <div className="container narrow">
          <div className="salon-cover-bar">
            <Link href="/" className="glass-btn" aria-label={t('Back to salons')}><BackIcon /></Link>
            <form action={toggleFavoriteAction}>
              <input type="hidden" name="shopId" value={s.shop.id} />
              <input type="hidden" name="slug" value={s.shop.slug} />
              <button className="glass-btn" aria-label={isFav ? t('Remove from saved') : t('Save salon')} aria-pressed={isFav}>
                <HeartIcon filled={isFav} />
              </button>
            </form>
          </div>
          <div className="salon-logo"><ShopTile name={s.shop.name} index={1} imageUrl={s.shop.logoUrl} /></div>
        </div>
      </section>
      <div className="container narrow page stack" style={{ ['--gap' as string]: '28px', paddingTop: 0, paddingBottom: 40 }}>
        <div className="salon-head stack" style={{ ['--gap' as string]: '8px' }}>
          <h1>{s.shop.name}</h1>
          <div className="row small" style={{ ['--gap' as string]: '8px' }}>
            {s.rating ? (
              <Link className="rating-chip" href={`/s/${s.shop.slug}/reviews`}>
                <b>★ {s.rating.toFixed(1)}</b> <u>{tn('{n} reviews', s.reviewCount)}</u>
              </Link>
            ) : <span className="muted">{t('New on Shortcut')}</span>}
            <span className="muted">
              {status.open ? <span className="open-now">{t('Open now')}</span> : <span>{t('Closed now')}</span>}
              {status.open && status.closesAt != null ? ` · ${t('until {time}', { time: date.clock(status.closesAt) })}` : ''} · {tn('{n} stylists', s.barbers.length)}
            </span>
          </div>
        </div>

        {s.shop.description || s.shop.latitude != null ? (
          <section id="about" className="stack" style={{ ['--gap' as string]: '12px' }}>
            <h2>{t('About')}</h2>
            {s.shop.description ? <p>{s.shop.description}</p> : null}
            {s.shop.latitude != null && s.shop.longitude != null ? (
              <div className="stack" style={{ ['--gap' as string]: '6px' }}>
                <MapPreview lat={s.shop.latitude} lng={s.shop.longitude} name={s.shop.name} slug={s.shop.slug} />
                <span className="small muted">{s.shop.addressLine}, {s.shop.city}</span>
              </div>
            ) : <p className="small muted">{s.shop.addressLine}, {s.shop.city}</p>}
          </section>
        ) : null}

        <section id="services" className="stack" style={{ ['--gap' as string]: '12px' }}>
          <h2>{t('Services')}</h2>
          {s.services.length ? (
            <div className="service-grid">
              {s.services.map((svc) => (
                <Link key={svc.id} className="service-card" href={book(`?service=${svc.id}`)} aria-label={`${svc.name}, ${duration(svc.durationMin)}, ${price(svc.priceCents, s.shop.currency)}. ${t('Book')}`}>
                  <span className="service-card-img">{svc.imageUrl ? <img src={svc.imageUrl} alt="" loading="lazy" /> : <ScissorsIcon size={26} />}</span>
                  <span className="service-card-body">
                    <span className="name">{svc.name}</span>
                    <span className="small muted">{duration(svc.durationMin)}</span>
                    <span className="small strong" style={{ color: 'var(--maroon)' }}>{price(svc.priceCents, s.shop.currency)}</span>
                  </span>
                </Link>
              ))}
            </div>
          ) : <div className="empty">{t('This salon has not added services yet.')}</div>}
        </section>

        {s.barbers.length ? (
          <section id="team" className="stack" style={{ ['--gap' as string]: '12px' }}>
            <h2>{t('Team')}</h2>
            <div className="carousel">
              {s.barbers.map((b, i) => (
                <Link key={b.id} href={book(`?barber=${b.id}`)} className="team-card" aria-label={t('Book with {barber}', { barber: b.displayName })}>
                  <span className={`avatar tile-avatar ${avatarBg[i % 3]}`}>{initials(b.displayName)}</span>
                  <bdi className="strong">{b.displayName}</bdi>
                  <span className="small muted">{tn('{n} services', b.serviceIds.length)}</span>
                  <span className="book">{t('Book')}</span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <section id="hours" className="stack" style={{ ['--gap' as string]: '12px' }}>
          <h2>{t('Hours')}</h2>
          <div className="card">
            <dl className="dl">
              {[1, 2, 3, 4, 5, 6, 7].map((wd) => {
                const h = s.hours.find((x) => x.weekday === wd);
                return [<dt key={`${wd}-t`}>{date.weekday(wd)}</dt>, <dd key={`${wd}-d`}>{h ? `${date.clock(h.open)} – ${date.clock(h.close)}` : t('Closed')}</dd>];
              })}
            </dl>
          </div>
          <p className="small muted">{t('Phone')}: <a className="link ltr" href={`tel:${s.shop.phone}`}>{s.shop.phone}</a></p>
        </section>
      </div>
      <div className="sticky-cta">
        <div className="container narrow">
          <Link href={book()} className="btn btn-primary btn-block">{t('Book an appointment')}</Link>
        </div>
      </div>
    </>
  );
}
