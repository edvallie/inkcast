import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AbortError } from '../src/core/async';
import type { Advertisement } from '../src/core/types';
import { channelOpener, LOCATE_TIMEOUT_MS } from '../src/transport/connect';
import { parseManufacturerData, type Radio } from '../src/transport/radio';

const ID = '02:00:00:00:00:03';
const advertisement = (id: string): Advertisement => ({
  id,
  name: null,
  serviceUuids: [],
  manufacturerData: new Map(),
});
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** A radio whose events are fired by hand. `connects` scripts the outcome of each attempt. */
class FakeRadio implements Radio {
  log: string[] = [];
  written: Uint8Array[] = [];
  found: (advertisement: Advertisement) => void = () => {};
  scanFailed: (error: Error) => void = () => {};
  dropped: () => void = () => {};
  value: (value: Uint8Array) => void = () => {};
  valueFailed: (error: Error) => void = () => {};
  private failPending: (error: Error) => void = () => {};

  constructor(private readonly connects: (number | Error | 'hang')[] = [512]) {}

  scan(onFound: typeof this.found, onError: typeof this.scanFailed) {
    this.log.push('scan');
    this.found = onFound;
    this.scanFailed = onError;
    return () => void this.log.push('stop scan');
  }
  async connect() {
    this.log.push('connect');
    const outcome = this.connects.shift() ?? new Error('unscripted');
    if (outcome instanceof Error) throw outcome;
    if (outcome !== 'hang') return outcome;
    return new Promise<number>((_, reject) => (this.failPending = reject));
  }
  async disconnect() {
    this.log.push('disconnect');
    this.failPending(new Error('Operation was cancelled'));
  }
  onDisconnected(_id: string, listener: () => void) {
    this.dropped = listener;
    return () => void this.log.push('stop watching');
  }
  subscribe(
    _id: string,
    _service: string,
    _characteristic: string,
    onValue: typeof this.value,
    onError: typeof this.valueFailed,
  ) {
    this.value = onValue;
    this.valueFailed = onError;
    return () => void this.log.push('unsubscribe');
  }
  async write(_id: string, _service: string, _characteristic: string, value: Uint8Array) {
    this.written.push(value);
  }
}

function open(radio: FakeRadio, signal?: AbortSignal) {
  const onAwake = () => radio.log.push('awake');
  return channelOpener(radio)(ID, 'service', 'characteristic', { signal, onAwake });
}

/** Open a channel to a display that is awake. */
async function openAwake(radio: FakeRadio, signal?: AbortSignal) {
  const opening = open(radio, signal);
  radio.found(advertisement(ID));
  return opening;
}

test('waits for the right display to wake before connecting', async () => {
  const radio = new FakeRadio();
  const opening = open(radio);
  radio.found(advertisement('02:00:00:00:00:99'));
  await settle();
  assert.deepEqual(radio.log, ['scan']);

  radio.found(advertisement(ID));
  await opening;
  assert.deepEqual(radio.log, ['scan', 'stop scan', 'awake', 'connect']);
});

test('gives up on a display that never wakes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const radio = new FakeRadio();
  const opening = open(radio);
  t.mock.timers.tick(LOCATE_TIMEOUT_MS);
  await assert.rejects(opening, /never woke up/);
  assert.deepEqual(radio.log, ['scan', 'stop scan']);
});

test('scan problems are reported as they are', async () => {
  const radio = new FakeRadio();
  const opening = open(radio);
  radio.scanFailed(new Error('Turn on Bluetooth and try again'));
  await assert.rejects(opening, /Turn on Bluetooth/);
});

test('cancelling while waiting stops the scan', async () => {
  const radio = new FakeRadio();
  const controller = new AbortController();
  const opening = open(radio, controller.signal);
  controller.abort();
  await assert.rejects(opening, AbortError);
  assert.deepEqual(radio.log, ['scan', 'stop scan']);
});

test('an already cancelled request does not touch the radio', async () => {
  const radio = new FakeRadio();
  await assert.rejects(open(radio, AbortSignal.abort()), AbortError);
  assert.deepEqual(radio.log, []);
});

test('retries a failed connection once', async () => {
  const radio = new FakeRadio([new Error('busy'), 100]);
  assert.equal((await openAwake(radio)).maxPacket, 97);
  assert.deepEqual(radio.log.slice(3), ['connect', 'disconnect', 'connect']);
});

test('reports why connecting failed after the last attempt', async () => {
  const radio = new FakeRadio([new Error('busy'), new Error('out of range')]);
  await assert.rejects(openAwake(radio), /Could not connect.*\(out of range\)/);
});

test('cancelling while connecting fails at once and does not retry', async () => {
  const radio = new FakeRadio(['hang', 512]);
  const controller = new AbortController();
  const opening = openAwake(radio, controller.signal);
  await settle();
  controller.abort();
  await assert.rejects(opening, AbortError);
  assert.equal(radio.log.filter((entry) => entry === 'connect').length, 1);
});

for (const [mtu, maxPacket] of [
  [23, 20],
  [512, 509],
  [515, 512],
  [517, 512],
]) {
  test(`MTU ${mtu} allows packets of ${maxPacket} bytes`, async () => {
    assert.equal((await openAwake(new FakeRadio([mtu]))).maxPacket, maxPacket);
  });
}

test('packets pass both ways', async () => {
  const radio = new FakeRadio();
  const channel = await openAwake(radio);
  const received: Uint8Array[] = [];
  radio.value(Uint8Array.of(0)); // Nobody is listening yet; must not throw.
  channel.onPacket((packet) => received.push(packet));
  radio.value(Uint8Array.of(1, 2));
  await channel.write(Uint8Array.of(3));
  assert.deepEqual(received, [Uint8Array.of(1, 2)]);
  assert.deepEqual(radio.written, [Uint8Array.of(3)]);
});

test('a lost connection is reported once, even to a late listener', async () => {
  const radio = new FakeRadio();
  const channel = await openAwake(radio);
  radio.dropped();
  radio.valueFailed(new Error('second'));
  const reasons: string[] = [];
  channel.onClose((reason) => reasons.push(reason.message));
  assert.deepEqual(reasons, ['The display disconnected']);
});

test('closing cleans up and is not reported as a lost connection', async () => {
  const radio = new FakeRadio();
  const channel = await openAwake(radio);
  let reported = false;
  channel.onClose(() => (reported = true));
  await channel.close();
  radio.dropped();
  assert.ok(!reported);
  assert.deepEqual(radio.log.slice(-3), ['unsubscribe', 'stop watching', 'disconnect']);
});

test('manufacturer data splits into company id and payload', () => {
  const parsed = parseManufacturerData(Uint8Array.of(0x34, 0x12, 9, 8));
  assert.deepEqual([...parsed], [[0x1234, Uint8Array.of(9, 8)]]);
  assert.equal(parseManufacturerData(Uint8Array.of(1)).size, 0);
});
