import { bossSpriteUris } from './bossSprites';
import { spritesChanged } from './spriteEvents';

const images = new Map<string, HTMLImageElement>();
let started = false;

/** Start loading the boss frames once. Frames draw as soon as each one is decoded. */
export function loadWebSprites(): void {
  if (started || typeof Image === 'undefined') return;
  started = true;
  void bossSpriteUris(false).then((entries) => {
    for (const [key, uri] of entries) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = spritesChanged;
      img.src = uri;
      images.set(key, img);
    }
  });
}

export function webSprite(key: string): HTMLImageElement | null {
  const img = images.get(key);
  if (!img || !img.complete || img.naturalWidth === 0) return null;
  return img;
}
