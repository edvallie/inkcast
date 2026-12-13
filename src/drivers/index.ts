import type { Advertisement, Device, DeviceDriver } from '../core/types';
import type { OpenChannel } from '../transport/channel';
import { spectra6Ble } from './spectra6Ble';

// Loaded on first use, because it needs native code that only exists on a phone.
const openBle: OpenChannel = async (...args) =>
  (await import('../transport/ble')).openBleChannel(...args);

/** Every supported display family. Register new drivers here. */
export const drivers: readonly DeviceDriver[] = [spectra6Ble(openBle)];

/** Panel used for previews until a device is chosen. */
export const defaultDriver = drivers[0];

export function driverFor(device: Device | null): DeviceDriver {
  return drivers.find((driver) => driver.id === device?.driverId) ?? defaultDriver;
}

export function identify(advertisement: Advertisement): Device | null {
  for (const driver of drivers) {
    const device = driver.match(advertisement);
    if (device) return device;
  }
  return null;
}
