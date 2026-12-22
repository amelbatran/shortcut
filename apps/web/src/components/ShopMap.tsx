'use client';

import 'leaflet/dist/leaflet.css';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { Map as LMap, Marker } from 'leaflet';
import type { ShopCard as Card } from '@/server/shops';
import { useI18n } from '@/lib/i18n-client';
import { ShopTile, whereLabel } from './ShopCard';
import { ListIcon, LocateIcon } from './icons';

const CAIRO: [number, number] = [30.0444, 31.2357];
export const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const pinHtml = (label: string, selected = false) => `<span class="map-pin${selected ? ' on' : ''}"><b><i></i>${esc(label)}</b></span>`;

/** Every salon on a map. Tapping a pin shows its card; "my location" re-sorts by distance. */
export function ShopMap({ shops, focus, listHref, locateHref }: { shops: Card[]; focus?: string; listHref: string; locateHref: string }) {
  const { t, price } = useI18n();
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const pins = useRef(new Map<string, Marker>());
  const [selected, setSelected] = useState<Card | null>(() => shops.find((s) => s.slug === focus) ?? null);
  const [locating, setLocating] = useState<'idle' | 'busy' | 'denied'>('idle');
  const label = (s: Card) => (s.minPriceCents != null ? price(s.minPriceCents, s.currency) : s.name);
  const placed = shops.filter((s) => s.latitude != null && s.longitude != null);

  useEffect(() => {
    let gone = false;
    void import('leaflet').then((L) => {
      if (gone || !box.current) return;
      const m = (map.current ??= L.map(box.current, { zoomControl: false, attributionControl: true }).setView(CAIRO, 12));
      m.attributionControl.setPrefix(false);
      if (!(m as unknown as { _tiles?: boolean })._tiles) {
        L.tileLayer(TILES, { maxZoom: 19, attribution: CREDIT }).addTo(m);
        m.on('click', () => setSelected(null));
        (m as unknown as { _tiles?: boolean })._tiles = true;
      }
      pins.current.forEach((p) => p.remove());
      pins.current.clear();
      for (const s of placed) {
        const icon = L.divIcon({ html: pinHtml(label(s), s.slug === focus), className: 'map-pin-wrap', iconSize: [0, 0], iconAnchor: [0, 0] });
        const marker = L.marker([s.latitude!, s.longitude!], { icon, title: s.name, keyboard: true }).addTo(m);
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          setSelected(s);
        });
        pins.current.set(s.id, marker);
      }
      const f = placed.find((s) => s.slug === focus);
      if (f) m.setView([f.latitude!, f.longitude!], 15);
      else if (placed.length > 1) m.fitBounds(L.latLngBounds(placed.map((s) => [s.latitude!, s.longitude!] as [number, number])), { padding: [60, 60], maxZoom: 15 });
      else if (placed.length === 1) m.setView([placed[0]!.latitude!, placed[0]!.longitude!], 14);
    });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shops, focus]);

  // Highlight the chosen pin.
  useEffect(() => {
    for (const s of placed) {
      const el = pins.current.get(s.id)?.getElement();
      if (!el) continue;
      el.innerHTML = pinHtml(label(s), s.id === selected?.id);
      el.style.zIndex = s.id === selected?.id ? '1000' : '';
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, shops]);

  useEffect(() => () => {
    map.current?.remove();
    map.current = null;
  }, []);

  function locate() {
    if (!navigator.geolocation) return setLocating('denied');
    setLocating('busy');
    navigator.geolocation.getCurrentPosition(
      (pos) => router.push(`${locateHref}${locateHref.includes('?') ? '&' : '?'}lat=${pos.coords.latitude.toFixed(4)}&lng=${pos.coords.longitude.toFixed(4)}`),
      () => setLocating('denied'),
      { timeout: 8000 },
    );
  }

  return (
    <div className="map-stage">
      <div ref={box} className="map-canvas" role="region" aria-label={t('Map')} />
      <div className="map-bottom">
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="icon-btn map-fab" onClick={locate} aria-label={t('My location')} title={locating === 'denied' ? t('Location off') : t('My location')} disabled={locating === 'busy'}>
            <LocateIcon />
          </button>
        </div>
        {selected ? (
          <Link href={`/s/${selected.slug}`} className="map-card">
            <ShopTile name={selected.name} index={1} imageUrl={selected.logoUrl ?? selected.coverUrl} />
            <span className="stack grow" style={{ ['--gap' as string]: '3px', minWidth: 0 }}>
              <span className="strong" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selected.name}</span>
              <span className="small muted">{selected.rating ? `★ ${selected.rating.toFixed(1)} · ` : ''}{whereLabel(selected, t)}</span>
              {selected.minPriceCents != null ? <span className="small strong">{t('from')} {price(selected.minPriceCents, selected.currency)}</span> : null}
            </span>
          </Link>
        ) : (
          <div className="center"><Link className="btn btn-dark btn-sm row" style={{ ['--gap' as string]: '6px', display: 'inline-flex' }} href={listHref}><ListIcon /> {t('List')}</Link></div>
        )}
      </div>
    </div>
  );
}
