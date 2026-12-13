import { StyleSheet, View } from 'react-native';

import type { QuarterTurns } from '../core/types';
import type { Composition, Fit } from '../imaging/composition';
import type { DitherMethod } from '../imaging/dither';
import { Field, Segmented, Stepper } from './controls';
import { space } from './theme';

/** Choices as the user makes them. Adjustments count steps either side of neutral. */
export interface PictureSettings {
  turns: QuarterTurns;
  fit: Fit;
  anchor: number;
  method: DitherMethod;
  brightness: number;
  contrast: number;
  saturation: number;
}

export const DEFAULT_SETTINGS: PictureSettings = {
  turns: 0,
  fit: 'cover',
  anchor: 0.5,
  method: 'floyd-steinberg',
  brightness: 0,
  contrast: 0,
  saturation: 0,
};

const STEPS = 5;

export function toComposition(settings: PictureSettings): Composition {
  const { turns, fit, anchor, brightness, contrast, saturation } = settings;
  return {
    turns,
    fit,
    anchor,
    // Full strength would wash the picture out, so stop these two halfway.
    brightness: (brightness / STEPS) * 0.5,
    contrast: (contrast / STEPS) * 0.5,
    saturation: saturation / STEPS,
  };
}

const TURNS: { label: string; value: QuarterTurns }[] = [
  { label: '0°', value: 0 },
  { label: '90°', value: 1 },
  { label: '180°', value: 2 },
  { label: '270°', value: 3 },
];
const FITS: { label: string; value: Fit }[] = [
  { label: 'Fill', value: 'cover' },
  { label: 'Whole picture', value: 'contain' },
];
const ANCHORS = [
  { label: 'Top / left', value: 0 },
  { label: 'Centre', value: 0.5 },
  { label: 'Bottom / right', value: 1 },
];
const METHODS: { label: string; value: DitherMethod }[] = [
  { label: 'Smooth', value: 'floyd-steinberg' },
  { label: 'Punchy', value: 'atkinson' },
  { label: 'Off', value: 'none' },
];
const ADJUSTMENTS = [
  { label: 'Brightness', key: 'brightness' },
  { label: 'Contrast', key: 'contrast' },
  { label: 'Saturation', key: 'saturation' },
] as const;

interface Props {
  settings: PictureSettings;
  onChange: (change: Partial<PictureSettings>) => void;
}

export function PictureControls({ settings, onChange }: Props) {
  return (
    <View style={styles.controls}>
      <Field label="Rotation">
        <Segmented
          options={TURNS}
          value={settings.turns}
          onChange={(turns) => onChange({ turns })}
        />
      </Field>
      <Field label="Fit">
        <Segmented options={FITS} value={settings.fit} onChange={(fit) => onChange({ fit })} />
      </Field>
      {settings.fit === 'cover' ? (
        <Field label="Keep when cropping">
          <Segmented
            options={ANCHORS}
            value={settings.anchor}
            onChange={(anchor) => onChange({ anchor })}
          />
        </Field>
      ) : null}
      <Field label="Dithering">
        <Segmented
          options={METHODS}
          value={settings.method}
          onChange={(method) => onChange({ method })}
        />
      </Field>
      {ADJUSTMENTS.map(({ label, key }) => (
        <Stepper
          key={key}
          label={label}
          value={settings[key]}
          limit={STEPS}
          onChange={(value) => onChange({ [key]: value })}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { gap: space.lg },
});
