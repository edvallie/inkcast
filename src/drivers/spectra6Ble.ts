import { concat, fromHex, toHex } from '../codecs/bytes';
import { crc16Kermit } from '../codecs/crc16';
import { heatshrinkEncode } from '../codecs/heatshrink';
import { throwIfAborted } from '../core/async';
import type { Advertisement, DeviceDriver, PanelSpec } from '../core/types';
import { packPixels } from '../imaging/pack';
import { SIX_COLOR_INKS } from '../imaging/panels';
import { TlvSession } from '../protocols/tlv/session';
import type { OpenChannel } from '../transport/channel';

const ID = 'spectra6-ble';
const NAME_PREFIX = 'FRAME-';
const MANUFACTURER_ID = 0xffff;
const SERVICE = 'ee8e0001-8a02-4918-919d-e974aebff0a9';
const CHARACTERISTIC = 'ee8e0003-8a02-4918-919d-e974aebff0a9';
const COMPRESSION = { window: 11, lookahead: 4 };

const panel: PanelSpec = {
  width: 1200,
  height: 1600,
  bitsPerPixel: 4,
  inks: SIX_COLOR_INKS,
  baseTurns: 2, // Scans from the corner that ends up at the bottom right.
};

/** The controller identifies itself by its base MAC: advertised, or the radio address minus two. */
export function hardwareId(advertisement: Advertisement): string | null {
  const data = advertisement.manufacturerData.get(MANUFACTURER_ID);
  if (data && data.length >= 6) return toHex(data.subarray(0, 6));
  if (!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(advertisement.id)) return null;
  const address = parseInt(advertisement.id.replace(/:/g, ''), 16);
  return (address - 2).toString(16).padStart(12, '0');
}

/** Compressed frame buffer followed by a checksum of the uncompressed one. */
export async function encodePayload(
  raw: Uint8Array,
  options?: Parameters<typeof heatshrinkEncode>[2],
): Promise<Uint8Array> {
  const crc = crc16Kermit(raw);
  return concat(await heatshrinkEncode(raw, COMPRESSION, options), [crc >> 8, crc & 0xff]);
}

export const spectra6Ble = (openChannel: OpenChannel): DeviceDriver => ({
  id: ID,
  label: 'Six-colour e-paper · 1200 × 1600',
  panel,
  wakeHint: 'Touch the back of your phone to the display to wake it',

  match(advertisement) {
    const { id, name, serviceUuids } = advertisement;
    const known =
      name?.startsWith(NAME_PREFIX) || serviceUuids.some((uuid) => uuid.toLowerCase() === SERVICE);
    const hardware = known ? hardwareId(advertisement) : null;
    if (!hardware) return null;
    return { id, name: name ?? 'E-ink display', driverId: ID, params: { hardwareId: hardware } };
  },

  async send(device, image, { signal, onProgress } = {}) {
    onProgress?.({ stage: 'preparing', fraction: 0 });
    const payload = await encodePayload(packPixels(image, panel), {
      signal,
      onProgress: (fraction) => onProgress?.({ stage: 'preparing', fraction }),
    });

    onProgress?.({ stage: 'waking' });
    const channel = await openChannel(device.id, SERVICE, CHARACTERISTIC, {
      signal,
      onAwake: () => onProgress?.({ stage: 'connecting' }),
    });
    try {
      throwIfAborted(signal);
      const session = new TlvSession(channel);
      await session.open(fromHex(device.params.hardwareId));
      await session.upload(payload, {
        signal,
        onProgress: (fraction) => onProgress?.({ stage: 'sending', fraction }),
      });
      onProgress?.({ stage: 'finishing' });
      await session.refresh();
    } finally {
      await channel.close();
    }
  },
});
