/** Currency a new shop prices in, by country. Egypt is the launch market. */
const CURRENCIES: Record<string, string> = { EG: 'EGP', SA: 'SAR', AE: 'AED', KW: 'KWD', QA: 'QAR', JO: 'JOD', US: 'USD', GB: 'GBP' };
export function currencyFor(country: string): string {
  return CURRENCIES[country.toUpperCase()] ?? 'EGP';
}

export function formatPrice(cents: number, currency = 'EGP', locale = 'en'): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/**
 * Normalises a phone number to E.164 ("+15551234567"). Numbers typed without
 * "+" get the default country code. Returns null when it cannot be a phone number.
 */
export function normalizePhone(input: string, defaultCountryCode = '20'): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, '');
  let e164: string;
  if (trimmed.startsWith('+')) e164 = `+${digits}`;
  else if (trimmed.startsWith('00')) e164 = `+${digits.slice(2)}`;
  else if (defaultCountryCode === '1' && digits.length === 11 && digits.startsWith('1')) e164 = `+${digits}`;
  else e164 = `+${defaultCountryCode}${digits.replace(/^0+/, '')}`;
  return /^\+[1-9]\d{7,14}$/.test(e164) ? e164 : null;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter((p) => /[A-Za-z0-9]/.test(p));
  return parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';
}

/** Search words that mean the same thing in English and Egyptian Arabic. */
const SYNONYMS: string[][] = [
  ['fade', 'فيد', 'فييد'],
  ['beard', 'ذقن', 'دقن', 'لحية', 'لحيه'],
  ['shave', 'حلاقة', 'موس'],
  ['kids', 'kid', 'أطفال', 'اطفال', 'طفل'],
  ['haircut', 'cut', 'قصة', 'قص', 'شعر'],
];

/** A search query and the words that mean the same in the other language. */
export function searchTerms(q: string): string[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return [];
  const group = SYNONYMS.find((g) => g.some((w) => w === needle));
  return group ? [...new Set([needle, ...group])] : [needle];
}
