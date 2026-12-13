import type { Ink } from '../core/types';

/**
 * Six-pigment colour e-paper. The rgb values approximate how the inks look on the panel (muted,
 * with greyish paper) rather than ideal primaries, which gives better mixes when dithering.
 */
export const SIX_COLOR_INKS: readonly Ink[] = [
  { name: 'Black', code: 0, rgb: [25, 30, 33] },
  { name: 'White', code: 1, rgb: [232, 232, 232] },
  { name: 'Yellow', code: 2, rgb: [239, 222, 68] },
  { name: 'Red', code: 3, rgb: [178, 19, 24] },
  { name: 'Blue', code: 5, rgb: [33, 87, 186] },
  { name: 'Green', code: 6, rgb: [18, 95, 32] },
];
