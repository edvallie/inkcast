import {
  AlphaType,
  ColorType,
  FilterMode,
  MipmapMode,
  Skia,
  type SkImage,
} from '@shopify/react-native-skia';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { colorMatrix, place, type Composition } from './composition';

/** Ample detail for current panels while keeping camera photos out of memory trouble. */
const MAX_SOURCE_EDGE = 3200;

/** Load a picture upright (EXIF applied) and bounded in size. */
export async function loadPicture(uri: string): Promise<SkImage> {
  const context = ImageManipulator.manipulate(uri, {
    maxWidth: MAX_SOURCE_EDGE,
    maxHeight: MAX_SOURCE_EDGE,
  });
  try {
    const ref = await context.renderAsync();
    try {
      // WebP keeps transparency without PNG's encoding cost.
      const saved = await ref.saveAsync({ format: SaveFormat.WEBP, compress: 0.95 });
      const image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(saved.uri));
      if (!image) throw new Error('This picture could not be opened');
      return image;
    } finally {
      ref.release();
    }
  } finally {
    context.release();
  }
}

/** Draw the picture as it should fill the panel; returns RGBA in the panel's native orientation. */
export function compose(
  picture: SkImage,
  width: number,
  height: number,
  options: Composition,
): Uint8Array {
  const surface = Skia.Surface.Make(width, height);
  if (!surface) throw new Error('Not enough memory to prepare this picture');
  const canvas = surface.getCanvas();
  canvas.clear(Skia.Color('white'));

  const source = { width: picture.width(), height: picture.height() };
  const at = place(source, { width, height }, options);
  canvas.translate(at.translate.x, at.translate.y);
  canvas.rotate(at.degrees, 0, 0);

  const paint = Skia.Paint();
  paint.setColorFilter(Skia.ColorFilter.MakeMatrix(colorMatrix(options)));
  canvas.drawImageRectOptions(
    picture,
    Skia.XYWHRect(0, 0, source.width, source.height),
    Skia.XYWHRect(at.x, at.y, at.width, at.height),
    FilterMode.Linear,
    MipmapMode.Linear,
    paint,
  );
  surface.flush();

  const snapshot = surface.makeImageSnapshot();
  const pixels = snapshot.readPixels(0, 0, {
    width,
    height,
    colorType: ColorType.RGBA_8888,
    alphaType: AlphaType.Unpremul,
  });
  snapshot.dispose();
  surface.dispose();
  if (!(pixels instanceof Uint8Array)) throw new Error('This picture could not be processed');
  return pixels;
}

export function imageFromRgba(pixels: Uint8Array, width: number, height: number): SkImage {
  const image = Skia.Image.MakeImage(
    { width, height, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Opaque },
    Skia.Data.fromBytes(pixels),
    width * 4,
  );
  if (!image) throw new Error('Could not build the preview');
  return image;
}
