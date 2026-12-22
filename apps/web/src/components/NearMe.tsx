'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n-client';

/** Asks the browser for a location and sorts shops by distance. */
export function NearMe({ active, q }: { active: boolean; q: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const [state, setState] = useState<'idle' | 'busy' | 'denied'>('idle');
  // If the visitor already allowed location, use it straight away so cards show distances.
  useEffect(() => {
    if (active || !navigator.permissions || !navigator.geolocation) return;
    navigator.permissions.query({ name: 'geolocation' }).then((p) => {
      if (p.state !== 'granted') return;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const url = new URL(window.location.href);
          url.searchParams.set('lat', pos.coords.latitude.toFixed(4));
          url.searchParams.set('lng', pos.coords.longitude.toFixed(4));
          router.replace(url.pathname + url.search);
        },
        () => {},
        { timeout: 8000, maximumAge: 600_000 },
      );
    }, () => {});
  }, [active, router]);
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
      {state === 'busy' ? t('Locating…') : state === 'denied' ? t('Location off') : t('Near me')}
    </button>
  );
}
