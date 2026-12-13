/** Core contracts. Everything device-specific lives behind these interfaces. */

export type Rgb = readonly [number, number, number];

/** One ink a panel can show. */
export interface Ink {
  name: string;
  /** Value the panel expects for this ink in its frame buffer. */
  code: number;
  /** Approximate on-panel appearance; used for both colour matching and preview. */
  rgb: Rgb;
}

/** Physical description of a panel, in its native scan orientation. */
export interface PanelSpec {
  width: number;
  height: number;
  bitsPerPixel: 1 | 2 | 4 | 8;
  inks: readonly Ink[];
  /** Turns from the way the device stands to its scan orientation, added to every picture. */
  baseTurns: QuarterTurns;
}

/** A device seen while scanning, before any driver has claimed it. */
export interface Advertisement {
  id: string;
  name: string | null;
  serviceUuids: readonly string[];
  /** Manufacturer payload keyed by company id. */
  manufacturerData: ReadonlyMap<number, Uint8Array>;
}

/** A device claimed by a driver. Plain JSON, so it can be persisted. */
export interface Device {
  id: string;
  name: string;
  driverId: string;
  /** Whatever the driver needs to reconnect later. Opaque to the rest of the app. */
  params: Record<string, string>;
}

/** Counter-clockwise quarter turns from the viewer's picture to the panel's native orientation. */
export type QuarterTurns = 0 | 1 | 2 | 3;

/** Picture ready for a panel: one palette position per pixel, native orientation. */
export interface IndexedImage {
  width: number;
  height: number;
  /** Positions in `PanelSpec.inks` (not ink codes). */
  pixels: Uint8Array;
}

/** `waking` lasts until the display is heard, which may need the user to do something. */
export type SendStage = 'preparing' | 'waking' | 'connecting' | 'sending' | 'finishing';

export interface SendProgress {
  stage: SendStage;
  /** 0..1 within the stage, when measurable. */
  fraction?: number;
}

export interface SendOptions {
  signal?: AbortSignal;
  onProgress?: (progress: SendProgress) => void;
}

/** Support for one family of displays. Add new hardware by implementing this. */
export interface DeviceDriver {
  id: string;
  label: string;
  panel: PanelSpec;
  /** Tells the user how to wake a sleeping display. */
  wakeHint: string;
  /** Claim an advertised device, or return null if it isn't one of ours. */
  match(advertisement: Advertisement): Device | null;
  send(device: Device, image: IndexedImage, options?: SendOptions): Promise<void>;
}
