'use client';

import 'leaflet/dist/leaflet.css';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { useI18n } from '@/lib/i18n-client';
import { CREDIT, TILES, pinHtml } from './ShopMap';
import { DirectionsIcon, ExpandIcon, MapIcon } from './icons';

/** A small, still map of one salon. Clicking it asks how to see the place. */
export function MapPreview({ lat, lng, name, slug }: { lat: number; lng: number; name: string; slug: string }) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const apple = typeof navigator !== 'undefined' && /iPhone|iPad|Macintosh/.test(navigator.userAgent);

  useEffect(() => {
    let map: import('leaflet').Map | null = null;
    let gone = false;
    void import('leaflet').then((L) => {
      if (gone || !box.current) return;
      map = L.map(box.current, { zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false, attributionControl: true }).setView([lat, lng], 15);
      map.attributionControl.setPrefix(false);
      L.tileLayer(TILES, { maxZoom: 19, attribution: CREDIT }).addTo(map);
      L.marker([lat, lng], { icon: L.divIcon({ html: pinHtml(name, true), className: 'map-pin-wrap', iconSize: [0, 0] }), interactive: false }).addTo(map);
    });
    return () => {
      gone = true;
      map?.remove();
    };
  }, [lat, lng, name]);

  return (
    <>
      <button type="button" className="map-preview" onClick={() => dialog.current?.showModal()} aria-label={t('Map')}>
        <div ref={box} className="map-preview-canvas" aria-hidden />
        <span className="map-preview-badge"><ExpandIcon size={14} /> {t('Map')}</span>
      </button>
      <dialog ref={dialog} className="sheet" onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
        <div className="stack" style={{ ['--gap' as string]: '10px' }}>
          <h2>{name}</h2>
          <Link className="choice" href={`/map?focus=${encodeURIComponent(slug)}`}><MapIcon /> {t('See it on the map with other salons')}</Link>
          <a className="choice" href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`} target="_blank" rel="noreferrer"><DirectionsIcon /> {t('Directions in Google Maps')}</a>
          {apple ? (
            <a className="choice" href={`https://maps.apple.com/?daddr=${lat},${lng}&q=${encodeURIComponent(name)}`} target="_blank" rel="noreferrer"><DirectionsIcon /> {t('Directions in Apple Maps')}</a>
          ) : null}
          <button type="button" className="btn btn-ghost" onClick={() => dialog.current?.close()}>{t('Close')}</button>
        </div>
      </dialog>
    </>
  );
}
