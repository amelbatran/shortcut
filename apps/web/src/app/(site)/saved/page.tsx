import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShopCard } from '@/components/ShopCard';
import { getCurrentUser } from '@/server/session';
import { searchShops } from '@/server/shops';
import { favoriteShopIds } from '@/server/social';

export const metadata = { title: 'Saved shops' };

export default async function Saved() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/saved');
  const ids = await favoriteShopIds(user);
  const shops = ids.length ? (await searchShops({ limit: 50 })).filter((s) => ids.includes(s.id)) : [];
  return (
    <div className="container narrow page stack">
      <h1>Saved shops</h1>
      {shops.length ? shops.map((s, i) => <ShopCard key={s.id} shop={s} index={i} />) : <div className="empty">Tap the heart on a shop to save it here. <Link className="link" href="/">Explore shops</Link></div>}
    </div>
  );
}
