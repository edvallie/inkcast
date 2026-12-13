import { PermissionsAndroid, Platform } from 'react-native';
import {
  BleManager,
  ConnectionPriority,
  ScanMode,
  State,
  type Device as BleDevice,
} from 'react-native-ble-plx';

import { fromBase64, toBase64 } from '../codecs/bytes';
import { withTimeout } from '../core/async';
import type { Advertisement } from '../core/types';
import { channelOpener } from './connect';
import { parseManufacturerData, type Radio } from './radio';

const CONNECT_TIMEOUT_MS = 15_000;
const RADIO_TIMEOUT_MS = 5_000;
const PREFERRED_MTU = 517;

let instance: BleManager | null = null;
const manager = () => (instance ??= new BleManager());

async function requestPermissions(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const { PERMISSIONS, RESULTS } = PermissionsAndroid;
  const needed =
    Number(Platform.Version) >= 31
      ? [PERMISSIONS.BLUETOOTH_SCAN, PERMISSIONS.BLUETOOTH_CONNECT]
      : [PERMISSIONS.ACCESS_FINE_LOCATION];
  const results = await PermissionsAndroid.requestMultiple(needed);
  if (needed.some((permission) => results[permission] !== RESULTS.GRANTED)) {
    throw new Error('Allow access to nearby devices in system settings to find displays');
  }
}

/** Resolves once Bluetooth can be used; rejects with something worth showing the user. */
async function ready(): Promise<void> {
  await requestPermissions();
  let subscription: { remove(): void } | undefined;
  const settled = new Promise<void>((resolve, reject) => {
    subscription = manager().onStateChange((state) => {
      if (state === State.PoweredOn) resolve();
      if (state === State.PoweredOff) reject(new Error('Turn on Bluetooth and try again'));
      if (state === State.Unsupported) reject(new Error('This phone has no Bluetooth LE support'));
      if (state === State.Unauthorized) reject(new Error('Bluetooth access was denied'));
    }, true);
  });
  try {
    await withTimeout(settled, RADIO_TIMEOUT_MS, 'Bluetooth is not responding');
  } finally {
    subscription?.remove();
  }
}

function toAdvertisement(device: BleDevice): Advertisement {
  return {
    id: device.id,
    name: device.localName ?? device.name,
    serviceUuids: device.serviceUUIDs ?? [],
    manufacturerData: parseManufacturerData(fromBase64(device.manufacturerData ?? '')),
  };
}

const radio: Radio = {
  scan(onFound, onError) {
    let stopped = false;
    ready()
      .then(() => {
        if (stopped) return;
        const options = { scanMode: ScanMode.LowLatency };
        return manager().startDeviceScan(null, options, (error, device) => {
          if (stopped) return;
          if (error) onError(error);
          else if (device) onFound(toAdvertisement(device));
        });
      })
      .catch((error) => {
        if (!stopped) onError(error);
      });
    return () => {
      if (stopped) return;
      stopped = true;
      instance?.stopDeviceScan().catch(() => {});
    };
  },

  async connect(id) {
    const device = await manager().connectToDevice(id, {
      requestMTU: PREFERRED_MTU,
      timeout: CONNECT_TIMEOUT_MS,
    });
    await device.discoverAllServicesAndCharacteristics();
    await device.requestConnectionPriority(ConnectionPriority.High).catch(() => {});
    return device.mtu;
  },

  async disconnect(id) {
    await manager()
      .cancelDeviceConnection(id)
      .catch(() => {});
  },

  onDisconnected(id, listener) {
    const subscription = manager().onDeviceDisconnected(id, listener);
    return () => subscription.remove();
  },

  subscribe(id, service, characteristic, onValue, onError) {
    const subscription = manager().monitorCharacteristicForDevice(
      id,
      service,
      characteristic,
      (error, update) => {
        if (error) onError(error);
        else if (update?.value) onValue(fromBase64(update.value));
      },
    );
    return () => subscription.remove();
  },

  async write(id, service, characteristic, value) {
    await manager().writeCharacteristicWithoutResponseForDevice(
      id,
      service,
      characteristic,
      toBase64(value),
    );
  },
};

export const scan = radio.scan;
export const openBleChannel = channelOpener(radio);
