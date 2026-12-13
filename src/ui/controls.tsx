import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radius, space, themedStyles } from './theme';

interface ButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}

export function Button({ label, onPress, disabled, secondary }: ButtonProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.buttonSecondary,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.buttonText, secondary && styles.buttonTextSecondary]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

interface SegmentedProps<T> {
  options: readonly { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}

export function Segmented<T extends string | number>(props: SegmentedProps<T>) {
  const styles = useStyles();
  return (
    <View style={styles.segments}>
      {props.options.map(({ label, value }) => {
        const selected = value === props.value;
        return (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => props.onChange(value)}
            style={[styles.segment, selected && styles.segmentSelected]}
          >
            <Text
              numberOfLines={1}
              style={[styles.segmentText, selected && styles.segmentTextSelected]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

interface StepperProps {
  label: string;
  /** Whole steps from `-limit` to `limit`; 0 is neutral. */
  value: number;
  limit: number;
  onChange: (value: number) => void;
}

export function Stepper({ label, value, limit, onChange }: StepperProps) {
  const styles = useStyles();
  const step = (by: number, symbol: string, verb: string) => {
    const off = Math.abs(value + by) > limit;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${verb} ${label.toLowerCase()}`}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={() => onChange(value + by)}
        style={({ pressed }) => [styles.step, pressed && styles.pressed, off && styles.disabled]}
      >
        <Text style={styles.stepText}>{symbol}</Text>
      </Pressable>
    );
  };
  return (
    <View style={styles.stepper}>
      <Text style={[styles.fieldLabel, styles.grow]}>{label}</Text>
      {step(-1, '−', 'Decrease')}
      <Text style={styles.stepValue}>{value > 0 ? `+${value}` : value}</Text>
      {step(1, '+', 'Increase')}
    </View>
  );
}

const useStyles = themedStyles((color) =>
  StyleSheet.create({
    button: {
      minHeight: 52,
      borderRadius: radius,
      backgroundColor: color.ink,
      borderWidth: 1,
      borderColor: color.ink,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: space.lg,
    },
    buttonSecondary: { backgroundColor: 'transparent' },
    buttonText: { color: color.card, fontSize: 16, fontWeight: '600' },
    buttonTextSecondary: { color: color.ink },
    pressed: { opacity: 0.6 },
    disabled: { opacity: 0.35 },
    field: { gap: space.sm },
    fieldLabel: { color: color.ink, fontSize: 15 },
    segments: {
      flexDirection: 'row',
      borderWidth: 1,
      borderColor: color.line,
      borderRadius: radius,
      overflow: 'hidden',
    },
    segment: {
      flex: 1,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: space.xs,
    },
    segmentSelected: { backgroundColor: color.ink },
    segmentText: { color: color.ink, fontSize: 14 },
    segmentTextSelected: { color: color.card, fontWeight: '600' },
    stepper: { flexDirection: 'row', alignItems: 'center' },
    grow: { flex: 1 },
    step: {
      width: 48,
      height: 44,
      borderWidth: 1,
      borderColor: color.line,
      borderRadius: radius,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepText: { fontSize: 20, color: color.ink },
    stepValue: {
      width: 44,
      textAlign: 'center',
      fontSize: 15,
      color: color.ink,
      fontVariant: ['tabular-nums'],
    },
  }),
);
