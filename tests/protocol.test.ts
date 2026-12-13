import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';

import { fromBase64, fromHex, toBase64, toHex } from '../src/codecs/bytes';
import { crc16Kermit } from '../src/codecs/crc16';
import { encodePayload } from '../src/drivers/spectra6Ble';
import { openSession } from '../src/protocols/tlv/messages';
import { TlvSession } from '../src/protocols/tlv/session';
import { FakeChannel } from './support/FakeChannel';
import vectors from './fixtures/vectors.json';

const SIZE = 960_000;
const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

function noise(): Uint8Array {
  let s = 12345;
  const next = () => (s = Number((BigInt(s) * 1103515245n + 12345n) & 0x7fffffffn)) >> 16;
  const codes = [0, 1, 2, 3, 5, 6];
  return Uint8Array.from({ length: SIZE }, (_, i) => {
    const a = next();
    const b = next();
    const high = codes[i % 3 ? a % 6 : 1];
    const low = codes[Math.floor(i / 400) % 2 ? b % 6 : 3];
    return (high << 4) | low;
  });
}

const buffers = {
  black: new Uint8Array(SIZE),
  white: new Uint8Array(SIZE).fill(0x11),
  noise: noise(),
};

for (const name of ['black', 'white', 'noise'] as const) {
  test(`payload matches reference encoder: ${name}`, async () => {
    const raw = buffers[name];
    assert.equal(crc16Kermit(raw), vectors[name].crc);
    const bytes = await encodePayload(raw);
    assert.equal(bytes.length, vectors[name].length);
    assert.equal(sha256(bytes), vectors[name].sha256);
  });
}

test('open-session request matches a known-good one', () => {
  const now = new Date(2026, 0, 2, 3, 4, 5);
  assert.equal(toHex(openSession(fromHex('020000000001'), now)), vectors.openSession);
});

test('upload sends the expected requests and packets', async () => {
  const channel = new FakeChannel(() => '03020000');
  const session = new TlvSession(channel);
  const progress: number[] = [];
  await session.open(fromHex('020000000001'));
  await session.upload(await encodePayload(buffers.noise), { onProgress: (f) => progress.push(f) });
  await session.refresh();

  const ids = channel.requests.map((r) => toHex(r.subarray(0, 6)));
  const chunks = channel.requests.length - 4;
  assert.deepEqual(ids, [
    '052101020001',
    '050701020002',
    ...Array(chunks).fill('050401020006'),
    '05040102000a',
    '050401020009',
  ]);
  assert.equal(
    sha256(Buffer.concat(channel.packets.slice(2, -2))),
    vectors.noise.chunkPacketsSha256,
  );
  assert.equal(progress.at(-1), 1);
  assert.ok(progress.every((f, i) => i === 0 || f >= progress[i - 1]));
});

test('rejections, disconnects and cancellation surface as errors', async () => {
  const id = fromHex('020000000001');
  await assert.rejects(new TlvSession(new FakeChannel(() => '03020100')).open(id), /rejected/);
  await assert.rejects(new TlvSession(new FakeChannel(() => 'drop')).open(id), /gone/);
  const signal = AbortSignal.abort();
  const session = new TlvSession(new FakeChannel(() => '03020000'));
  await assert.rejects(session.upload(new Uint8Array(10), { signal }), /Cancelled/);
});

test('base64 agrees with the platform', () => {
  for (let n = 0; n < 20; n++) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 73 + n) & 0xff);
    assert.equal(toBase64(bytes), Buffer.from(bytes).toString('base64'));
    assert.deepEqual(fromBase64(toBase64(bytes)), bytes);
  }
});
