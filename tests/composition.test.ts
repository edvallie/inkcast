import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { IndexedImage, QuarterTurns } from '../src/core/types';
import { defaultDriver } from '../src/drivers';
import { addTurns, colorMatrix, place, turnsToSuit } from '../src/imaging/composition';
import { toRgba } from '../src/imaging/dither';
import { SIX_COLOR_INKS as inks } from '../src/imaging/panels';

const ALL_TURNS: QuarterTurns[] = [0, 1, 2, 3];
const panel = { width: 1200, height: 1600 };
const centred = { fit: 'cover', anchor: 0.5 } as const;

/** Follow a viewer coordinate through the canvas transform to the panel. */
function toPanel(at: ReturnType<typeof place>, x: number, y: number) {
  const round = (v: number) => Math.round(v) + 0; // Adding zero turns -0 into 0.
  const angle = (at.degrees * Math.PI) / 180;
  return {
    x: round(at.translate.x + x * Math.cos(angle) - y * Math.sin(angle)),
    y: round(at.translate.y + x * Math.sin(angle) + y * Math.cos(angle)),
  };
}

for (const turns of ALL_TURNS) {
  test(`a panel-shaped picture exactly fills the panel at ${turns * 90}°`, () => {
    const picture = turns % 2 ? { width: 1600, height: 1200 } : panel;
    const at = place(picture, panel, { turns, ...centred });
    assert.deepEqual([at.x, at.y, at.width, at.height], [0, 0, picture.width, picture.height]);
    const a = toPanel(at, 0, 0);
    const b = toPanel(at, at.width, at.height);
    assert.deepEqual([Math.min(a.x, b.x), Math.min(a.y, b.y)], [0, 0]);
    assert.deepEqual([Math.max(a.x, b.x), Math.max(a.y, b.y)], [1200, 1600]);
  });

  test(`the preview shows the picture upright at ${turns * 90}°`, () => {
    // Put one red pixel where composing sends the viewer's top-left, then render the preview.
    const small = { width: 3, height: 4 };
    const picture = turns % 2 ? { width: 4, height: 3 } : small;
    const spot = toPanel(place(picture, small, { turns, ...centred }), 0, 0);
    const x = Math.min(spot.x, small.width - 1);
    const y = Math.min(spot.y, small.height - 1);
    const image: IndexedImage = { ...small, pixels: new Uint8Array(12) };
    image.pixels[y * small.width + x] = 3;

    const preview = toRgba(image, inks, turns);
    assert.deepEqual([preview.width, preview.height], [picture.width, picture.height]);
    assert.deepEqual([...preview.pixels.slice(0, 3)], [...inks[3].rgb]);
  });
}

test('the default panel gets pictures the right way up', () => {
  // Checked on a real device: a landscape picture's top-left belongs at the buffer's top-right.
  const turns = addTurns(1, defaultDriver.panel.baseTurns);
  const at = place({ width: 1600, height: 1200 }, defaultDriver.panel, { turns, ...centred });
  assert.deepEqual(toPanel(at, 0, 0), { x: 1200, y: 0 });
});

test('cropping keeps the chosen part and covers the panel', () => {
  const wide = { width: 3000, height: 1600 };
  const x = (anchor: number) => place(wide, panel, { turns: 0, fit: 'cover', anchor }).x + 0;
  assert.deepEqual([x(0), x(0.5), x(1)], [0, -900, -1800]);
});

test('fitting shows the whole picture, centred whatever the anchor', () => {
  const at = place({ width: 1200, height: 800 }, panel, { turns: 0, fit: 'contain', anchor: 0 });
  assert.deepEqual([at.x, at.y, at.width, at.height], [0, 400, 1200, 800]);
});

test('turns wrap around', () => {
  assert.equal(addTurns(3, 2), 1);
  assert.equal(addTurns(0, 0), 0);
});

test('the display is turned to suit the picture, keeping a half turn', () => {
  const wide = { width: 4, height: 3 };
  const tall = { width: 3, height: 4 };
  const suit = (picture: typeof wide) =>
    ALL_TURNS.map((turns) => turnsToSuit(picture, panel, turns));
  assert.deepEqual(suit(wide), [1, 1, 3, 3]);
  assert.deepEqual(suit(tall), [0, 0, 2, 2]);
  assert.deepEqual(suit({ width: 5, height: 5 }), ALL_TURNS);
  assert.equal(turnsToSuit(wide, wide, 0), 0);
});

test('colour adjustments', () => {
  const apply = (change: Partial<Parameters<typeof colorMatrix>[0]>, rgb: number[]) => {
    const m = colorMatrix({ brightness: 0, contrast: 0, saturation: 0, ...change });
    return [0, 1, 2].map((r) => rgb.reduce((sum, v, c) => sum + v * m[r * 5 + c], m[r * 5 + 4]));
  };
  const near = (actual: number[], expected: number[]) =>
    actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < 1e-9, `${actual}`));

  near(apply({}, [0.2, 0.4, 0.6]), [0.2, 0.4, 0.6]);
  near(apply({ brightness: 0.5 }, [0.2, 0.2, 0.2]), [0.45, 0.45, 0.45]);
  near(apply({ contrast: 0.5 }, [0.5, 0.7, 0.3]), [0.5, 0.8, 0.2]);
  near(apply({ saturation: 1 }, [0.5, 0.5, 0.5]), [0.5, 0.5, 0.5]);
  const grey = apply({ saturation: -1 }, [0.9, 0.1, 0.4]);
  near(grey, [grey[0], grey[0], grey[0]]);
});
