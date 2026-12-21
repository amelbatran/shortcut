import Link from 'next/link';
import { CalendarIcon, ClockIcon, UserIcon } from '@/components/icons';
import { getI18n } from '@/lib/i18n';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Shortcut for barbershops') };
}

const POINTS = [
  { icon: <CalendarIcon />, title: 'One calendar for the whole shop', body: 'Every barber in a column. Online bookings, walk-ins and phone bookings in one place, with no double bookings.' },
  { icon: <ClockIcon />, title: 'Fewer no-shows', body: 'Clients get a text when they book, 24 hours before and 2 hours before. They can move or cancel online inside your notice window.' },
  { icon: <UserIcon />, title: 'Your team, your rules', body: 'Invite barbers and managers. Barbers see their own schedule; owners see everything. Set your own hours, prices and cancellation policy.' },
];

export default async function ForShops() {
  const { t } = await getI18n();
  return (
    <>
      <section className="hero">
        <div className="container narrow stack" style={{ ['--gap' as string]: '16px', padding: '24px 20px 12px' }}>
          <span className="eyebrow" style={{ color: 'var(--muted-on-ink)' }}>{t('Shortcut for shops')}</span>
          <h1 style={{ fontSize: 'clamp(30px, 5vw, 44px)' }}>{t('Fill your chairs. Skip the DMs.')}</h1>
          <p className="muted">{t('Put your shop on Shortcut and let clients book real free times in seconds, from your own booking link or the Shortcut app.')}</p>
          <div className="row"><Link className="btn btn-primary" href="/for-shops/signup">{t('List your shop')}</Link></div>
        </div>
      </section>
      <div className="container narrow page stack" style={{ ['--gap' as string]: '14px' }}>
        {POINTS.map((p) => (
          <div key={p.title} className="card row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap', ['--gap' as string]: '14px' }}>
            <span className="avatar dark" style={{ width: 44, height: 44 }}>{p.icon}</span>
            <div className="stack" style={{ ['--gap' as string]: '4px' }}><h3>{t(p.title)}</h3><p className="muted">{t(p.body)}</p></div>
          </div>
        ))}
        <div className="card stack">
          <h2>{t('How it works')}</h2>
          <ol className="stack muted" style={{ margin: 0, paddingInlineStart: 20, ['--gap' as string]: '6px' }}>
            <li>{t("Sign up with your phone number and add your shop's details.")}</li>
            <li>{t('We check and approve new shops by hand, usually the same day.')}</li>
            <li>{t('Add your services, prices and hours, and invite your barbers.')}</li>
            <li>{t('Share your booking link:')} <span className="strong ltr">shortcut.app/b/your-shop</span></li>
          </ol>
          <p className="small muted">{t('Free for your first 3 months, then a flat monthly fee. No commission on bookings. Clients pay at the shop.')}</p>
          <Link className="btn btn-dark" href="/for-shops/signup">{t('Get started')}</Link>
        </div>
      </div>
    </>
  );
}
