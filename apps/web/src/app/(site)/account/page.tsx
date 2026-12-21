import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm, Submit } from '@/components/ActionForm';
import { getCurrentUser } from '@/server/session';
import { membershipsOf } from '@/server/access';
import { deleteAccountAction, profileAction, signOutAction } from './actions';

export const metadata = { title: 'Account' };

export default async function Account() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/account');
  const shops = await membershipsOf(user.id);
  return (
    <div className="container narrow page stack" style={{ ['--gap' as string]: '20px' }}>
      <h1>Account</h1>
      <div className="card">
        <ActionForm action={profileAction}>
          <label className="field"><span>Name</span><input className="input" name="name" defaultValue={user.name} required maxLength={80} /></label>
          <label className="field"><span>Email <span className="muted">(optional)</span></span><input className="input" type="email" name="email" defaultValue={user.email ?? ''} /></label>
          <p className="small muted">Phone: {user.phone}</p>
          <label className="check"><input type="checkbox" name="smsOptIn" defaultChecked={user.smsOptIn} />Send me reminder texts before my bookings</label>
          <div><Submit>Save</Submit></div>
        </ActionForm>
      </div>
      <div className="card stack">
        <h2>Your shops</h2>
        {shops.length ? shops.map((m) => (
          <Link key={m.shopId} href={`/dashboard/${m.shopId}`} className="row between">
            <span><span className="strong">{m.shopName}</span> <span className="muted small">· {m.role}</span></span>
            <span className={`badge badge-${m.shopStatus}`}>{m.shopStatus}</span>
          </Link>
        )) : <p className="muted">Own or work at a barbershop? <Link className="link" href="/for-shops">Add it to Shortcut</Link></p>}
        {user.isPlatformAdmin ? <Link className="link" href="/admin">Platform admin</Link> : null}
      </div>
      <form action={signOutAction}><button className="btn btn-ghost btn-block">Sign out</button></form>
      <details className="editor">
        <summary className="strong">Delete my account</summary>
        <div className="body">
          <ActionForm action={deleteAccountAction}>
            <p className="small muted">This cancels your upcoming bookings and removes your name and number. Shops keep anonymous records of past visits.</p>
            <label className="check"><input type="checkbox" name="confirm" required />I understand this cannot be undone</label>
            <div><Submit className="btn btn-danger" pending="Deleting…">Delete account</Submit></div>
          </ActionForm>
        </div>
      </details>
    </div>
  );
}
