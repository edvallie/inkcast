import type { QuarterTurns } from '../core/types';

export type Fit = 'cover' | 'contain';

export interface Composition {
  turns: QuarterTurns;
  fit: Fit;
  /** Which part of the picture to keep when cropping: 0 = start, 0.5 = centre, 1 = end. */
  anchor: number;
  /** -1..1, where 0 leaves the picture alone. */
  brightness: number;
  contrast: number;
  saturation: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Placement {
  /** Canvas transform from viewer to panel coordinates: translate, then rotate. */
  translate: { x: number; y: number };
  degrees: number;
  /** Where the picture goes, in viewer coordinates. May overhang the edges. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export function addTurns(a: QuarterTurns, b: QuarterTurns): QuarterTurns {
  return ((a + b) % 4) as QuarterTurns;
}

/** Turn the display to suit the picture's shape, keeping any half turn already chosen. */
export function turnsToSuit(picture: Size, panel: Size, current: QuarterTurns): QuarterTurns {
  if (picture.width === picture.height) return current;
  const wide = picture.width > picture.height;
  const panelWide = panel.width > panel.height !== (current % 2 === 1);
  return wide === panelWide ? current : ((current ^ 1) as QuarterTurns);
}

/** Work out where a picture lands on a panel. `turns` runs from the viewer to the panel. */
export function place(
  picture: Size,
  panel: Size,
  { turns, fit, anchor }: Pick<Composition, 'turns' | 'fit' | 'anchor'>,
): Placement {
  const sideways = turns % 2 === 1;
  const viewWidth = sideways ? panel.height : panel.width;
  const viewHeight = sideways ? panel.width : panel.height;

  const scales = [viewWidth / picture.width, viewHeight / picture.height];
  const scale = fit === 'cover' ? Math.max(...scales) : Math.min(...scales);
  const width = picture.width * scale;
  const height = picture.height * scale;
  const along = fit === 'cover' ? anchor : 0.5;

  return {
    translate: {
      x: turns === 2 || turns === 3 ? panel.width : 0,
      y: turns === 1 || turns === 2 ? panel.height : 0,
    },
    degrees: turns === 0 ? 0 : -90 * turns,
    x: (viewWidth - width) * along,
    y: (viewHeight - height) * along,
    width,
    height,
  };
}

/** 4×5 colour matrix applying saturation, then contrast around mid-grey, then brightness. */
export function colorMatrix({
  brightness,
  contrast,
  saturation,
}: Pick<Composition, 'brightness' | 'contrast' | 'saturation'>): number[] {
  const s = 1 + saturation;
  const c = 1 + contrast;
  const offset = 0.5 * (1 - c) + brightness * 0.5;
  const [lr, lg, lb] = [0.2126 * (1 - s), 0.7152 * (1 - s), 0.0722 * (1 - s)];
  return [
    [lr + s, lg, lb],
    [lr, lg + s, lb],
    [lr, lg, lb + s],
  ]
    .flatMap((row) => [...row.map((v) => v * c), 0, offset])
    .concat([0, 0, 0, 1, 0]);
}
