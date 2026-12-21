import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Logo } from '@/components/Logo';
import { getCurrentUser } from '@/server/session';
import { membershipsOf } from '@/server/access';

export const metadata = { title: 'Dashboard' };

export default async function DashboardIndex() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/dashboard');
  const shops = await membershipsOf(user.id);
  if (shops.length === 1) redirect(`/dashboard/${shops[0]!.shopId}`);
  return (
    <div className="container narrow page stack">
      <Link href="/"><Logo /></Link>
      <h1>Your shops</h1>
      {shops.length ? shops.map((m) => (
        <Link key={m.shopId} href={`/dashboard/${m.shopId}`} className="shop-card">
          <div className="stack grow" style={{ ['--gap' as string]: '2px' }}>
            <span className="strong">{m.shopName}</span>
            <span className="small muted">{m.role}</span>
          </div>
          <span className={`badge badge-${m.shopStatus}`}>{m.shopStatus}</span>
        </Link>
      )) : <div className="empty">You are not part of a shop yet. <Link className="link" href="/for-shops/signup">List your shop</Link>, or ask your shop owner to invite {user.phone}.</div>}
    </div>
  );
}
