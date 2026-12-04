import { useEffect, useId, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { createCanvasPainter } from '../render/canvasPainter';
import { onSpritesChanged, spriteVersion } from '../render/spriteEvents';
import { paintShipIcon, SHIP_ICON_SIZE } from './shipIcon';

export function ShipIcon({ shipId, size = SHIP_ICON_SIZE }: { shipId: string; size?: number }) {
  const id = useId().replace(/:/g, '');
  const sprites = useSyncExternalStore(onSpritesChanged, spriteVersion, spriteVersion);
  useEffect(() => {
    const node = document.getElementById(id);
    if (!node) return;
    let canvas = node.querySelector('canvas');
    if (!(canvas instanceof HTMLCanvasElement)) {
      canvas = document.createElement('canvas');
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      node.replaceChildren(canvas);
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixels = Math.max(1, Math.round(size * dpr));
    if (canvas.width !== pixels || canvas.height !== pixels) {
      canvas.width = pixels;
      canvas.height = pixels;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    paintShipIcon(createCanvasPainter(ctx), shipId, size);
  }, [id, shipId, size, sprites]);
  return <View nativeID={id} collapsable={false} style={{ width: size, height: size, marginRight: 8 }} />;
}
