import { Canvas, FilterMode, Image, MipmapMode, type SkImage } from '@shopify/react-native-skia';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

// Mipmaps average neighbouring dots, as the eye does at viewing distance.
const SAMPLING = { filter: FilterMode.Linear, mipmap: MipmapMode.Linear };

/** Fills its parent with a rendered picture. */
export function Preview({ image }: { image: SkImage }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <View
      pointerEvents="none"
      style={styles.fill}
      onLayout={(event) => setSize(event.nativeEvent.layout)}
    >
      <Canvas style={styles.canvas}>
        <Image
          image={image}
          x={0}
          y={0}
          width={size.width}
          height={size.height}
          fit="contain"
          sampling={SAMPLING}
        />
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  canvas: { flex: 1 },
});
