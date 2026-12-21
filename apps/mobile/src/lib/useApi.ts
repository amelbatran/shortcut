import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { createI18n } from '@shortcut/core';
import { api } from './api';
import { currentLocale } from './i18n';

/** Loads a GET endpoint, reloading whenever the screen comes back into focus. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(path));

  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      setData(await api<T>(path));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : createI18n(currentLocale()).t('Something went wrong. Try again.'));
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    void load();
  }, [load]);
  useFocusEffect(useCallback(() => void load(), [load]));

  return { data, error, loading, reload: load };
}
