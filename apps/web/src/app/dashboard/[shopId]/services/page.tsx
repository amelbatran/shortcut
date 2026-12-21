import { notFound } from 'next/navigation';
import { can, formatDuration, formatPrice } from '@shortcut/core';
import { ActionForm, Submit } from '@/components/ActionForm';
import { loadDashboard } from '@/server/dashboard';
import { listServices } from '@/server/vendor';
import type { Service } from '@/server/types';
import { removeServiceAction, saveServiceAction } from '../actions';

export const metadata = { title: 'Services' };

function ServiceForm({ shopId, s }: { shopId: string; s?: Service }) {
  return (
    <ActionForm action={saveServiceAction}>
      <input type="hidden" name="shopId" value={shopId} />
      {s ? <input type="hidden" name="serviceId" value={s.id} /> : null}
      <label className="field"><span>Name</span><input className="input" name="name" required defaultValue={s?.name} placeholder="Skin fade" /></label>
      <div className="form-grid">
        <label className="field"><span>Price ($)</span><input className="input" name="price" inputMode="decimal" required defaultValue={s ? (s.priceCents / 100).toString() : ''} placeholder="45" /></label>
        <label className="field"><span>Length (minutes)</span><input className="input" type="number" name="durationMin" min={5} max={480} step={5} required defaultValue={s?.durationMin ?? 30} /></label>
        <label className="field"><span>Clean-up after (minutes)</span><input className="input" type="number" name="bufferMin" min={0} max={120} step={5} defaultValue={s?.bufferMin ?? 0} /></label>
      </div>
      <label className="field"><span>Description <span className="muted">(optional)</span></span><textarea className="input" name="description" maxLength={500} defaultValue={s?.description} /></label>
      <label className="check"><input type="checkbox" name="active" defaultChecked={s?.active ?? true} />Clients can book this</label>
      <div><Submit>{s ? 'Save service' : 'Add service'}</Submit></div>
    </ActionForm>
  );
}

export default async function Services({ params, searchParams }: { params: Promise<{ shopId: string }>; searchParams: Promise<{ welcome?: string }> }) {
  const [{ shopId }, sp] = await Promise.all([params, searchParams]);
  const { user, shop, membership } = await loadDashboard(shopId);
  if (!can(membership.role, 'services.manage')) notFound();
  const services = await listServices(user, shopId);
  return (
    <div className="stack" style={{ maxWidth: 760 }}>
      {sp.welcome ? <p className="alert alert-ok">Your shop is created. Next: add your services here, then your team under Staff and their hours.</p> : null}
      <h1>Services</h1>
      {services.length === 0 ? <div className="empty">No services yet. Add your first one below.</div> : null}
      {services.map((s) => (
        <details key={s.id} className="editor">
          <summary>
            <span className="stack grow" style={{ ['--gap' as string]: '2px' }}>
              <span className="strong">{s.name}</span>
              <span className="small muted">{formatDuration(s.durationMin)}{s.bufferMin ? ` + ${s.bufferMin} min clean-up` : ''} · {formatPrice(s.priceCents, shop.currency)}</span>
            </span>
            {!s.active ? <span className="badge">hidden</span> : null}
            <span className="small link">Edit</span>
          </summary>
          <div className="body stack">
            <ServiceForm shopId={shopId} s={s} />
            <form action={removeServiceAction}>
              <input type="hidden" name="shopId" value={shopId} />
              <input type="hidden" name="serviceId" value={s.id} />
              <button className="btn btn-danger btn-sm">Remove service</button>
            </form>
          </div>
        </details>
      ))}
      <div className="card stack">
        <h2>Add a service</h2>
        <ServiceForm shopId={shopId} />
      </div>
    </div>
  );
}
