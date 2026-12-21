'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** Asks the browser for a location and sorts shops by distance. */
export function NearMe({ active, q }: { active: boolean; q: string }) {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'busy' | 'denied'>('idle');
  return (
    <button
      type="button"
      className={`chip ${active ? 'on' : ''}`}
      onClick={() => {
        if (active) return router.push(`/?q=${q}`);
        if (!navigator.geolocation) return setState('denied');
        setState('busy');
        navigator.geolocation.getCurrentPosition(
          (pos) => router.push(`/?q=${q}&lat=${pos.coords.latitude.toFixed(4)}&lng=${pos.coords.longitude.toFixed(4)}`),
          () => setState('denied'),
          { timeout: 8000 },
        );
      }}
    >
      {state === 'busy' ? 'Locating…' : state === 'denied' ? 'Location off' : 'Near me'}
    </button>
  );
}
