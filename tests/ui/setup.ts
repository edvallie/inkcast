import { beforeEach, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { resetPhone } from './phone';

// Only native modules, the thin adapters around them, and the list of real displays are replaced.
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock(
  'expo-image-picker',
  () => jest.requireActual<typeof import('./phone')>('./phone').imagePicker,
);
jest.mock(
  '../../src/drivers',
  () => jest.requireActual<typeof import('./phone')>('./phone').drivers,
);
jest.mock(
  '../../src/transport/ble',
  () => jest.requireActual<typeof import('./phone')>('./phone').ble,
);
jest.mock(
  '../../src/transport/nfc',
  () => jest.requireActual<typeof import('./phone')>('./phone').nfc,
);
jest.mock(
  '../../src/imaging/compose',
  () => jest.requireActual<typeof import('./phone')>('./phone').compose,
);
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('../../src/ui/Preview', () => ({ Preview: () => null }));

beforeEach(async () => {
  resetPhone();
  await AsyncStorage.clear();
});
