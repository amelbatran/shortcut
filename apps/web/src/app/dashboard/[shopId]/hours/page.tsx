import Link from 'next/link';
import { formatClock } from '@shortcut/core';
import { ActionForm, Submit } from '@/components/ActionForm';
import { loadDashboard } from '@/server/dashboard';
import { db } from '@/server/db';
import { getHours } from '@/server/vendor';
import { fmt, WEEKDAYS } from '@/lib/time';
import { addExceptionAction, removeExceptionAction, saveHoursAction } from '../actions';

export const metadata = { title: 'Hours' };

export default async function Hours({ params, searchParams }: { params: Promise<{ shopId: string }>; searchParams: Promise<{ barber?: string }> }) {
  const [{ shopId }, sp] = await Promise.all([params, searchParams]);
  const { user, shop, membership } = await loadDashboard(shopId);
  const own = membership.role === 'barber';
  const barbers = await db()<{ id: string; displayName: string }[]>`
    SELECT id, display_name FROM barbers WHERE shop_id = ${shopId} AND (${own ? membership.barberId : null}::uuid IS NULL OR id = ${own ? membership.barberId : null}) ORDER BY sort_order`;
  const barber = barbers.find((b) => b.id === sp.barber) ?? barbers[0];
  if (!barber) return <div className="empty">{own ? 'Your login is not linked to a barber profile yet. Ask the shop owner.' : 'Add a barber under Staff first.'}</div>;
  const { hours, exceptions } = await getHours(user, shopId, barber.id);

  return (
    <div className="stack" style={{ maxWidth: 760, ['--gap' as string]: '20px' }}>
      <h1>Hours & time off</h1>
      {barbers.length > 1 ? (
        <div className="chips">{barbers.map((b) => <Link key={b.id} href={`?barber=${b.id}`} className={`chip ${b.id === barber.id ? 'on' : ''}`}>{b.displayName}</Link>)}</div>
      ) : null}
      <section className="card">
        <ActionForm action={saveHoursAction}>
          <h2>{barber.displayName}'s weekly hours</h2>
          <p className="small muted">Times are in the shop's time zone ({shop.timezone}).</p>
          <input type="hidden" name="shopId" value={shopId} />
          <input type="hidden" name="barberId" value={barber.id} />
          {WEEKDAYS.map((name, i) => {
            const wd = i + 1;
            const h = hours.find((x) => x.weekday === wd);
            return (
              <div key={wd} className="hours-row">
                <span className="strong">{name}</span>
                <label className="check"><input type="checkbox" name={`open-${wd}`} defaultChecked={Boolean(h)} />Working</label>
                <label className="field"><span className="sr-only">{name} start</span><input className="input" type="time" name={`start-${wd}`} defaultValue={h ? formatClock(h.startMin) : '09:00'} /></label>
                <label className="field"><span className="sr-only">{name} end</span><input className="input" type="time" name={`end-${wd}`} defaultValue={h ? formatClock(h.endMin) : '18:00'} /></label>
              </div>
            );
          })}
          <div><Submit>Save hours</Submit></div>
        </ActionForm>
      </section>

      <section className="card stack">
        <h2>Time off and extra hours</h2>
        {exceptions.length ? (
          <div className="list stack" style={{ ['--gap' as string]: '0' }}>
            {exceptions.map((e) => (
              <div key={e.id} className="row between" style={{ padding: '10px 0' }}>
                <span><span className="strong">{e.kind === 'time_off' ? 'Off' : 'Extra hours'}</span> · {fmt.dayTime(e.startsAt, shop.timezone)} → {fmt.dayTime(e.endsAt, shop.timezone)}{e.note ? ` · ${e.note}` : ''}</span>
                <form action={removeExceptionAction}>
                  <input type="hidden" name="shopId" value={shopId} /><input type="hidden" name="barberId" value={barber.id} /><input type="hidden" name="exceptionId" value={e.id} />
                  <button className="btn btn-ghost btn-sm">Remove</button>
                </form>
              </div>
            ))}
          </div>
        ) : <p className="small muted">None planned.</p>}
        <ActionForm action={addExceptionAction}>
          <input type="hidden" name="shopId" value={shopId} />
          <input type="hidden" name="barberId" value={barber.id} />
          <div className="form-grid">
            <label className="field"><span>Type</span><select className="input" name="kind"><option value="time_off">Time off</option><option value="extra_hours">Extra hours</option></select></label>
            <label className="field"><span>From date</span><input className="input" type="date" name="fromDate" required /></label>
            <label className="field"><span>To date</span><input className="input" type="date" name="toDate" /></label>
          </div>
          <label className="check"><input type="checkbox" name="allDay" defaultChecked />Whole days</label>
          <div className="form-grid">
            <label className="field"><span>From time <span className="muted">(if not whole days)</span></span><input className="input" type="time" name="fromTime" defaultValue="12:00" /></label>
            <label className="field"><span>To time</span><input className="input" type="time" name="toTime" defaultValue="13:00" /></label>
            <label className="field"><span>Note</span><input className="input" name="note" maxLength={200} placeholder="Holiday" /></label>
          </div>
          <div><Submit>Add</Submit></div>
        </ActionForm>
        <p className="tiny muted">Existing bookings are kept. Cancel them from the calendar if needed.</p>
      </section>
    </div>
  );
}
