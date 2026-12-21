import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { formatDuration, formatPrice, initials } from '@shortcut/core';
import { ShopTile } from '@/components/ShopCard';
import { BackIcon, HeartIcon, StarIcon } from '@/components/icons';
import { AppError } from '@/server/errors';
import { getCurrentUser } from '@/server/session';
import { getStorefront, type Storefront } from '@/server/shops';
import { favoriteShopIds } from '@/server/social';
import { clock, openNow, WEEKDAYS } from '@/lib/time';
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
  const { shop } = await load((await params).slug);
  return { title: shop.name, description: shop.description || `Book at ${shop.name}, ${shop.city}.` };
}

export default async function ShopPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await load(slug);
  const user = await getCurrentUser();
  const isFav = (await favoriteShopIds(user)).includes(s.shop.id);
  const status = openNow(s.hours, s.shop.timezone);
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.shop.name}, ${s.shop.addressLine}, ${s.shop.city}`)}`;

  return (
    <>
      <section className="hero">
        <div className="container narrow stack" style={{ ['--gap' as string]: '16px' }}>
          <div className="row between">
            <Link href="/" className="icon-btn" aria-label="Back to shops" style={{ background: 'var(--ink-2)', borderColor: 'var(--ink-2)', color: '#fff' }}><BackIcon /></Link>
            <form action={toggleFavoriteAction}>
              <input type="hidden" name="shopId" value={s.shop.id} />
              <input type="hidden" name="slug" value={s.shop.slug} />
              <button className="icon-btn" aria-label={isFav ? 'Remove from saved' : 'Save shop'} aria-pressed={isFav} style={{ background: 'var(--ink-2)', borderColor: 'var(--ink-2)', color: '#fff' }}>
                <HeartIcon filled={isFav} />
              </button>
            </form>
          </div>
          <div className="row" style={{ ['--gap' as string]: '14px', flexWrap: 'nowrap' }}>
            <ShopTile name={s.shop.name} index={1} large />
            <div className="stack" style={{ ['--gap' as string]: '4px' }}>
              <h1>{s.shop.name}</h1>
              <span className="small muted">
                {s.rating ? <>★ <span className="strong" style={{ color: '#fff' }}>{s.rating.toFixed(1)}</span> ({s.reviewCount} reviews)</> : 'New on Shortcut'}
              </span>
            </div>
          </div>
          <div className="stack small muted" style={{ ['--gap' as string]: '4px' }}>
            <a href={maps} target="_blank" rel="noreferrer">{s.shop.addressLine}, {s.shop.city}</a>
            <span>
              {status.open ? <span className="open-now">Open now</span> : <span>Closed now</span>}
              {status.open && status.closesAt != null ? ` · until ${clock(status.closesAt)}` : ''} · {s.barbers.length} {s.barbers.length === 1 ? 'barber' : 'barbers'}
            </span>
          </div>
        </div>
      </section>
      <nav className="tabs" aria-label="Shop sections">
        <div className="container narrow row" style={{ ['--gap' as string]: '4px', flexWrap: 'nowrap' }}>
          <a href="#services">Services</a>
          <a href="#barbers">Barbers</a>
          <a href="#reviews">Reviews</a>
          <a href="#about">About</a>
        </div>
      </nav>
      <div className="container narrow page stack" style={{ ['--gap' as string]: '28px', paddingBottom: 40 }}>
        <section id="services" className="stack" style={{ ['--gap' as string]: '10px' }}>
          <h2>Services</h2>
          {s.services.length ? s.services.map((svc) => (
            <div key={svc.id} className="service-row">
              <div className="stack grow" style={{ ['--gap' as string]: '2px' }}>
                <span className="strong">{svc.name}</span>
                <span className="small muted">{formatDuration(svc.durationMin)} · {formatPrice(svc.priceCents, s.shop.currency)}</span>
                {svc.description ? <span className="small muted">{svc.description}</span> : null}
              </div>
              <Link className="btn btn-sm" href={`/s/${s.shop.slug}/book?service=${svc.id}`}>Book</Link>
            </div>
          )) : <div className="empty">This shop has not added services yet.</div>}
        </section>

        <section id="barbers" className="stack" style={{ ['--gap' as string]: '12px' }}>
          <h2>Barbers</h2>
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
          <h2>Reviews</h2>
          {s.reviews.length ? (
            <div className="card list stack" style={{ ['--gap' as string]: '0' }}>
              {s.reviews.slice(0, 8).map((r) => (
                <div key={r.id} className="stack" style={{ ['--gap' as string]: '4px', padding: '12px 0' }}>
                  <span className="row small" style={{ ['--gap' as string]: '6px' }}>
                    <span className="stars" aria-label={`${r.rating} out of 5`}>{Array.from({ length: r.rating }, (_, i) => <StarIcon key={i} size={13} />)}</span>
                    <span className="strong">{r.clientName}</span>
                  </span>
                  <p>{r.comment}</p>
                </div>
              ))}
            </div>
          ) : <p className="muted">No written reviews yet.</p>}
        </section>

        <section id="about" className="stack" style={{ ['--gap' as string]: '12px' }}>
          <h2>About</h2>
          {s.shop.description ? <p>{s.shop.description}</p> : null}
          <div className="card">
            <dl className="dl">
              {WEEKDAYS.map((name, i) => {
                const h = s.hours.find((x) => x.weekday === i + 1);
                return [<dt key={`${name}-t`}>{name}</dt>, <dd key={`${name}-d`}>{h ? `${clock(h.open)} – ${clock(h.close)}` : 'Closed'}</dd>];
              })}
            </dl>
          </div>
          <p className="small muted">Phone: <a className="link" href={`tel:${s.shop.phone}`}>{s.shop.phone}</a></p>
        </section>
      </div>
      <div className="sticky-cta">
        <div className="container narrow">
          <Link href={`/s/${s.shop.slug}/book`} className="btn btn-primary btn-block">Book an appointment</Link>
        </div>
      </div>
    </>
  );
}
