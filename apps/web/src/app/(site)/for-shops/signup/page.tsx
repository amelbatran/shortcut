import { ActionForm, Submit } from '@/components/ActionForm';
import { getCurrentUser } from '@/server/session';
import { LoginPanel } from '../../login/LoginPanel';
import { getI18n } from '@/lib/i18n';
import { signupAction } from './actions';

export async function generateMetadata() {
  return { title: (await getI18n()).t('List your shop') };
}

/** Cairo is the launch market; Gulf and other zones follow. */
const ZONES = ['Africa/Cairo', 'Asia/Riyadh', 'Asia/Dubai', 'Asia/Kuwait', 'Asia/Qatar', 'Asia/Amman', 'Asia/Beirut', 'Africa/Casablanca', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles'];

export default async function Signup() {
  const [user, { t }] = await Promise.all([getCurrentUser(), getI18n()]);
  if (!user) {
    return (
      <div className="container narrow page">
        <div className="card" style={{ maxWidth: 440, margin: '24px auto' }}>
          <p className="small muted" style={{ marginBottom: 12 }}>{t('Step 1 of 2: sign in as the shop owner.')}</p>
          <LoginPanel next="/for-shops/signup" />
        </div>
      </div>
    );
  }
  return (
    <div className="container narrow page stack" style={{ ['--gap' as string]: '18px' }}>
      <h1>{t('List your shop')}</h1>
      <p className="muted">{t("Signed in as {name}. You will be the shop's owner.", { name: user.name || user.phone })}</p>
      <p className="small muted">{t('Free for your first 3 months, then a flat monthly fee. We approve new shops by hand, usually the same day.')}</p>
      <div className="card">
        <ActionForm action={signupAction}>
          <label className="field"><span>{t('Shop name')}</span><input className="input" name="name" required maxLength={80} /></label>
          <label className="field"><span>{t('Street address')}</span><input className="input" name="addressLine" required autoComplete="address-line1" placeholder={t('E.g. 18 26th of July St, Zamalek')} /></label>
          <div className="form-grid">
            <label className="field"><span>{t('City')}</span><input className="input" name="city" required autoComplete="address-level2" placeholder={t('Cairo')} /></label>
            <label className="field"><span>{t('Postcode')}</span><input className="input" name="postalCode" autoComplete="postal-code" /></label>
            <label className="field"><span>{t('Country')}</span><input className="input" name="country" defaultValue="EG" maxLength={2} required dir="ltr" /></label>
          </div>
          <div className="form-grid">
            <label className="field"><span>{t('Shop phone')}</span><input className="input" name="phone" type="tel" required placeholder="02 2735 0101" dir="ltr" /></label>
            <label className="field"><span>{t('Time zone')}</span>
              <select className="input" name="timezone" defaultValue="Africa/Cairo" dir="ltr">{ZONES.map((z) => <option key={z}>{z}</option>)}</select>
            </label>
          </div>
          <label className="field"><span>{t('About the shop')} <span className="muted">{t('(optional)')}</span></span><textarea className="input" name="description" maxLength={1000} /></label>
          <label className="check"><input type="checkbox" name="ownerCuts" defaultChecked />{t('I cut hair here too (add me as a barber)')}</label>
          <div><Submit pending={t('Creating…')}>{t('Create shop')}</Submit></div>
        </ActionForm>
      </div>
    </div>
  );
}
