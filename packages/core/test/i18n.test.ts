import { describe, expect, it } from 'vitest';
import { createI18n, pickLocale } from '../src/i18n';
import { ar } from '../src/i18n/ar';

const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('i18n', () => {
  it('picks Arabic or English from a header, Arabic by default', () => {
    expect(pickLocale(null)).toBe('ar');
    expect(pickLocale('en-GB,en;q=0.9')).toBe('en');
    expect(pickLocale('fr-FR,en;q=0.5,ar;q=0.8')).toBe('ar');
    expect(pickLocale('de-DE')).toBe('ar');
  });

  it('translates, fills values and falls back to English', () => {
    const { t, dir } = createI18n('ar');
    expect(dir).toBe('rtl');
    expect(t('Sign in')).toBe('تسجيل الدخول');
    expect(t('Wait {n} seconds before asking for another code.', { n: 30 })).toContain('30');
    expect(t('Something nobody translated')).toBe('Something nobody translated');
    expect(createI18n('en').t('Sign in')).toBe('Sign in');
  });

  it('uses Arabic plural forms', () => {
    const { tn } = createI18n('ar');
    expect(tn('{n} bookings', 0)).toBe('لا توجد حجوزات');
    expect(tn('{n} bookings', 1)).toBe('حجز واحد');
    expect(tn('{n} bookings', 2)).toBe('حجزان');
    expect(tn('{n} bookings', 5)).toBe('5 حجوزات');
    expect(tn('{n} bookings', 11)).toBe('11 حجزًا');
    expect(createI18n('en').tn('{n} bookings', 1)).toBe('1 booking');
  });

  it('formats dates, prices and durations with Latin digits', () => {
    const i = createI18n('ar');
    const d = new Date('2026-12-23T16:30:00Z');
    expect(i.date.time(d, 'Africa/Cairo')).toBe('6:30 م');
    expect(i.date.weekday(3)).toBe('الأربعاء');
    expect(i.price(15000, 'EGP')).toMatch(/150/);
    expect(i.duration(90)).toBe('1 س 30 د');
    expect(createI18n('en').date.time(d, 'Africa/Cairo')).toBe('6:30 PM');
  });

  it('every Arabic string keeps the placeholders of its English key', () => {
    const broken: string[] = [];
    for (const [key, value] of Object.entries(ar)) {
      const forms = typeof value === 'string' ? [value] : Object.values(value).filter(Boolean);
      for (const form of forms as string[]) {
        const want = holes(key).filter((h) => !(typeof value !== 'string' && h === 'n'));
        const got = holes(form).filter((h) => !(typeof value !== 'string' && h === 'n'));
        if (want.join() !== got.join()) broken.push(`${key} → ${form}`);
      }
    }
    expect(broken).toEqual([]);
  });
});

describe('mixed-direction text', () => {
  it('isolates names in both languages, but never links', () => {
    const ar = createI18n('ar').t('{shop} confirmed your {service} on {when}. {link}', { shop: 'Zamalek', service: 'Fade', when: 'x', link: 'y' });
    expect(ar).toContain('\u2068Zamalek\u2069');
    const sms = createI18n('ar').t('{shop} confirmed your {service} on {when}. {link}', { shop: 'Z', service: 'F', when: 'x', link: 'https://shortcut.app/b/1' });
    expect(sms.endsWith('https://shortcut.app/b/1')).toBe(true);
    // An Arabic service name in an English sentence keeps its numbers in order.
    expect(createI18n('en').t('{service} with {barber}', { service: 'فيد سيجنتشر', barber: 'Karim' })).toBe('\u2068فيد سيجنتشر\u2069 with Karim');
    expect(createI18n('en').t('Hi {n}', { n: 3 })).toBe('Hi 3');
  });
});
