import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { toHex } from '../src/codecs/bytes';
import { AbortError } from '../src/core/async';
import type { Device, IndexedImage, SendProgress } from '../src/core/types';
import { defaultDriver, driverFor } from '../src/drivers';
import { spectra6Ble } from '../src/drivers/spectra6Ble';
import type { OpenChannel } from '../src/transport/channel';
import { FakeChannel } from './support/FakeChannel';

const device: Device = {
  id: '02:00:00:00:00:03',
  name: 'FRAME-0001',
  driverId: 'spectra6-ble',
  params: { hardwareId: '020000000001' },
};
const { width, height } = defaultDriver.panel;
const blank: IndexedImage = { width, height, pixels: new Uint8Array(width * height) };

const isRefresh = (request: Uint8Array) => request[1] === 0x04 && request[5] === 0x09;

let opened: Parameters<OpenChannel>[];
beforeEach(() => {
  opened = [];
});
const driverUsing = (channel: FakeChannel) =>
  spectra6Ble(async (...args) => {
    opened.push(args);
    args[3]?.onAwake?.();
    return channel;
  });

test('send runs every stage in order, then disconnects', async () => {
  const channel = new FakeChannel();
  const progress: SendProgress[] = [];
  await driverUsing(channel).send(device, blank, { onProgress: (p) => progress.push(p) });

  const stages = progress.map((p) => p.stage).filter((stage, i, all) => stage !== all[i - 1]);
  assert.deepEqual(stages, ['preparing', 'waking', 'connecting', 'sending', 'finishing']);
  assert.ok(progress.every(({ fraction: f = 0 }) => f >= 0 && f <= 1));

  assert.equal(opened[0][0], device.id);
  // An all-black picture compresses to 120,002 bytes: two full chunks and the last two bytes.
  const requests = channel.requests.map((r) => toHex(r.subarray(0, 6)));
  assert.deepEqual(requests, [
    '052101020001',
    '050701020002',
    '050401020006',
    '050401020006',
    '050401020006',
    '05040102000a',
    '050401020009',
  ]);
  assert.equal(toHex(channel.requests[0].subarray(8, 14)), device.params.hardwareId);
  assert.ok(channel.closed);
});

test('silence after the refresh request counts as success', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const channel = new FakeChannel((request) => (isRefresh(request) ? 'silence' : '03020000'));
  let settled = false;
  const sent = driverUsing(channel)
    .send(device, blank)
    .then(() => (settled = true));
  while (!settled) {
    t.mock.timers.tick(1000);
    await new Promise((resolve) => setImmediate(resolve));
  }
  await sent;
  assert.ok(isRefresh(channel.requests.at(-1)!));
  assert.ok(channel.closed);
});

test('a display that stops answering times out and is disconnected', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const channel = new FakeChannel(() => 'silence');
  let failure: Error | undefined;
  const sent = driverUsing(channel)
    .send(device, blank)
    .catch((error) => (failure = error));
  while (!failure) {
    t.mock.timers.tick(1000);
    await new Promise((resolve) => setImmediate(resolve));
  }
  await sent;
  assert.match(failure.message, /stopped responding/);
  assert.ok(channel.closed);
});

for (const [outcome, reply, message] of [
  ['rejects a request', '03020100', /rejected/],
  ['drops the connection', 'drop', /gone/],
] as const) {
  test(`send fails and disconnects when the display ${outcome}`, async () => {
    const channel = new FakeChannel((request) => (request[1] === 0x04 ? reply : '03020000'));
    await assert.rejects(driverUsing(channel).send(device, blank), message);
    assert.ok(channel.closed);
  });
}

test('cancelling before connecting never opens a channel', async () => {
  const controller = new AbortController();
  const sent = driverUsing(new FakeChannel()).send(device, blank, {
    signal: controller.signal,
    onProgress: () => controller.abort(),
  });
  await assert.rejects(sent, AbortError);
  assert.equal(opened.length, 0);
});

for (const stage of ['connecting', 'sending'] as const) {
  test(`cancelling while ${stage} disconnects without refreshing`, async () => {
    const channel = new FakeChannel();
    const controller = new AbortController();
    const sent = driverUsing(channel).send(device, blank, {
      signal: controller.signal,
      onProgress: (p) => p.stage === stage && controller.abort(),
    });
    await assert.rejects(sent, AbortError);
    assert.ok(channel.closed);
    assert.ok(!channel.requests.some(isRefresh));
  });
}

test('a failure to connect is passed on', async () => {
  const driver = spectra6Ble(() => Promise.reject(new Error('no luck')));
  await assert.rejects(driver.send(device, blank), /no luck/);
});

test('a picture of the wrong size is refused', async () => {
  const wrong = { width: 2, height: 2, pixels: new Uint8Array(4) };
  await assert.rejects(driverUsing(new FakeChannel()).send(device, wrong), /needs 1200×1600/);
});

test('driver lookup falls back to the default', () => {
  assert.equal(driverFor(device).id, device.driverId);
  assert.equal(driverFor(null), defaultDriver);
  assert.equal(driverFor({ ...device, driverId: 'retired' }), defaultDriver);
});
