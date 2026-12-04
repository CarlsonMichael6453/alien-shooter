import { Skia, type SkImage } from '@shopify/react-native-skia';
import { bossSpriteUris } from './bossSprites';
import { spritesChanged } from './spriteEvents';

const images = new Map<string, SkImage>();
let started = false;

/** Decode the boss frames into Skia images once. Until then the shapes draw. */
export function loadNativeSprites(): void {
  if (started) return;
  started = true;
  void bossSpriteUris(true).then((entries) =>
    Promise.all(
      entries.map(async ([key, uri]) => {
        try {
          const data = await Skia.Data.fromURI(uri);
          const image = Skia.Image.MakeImageFromEncoded(data);
          if (image) {
            images.set(key, image);
            spritesChanged();
          }
        } catch {
          // Keep the shape fallback for this frame.
        }
      }),
    ),
  );
}

export function nativeSprite(key: string): SkImage | null {
  return images.get(key) ?? null;
}
