import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

const KEY = 'inkcast.theme';
const PREFERENCES = ['system', 'light', 'dark'] as const;

export type ThemePreference = (typeof PREFERENCES)[number];

/** The chosen theme, remembered between launches. Null until it has been read. */
export function useThemePreference() {
  const [preference, setPreference] = useState<ThemePreference | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .catch(() => null)
      .then((saved) => setPreference(PREFERENCES.find((p) => p === saved) ?? 'system'));
  }, []);

  const choose = useCallback((next: ThemePreference) => {
    setPreference(next);
    AsyncStorage.setItem(KEY, next).catch(() => {});
  }, []);

  return [preference, choose] as const;
}
