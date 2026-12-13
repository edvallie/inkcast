import type { SkImage } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';

import { Latest, resultFor, type Result } from '../core/latest';
import type { IndexedImage, PanelSpec } from '../core/types';
import { compose, imageFromRgba } from '../imaging/compose';
import { addTurns, type Composition } from '../imaging/composition';
import { dither, toRgba, type DitherMethod } from '../imaging/dither';

export interface Rendering {
  /** Exactly what will be sent. */
  image: IndexedImage;
  preview: SkImage;
}

interface Inputs {
  picture: SkImage | null;
  panel: PanelSpec;
  composition: Composition;
  method: DitherMethod;
}

const DEBOUNCE_MS = 200;

async function render(inputs: Inputs, signal: AbortSignal): Promise<Rendering> {
  const { picture, panel, composition, method } = inputs;
  if (!picture) throw new Error('Choose a picture first');
  const turns = addTurns(composition.turns, panel.baseTurns);
  const rgba = compose(picture, panel.width, panel.height, { ...composition, turns });
  const image = await dither(rgba, panel.width, panel.height, panel.inks, method, signal);
  const view = toRgba(image, panel.inks, turns);
  return { image, preview: imageFromRgba(view.pixels, view.width, view.height) };
}

/**
 * Renders the picture for a panel, restarting whenever an input changes. While `busy`, the previous
 * rendering stays available to look at but should not be sent.
 */
export function useRendering(
  picture: SkImage | null,
  panel: PanelSpec,
  composition: Composition,
  method: DitherMethod,
) {
  const inputs = useMemo<Inputs>(
    () => ({ picture, panel, composition, method }),
    [picture, panel, composition, method],
  );
  const [result, setResult] = useState<Result<Inputs, Rendering> | null>(null);
  const [latest] = useState(() => new Latest(render, setResult, DEBOUNCE_MS));

  useEffect(() => {
    if (inputs.picture) latest.start(inputs);
    return () => latest.cancel();
  }, [inputs, latest]);

  const { output, busy, error } = resultFor(result, inputs);
  return { rendering: output, busy: picture !== null && busy, error };
}
