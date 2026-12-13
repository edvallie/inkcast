import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Device } from '../core/types';
import { driverFor, drivers, identify } from '../drivers';
import { scan } from '../transport/ble';
import { Button } from './controls';
import { radius, space, themedStyles, useTheme } from './theme';

const WAKE_HINTS = [...new Set(drivers.map((driver) => driver.wakeHint))].join('.\n');

interface Props {
  onChoose: (device: Device) => void;
}

/** Displays heard nearby. Scans for as long as it is mounted. */
export function DisplayList({ onChoose }: Props) {
  const styles = useStyles();
  const { color } = useTheme();
  const [found, setFound] = useState<Device[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    return scan(
      (advertisement) => {
        const device = identify(advertisement);
        if (!device) return;
        setFound((list) => (list.some((d) => d.id === device.id) ? list : [...list, device]));
      },
      (reason) => setError(reason.message),
    );
  }, [attempt]);

  const retry = () => {
    setError(null);
    setAttempt((n) => n + 1);
  };

  return (
    <View style={styles.content}>
      {error ? (
        <View style={styles.problem}>
          <Text style={styles.error}>{error}</Text>
          <Button secondary label="Try again" onPress={retry} />
        </View>
      ) : (
        <View style={styles.searching}>
          <ActivityIndicator color={color.ink} />
          <Text style={styles.hint}>{`Looking for displays. Nothing listed?\n${WAKE_HINTS}.`}</Text>
        </View>
      )}
      <FlatList
        style={styles.list}
        data={found}
        keyExtractor={(device) => device.id}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => onChoose(item)}
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
          >
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.hint}>{driverFor(item).label}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const useStyles = themedStyles((color) =>
  StyleSheet.create({
    content: { flex: 1, padding: space.lg, gap: space.lg },
    problem: { gap: space.md },
    searching: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
    hint: { color: color.muted, fontSize: 14, flexShrink: 1 },
    error: { color: color.danger, fontSize: 15 },
    list: { flex: 1 },
    row: {
      backgroundColor: color.card,
      borderWidth: 1,
      borderColor: color.line,
      borderRadius: radius,
      padding: space.lg,
      marginBottom: space.sm,
      gap: space.xs,
    },
    rowPressed: { backgroundColor: color.line },
    name: { color: color.ink, fontSize: 17, fontWeight: '600' },
  }),
);
