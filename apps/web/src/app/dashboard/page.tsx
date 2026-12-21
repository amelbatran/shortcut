import { SignOutButton } from '@/components/SignOutButton';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Logo } from '@/components/Logo';
import { LangSwitch } from '@/components/LangSwitch';
import { getCurrentUser } from '@/server/session';
import { membershipsOf } from '@/server/access';
import { getI18n } from '@/lib/i18n';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Dashboard') };
}

export default async function DashboardIndex() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/dashboard');
  const { t } = await getI18n();
  const shops = await membershipsOf(user.id);
  if (shops.length === 1) redirect(`/dashboard/${shops[0]!.shopId}`);
  return (
    <div className="container narrow page stack">
      <div className="row between"><Link href="/"><Logo /></Link><div className="row"><LangSwitch /><SignOutButton /></div></div>
      <h1>{t('Your shops')}</h1>
      {shops.length ? shops.map((m) => (
        <Link key={m.shopId} href={`/dashboard/${m.shopId}`} className="shop-card">
          <div className="stack grow" style={{ ['--gap' as string]: '2px' }}>
            <span className="strong">{m.shopName}</span>
            <span className="small muted">{t(m.role)}</span>
          </div>
          <span className={`badge badge-${m.shopStatus}`}>{t(m.shopStatus)}</span>
        </Link>
      )) : (
        <div className="empty">
          {t('You are not part of a shop yet.')} <Link className="link" href="/for-shops/signup">{t('List your shop')}</Link>
          {' '}{t('or ask your shop owner to invite')} <span className="ltr">{user.phone}</span>.
        </div>
      )}
    </div>
  );
}
