import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { initials } from '@shortcut/core';
import { ShopTile } from '@/components/ShopCard';
import { BackIcon, HeartIcon, StarIcon } from '@/components/icons';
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
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.shop.name}, ${s.shop.addressLine}, ${s.shop.city}`)}`;

  return (
    <>
      <section className="hero">
        <div className="container narrow stack" style={{ ['--gap' as string]: '16px' }}>
          <div className="row between">
            <Link href="/" className="icon-btn" aria-label={t('Back to shops')} style={{ background: 'var(--ink-2)', borderColor: 'var(--ink-2)', color: '#fff' }}><BackIcon /></Link>
            <form action={toggleFavoriteAction}>
              <input type="hidden" name="shopId" value={s.shop.id} />
              <input type="hidden" name="slug" value={s.shop.slug} />
              <button className="icon-btn" aria-label={isFav ? t('Remove from saved') : t('Save shop')} aria-pressed={isFav} style={{ background: 'var(--ink-2)', borderColor: 'var(--ink-2)', color: '#fff' }}>
                <HeartIcon filled={isFav} />
              </button>
            </form>
          </div>
          <div className="row" style={{ ['--gap' as string]: '14px', flexWrap: 'nowrap' }}>
            <ShopTile name={s.shop.name} index={1} large />
            <div className="stack" style={{ ['--gap' as string]: '4px' }}>
              <h1>{s.shop.name}</h1>
              <span className="small muted">
                {s.rating ? <>★ <span className="strong" style={{ color: '#fff' }}>{s.rating.toFixed(1)}</span> ({tn('{n} reviews', s.reviewCount)})</> : t('New on Shortcut')}
              </span>
            </div>
          </div>
          <div className="stack small muted" style={{ ['--gap' as string]: '4px' }}>
            <a href={maps} target="_blank" rel="noreferrer">{s.shop.addressLine}, {s.shop.city}</a>
            <span>
              {status.open ? <span className="open-now">{t('Open now')}</span> : <span>{t('Closed now')}</span>}
              {status.open && status.closesAt != null ? ` · ${t('until {time}', { time: date.clock(status.closesAt) })}` : ''} · {tn('{n} barbers', s.barbers.length)}
            </span>
          </div>
        </div>
      </section>
      <nav className="tabs" aria-label={t('Shop sections')}>
        <div className="container narrow row" style={{ ['--gap' as string]: '4px', flexWrap: 'nowrap' }}>
          <a href="#services">{t('Services')}</a>
          <a href="#barbers">{t('Barbers')}</a>
          <a href="#reviews">{t('Reviews')}</a>
          <a href="#about">{t('About')}</a>
        </div>
      </nav>
      <div className="container narrow page stack" style={{ ['--gap' as string]: '28px', paddingBottom: 40 }}>
        <section id="services" className="stack" style={{ ['--gap' as string]: '10px' }}>
          <h2>{t('Services')}</h2>
          {s.services.length ? s.services.map((svc) => (
            <div key={svc.id} className="service-row">
              <div className="stack grow" style={{ ['--gap' as string]: '2px' }}>
                <span className="strong">{svc.name}</span>
                <span className="small muted">{duration(svc.durationMin)} · {price(svc.priceCents, s.shop.currency)}</span>
                {svc.description ? <span className="small muted">{svc.description}</span> : null}
              </div>
              <Link className="btn btn-sm" href={`/s/${s.shop.slug}/book?service=${svc.id}`}>{t('Book')}</Link>
            </div>
          )) : <div className="empty">{t('This shop has not added services yet.')}</div>}
        </section>

        <section id="barbers" className="stack" style={{ ['--gap' as string]: '12px' }}>
          <h2>{t('Barbers')}</h2>
          <div className="grid" style={{ ['--min' as string]: '240px', gap: 10 }}>
            {s.barbers.map((b, i) => (
              <Link key={b.id} href={`/s/${s.shop.slug}/book?barber=${b.id}`} className="service-row">
                <span className={`avatar ${i === 0 ? 'dark' : ''}`}>{initials(b.displayName)}</span>
                <span className="stack" style={{ ['--gap' as string]: '2px' }}>
                  <span className="strong">{b.displayName}</span>
                  {b.bio ? <span className="small muted">{b.bio}</span> : null}
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section id="reviews" className="stack" style={{ ['--gap' as string]: '12px' }}>
          <h2>{t('Reviews')}</h2>
          {s.reviews.length ? (
            <div className="card list stack" style={{ ['--gap' as string]: '0' }}>
              {s.reviews.slice(0, 8).map((r) => (
                <div key={r.id} className="stack" style={{ ['--gap' as string]: '4px', padding: '12px 0' }}>
                  <span className="row small" style={{ ['--gap' as string]: '6px' }}>
                    <span className="stars" aria-label={t('{n} out of 5', { n: r.rating })}>{Array.from({ length: r.rating }, (_, i) => <StarIcon key={i} size={13} />)}</span>
                    <bdi className="strong">{r.clientName}</bdi>
                  </span>
                  <p>{r.comment}</p>
                </div>
              ))}
            </div>
          ) : <p className="muted">{t('No written reviews yet.')}</p>}
        </section>

        <section id="about" className="stack" style={{ ['--gap' as string]: '12px' }}>
          <h2>{t('About')}</h2>
          {s.shop.description ? <p>{s.shop.description}</p> : null}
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
          <Link href={`/s/${s.shop.slug}/book`} className="btn btn-primary btn-block">{t('Book an appointment')}</Link>
        </div>
      </div>
    </>
  );
}
