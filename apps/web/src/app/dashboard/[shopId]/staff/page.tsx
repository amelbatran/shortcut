import { notFound } from 'next/navigation';
import { can, initials, type I18n } from '@shortcut/core';
import { getI18n } from '@/lib/i18n';
import { ActionForm, Submit } from '@/components/ActionForm';
import { loadDashboard } from '@/server/dashboard';
import { listServices, listStaff, type StaffRow } from '@/server/vendor';
import type { Service } from '@/server/types';
import { inviteAction, removeMemberAction, revokeInviteAction, saveBarberAction } from '../actions';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Staff') };
}

function BarberForm({ shopId, services, b, t }: { shopId: string; services: Service[]; b?: StaffRow; t: I18n['t'] }) {
  return (
    <ActionForm action={saveBarberAction}>
      <input type="hidden" name="shopId" value={shopId} />
      {b ? <input type="hidden" name="barberId" value={b.id} /> : null}
      <label className="field"><span>{t('Name clients see')}</span><input className="input" name="displayName" required maxLength={60} defaultValue={b?.displayName} /></label>
      <label className="field"><span>{t('Short bio')} <span className="muted">({t('optional')})</span></span><input className="input" name="bio" maxLength={500} defaultValue={b?.bio} placeholder={t('Fades and tapers')} /></label>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label" style={{ marginBottom: 4 }}>{t('Services they offer')}</legend>
        <div className="row" style={{ ['--gap' as string]: '4px 16px' }}>
          {services.filter((s) => s.active).map((s) => (
            <label key={s.id} className="check"><input type="checkbox" name="serviceIds" value={s.id} defaultChecked={b ? b.serviceIds.includes(s.id) : true} />{s.name}</label>
          ))}
        </div>
      </fieldset>
      <label className="check"><input type="checkbox" name="active" defaultChecked={b?.active ?? true} />{t('Taking bookings')}</label>
      <div><Submit>{b ? t('Save') : t('Add barber')}</Submit></div>
    </ActionForm>
  );
}

export default async function Staff({ params }: { params: Promise<{ shopId: string }> }) {
  const { shopId } = await params;
  const [{ user, membership }, { t, tn }] = await Promise.all([loadDashboard(shopId), getI18n()]);
  if (!can(membership.role, 'staff.manage')) notFound();
  const [{ barbers, members, invites }, services] = await Promise.all([listStaff(user, shopId), listServices(user, shopId)]);
  const unlinked = barbers.filter((b) => !b.userId && !b.invitePending);
  return (
    <div className="stack" style={{ maxWidth: 820, ['--gap' as string]: '24px' }}>
      <h1>{t('Staff')}</h1>
      <section className="stack" style={{ ['--gap' as string]: '10px' }}>
        <h2>{t('Barbers')}</h2>
        <p className="small muted">{t('Barbers are the people clients book. Link one to a phone number so they can see their own schedule.')}</p>
        {barbers.map((b) => (
          <details key={b.id} className="editor">
            <summary>
              <span className="avatar sm dark">{initials(b.displayName)}</span>
              <span className="stack grow" style={{ ['--gap' as string]: '2px' }}>
                <span className="strong">{b.displayName}</span>
                <span className="small muted">{b.phone ? <>{t('Signs in as')} <span className="ltr">{b.phone}</span></> : b.invitePending ? t('Invite sent') : t('No login yet')} · {tn('{n} services', b.serviceIds.length)}</span>
              </span>
              {!b.active ? <span className="badge">{t('not bookable')}</span> : null}
              <span className="small link">{t('Edit')}</span>
            </summary>
            <div className="body"><BarberForm shopId={shopId} services={services} b={b} t={t} /></div>
          </details>
        ))}
        <details className="editor">
          <summary className="strong">+ {t('Add a barber')}</summary>
          <div className="body"><BarberForm shopId={shopId} services={services} t={t} /></div>
        </details>
      </section>

      <section className="card stack">
        <h2>{t('Invite to the dashboard')}</h2>
        <p className="small muted">{t('We text them a link. When they sign in with that number they join this shop.')}</p>
        <ActionForm action={inviteAction}>
          <input type="hidden" name="shopId" value={shopId} />
          <div className="form-grid">
            <label className="field"><span>{t('Mobile number')}</span><input className="input" type="tel" name="phone" required dir="ltr" placeholder="010 1234 5678" /></label>
            <label className="field"><span>{t('Role')}</span>
              <select className="input" name="role" defaultValue="barber">
                <option value="barber">{t('Barber: own schedule only')}</option>
                <option value="manager">{t('Manager: whole shop, no billing')}</option>
              </select>
            </label>
            <label className="field"><span>{t('Link to barber profile')}</span>
              <select className="input" name="barberId" defaultValue="">
                <option value="">{t('None')}</option>
                {unlinked.map((b) => <option key={b.id} value={b.id}>{b.displayName}</option>)}
              </select>
            </label>
          </div>
          <div><Submit pending={t('Sending…')}>{t('Send invite')}</Submit></div>
        </ActionForm>
      </section>

      <section className="stack" style={{ ['--gap' as string]: '10px' }}>
        <h2>{t('Team logins')}</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>{t('Name')}</th><th>{t('Phone')}</th><th>{t('Role')}</th><th /></tr></thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.userId}>
                  <td>{m.name || '—'}</td><td><span className="ltr">{m.phone}</span></td><td>{t(m.role)}</td>
                  <td className="num">
                    {m.role !== 'owner' && m.userId !== user.id && (m.role !== 'manager' || membership.role === 'owner') ? (
                      <form action={removeMemberAction}><input type="hidden" name="shopId" value={shopId} /><input type="hidden" name="userId" value={m.userId} /><button className="btn btn-danger btn-sm">{t('Remove')}</button></form>
                    ) : null}
                  </td>
                </tr>
              ))}
              {invites.map((i) => (
                <tr key={i.id}>
                  <td className="muted">{t('Invited')}</td><td><span className="ltr">{i.phone}</span>{i.lastError ? <p className="tiny" style={{ color: 'var(--accent-text)', margin: '4px 0 0' }}>{t(i.lastError)}</p> : null}</td><td>{t(i.role)}</td>
                  <td className="num"><form action={revokeInviteAction}><input type="hidden" name="shopId" value={shopId} /><input type="hidden" name="inviteId" value={i.id} /><button className="btn btn-ghost btn-sm">{t('Cancel invite')}</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
