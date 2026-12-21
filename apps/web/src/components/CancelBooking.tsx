'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/client-api';
import { useI18n } from '@/lib/i18n-client';

export function CancelBooking({ id }: { id: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="btn btn-danger"
        disabled={busy}
        onClick={async () => {
          if (!confirm(t('Cancel this booking?'))) return;
          setBusy(true);
          const r = await api(`/api/v1/bookings/${id}/cancel`, { method: 'POST', body: {} });
          setBusy(false);
          if (!r.ok) return setError(r.error);
          router.refresh();
        }}
      >
        {busy ? t('Cancelling…') : t('Cancel booking')}
      </button>
      {error ? <p className="alert alert-error" role="alert" style={{ flexBasis: '100%' }}>{error}</p> : null}
    </>
  );
}
