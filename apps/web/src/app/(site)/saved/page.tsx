import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShopCard } from '@/components/ShopCard';
import { getCurrentUser } from '@/server/session';
import { searchShops } from '@/server/shops';
import { favoriteShopIds } from '@/server/social';
import { getI18n } from '@/lib/i18n';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Saved salons') };
}

export default async function Saved() {
  const [user, { t }] = await Promise.all([getCurrentUser(), getI18n()]);
  if (!user) redirect('/login?next=/saved');
  const ids = await favoriteShopIds(user);
  const shops = ids.length ? (await searchShops({ limit: 50 })).filter((s) => ids.includes(s.id)) : [];
  return (
    <div className="container narrow page stack">
      <h1>{t('Saved salons')}</h1>
      {shops.length ? <div className="shop-grid">{shops.map((s, i) => <ShopCard key={s.id} shop={s} index={i} />)}</div> : <div className="empty">{t('Tap the heart on a salon to save it here.')} <Link className="link" href="/">{t('Explore salons')}</Link></div>}
    </div>
  );
}
