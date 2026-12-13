import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from './Icon';
import { space, themedStyles } from './theme';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** A page that slides over the main screen. */
export function Page({ title, onClose, children }: Props) {
  const styles = useStyles();
  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen}>
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={onClose}
              style={styles.back}
            >
              <Icon name="arrow_back" size={24} />
            </Pressable>
            <Text style={styles.title}>{title}</Text>
          </View>
          {children}
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const useStyles = themedStyles((color) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: color.paper },
    header: { flexDirection: 'row', alignItems: 'center', padding: space.sm, gap: space.xs },
    back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
    title: { fontSize: 24, fontWeight: '700', color: color.ink },
  }),
);
