import { signOutAction } from '@/lib/session-actions';
import { getI18n } from '@/lib/i18n';

/** A one-click sign-out, usable from any server-rendered page. */
export async function SignOutButton({ className = 'btn btn-sm btn-ghost' }: { className?: string }) {
  const { t } = await getI18n();
  return (
    <form action={signOutAction} style={{ display: 'contents' }}>
      <button type="submit" className={className}>{t('Sign out')}</button>
    </form>
  );
}
