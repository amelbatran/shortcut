import { ActionForm, Submit } from '@/components/ActionForm';
import { getCurrentUser } from '@/server/session';
import { LoginPanel } from '../../login/LoginPanel';
import { signupAction } from './actions';

export const metadata = { title: 'List your shop' };

const ZONES = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'America/Toronto', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Africa/Lagos', 'Africa/Johannesburg', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Australia/Sydney'];

export default async function Signup() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="container narrow page">
        <div className="card" style={{ maxWidth: 440, margin: '24px auto' }}>
          <p className="small muted" style={{ marginBottom: 12 }}>Step 1 of 2: sign in as the shop owner.</p>
          <LoginPanel next="/for-shops/signup" />
        </div>
      </div>
    );
  }
  return (
    <div className="container narrow page stack" style={{ ['--gap' as string]: '18px' }}>
      <h1>List your shop</h1>
      <p className="muted">Signed in as {user.name || user.phone}. You will be the shop's owner.</p>
      <div className="card">
        <ActionForm action={signupAction}>
          <label className="field"><span>Shop name</span><input className="input" name="name" required maxLength={80} /></label>
          <label className="field"><span>Street address</span><input className="input" name="addressLine" required autoComplete="address-line1" /></label>
          <div className="form-grid">
            <label className="field"><span>City</span><input className="input" name="city" required autoComplete="address-level2" /></label>
            <label className="field"><span>Postcode</span><input className="input" name="postalCode" autoComplete="postal-code" /></label>
            <label className="field"><span>Country</span><input className="input" name="country" defaultValue="US" maxLength={2} required /></label>
          </div>
          <div className="form-grid">
            <label className="field"><span>Shop phone</span><input className="input" name="phone" type="tel" required /></label>
            <label className="field"><span>Time zone</span>
              <select className="input" name="timezone" defaultValue="America/New_York">{ZONES.map((z) => <option key={z}>{z}</option>)}</select>
            </label>
          </div>
          <label className="field"><span>About the shop <span className="muted">(optional)</span></span><textarea className="input" name="description" maxLength={1000} /></label>
          <label className="check"><input type="checkbox" name="ownerCuts" defaultChecked />I cut hair here too (add me as a barber)</label>
          <div><Submit pending="Creating…">Create shop</Submit></div>
        </ActionForm>
      </div>
    </div>
  );
}
