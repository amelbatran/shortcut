'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { useI18n } from '@/lib/i18n-client';

/** Opens the gateway's payment page for a booking or the shop's monthly fee. */
export function PayButton({ url, body = {}, label, className = 'btn btn-primary btn-block' }: { url: string; body?: object; label: string; className?: string }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={busy}
        data-testid="pay-button"
        onClick={async () => {
          setBusy(true);
          setError(null);
          const r = await api<{ checkoutUrl: string }>(url, { method: 'POST', body: { returnTo: 'web', ...body } });
          if (r.ok) return window.location.assign(r.data.checkoutUrl);
          setBusy(false);
          setError(r.error);
        }}
      >
        {busy ? t('Opening the payment page…') : label}
      </button>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    </>
  );
}

/** Reloads the page a few times while a payment result is on its way. */
export function RefreshWhilePending({ every = 3000, times = 10 }: { every?: number; times?: number }) {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => (++n > times ? clearInterval(id) : router.refresh()), every);
    return () => clearInterval(id);
  }, [router, every, times]);
  return null;
}
