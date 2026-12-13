import type { SkImage } from '@shopify/react-native-skia';

import { AbortError } from '../../src/core/async';
import type {
  Advertisement,
  Device,
  DeviceDriver,
  IndexedImage,
  SendOptions,
} from '../../src/core/types';

interface Transfer {
  device: Device;
  image: IndexedImage;
  options: SendOptions;
  succeed: () => void;
  fail: (message: string) => void;
}

/** Stands in for everything native, so tests can see what the app asks for and decide the outcome. */
export const phone = {
  transfers: [] as Transfer[],
  /** Delivers an advertisement, or null while nothing is scanning. */
  hear: null as ((advertisement: Advertisement) => void) | null,
  touch: () => {},
};

export function resetPhone() {
  phone.transfers = [];
  phone.hear = null;
  phone.touch = () => {};
}

export const advertisement = (id: string, name: string): Advertisement => ({
  id,
  name,
  serviceUuids: [],
  manufacturerData: new Map(),
});

export const WAKE_HINT = 'Ring the bell to wake it';

/** A tiny two-ink display, so rendering is instant. */
export const driver: DeviceDriver = {
  id: 'made-up',
  label: 'Made-up panel',
  panel: {
    width: 4,
    height: 6,
    bitsPerPixel: 1,
    inks: [
      { name: 'black', code: 0, rgb: [0, 0, 0] },
      { name: 'white', code: 1, rgb: [255, 255, 255] },
    ],
    baseTurns: 0,
  },
  wakeHint: WAKE_HINT,
  match: ({ id, name }) => ({ id, name: name ?? 'Unnamed', driverId: 'made-up', params: {} }),
  send: (device, image, options = {}) =>
    new Promise((resolve, reject) => {
      options.signal?.addEventListener('abort', () => reject(new AbortError()));
      phone.transfers.push({
        device,
        image,
        options,
        succeed: resolve,
        fail: (message) => reject(new Error(message)),
      });
    }),
};

export const drivers = {
  drivers: [driver],
  defaultDriver: driver,
  driverFor: () => driver,
  identify: (heard: Advertisement) => driver.match(heard),
};

export const ble = {
  scan(onFound: (advertisement: Advertisement) => void) {
    phone.hear = onFound;
    return () => {
      phone.hear = null;
    };
  },
};

export const nfc = {
  listenForTouch(onTouch: () => void) {
    phone.touch = onTouch;
    return () => {
      phone.touch = () => {};
    };
  },
};

const picture = { width: () => 4, height: () => 6 } as SkImage;

export const compose = {
  loadPicture: async () => picture,
  compose: (_picture: SkImage, width: number, height: number) =>
    new Uint8Array(width * height * 4).fill(255),
  imageFromRgba: () => picture,
};

export const imagePicker = {
  launchImageLibraryAsync: async () => ({ canceled: false, assets: [{ uri: 'file:///made-up' }] }),
};
