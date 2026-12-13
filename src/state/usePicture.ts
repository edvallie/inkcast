import type { SkImage } from '@shopify/react-native-skia';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';

import { loadPicture } from '../imaging/compose';

/** The picture being worked on, chosen from the phone's gallery. */
export function usePicture() {
  const [picture, setPicture] = useState<SkImage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Resolves to the new picture, or null if none was chosen or it could not be opened. */
  const choose = async (): Promise<SkImage | null> => {
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (result.canceled) return null;
      setLoading(true);
      const next = await loadPicture(result.assets[0].uri);
      setPicture(next);
      return next;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      return null;
    } finally {
      setLoading(false);
    }
  };

  return { picture, loading, error, choose };
}
