'use client';

import { useI18n } from '@/lib/i18n-client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  return (
    <div className="container narrow page stack center">
      <h1>{t('Something went wrong')}</h1>
      <p className="muted">{t('Sorry about that. Try again, and if it keeps happening, let us know.')}</p>
      <div><button className="btn btn-dark" onClick={reset}>{t('Try again')}</button></div>
    </div>
  );
}
