/** Lets an already-drawn icon repaint once a painted sprite finishes decoding. */
const listeners = new Set<() => void>();
let version = 0;

export function spritesChanged(): void {
  version += 1;
  for (const listener of listeners) listener();
}

export function spriteVersion(): number {
  return version;
}

export function onSpritesChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
