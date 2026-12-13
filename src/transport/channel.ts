/** Packet pipe to a device. Protocols talk to this and never to a radio library directly. */
export interface Channel {
  /** Largest packet `write` accepts, in bytes. */
  readonly maxPacket: number;
  write(packet: Uint8Array): Promise<void>;
  onPacket(listener: (packet: Uint8Array) => void): void;
  onClose(listener: (reason: Error) => void): void;
  close(): Promise<void>;
}

export interface OpenOptions {
  signal?: AbortSignal;
  /** The device has been heard and connecting is about to start. */
  onAwake?: () => void;
}

/** Opens a channel over one characteristic that accepts writes and notifies replies. */
export type OpenChannel = (
  deviceId: string,
  service: string,
  characteristic: string,
  options?: OpenOptions,
) => Promise<Channel>;
