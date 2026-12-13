import { concat } from '../../codecs/bytes';
import { pbMessage, pbVarint } from '../../codecs/protobuf';

/**
 * Tagged request/response messages used by GATT-attached display controllers.
 *
 *   request:  05 <command> 01 02 00 <action> [<tag> <BER length> <value>]
 *   response: 03 02 00 00 [<tag> <BER length> <value>]
 */

const COMMAND = { image: 0x04, configure: 0x07, session: 0x21 } as const;
const STATUS_OK = [0x03, 0x02, 0x00, 0x00];

export function berLength(length: number): number[] {
  if (length < 0x80) return [length];
  const bytes: number[] = [];
  for (let n = length; n > 0; n >>>= 8) bytes.unshift(n & 0xff);
  return [0x80 | bytes.length, ...bytes];
}

function request(command: number, action: number, tag?: number, value: ArrayLike<number> = []) {
  const header = [0x05, command, 0x01, 0x02, 0x00, action];
  return tag === undefined
    ? Uint8Array.from(header)
    : concat(header, [tag], berLength(value.length), value);
}

export function isOk(response: Uint8Array): boolean {
  return STATUS_OK.every((byte, i) => response[i] === byte);
}

/** Opens a session and sets the device clock to local time. */
export function openSession(hardwareId: Uint8Array, now: Date): Uint8Array {
  const clock = [
    ...pbVarint(1, now.getHours()),
    ...pbVarint(2, now.getMinutes()),
    ...pbVarint(3, now.getSeconds()),
    ...pbVarint(4, now.getDate()),
    ...pbVarint(5, 0), // Meaning unconfirmed; 0 is the only value known to be accepted.
    ...pbVarint(6, now.getMonth() + 1),
    ...pbVarint(7, now.getFullYear()),
  ];
  const body = [...pbMessage(1, pbMessage(1, clock)), ...pbVarint(2, 1)];
  return request(COMMAND.session, 0x01, 0x02, concat(hardwareId, body));
}

/** Must precede an upload. The value's meaning is unconfirmed; 2 is known to work. */
export const prepareUpload = () => request(COMMAND.configure, 0x02, 0x02, [0x02]);
export const imageChunk = (chunk: Uint8Array) => request(COMMAND.image, 0x06, 0x06, chunk);
export const endUpload = () => request(COMMAND.image, 0x0a);
export const refreshDisplay = () => request(COMMAND.image, 0x09);
