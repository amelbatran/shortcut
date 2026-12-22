import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm, Submit } from '@/components/ActionForm';
import { getCurrentUser } from '@/server/session';
import { membershipsOf } from '@/server/access';
import { LOCALE_NAMES } from '@shortcut/core';
import { LangSwitch } from '@/components/LangSwitch';
import { getI18n } from '@/lib/i18n';
import { deleteAccountAction, profileAction } from './actions';
import { signOutAction } from '@/lib/session-actions';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Account') };
}

export default async function Account() {
  const [user, { t, locale }] = await Promise.all([getCurrentUser(), getI18n()]);
  if (!user) redirect('/login?next=/account');
  const shops = await membershipsOf(user.id);
  return (
    <div className="container narrow page stack" style={{ ['--gap' as string]: '20px' }}>
      <div className="row between"><h1>{t('Account')}</h1><form action={signOutAction}><button className="btn btn-sm btn-ghost">{t('Sign out')}</button></form></div>
      <div className="card">
        <ActionForm action={profileAction}>
          <label className="field"><span>{t('Name')}</span><input className="input" name="name" defaultValue={user.name} required maxLength={80} /></label>
          <label className="field"><span>{t('Email')} <span className="muted">{t('(optional)')}</span></span><input className="input" type="email" name="email" defaultValue={user.email ?? ''} dir="ltr" /></label>
          <p className="small muted">{t('Phone')}: <span className="ltr">{user.phone}</span></p>
          <label className="check"><input type="checkbox" name="smsOptIn" defaultChecked={user.smsOptIn} />{t('Send me reminder texts before my bookings')}</label>
          <div><Submit>{t('Save')}</Submit></div>
        </ActionForm>
      </div>
      <div className="card row between">
        <div className="stack" style={{ ['--gap' as string]: '2px' }}>
          <span className="strong">{t('Language')}</span>
          <span className="small muted">{LOCALE_NAMES[locale]} · {t('Texts from Shortcut use this language too.')}</span>
        </div>
        <LangSwitch className="btn btn-sm" />
      </div>
      <div className="card stack">
        <h2>{t('Your shops')}</h2>
        {shops.length ? shops.map((m) => (
          <Link key={m.shopId} href={`/dashboard/${m.shopId}`} className="row between">
            <span><span className="strong">{m.shopName}</span> <span className="muted small">· {t(m.role)}</span></span>
            <span className={`badge badge-${m.shopStatus}`}>{t(m.shopStatus)}</span>
          </Link>
        )) : <p className="muted">{t('Own or work at a barbershop or salon?')} <Link className="link" href="/for-shops">{t('Add it to Shortcut')}</Link></p>}
        {user.isPlatformAdmin ? <Link className="link" href="/admin">{t('Platform admin')}</Link> : null}
      </div>
      <form action={signOutAction}><button className="btn btn-ghost btn-block">{t('Sign out')}</button></form>
      <details className="editor">
        <summary className="strong">{t('Delete my account')}</summary>
        <div className="body">
          <ActionForm action={deleteAccountAction}>
            <p className="small muted">{t('This cancels your upcoming bookings and removes your name and number. Shops keep anonymous records of past visits.')}</p>
            <label className="check"><input type="checkbox" name="confirm" required />{t('I understand this cannot be undone')}</label>
            <div><Submit className="btn btn-danger" pending={t('Deleting…')}>{t('Delete account')}</Submit></div>
          </ActionForm>
        </div>
      </details>
    </div>
  );
}
