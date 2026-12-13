import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Device } from '../core/types';
import { driverFor } from '../drivers';
import type { ThemePreference } from '../state/useThemePreference';
import { Button, Segmented } from './controls';
import { Page } from './Page';
import { radius, space, themedStyles } from './theme';

const THEMES: { label: string; value: ThemePreference }[] = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
];

interface Props {
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
  device: Device | null;
  onChooseDevice: () => void;
  onClose: () => void;
}

export function SettingsScreen({ theme, onThemeChange, device, onChooseDevice, onClose }: Props) {
  const styles = useStyles();
  return (
    <Page title="Settings" onClose={onClose}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.heading}>Theme</Text>
          <Segmented options={THEMES} value={theme} onChange={onThemeChange} />
        </View>
        <View style={styles.card}>
          <Text style={styles.heading}>Display</Text>
          <View>
            <Text style={styles.name}>{device?.name ?? 'None chosen'}</Text>
            {device ? <Text style={styles.detail}>{driverFor(device).label}</Text> : null}
          </View>
          <Button
            secondary
            label={device ? 'Change display' : 'Choose display'}
            onPress={onChooseDevice}
          />
        </View>
      </ScrollView>
    </Page>
  );
}

const useStyles = themedStyles((color) =>
  StyleSheet.create({
    content: { padding: space.lg, gap: space.lg },
    card: {
      gap: space.md,
      padding: space.lg,
      backgroundColor: color.card,
      borderWidth: 1,
      borderColor: color.line,
      borderRadius: radius,
    },
    heading: { fontSize: 17, fontWeight: '600', color: color.ink },
    name: { fontSize: 15, color: color.ink },
    detail: { fontSize: 14, color: color.muted },
  }),
);
