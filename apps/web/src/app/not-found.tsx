import Link from 'next/link';
import { getI18n } from '@/lib/i18n';

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <div className="container narrow page stack center">
      <h1>{t('Not found')}</h1>
      <p className="muted">{t('That page does not exist, or you do not have access to it.')}</p>
      <div><Link className="btn btn-dark" href="/">{t('Go to Shortcut')}</Link></div>
    </div>
  );
}
