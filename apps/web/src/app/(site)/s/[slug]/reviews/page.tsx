import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BackIcon, StarIcon } from '@/components/icons';
import { AppError } from '@/server/errors';
import { getStorefront } from '@/server/shops';
import { getI18n } from '@/lib/i18n';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { t } = await getI18n();
  try {
    return { title: `${t('Reviews')} · ${(await getStorefront((await params).slug)).shop.name}` };
  } catch {
    return { title: t('Reviews') };
  }
}

/** A salon's reviews, opened from the star rating on its page. */
export default async function Reviews({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [{ t, tn }, s] = await Promise.all([
    getI18n(),
    getStorefront(slug).catch((e) => {
      if (e instanceof AppError && e.code === 'not_found') notFound();
      throw e;
    }),
  ]);
  return (
    <div className="container narrow page stack" style={{ ['--gap' as string]: '16px' }}>
      <Link href={`/s/${s.shop.slug}`} className="row small link" style={{ ['--gap' as string]: '6px' }}><BackIcon size={16} /> {s.shop.name}</Link>
      <h1>{t('Reviews')}</h1>
      {s.rating ? (
        <p className="row" style={{ ['--gap' as string]: '10px' }}>
          <span style={{ fontSize: 32, fontWeight: 800 }}>★ {s.rating.toFixed(1)}</span>
          <span className="muted">{tn('{n} reviews', s.reviewCount)}</span>
        </p>
      ) : null}
      {s.reviews.length ? (
        <div className="stack" style={{ ['--gap' as string]: '10px' }}>
          {s.reviews.map((r) => (
            <div key={r.id} className="card stack" style={{ ['--gap' as string]: '4px' }}>
              <span className="row small" style={{ ['--gap' as string]: '6px' }}>
                <span className="stars" aria-label={t('{n} out of 5', { n: r.rating })}>{Array.from({ length: r.rating }, (_, i) => <StarIcon key={i} size={13} />)}</span>
                <bdi className="strong">{r.clientName}</bdi>
              </span>
              <p>{r.comment}</p>
            </div>
          ))}
        </div>
      ) : <p className="muted">{t('No written reviews yet.')}</p>}
    </div>
  );
}
