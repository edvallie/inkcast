/**
 * Splits messages into packets, each led by one header byte:
 * bit 5 = more fragments follow, bits 0-2 = sequence number (mod 8).
 */
const MORE = 0x20;
const SEQUENCE_MASK = 0x07;

export function* fragments(message: Uint8Array, maxPacket: number): Generator<Uint8Array> {
  const size = maxPacket - 1;
  const count = Math.max(1, Math.ceil(message.length / size));
  for (let i = 0; i < count; i++) {
    const body = message.subarray(i * size, (i + 1) * size);
    const packet = new Uint8Array(body.length + 1);
    packet[0] = (i < count - 1 ? MORE : 0) | (i & SEQUENCE_MASK);
    packet.set(body, 1);
    yield packet;
  }
}

export class Reassembler {
  private bytes: number[] = [];

  /** Returns the whole message once its last fragment arrives. */
  feed(packet: Uint8Array): Uint8Array | null {
    if (packet.length === 0) return null;
    for (let i = 1; i < packet.length; i++) this.bytes.push(packet[i]);
    if (packet[0] & MORE) return null;
    const message = Uint8Array.from(this.bytes);
    this.bytes = [];
    return message;
  }
}
