import { throwIfAborted, withTimeout } from '../../core/async';
import { toHex } from '../../codecs/bytes';
import type { Channel } from '../../transport/channel';
import { fragments, Reassembler } from './fragments';
import * as messages from './messages';

const CHUNK_SIZE = 60_000;
const REPLY_TIMEOUT_MS = 10_000;
const CHUNK_TIMEOUT_MS = 30_000;
const REFRESH_REPLY_TIMEOUT_MS = 5_000;

interface UploadOptions {
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

interface Waiter {
  resolve(message: Uint8Array): void;
  reject(error: Error): void;
}

/** One request at a time, each answered by a single response. */
export class TlvSession {
  private readonly reassembler = new Reassembler();
  private waiter: Waiter | null = null;
  private closed: Error | null = null;

  constructor(private readonly channel: Channel) {
    channel.onPacket((packet) => {
      const message = this.reassembler.feed(packet);
      if (message) this.waiter?.resolve(message);
    });
    channel.onClose((reason) => {
      this.closed = reason;
      this.waiter?.reject(reason);
    });
  }

  async open(hardwareId: Uint8Array, now = new Date()): Promise<void> {
    await this.request(messages.openSession(hardwareId, now));
  }

  async upload(payload: Uint8Array, { signal, onProgress }: UploadOptions = {}): Promise<void> {
    await this.request(messages.prepareUpload(), { signal });
    for (let at = 0; at < payload.length; at += CHUNK_SIZE) {
      const chunk = payload.subarray(at, at + CHUNK_SIZE);
      await this.request(messages.imageChunk(chunk), {
        signal,
        timeoutMs: CHUNK_TIMEOUT_MS,
        onProgress: (fraction) => onProgress?.((at + fraction * chunk.length) / payload.length),
      });
    }
    await this.request(messages.endUpload(), { signal });
  }

  /** Redrawing may start without a reply, so silence counts as success. */
  async refresh(): Promise<void> {
    const reply = this.nextMessage();
    reply.catch(() => {});
    await this.write(messages.refreshDisplay());
    const response = await Promise.race([
      reply.catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), REFRESH_REPLY_TIMEOUT_MS)),
    ]);
    this.waiter = null;
    if (response) assertOk(response);
  }

  private async request(
    message: Uint8Array,
    { timeoutMs = REPLY_TIMEOUT_MS, ...options }: UploadOptions & { timeoutMs?: number } = {},
  ): Promise<void> {
    // Listen before writing: the reply can beat the last write's completion.
    const reply = this.nextMessage();
    reply.catch(() => {});
    try {
      await this.write(message, options);
      assertOk(await withTimeout(reply, timeoutMs, 'The display stopped responding'));
    } finally {
      this.waiter = null;
    }
  }

  private nextMessage(): Promise<Uint8Array> {
    return new Promise((resolve, reject) => {
      if (this.closed) reject(this.closed);
      else this.waiter = { resolve, reject };
    });
  }

  private async write(message: Uint8Array, { signal, onProgress }: UploadOptions = {}) {
    let sent = 0;
    for (const packet of fragments(message, this.channel.maxPacket)) {
      throwIfAborted(signal);
      if (this.closed) throw this.closed;
      await this.channel.write(packet);
      sent += packet.length - 1;
      onProgress?.(sent / message.length);
    }
  }
}

function assertOk(response: Uint8Array): void {
  if (!messages.isOk(response)) {
    throw new Error(`The display rejected the request (${toHex(response.subarray(0, 8))})`);
  }
}
