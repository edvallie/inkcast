import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Advertisement } from '../src/core/types';
import { identify } from '../src/drivers';
import { hardwareId } from '../src/drivers/spectra6Ble';
import { fromHex } from '../src/codecs/bytes';
import { dither, toRgba } from '../src/imaging/dither';
import { packPixels } from '../src/imaging/pack';
import { SIX_COLOR_INKS as inks } from '../src/imaging/panels';

const solid = (w: number, h: number, rgb: number[]) =>
  Uint8Array.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : rgb[i % 4]));

for (const method of ['floyd-steinberg', 'atkinson', 'none'] as const) {
  test(`${method}: pure black and white stay clean`, async () => {
    const black = await dither(solid(64, 64, [0, 0, 0]), 64, 64, inks, method);
    const white = await dither(solid(64, 64, [255, 255, 255]), 64, 64, inks, method);
    assert.ok(black.pixels.every((p) => p === 0));
    assert.ok(white.pixels.every((p) => p === 1));
  });
}

test('error diffusion preserves average tone', async () => {
  const size = 128;
  const image = await dither(
    solid(size, size, [128, 128, 128]),
    size,
    size,
    inks,
    'floyd-steinberg',
  );
  const rgba = toRgba(image, inks, 0).pixels;
  for (const channel of [0, 1, 2]) {
    let sum = 0;
    for (let i = channel; i < rgba.length; i += 4) sum += rgba[i];
    const target = (inks[0].rgb[channel] + inks[1].rgb[channel]) / 2;
    assert.ok(Math.abs(sum / (size * size) - target) < 5);
  }
});

test('packs the left pixel into the high nibble, using ink codes', () => {
  const panel = { width: 4, height: 1, bitsPerPixel: 4, inks, baseTurns: 0 } as const;
  const packed = packPixels({ width: 4, height: 1, pixels: Uint8Array.from([1, 4, 5, 2]) }, panel);
  assert.deepEqual([...packed], [0x15, 0x62]);
});

test('preview rotation undoes the mounting rotation', () => {
  // Native 2×3:  K W / Y R / B G
  const image = { width: 2, height: 3, pixels: Uint8Array.from([0, 1, 2, 3, 4, 5]) };
  const seen = (turns: 0 | 1 | 2 | 3) => {
    const { pixels } = toRgba(image, inks, turns);
    return Array.from({ length: 6 }, (_, i) =>
      inks.findIndex((ink) => ink.rgb.every((v, c) => v === pixels[i * 4 + c])),
    );
  };
  assert.deepEqual(seen(0), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(seen(1), [4, 2, 0, 5, 3, 1]);
  assert.deepEqual(seen(2), [5, 4, 3, 2, 1, 0]);
  assert.deepEqual(seen(3), [1, 3, 5, 0, 2, 4]);
});

test('drivers claim only their own devices', () => {
  const ad: Advertisement = {
    id: '02:00:00:00:00:03',
    name: 'FRAME-0001',
    serviceUuids: [],
    manufacturerData: new Map([[0xffff, fromHex('02000000000100000000a256')]]),
  };
  assert.equal(identify(ad)?.params.hardwareId, '020000000001');
  assert.equal(hardwareId({ ...ad, manufacturerData: new Map() }), '020000000001');
  assert.equal(identify({ ...ad, name: 'Headphones' }), null);
});
