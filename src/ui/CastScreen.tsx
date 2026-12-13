import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { decide, type SendEvent, type SendView } from '../core/sendFlow';
import { driverFor } from '../drivers';
import { turnsToSuit } from '../imaging/composition';
import { usePicture } from '../state/usePicture';
import { useRendering } from '../state/useRendering';
import { useSavedDevice } from '../state/useSavedDevice';
import { useTransfer } from '../state/useTransfer';
import type { ThemePreference } from '../state/useThemePreference';
import { listenForTouch } from '../transport/nfc';
import { Button } from './controls';
import { DisplayList } from './DisplayList';
import { Icon } from './Icon';
import { Page } from './Page';
import { DEFAULT_SETTINGS, PictureControls, toComposition } from './PictureControls';
import { Preview } from './Preview';
import { SendPage } from './SendPage';
import { SettingsScreen } from './SettingsScreen';
import { radius, space, themedStyles, useTheme } from './theme';

interface Props {
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
}

export function CastScreen({ theme, onThemeChange }: Props) {
  const styles = useStyles();
  const { color } = useTheme();
  const [device, setDevice] = useSavedDevice();
  const [view, setView] = useState<SendView>({ page: 'main', target: null });
  const { page, target } = view;
  const setPage = (next: SendView['page']) => setView({ page: next, target: null });
  const { picture, loading, error: pictureError, choose } = usePicture();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const transfer = useTransfer();

  const { panel } = driverFor(device);
  const composition = useMemo(() => toComposition(settings), [settings]);
  const rendered = useRendering(picture, panel, composition, settings.method);
  const { rendering } = rendered;

  const working = loading || rendered.busy;
  const error = pictureError ?? rendered.error;
  const nativeAspect = panel.width / panel.height;
  const aspect = settings.turns % 2 ? 1 / nativeAspect : nativeAspect;
  const landscape = aspect > 1;

  const choosePicture = async () => {
    const next = await choose();
    if (!next) return;
    const size = { width: next.width(), height: next.height() };
    setSettings((current) => ({
      ...current,
      anchor: DEFAULT_SETTINGS.anchor,
      turns: turnsToSuit(size, panel, current.turns),
    }));
  };

  const ready = rendering !== null && !working;
  const act = (event: SendEvent) => {
    const failed = transfer.status.kind === 'error';
    const decision = decide({ view, defaultDevice: device, ready, failed }, event);
    if (!decision) return;
    const { view: next, newDefault } = decision;
    if (newDefault) setDevice(newDefault);
    setView(next);
    if (decision.transfer === 'cancel') transfer.cancel();
    if (decision.transfer === 'start' && next.target && rendering) {
      transfer.send(next.target, rendering.image);
    }
  };

  const onTouch = useRef(() => {});
  useEffect(() => {
    onTouch.current = () => act({ kind: 'touch' });
  });
  useEffect(() => listenForTouch(() => onTouch.current()), []);

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Inkcast</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => setPage('settings')}
            style={styles.settings}
          >
            <Icon name="settings" size={26} />
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={picture ? 'Change picture' : 'Choose a picture'}
          disabled={loading}
          onPress={choosePicture}
          style={[styles.frame, { aspectRatio: aspect }, landscape ? styles.wide : styles.tall]}
        >
          {rendering ? <Preview image={rendering.preview} /> : null}
          {working ? (
            <View style={styles.overlay}>
              <ActivityIndicator size="large" color={color.ink} />
            </View>
          ) : null}
          {!rendering && !working ? (
            <Text style={styles.empty}>Tap to choose a picture</Text>
          ) : null}
        </Pressable>
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {picture ? (
          <View style={styles.card}>
            <Button secondary label="Change picture" disabled={loading} onPress={choosePicture} />
            <PictureControls
              settings={settings}
              onChange={(change) => setSettings((current) => ({ ...current, ...change }))}
            />
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <Button label="Send" disabled={!ready} onPress={() => act({ kind: 'send' })} />
      </View>

      {page === 'settings' ? (
        <SettingsScreen
          theme={theme}
          onThemeChange={onThemeChange}
          device={device}
          onChooseDevice={() => setPage('devices')}
          onClose={() => setPage('main')}
        />
      ) : null}
      {page === 'devices' ? (
        <Page title="Choose a display" onClose={() => setPage('settings')}>
          <DisplayList
            onChoose={(next) => {
              setDevice(next);
              setPage('settings');
            }}
          />
        </Page>
      ) : null}
      {page === 'send' && rendering ? (
        <SendPage
          target={target}
          status={transfer.status}
          preview={rendering.preview}
          onPick={(next) =>
            act({ kind: 'pick', device: next, fits: driverFor(next).panel === panel })
          }
          onPickAnother={() => act({ kind: 'pickAnother' })}
          onRetry={() => act({ kind: 'retry' })}
          onClose={() => act({ kind: 'close' })}
        />
      ) : null}
    </SafeAreaView>
  );
}

const useStyles = themedStyles((color) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: color.paper },
    content: { padding: space.lg, gap: space.lg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: space.md,
    },
    title: { fontSize: 28, fontWeight: '700', color: color.ink },
    // Pulled outwards so the icon, not its touch area, lines up with the page edge.
    settings: {
      width: 48,
      height: 48,
      marginRight: -11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    frame: {
      alignSelf: 'center',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: color.card,
      borderWidth: 1,
      borderColor: color.line,
      overflow: 'hidden',
    },
    tall: { width: '78%' },
    wide: { width: '100%' },
    overlay: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: color.card,
      opacity: 0.7,
    },
    empty: { color: color.muted, fontSize: 16 },
    error: { color: color.danger, fontSize: 14 },
    card: {
      gap: space.lg,
      padding: space.lg,
      backgroundColor: color.card,
      borderWidth: 1,
      borderColor: color.line,
      borderRadius: radius,
    },
    footer: {
      padding: space.lg,
      gap: space.sm,
      borderTopWidth: 1,
      borderTopColor: color.line,
    },
  }),
);
