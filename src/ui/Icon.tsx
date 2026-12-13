import { SymbolView, type AndroidSymbol } from 'expo-symbols';
import { useWindowDimensions } from 'react-native';

import { useTheme } from './theme';

/** A Material symbol in the theme's ink colour. */
export function Icon({ name, size }: { name: AndroidSymbol; size: number }) {
  const { color } = useTheme();
  const { fontScale } = useWindowDimensions();
  // SymbolView draws text, which grows with the phone's text size and would be cut off by its box.
  return (
    <SymbolView
      name={{ android: name }}
      size={size / fontScale}
      tintColor={color.ink}
      style={{ width: size, height: size }}
    />
  );
}
