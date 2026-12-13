import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useThemePreference } from './src/state/useThemePreference';
import { CastScreen } from './src/ui/CastScreen';
import { ThemeProvider } from './src/ui/theme';

export default function App() {
  const [theme, setTheme] = useThemePreference();
  if (!theme) return null; // Wait, rather than flash the wrong theme.
  return (
    <SafeAreaProvider>
      <ThemeProvider preference={theme}>
        <StatusBar style="auto" />
        <CastScreen theme={theme} onThemeChange={setTheme} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
