import type { IndexedImage, PanelSpec } from '../core/types';

/** Pack palette positions into a row-major frame buffer of ink codes, leftmost pixel in the high bits. */
export function packPixels(image: IndexedImage, panel: PanelSpec): Uint8Array {
  if (image.width !== panel.width || image.height !== panel.height) {
    throw new Error(
      `Image is ${image.width}×${image.height} but the panel needs ${panel.width}×${panel.height}`,
    );
  }
  const bpp = panel.bitsPerPixel;
  const codes = Uint8Array.from(panel.inks, (ink) => ink.code);
  const perByte = 8 / bpp;
  const stride = Math.ceil(panel.width / perByte);
  const out = new Uint8Array(stride * panel.height);
  let at = 0;
  for (let y = 0; y < panel.height; y++) {
    const row = y * stride;
    for (let x = 0; x < panel.width; x++) {
      const shift = 8 - bpp * ((x % perByte) + 1);
      out[row + Math.floor(x / perByte)] |= codes[image.pixels[at++]] << shift;
    }
  }
  return out;
}
