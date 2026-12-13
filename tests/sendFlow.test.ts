import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decide, type SendSituation } from '../src/core/sendFlow';
import type { Device } from '../src/core/types';

const device = (id: string): Device => ({
  id,
  name: `Display ${id}`,
  driverId: 'made-up',
  params: {},
});
const home = device('home');
const other = device('other');
const main = { page: 'main', target: null } as const;
const picking = { page: 'send', target: null } as const;
const sendingTo = (target: Device) => ({ page: 'send', target }) as const;

const situation = (changes: Partial<SendSituation> = {}): SendSituation => ({
  view: main,
  defaultDevice: home,
  ready: true,
  failed: false,
  ...changes,
});

for (const kind of ['send', 'touch'] as const) {
  test(`${kind} on the main page goes straight to the default display`, () => {
    assert.deepEqual(decide(situation(), { kind }), { view: sendingTo(home), transfer: 'start' });
  });

  test(`${kind} without a default display asks for one`, () => {
    assert.deepEqual(decide(situation({ defaultDevice: null }), { kind }), { view: picking });
  });

  test(`${kind} does nothing until the picture is ready`, () => {
    assert.equal(decide(situation({ ready: false }), { kind }), null);
  });
}

test('a touch after a failure tries the same display again, not the default', () => {
  const failed = situation({ view: sendingTo(other), failed: true });
  assert.deepEqual(decide(failed, { kind: 'touch' }), {
    view: sendingTo(other),
    transfer: 'start',
  });
});

test('a touch only wakes the display while sending, after success, while picking or in settings', () => {
  const views = [
    sendingTo(home),
    picking,
    { page: 'settings', target: null } as const,
    { page: 'devices', target: null } as const,
  ];
  for (const view of views) assert.equal(decide(situation({ view }), { kind: 'touch' }), null);
});

test('an old failure does not make a touch send while picking', () => {
  assert.equal(decide(situation({ view: picking, failed: true }), { kind: 'touch' }), null);
});

test('the first display picked becomes the default', () => {
  const first = situation({ view: picking, defaultDevice: null });
  assert.deepEqual(decide(first, { kind: 'pick', device: other, fits: true }), {
    view: sendingTo(other),
    transfer: 'start',
    newDefault: other,
  });
});

test('picking another display leaves the default alone', () => {
  const decision = decide(situation({ view: picking }), {
    kind: 'pick',
    device: other,
    fits: true,
  });
  assert.deepEqual(decision, { view: sendingTo(other), transfer: 'start' });
});

test('a display with another panel is never sent the current picture', () => {
  for (const defaultDevice of [home, null]) {
    const decision = decide(situation({ view: picking, defaultDevice }), {
      kind: 'pick',
      device: other,
      fits: false,
    });
    assert.deepEqual(decision, { view: main, newDefault: other });
  }
});

test('picking does nothing until the picture is ready', () => {
  const waiting = situation({ view: picking, ready: false });
  assert.equal(decide(waiting, { kind: 'pick', device: other, fits: true }), null);
});

test('using another display and leaving both cancel the transfer', () => {
  const sending = situation({ view: sendingTo(home) });
  assert.deepEqual(decide(sending, { kind: 'pickAnother' }), { view: picking, transfer: 'cancel' });
  assert.deepEqual(decide(sending, { kind: 'close' }), { view: main, transfer: 'cancel' });
});
