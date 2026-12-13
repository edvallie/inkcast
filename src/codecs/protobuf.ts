/** Just enough protobuf wire format to write small messages. */

function varint(value: number): number[] {
  const out: number[] = [];
  let v = value;
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v = Math.floor(v / 128);
  }
  out.push(v);
  return out;
}

export function pbVarint(field: number, value: number): number[] {
  return [...varint(field << 3), ...varint(value)];
}

export function pbMessage(field: number, body: number[]): number[] {
  return [...varint((field << 3) | 2), ...varint(body.length), ...body];
}
