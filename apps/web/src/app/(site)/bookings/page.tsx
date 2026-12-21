import Link from 'next/link';
import { redirect } from 'next/navigation';
import { formatPrice } from '@shortcut/core';
import { getCurrentUser } from '@/server/session';
import { listClientBookings } from '@/server/bookings';
import type { BookingView } from '@/server/types';
import { fmt } from '@/lib/time';

export const metadata = { title: 'My bookings' };

const LABEL: Record<string, string> = { pending: 'Waiting for shop', confirmed: 'Confirmed', cancelled: 'Cancelled', declined: 'Declined', completed: 'Completed', no_show: 'Missed' };

function Row({ b }: { b: BookingView }) {
  return (
    <Link href={`/bookings/${b.id}`} className="shop-card">
      <div className="date-tile" style={b.status === 'confirmed' || b.status === 'pending' ? undefined : { background: 'var(--line)', color: 'var(--ink)' }}>
        <small>{fmt.dow(b.startsAt, b.shopTimezone)}</small><b>{fmt.dom(b.startsAt, b.shopTimezone)}</b>
      </div>
      <div className="stack grow" style={{ ['--gap' as string]: '3px' }}>
        <span className="strong">{b.serviceName} with {b.barberName}</span>
        <span className="small muted">{b.shopName} · {fmt.time(b.startsAt, b.shopTimezone)}</span>
        <span><span className={`badge badge-${b.status}`}>{LABEL[b.status]}</span></span>
      </div>
      <span className="strong">{formatPrice(b.priceCents, b.currency)}</span>
    </Link>
  );
}

export default async function MyBookings() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/bookings');
  const { upcoming, past } = await listClientBookings(user);
  return (
    <div className="container narrow page stack" style={{ ['--gap' as string]: '20px' }}>
      <h1>My bookings</h1>
      <section className="stack" style={{ ['--gap' as string]: '10px' }}>
        <h2>Upcoming</h2>
        {upcoming.length ? upcoming.map((b) => <Row key={b.id} b={b} />) : <div className="empty">Nothing booked. <Link className="link" href="/">Find a shop</Link></div>}
      </section>
      {past.length ? (
        <section className="stack" style={{ ['--gap' as string]: '10px' }}>
          <h2>Past</h2>
          {past.map((b) => <Row key={b.id} b={b} />)}
        </section>
      ) : null}
    </div>
  );
}
