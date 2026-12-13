import { throwIfAborted, yieldToUi } from '../core/async';
import type { IndexedImage, PanelSpec, QuarterTurns, Rgb } from '../core/types';

export type DitherMethod = 'floyd-steinberg' | 'atkinson' | 'none';

/** [dx, dy, weight]; dx is mirrored on right-to-left rows. */
type Kernel = readonly (readonly [number, number, number])[];

const KERNELS: Record<DitherMethod, Kernel> = {
  'floyd-steinberg': [
    [1, 0, 7 / 16],
    [-1, 1, 3 / 16],
    [0, 1, 5 / 16],
    [1, 1, 1 / 16],
  ],
  atkinson: [
    [1, 0, 1 / 8],
    [2, 0, 1 / 8],
    [-1, 1, 1 / 8],
    [0, 1, 1 / 8],
    [1, 1, 1 / 8],
    [0, 2, 1 / 8],
  ],
  none: [],
};

const PAD = 2;
const ROWS = 3;
const YIELD_ROWS = 64;

const luma = (c: Rgb) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;

/** Nearest-ink table over 5 bits per channel. */
function buildNearestTable(inks: readonly Rgb[]): Uint8Array {
  const table = new Uint8Array(1 << 15);
  for (let key = 0; key < table.length; key++) {
    const r = ((key >> 10) * 255) / 31;
    const g = (((key >> 5) & 31) * 255) / 31;
    const b = ((key & 31) * 255) / 31;
    let best = Infinity;
    inks.forEach((ink, i) => {
      const d = (r - ink[0]) ** 2 * 0.3 + (g - ink[1]) ** 2 * 0.59 + (b - ink[2]) ** 2 * 0.11;
      if (d < best) {
        best = d;
        table[key] = i;
      }
    });
  }
  return table;
}

/** Reduce RGBA pixels to the panel's inks with serpentine error diffusion. */
export async function dither(
  rgba: Uint8Array,
  width: number,
  height: number,
  inks: PanelSpec['inks'],
  method: DitherMethod,
  signal?: AbortSignal,
): Promise<IndexedImage> {
  const colors = inks.map((ink) => ink.rgb);
  const nearest = buildNearestTable(colors);
  const flat = Float32Array.from(colors.flat());

  // Paper is never pure white nor ink pure black. Squeeze the source into the range the panel can
  // reach, otherwise highlights and shadows accumulate error that can never be paid back.
  const dark = colors.reduce((a, b) => (luma(b) < luma(a) ? b : a));
  const light = colors.reduce((a, b) => (luma(b) > luma(a) ? b : a));
  const tone = [0, 1, 2].map((c) =>
    Float32Array.from({ length: 256 }, (_, v) => dark[c] + ((light[c] - dark[c]) * v) / 255),
  );

  const kernel = KERNELS[method];
  const stride = (width + PAD * 2) * 3;
  const errors = Array.from({ length: ROWS }, () => new Float32Array(stride));
  const pixels = new Uint8Array(width * height);
  const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

  for (let y = 0; y < height; y++) {
    const dir = y & 1 ? -1 : 1;
    const row = errors[0];
    for (let n = 0, x = dir > 0 ? 0 : width - 1; n < width; n++, x += dir) {
      const at = y * width + x;
      const e = (x + PAD) * 3;
      const r = clamp(tone[0][rgba[at * 4]] + row[e]);
      const g = clamp(tone[1][rgba[at * 4 + 1]] + row[e + 1]);
      const b = clamp(tone[2][rgba[at * 4 + 2]] + row[e + 2]);
      const key =
        (Math.round((r * 31) / 255) << 10) |
        (Math.round((g * 31) / 255) << 5) |
        Math.round((b * 31) / 255);
      const ink = nearest[key];
      pixels[at] = ink;

      const er = r - flat[ink * 3];
      const eg = g - flat[ink * 3 + 1];
      const eb = b - flat[ink * 3 + 2];
      for (let k = 0; k < kernel.length; k++) {
        const cell = kernel[k];
        const target = errors[cell[1]];
        const t = e + cell[0] * dir * 3;
        target[t] += er * cell[2];
        target[t + 1] += eg * cell[2];
        target[t + 2] += eb * cell[2];
      }
    }
    errors.push(errors.shift()!.fill(0));

    if (y % YIELD_ROWS === YIELD_ROWS - 1) {
      await yieldToUi();
      throwIfAborted(signal);
    }
  }
  return { width, height, pixels };
}

/**
 * Render palette positions back to RGBA as a viewer would see them, undoing the quarter turns
 * applied for the way the panel is mounted.
 */
export function toRgba(image: IndexedImage, inks: PanelSpec['inks'], turns: QuarterTurns) {
  const { width: w, height: h, pixels: source } = image;
  const sideways = turns % 2 === 1;
  const width = sideways ? h : w;
  const height = sideways ? w : h;
  // Native position of the viewer's top-left pixel, and the steps for moving right and down.
  const [origin, right, down] = (
    [
      [0, 1, w],
      [(h - 1) * w, -w, 1],
      [w * h - 1, -1, -w],
      [w - 1, w, -1],
    ] as const
  )[turns];

  const pixels = new Uint8Array(width * height * 4);
  let o = 0;
  for (let y = 0; y < height; y++) {
    let at = origin + y * down;
    for (let x = 0; x < width; x++, at += right, o += 4) {
      const c = inks[source[at]].rgb;
      pixels[o] = c[0];
      pixels[o + 1] = c[1];
      pixels[o + 2] = c[2];
      pixels[o + 3] = 255;
    }
  }
  return { width, height, pixels };
}
