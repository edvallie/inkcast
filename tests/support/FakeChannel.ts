import { fromHex } from '../../src/codecs/bytes';
import { fragments, Reassembler } from '../../src/protocols/tlv/fragments';
import type { Channel } from '../../src/transport/channel';

/** A response in hex, nothing at all, or a lost connection. */
type Reply = string | 'silence' | 'drop';

/** Acts as the display: reassembles requests and answers each one. */
export class FakeChannel implements Channel {
  readonly maxPacket = 509;
  readonly packets: Uint8Array[] = [];
  readonly requests: Uint8Array[] = [];
  private readonly reassembler = new Reassembler();
  private listener: (packet: Uint8Array) => void = () => {};
  private closeListener: (reason: Error) => void = () => {};

  constructor(private readonly reply: (request: Uint8Array) => Reply = () => '03020000') {}

  async write(packet: Uint8Array) {
    this.packets.push(packet);
    const message = this.reassembler.feed(packet);
    if (!message) return;
    this.requests.push(message);
    const reply = this.reply(message);
    if (reply === 'silence') return;
    if (reply === 'drop') this.closeListener(new Error('gone'));
    // Synchronous on purpose: replies may arrive before the write resolves.
    else for (const part of fragments(fromHex(reply), 4)) this.listener(part);
  }
  onPacket(listener: (packet: Uint8Array) => void) {
    this.listener = listener;
  }
  onClose(listener: (reason: Error) => void) {
    this.closeListener = listener;
  }
  closed = false;
  async close() {
    this.closed = true;
  }
}
