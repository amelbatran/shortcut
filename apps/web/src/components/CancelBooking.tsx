'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/client-api';

export function CancelBooking({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="btn btn-danger"
        disabled={busy}
        onClick={async () => {
          if (!confirm('Cancel this booking?')) return;
          setBusy(true);
          const r = await api(`/api/v1/bookings/${id}/cancel`, { method: 'POST', body: {} });
          setBusy(false);
          if (!r.ok) return setError(r.error);
          router.refresh();
        }}
      >
        {busy ? 'Cancelling…' : 'Cancel booking'}
      </button>
      {error ? <p className="alert alert-error" role="alert" style={{ flexBasis: '100%' }}>{error}</p> : null}
    </>
  );
}
