import type { Advertisement } from '../core/types';

/** The few Bluetooth LE operations we rely on, so connection logic can run without a radio. */
export interface Radio {
  /** Report advertisements until the returned function is called. */
  scan(
    onFound: (advertisement: Advertisement) => void,
    onError: (error: Error) => void,
  ): () => void;
  /** Connect and get ready for traffic. Resolves to the negotiated MTU. */
  connect(deviceId: string): Promise<number>;
  /** Never rejects. Also makes a pending `connect` fail. */
  disconnect(deviceId: string): Promise<void>;
  onDisconnected(deviceId: string, listener: () => void): () => void;
  subscribe(
    deviceId: string,
    service: string,
    characteristic: string,
    onValue: (value: Uint8Array) => void,
    onError: (error: Error) => void,
  ): () => void;
  /** Resolves when the radio stack has taken the value, which is our flow control. */
  write(
    deviceId: string,
    service: string,
    characteristic: string,
    value: Uint8Array,
  ): Promise<void>;
}

/** Split an advertisement's manufacturer field into its little-endian company id and payload. */
export function parseManufacturerData(raw: Uint8Array): ReadonlyMap<number, Uint8Array> {
  return raw.length < 2 ? new Map() : new Map([[raw[0] | (raw[1] << 8), raw.slice(2)]]);
}
