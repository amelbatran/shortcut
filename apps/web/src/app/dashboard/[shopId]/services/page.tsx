import { notFound } from 'next/navigation';
import { can, type I18n } from '@shortcut/core';
import { getI18n } from '@/lib/i18n';
import { ActionForm, Submit } from '@/components/ActionForm';
import { loadDashboard } from '@/server/dashboard';
import { listServices } from '@/server/vendor';
import type { Service } from '@/server/types';
import { removeServiceAction, saveServiceAction } from '../actions';
import { ImageUpload } from '@/components/ImageUpload';
import { imageUrl } from '@/server/images';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Services') };
}

function ServiceForm({ shopId, s, currency, t }: { shopId: string; s?: Service; currency: string; t: I18n['t'] }) {
  return (
    <ActionForm action={saveServiceAction}>
      <input type="hidden" name="shopId" value={shopId} />
      {s ? <input type="hidden" name="serviceId" value={s.id} /> : null}
      <label className="field"><span>{t('Name')}</span><input className="input" name="name" required defaultValue={s?.name} placeholder={t('Skin fade')} /></label>
      <div className="form-grid">
        <label className="field"><span>{t('Price ({currency})', { currency })}</span><input className="input" name="price" inputMode="decimal" required defaultValue={s ? (s.priceCents / 100).toString() : ''} placeholder="150" dir="ltr" /></label>
        <label className="field"><span>{t('Length (minutes)')}</span><input className="input" type="number" name="durationMin" min={5} max={480} step={5} required defaultValue={s?.durationMin ?? 30} /></label>
        <label className="field"><span>{t('Clean-up after (minutes)')}</span><input className="input" type="number" name="bufferMin" min={0} max={120} step={5} defaultValue={s?.bufferMin ?? 0} /></label>
      </div>
      <label className="field"><span>{t('Description')} <span className="muted">({t('optional')})</span></span><textarea className="input" name="description" maxLength={500} defaultValue={s?.description} /></label>
      <label className="check"><input type="checkbox" name="active" defaultChecked={s?.active ?? true} />{t('Clients can book this')}</label>
      <div><Submit>{s ? t('Save service') : t('Add service')}</Submit></div>
    </ActionForm>
  );
}

export default async function Services({ params, searchParams }: { params: Promise<{ shopId: string }>; searchParams: Promise<{ welcome?: string }> }) {
  const [{ shopId }, sp] = await Promise.all([params, searchParams]);
  const [{ user, shop, membership }, { t, price, duration }] = await Promise.all([loadDashboard(shopId), getI18n()]);
  if (!can(membership.role, 'services.manage')) notFound();
  const services = await listServices(user, shopId);
  return (
    <div className="stack" style={{ maxWidth: 760 }}>
      {sp.welcome ? <p className="alert alert-ok">{t('Your shop is created. Next: add your services here, then your team under Staff and their hours.')}</p> : null}
      <h1>{t('Services')}</h1>
      {services.length === 0 ? <div className="empty">{t('No services yet. Add your first one below.')}</div> : null}
      {services.map((s) => (
        <details key={s.id} className="editor">
          <summary>
            {s.imageId ? <img src={imageUrl(s.imageId)!} alt="" width={44} height={44} style={{ borderRadius: 10, objectFit: 'cover', flex: 'none' }} /> : null}
            <span className="stack grow" style={{ ['--gap' as string]: '2px' }}>
              <span className="strong">{s.name}</span>
              <span className="small muted">{duration(s.durationMin)}{s.bufferMin ? ` + ${t('{n} min clean-up', { n: s.bufferMin })}` : ''} · {price(s.priceCents, shop.currency)}</span>
            </span>
            {!s.active ? <span className="badge">{t('hidden')}</span> : null}
            <span className="small link">{t('Edit')}</span>
          </summary>
          <div className="body stack">
            <ImageUpload
              endpoint={`/api/v1/vendor/shops/${shopId}/services/${s.id}/image`}
              url={imageUrl(s.imageId)}
              shape="square"
              label={t('Photo')}
              text={{ choose: t('Choose photo'), change: t('Change photo'), remove: t('Remove photo'), uploading: t('Uploading…'), failed: t('Upload failed. Try again.'), hint: t('A photo of the result helps clients choose.') }}
            />
            <ServiceForm shopId={shopId} s={s} currency={shop.currency} t={t} />
            <form action={removeServiceAction}>
              <input type="hidden" name="shopId" value={shopId} />
              <input type="hidden" name="serviceId" value={s.id} />
              <button className="btn btn-danger btn-sm">{t('Remove service')}</button>
            </form>
          </div>
        </details>
      ))}
      <div className="card stack">
        <h2>{t('Add a service')}</h2>
        <ServiceForm shopId={shopId} currency={shop.currency} t={t} />
      </div>
    </div>
  );
}
