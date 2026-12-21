import Link from 'next/link';
import { getCurrentUser } from '@/server/session';
import { membershipsOf } from '@/server/access';
import { Logo } from './Logo';
import { NavLink } from './NavLinks';
import { CalendarIcon, CompassIcon, HeartIcon, UserIcon } from './icons';

export async function SiteHeader() {
  const user = await getCurrentUser();
  const isStaff = user ? (await membershipsOf(user.id)).length > 0 : false;
  return (
    <>
      <header className="site-header">
        <div className="container">
          <Link href="/" aria-label="Shortcut home"><Logo /></Link>
          <nav className="nav" aria-label="Main">
            <NavLink href="/" exact className="hide-sm">Explore</NavLink>
            <NavLink href="/bookings" className="hide-sm">My bookings</NavLink>
            {isStaff ? <NavLink href="/dashboard">Dashboard</NavLink> : <NavLink href="/for-shops" className="hide-sm">For shops</NavLink>}
            {user?.isPlatformAdmin ? <NavLink href="/admin" className="hide-sm">Admin</NavLink> : null}
            {user ? <NavLink href="/account" className="hide-sm">{user.name.split(' ')[0] || 'Account'}</NavLink> : <Link className="btn btn-sm btn-dark" href="/login">Sign in</Link>}
          </nav>
        </div>
      </header>
      <nav className="tabbar" aria-label="Main">
        <NavLink href="/" exact><CompassIcon size={22} />Explore</NavLink>
        <NavLink href="/bookings"><CalendarIcon size={22} />Bookings</NavLink>
        <NavLink href="/saved"><HeartIcon size={22} />Saved</NavLink>
        <NavLink href="/account"><UserIcon size={22} />Profile</NavLink>
      </nav>
    </>
  );
}
