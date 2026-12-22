import Link from 'next/link';
import { getCurrentUser } from '@/server/session';
import { membershipsOf } from '@/server/access';
import { Logo } from './Logo';
import { NavLink } from './NavLinks';
import { CalendarIcon, CompassIcon, HeartIcon, UserIcon } from './icons';
import { LangSwitch } from './LangSwitch';
import { SignOutButton } from './SignOutButton';
import { getI18n } from '@/lib/i18n';

export async function SiteHeader() {
  const [user, { t }] = await Promise.all([getCurrentUser(), getI18n()]);
  const isStaff = user ? (await membershipsOf(user.id)).length > 0 : false;
  return (
    <>
      <header className="site-header">
        <div className="container">
          <Link href="/" aria-label={t('Shortcut home')}><Logo /></Link>
          <nav className="nav" aria-label={t('Main')}>
            <NavLink href="/" exact className="hide-sm">{t('Explore')}</NavLink>
            <NavLink href="/bookings" className="hide-sm">{t('My bookings')}</NavLink>
            {isStaff ? <NavLink href="/dashboard">{t('Dashboard')}</NavLink> : <NavLink href="/for-shops" className="hide-sm">{t('For salons')}</NavLink>}
            {user?.isPlatformAdmin ? <NavLink href="/admin" className="hide-sm">{t('Admin')}</NavLink> : null}
            {user ? <NavLink href="/account" className="hide-sm">{user.name.split(' ')[0] || t('Account')}</NavLink> : <Link className="btn btn-sm btn-dark" href="/login">{t('Sign in')}</Link>}
            <LangSwitch />
            {user ? <SignOutButton className="btn btn-sm btn-ghost hide-sm" /> : null}
          </nav>
        </div>
      </header>
      <nav className="tabbar" aria-label={t('Main')}>
        <NavLink href="/" exact><CompassIcon size={22} />{t('Explore')}</NavLink>
        <NavLink href="/bookings"><CalendarIcon size={22} />{t('Bookings')}</NavLink>
        <NavLink href="/saved"><HeartIcon size={22} />{t('Saved')}</NavLink>
        <NavLink href="/account"><UserIcon size={22} />{t('Profile')}</NavLink>
      </nav>
    </>
  );
}
