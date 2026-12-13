const TABLE = new Uint16Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? (c >> 1) ^ 0x8408 : c >> 1;
  TABLE[i] = c;
}

/** CRC-16/KERMIT: reflected poly 0x1021, init 0, no final xor. */
export function crc16Kermit(data: Uint8Array): number {
  let crc = 0;
  for (let i = 0; i < data.length; i++) crc = (crc >> 8) ^ TABLE[(crc ^ data[i]) & 0xff];
  return crc;
}
