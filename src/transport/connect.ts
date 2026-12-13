import { AbortError, throwIfAborted } from '../core/async';
import type { OpenChannel } from './channel';
import type { Radio } from './radio';

export const LOCATE_TIMEOUT_MS = 60_000;
const CONNECT_ATTEMPTS = 2;
const ATT_HEADER = 3;
/** GATT's limit on a value. Exceeding it can crash Android's Bluetooth service, whatever the MTU. */
const MAX_VALUE = 512;

/**
 * Wait until a known device is heard. Sleeping displays stay silent until the user wakes them, and
 * hearing one also teaches the system its address type, without which connecting can fail.
 */
async function locate(radio: Radio, id: string, signal?: AbortSignal): Promise<void> {
  throwIfAborted(signal);
  return new Promise((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      stop();
      if (error) reject(error);
      else resolve();
    };
    const cancel = () => finish(new AbortError());
    const timer = setTimeout(
      () => finish(new Error('The display never woke up. Try again and wake it when asked')),
      LOCATE_TIMEOUT_MS,
    );
    const stop = radio.scan((advertisement) => {
      if (advertisement.id === id) finish();
    }, finish);
    signal?.addEventListener('abort', cancel);
  });
}

/** Connect, retrying once because first attempts often fail. Resolves to the MTU. */
async function connect(radio: Radio, id: string, signal?: AbortSignal): Promise<number> {
  // Dropping the connection makes whatever is pending fail at once.
  const cancel = () => void radio.disconnect(id);
  signal?.addEventListener('abort', cancel);
  let failure: unknown;
  try {
    for (let attempt = 0; attempt < CONNECT_ATTEMPTS; attempt++) {
      throwIfAborted(signal);
      try {
        return await radio.connect(id);
      } catch (error) {
        failure = error;
        await radio.disconnect(id);
      }
    }
    throwIfAborted(signal);
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
  const detail = failure instanceof Error ? ` (${failure.message})` : '';
  throw new Error(`Could not connect. Make sure the display is awake and nearby${detail}`);
}

export function channelOpener(radio: Radio): OpenChannel {
  return async (id, service, characteristic, { signal, onAwake } = {}) => {
    await locate(radio, id, signal);
    onAwake?.();
    const mtu = await connect(radio, id, signal);

    let onPacket: (packet: Uint8Array) => void = () => {};
    let onClose: (reason: Error) => void = () => {};
    let closedBy: Error | null = null;
    const fail = (reason: Error) => {
      if (closedBy) return;
      closedBy = reason;
      onClose(reason);
    };
    const stopWatching = radio.onDisconnected(id, () =>
      fail(new Error('The display disconnected')),
    );
    const unsubscribe = radio.subscribe(
      id,
      service,
      characteristic,
      (value) => onPacket(value),
      fail,
    );

    return {
      maxPacket: Math.min(mtu - ATT_HEADER, MAX_VALUE),
      write: (packet) => radio.write(id, service, characteristic, packet),
      onPacket(listener) {
        onPacket = listener;
      },
      onClose(listener) {
        onClose = listener;
        if (closedBy) listener(closedBy);
      },
      async close() {
        closedBy ??= new Error('Closed');
        unsubscribe();
        stopWatching();
        await radio.disconnect(id);
      },
    };
  };
}
