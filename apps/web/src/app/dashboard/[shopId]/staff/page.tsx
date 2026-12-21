import { notFound } from 'next/navigation';
import { can, initials } from '@shortcut/core';
import { ActionForm, Submit } from '@/components/ActionForm';
import { loadDashboard } from '@/server/dashboard';
import { listServices, listStaff, type StaffRow } from '@/server/vendor';
import type { Service } from '@/server/types';
import { inviteAction, removeMemberAction, revokeInviteAction, saveBarberAction } from '../actions';

export const metadata = { title: 'Staff' };

function BarberForm({ shopId, services, b }: { shopId: string; services: Service[]; b?: StaffRow }) {
  return (
    <ActionForm action={saveBarberAction}>
      <input type="hidden" name="shopId" value={shopId} />
      {b ? <input type="hidden" name="barberId" value={b.id} /> : null}
      <label className="field"><span>Name clients see</span><input className="input" name="displayName" required maxLength={60} defaultValue={b?.displayName} /></label>
      <label className="field"><span>Short bio <span className="muted">(optional)</span></span><input className="input" name="bio" maxLength={500} defaultValue={b?.bio} placeholder="Fades and tapers" /></label>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label" style={{ marginBottom: 4 }}>Services they offer</legend>
        <div className="row" style={{ ['--gap' as string]: '4px 16px' }}>
          {services.filter((s) => s.active).map((s) => (
            <label key={s.id} className="check"><input type="checkbox" name="serviceIds" value={s.id} defaultChecked={b ? b.serviceIds.includes(s.id) : true} />{s.name}</label>
          ))}
        </div>
      </fieldset>
      <label className="check"><input type="checkbox" name="active" defaultChecked={b?.active ?? true} />Taking bookings</label>
      <div><Submit>{b ? 'Save' : 'Add barber'}</Submit></div>
    </ActionForm>
  );
}

export default async function Staff({ params }: { params: Promise<{ shopId: string }> }) {
  const { shopId } = await params;
  const { user, membership } = await loadDashboard(shopId);
  if (!can(membership.role, 'staff.manage')) notFound();
  const [{ barbers, members, invites }, services] = await Promise.all([listStaff(user, shopId), listServices(user, shopId)]);
  const unlinked = barbers.filter((b) => !b.userId && !b.invitePending);
  return (
    <div className="stack" style={{ maxWidth: 820, ['--gap' as string]: '24px' }}>
      <h1>Staff</h1>
      <section className="stack" style={{ ['--gap' as string]: '10px' }}>
        <h2>Barbers</h2>
        <p className="small muted">Barbers are the people clients book. Link one to a phone number so they can see their own schedule.</p>
        {barbers.map((b) => (
          <details key={b.id} className="editor">
            <summary>
              <span className="avatar sm dark">{initials(b.displayName)}</span>
              <span className="stack grow" style={{ ['--gap' as string]: '2px' }}>
                <span className="strong">{b.displayName}</span>
                <span className="small muted">{b.phone ? `Signs in as ${b.phone}` : b.invitePending ? 'Invite sent' : 'No login yet'} · {b.serviceIds.length} services</span>
              </span>
              {!b.active ? <span className="badge">not bookable</span> : null}
              <span className="small link">Edit</span>
            </summary>
            <div className="body"><BarberForm shopId={shopId} services={services} b={b} /></div>
          </details>
        ))}
        <details className="editor">
          <summary className="strong">+ Add a barber</summary>
          <div className="body"><BarberForm shopId={shopId} services={services} /></div>
        </details>
      </section>

      <section className="card stack">
        <h2>Invite to the dashboard</h2>
        <p className="small muted">We text them a link. When they sign in with that number they join this shop.</p>
        <ActionForm action={inviteAction}>
          <input type="hidden" name="shopId" value={shopId} />
          <div className="form-grid">
            <label className="field"><span>Mobile number</span><input className="input" type="tel" name="phone" required /></label>
            <label className="field"><span>Role</span>
              <select className="input" name="role" defaultValue="barber">
                <option value="barber">Barber: own schedule only</option>
                <option value="manager">Manager: whole shop, no billing</option>
              </select>
            </label>
            <label className="field"><span>Link to barber profile</span>
              <select className="input" name="barberId" defaultValue="">
                <option value="">None</option>
                {unlinked.map((b) => <option key={b.id} value={b.id}>{b.displayName}</option>)}
              </select>
            </label>
          </div>
          <div><Submit pending="Sending…">Send invite</Submit></div>
        </ActionForm>
      </section>

      <section className="stack" style={{ ['--gap' as string]: '10px' }}>
        <h2>Team logins</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Phone</th><th>Role</th><th /></tr></thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.userId}>
                  <td>{m.name || '—'}</td><td>{m.phone}</td><td>{m.role}</td>
                  <td className="num">
                    {m.role !== 'owner' && m.userId !== user.id && (m.role !== 'manager' || membership.role === 'owner') ? (
                      <form action={removeMemberAction}><input type="hidden" name="shopId" value={shopId} /><input type="hidden" name="userId" value={m.userId} /><button className="btn btn-danger btn-sm">Remove</button></form>
                    ) : null}
                  </td>
                </tr>
              ))}
              {invites.map((i) => (
                <tr key={i.id}>
                  <td className="muted">Invited</td><td>{i.phone}</td><td>{i.role}</td>
                  <td className="num"><form action={revokeInviteAction}><input type="hidden" name="shopId" value={shopId} /><input type="hidden" name="inviteId" value={i.id} /><button className="btn btn-ghost btn-sm">Cancel invite</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
