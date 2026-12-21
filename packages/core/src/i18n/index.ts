import { DateTime } from 'luxon';
import { formatPrice } from '../format';
import { ar } from './ar';
import { en } from './en';

export type Locale = 'ar' | 'en';
export const LOCALES: readonly Locale[] = ['ar', 'en'];
/** Cairo is the launch market. */
export const DEFAULT_LOCALE: Locale = 'ar';
export const LOCALE_NAMES: Record<Locale, string> = { ar: 'العربية', en: 'English' };

/** Plural forms, chosen with Intl.PluralRules. Arabic uses all six. */
export type Plural = { zero?: string; one?: string; two?: string; few?: string; many?: string; other: string };
export type Dict = Record<string, string | Plural>;
export type Vars = Record<string, string | number>;

const DICTS: Record<Locale, Dict> = { ar, en };

export function isLocale(x: unknown): x is Locale {
  return x === 'ar' || x === 'en';
}

export function dirOf(locale: Locale): 'rtl' | 'ltr' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}

/**
 * BCP 47 tag for Intl and Luxon. Arabic keeps Latin digits: common in Egyptian
 * apps, and times and phone numbers read the same in both languages.
 */
export function intlTag(locale: Locale): string {
  return locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US';
}

/** Picks a locale from an Accept-Language header or a device locale such as "en-GB". */
export function pickLocale(header: string | null | undefined, fallback: Locale = DEFAULT_LOCALE): Locale {
  if (!header) return fallback;
  const ranked = header
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';');
      const q = params.find((p) => p.trim().startsWith('q='));
      return { lang: (tag ?? '').trim().slice(0, 2).toLowerCase(), q: q ? Number(q.trim().slice(2)) : 1 };
    })
    .filter((x) => x.lang)
    .sort((a, b) => b.q - a.q);
  return ranked.map((x) => x.lang).find(isLocale) ?? fallback;
}

/**
 * Fills {placeholders}. Text values (names, addresses) are wrapped in Unicode
 * isolates so they keep their own direction: without them "Mohamed A." shows as
 * ".Mohamed A" inside an Arabic sentence, and an Arabic service name pulls the
 * numbers next to it out of order inside an English one.
 */
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;

/** In Arabic every text value is isolated; in English only right-to-left ones need it. */
function fill(text: string, vars?: Vars, isolate: 'all' | 'rtl' | 'none' = 'none'): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => {
    if (!(k in vars)) return m;
    const v = vars[k]!;
    // Links stay bare so phones still recognise them in texts.
    const wrap = typeof v === 'string' && v && !/^https?:\/\//.test(v) && (isolate === 'all' || (isolate === 'rtl' && RTL.test(v)));
    return wrap ? `\u2068${v}\u2069` : String(v);
  });
}

const FORMATS: Record<Locale, { long: string; dayTime: string }> = {
  en: { long: "cccc d LLLL 'at' h:mm a", dayTime: 'ccc d LLL, h:mm a' },
  ar: { long: 'cccc d LLLL، h:mm a', dayTime: 'ccc d LLL، h:mm a' },
};

export interface I18n {
  locale: Locale;
  dir: 'rtl' | 'ltr';
  tag: string;
  /** Translates an English source string; unknown strings show as written. */
  t: (key: string, vars?: Vars) => string;
  /** Plural-aware: the key's {n} is filled with n. */
  tn: (key: string, n: number, vars?: Vars) => string;
  price: (cents: number, currency: string) => string;
  duration: (minutes: number) => string;
  date: {
    time: (d: Date | string, zone: string) => string;
    day: (d: Date | string, zone: string) => string;
    long: (d: Date | string, zone: string) => string;
    dayTime: (d: Date | string, zone: string) => string;
    dow: (d: Date | string, zone: string) => string;
    dom: (d: Date | string, zone: string) => string;
    weekdayLong: (d: Date | string, zone: string) => string;
    dayMonth: (d: Date | string, zone: string) => string;
    monthYear: (d: Date | string, zone: string) => string;
    /** Weekday name, 1 = Monday … 7 = Sunday. */
    weekday: (n: number, style?: 'long' | 'short') => string;
    /** Minutes after midnight as a clock time ("6:30 PM"). */
    clock: (minutes: number) => string;
  };
}

const cache = new Map<Locale, I18n>();

export function createI18n(locale: Locale): I18n {
  const hit = cache.get(locale);
  if (hit) return hit;
  const dict = DICTS[locale];
  const tag = intlTag(locale);
  const rules = new Intl.PluralRules(tag);
  const lookup = (key: string) => dict[key] ?? en[key] ?? key;
  const toDT = (d: Date | string, zone: string) =>
    (typeof d === 'string' ? DateTime.fromISO(d) : DateTime.fromJSDate(d)).setZone(zone).setLocale(tag);
  const f = FORMATS[locale];

  const i18n: I18n = {
    locale,
    dir: dirOf(locale),
    tag,
    t: (key, vars) => {
      const v = lookup(key);
      return fill(typeof v === 'string' ? v : v.other, vars, locale === 'ar' ? 'all' : 'rtl');
    },
    tn: (key, n, vars) => {
      const v = lookup(key);
      const text = typeof v === 'string' ? v : (n === 0 && v.zero) || v[rules.select(n) as keyof Plural] || v.other;
      return fill(text, { n, ...vars }, locale === 'ar' ? 'all' : 'rtl');
    },
    price: (cents, currency) => formatPrice(cents, currency, tag),
    duration: (minutes) => {
      const h = Math.floor(minutes / 60);
      const m = minutes % 60;
      if (locale === 'ar') return h ? (m ? `${h} س ${m} د` : `${h} س`) : `${m} دقيقة`;
      return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
    },
    date: {
      time: (d, z) => toDT(d, z).toFormat('h:mm a'),
      day: (d, z) => toDT(d, z).toFormat('ccc d LLL'),
      long: (d, z) => toDT(d, z).toFormat(f.long),
      dayTime: (d, z) => toDT(d, z).toFormat(f.dayTime),
      dow: (d, z) => toDT(d, z).toFormat('ccc').toLocaleUpperCase(tag),
      dom: (d, z) => toDT(d, z).toFormat('d'),
      weekdayLong: (d, z) => toDT(d, z).toFormat('cccc'),
      dayMonth: (d, z) => toDT(d, z).toFormat('cccc d LLLL'),
      monthYear: (d, z) => toDT(d, z).toFormat('LLLL yyyy'),
      weekday: (n, style = 'long') =>
        DateTime.fromObject({ year: 2024, month: 1, day: n }).setLocale(tag).toFormat(style === 'long' ? 'cccc' : 'ccc'),
      clock: (minutes) =>
        DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: Math.floor(minutes / 60) % 24, minute: minutes % 60 })
          .setLocale(tag)
          .toFormat('h:mm a'),
    },
  };
  cache.set(locale, i18n);
  return i18n;
}
