import * as SystemUI from 'expo-system-ui';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import type { ThemePreference } from '../state/useThemePreference';

type Scheme = 'light' | 'dark';

const light = {
  paper: '#F1EFE9',
  card: '#FBFAF7',
  line: '#D8D4CA',
  ink: '#1C1D1F',
  muted: '#66635C',
  danger: '#A3191C',
  ok: '#1D6A2E',
};
export type Palette = typeof light;

const palettes: Record<Scheme, Palette> = {
  light,
  dark: {
    paper: '#151618',
    card: '#1F2124',
    line: '#3C3F44',
    ink: '#ECEAE4',
    muted: '#A5A29A',
    danger: '#FF918B',
    ok: '#84CF95',
  },
};

export const space = { xs: 4, sm: 8, md: 12, lg: 20 } as const;
export const radius = 10;

const ThemeContext = createContext<Scheme>('light');

interface ProviderProps {
  preference: ThemePreference;
  children: ReactNode;
}

export function ThemeProvider({ preference, children }: ProviderProps) {
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const scheme = preference === 'system' ? system : preference;

  // Keep the parts Android draws, such as dialogs and system bars, in step with ours.
  useEffect(() => {
    Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
  }, [preference]);
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(palettes[scheme].paper).catch(() => {});
  }, [scheme]);

  return <ThemeContext value={scheme}>{children}</ThemeContext>;
}

export function useTheme() {
  const scheme = useContext(ThemeContext);
  return { scheme, color: palettes[scheme] };
}

/** Build a style sheet per theme. Returns a hook giving the current one. */
export function themedStyles<T>(make: (color: Palette) => T): () => T {
  const sheets = { light: make(palettes.light), dark: make(palettes.dark) };
  return () => sheets[useContext(ThemeContext)];
}
