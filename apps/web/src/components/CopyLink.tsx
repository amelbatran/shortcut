'use client';

import { useState } from 'react';
import { useI18n } from '@/lib/i18n-client';

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const { t } = useI18n();
  return (
    <div className="row" style={{ flexWrap: 'nowrap' }}>
      <input className="input grow" readOnly value={url} aria-label={t('Booking link')} dir="ltr" onFocus={(e) => e.target.select()} />
      <button type="button" className="btn btn-dark" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
        {copied ? t('Copied') : t('Copy')}
      </button>
    </div>
  );
}
