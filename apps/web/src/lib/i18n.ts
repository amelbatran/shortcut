import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { createI18n, isLocale, pickLocale, type I18n, type Locale } from '@shortcut/core';

export const LOCALE_COOKIE = 'sc_locale';

/** The reader's language: their saved choice, else the browser's, else Arabic. */
export const getLocale = cache(async (): Promise<Locale> => {
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(saved)) return saved;
  return pickLocale((await headers()).get('accept-language'));
});

export const getI18n = cache(async (): Promise<I18n> => createI18n(await getLocale()));
