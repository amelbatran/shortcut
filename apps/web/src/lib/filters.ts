/** The filters on Explore and the map. Labels are English keys for t(). */
export const SERVICE_FILTERS = [
  { label: 'All', q: '' },
  { label: 'Haircut', q: 'cut' },
  { label: 'Beard', q: 'beard' },
  { label: 'Color', q: 'color' },
  { label: 'Blow-dry', q: 'blow' },
  { label: 'Kids', q: 'kids' },
];

export const DAY_FILTERS = [
  { label: 'Any time', value: '' },
  { label: 'Today', value: 'today' },
  { label: 'Tomorrow', value: 'tomorrow' },
  { label: 'This weekend', value: 'weekend' },
];

/** Builds an Explore (or map) link that keeps the current filters and changes some. */
export function exploreHref(path: string, sp: Record<string, string | undefined>, change: Record<string, string>) {
  const keep = { q: sp.q ?? '', available: sp.available ?? '', lat: sp.lat ?? '', lng: sp.lng ?? '', ...change };
  const qs = new URLSearchParams(Object.entries(keep).filter(([, v]) => v)).toString();
  return qs ? `${path}?${qs}` : path;
}
