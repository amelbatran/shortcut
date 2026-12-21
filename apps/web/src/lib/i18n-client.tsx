'use client';

import { createContext, useContext } from 'react';
import { createI18n, type I18n, type Locale } from '@shortcut/core';

const Ctx = createContext<I18n>(createI18n('ar'));

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <Ctx.Provider value={createI18n(locale)}>{children}</Ctx.Provider>;
}

/** Translations and formatting for client components. */
export function useI18n(): I18n {
  return useContext(Ctx);
}
