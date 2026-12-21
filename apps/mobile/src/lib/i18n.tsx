import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { I18nManager, Platform, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createI18n, isLocale, pickLocale, type I18n, type Locale } from '@shortcut/core';

const KEY = 'shortcut.locale';

// We lay out right-to-left ourselves with a root `direction` style, so the app
// can switch language without a restart. Native RTL mirroring stays off.
if (Platform.OS !== 'web') {
  I18nManager.allowRTL(false);
  I18nManager.forceRTL(false);
}

const deviceLocale = (): Locale => {
  try {
    return pickLocale(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return 'ar';
  }
};

let current: Locale = deviceLocale();
/** The language API requests ask for (server errors come back in it). */
export const currentLocale = () => current;

const store = {
  async load(): Promise<string | null> {
    return Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) ?? null : SecureStore.getItemAsync(KEY);
  },
  async save(l: Locale) {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, l);
    else await SecureStore.setItemAsync(KEY, l);
  },
};

type Ctx = I18n & { setLocale: (l: Locale) => Promise<void> };
const I18nCtx = createContext<Ctx>({ ...createI18n(current), setLocale: async () => {} });

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setState] = useState<Locale>(current);
  useEffect(() => {
    store.load().then((saved) => {
      if (isLocale(saved)) {
        current = saved;
        setState(saved);
      }
    });
  }, []);
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.lang = locale;
      document.documentElement.dir = createI18n(locale).dir;
    }
  }, [locale]);
  const setLocale = useCallback(async (l: Locale) => {
    current = l;
    setState(l);
    await store.save(l);
  }, []);
  const i18n = createI18n(locale);
  return (
    <I18nCtx.Provider value={{ ...i18n, setLocale }}>
      <View style={{ flex: 1, direction: i18n.dir }}>{children}</View>
    </I18nCtx.Provider>
  );
}

export function useI18n(): Ctx {
  return useContext(I18nCtx);
}
