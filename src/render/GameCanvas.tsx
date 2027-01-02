import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Canvas, Group, Picture, Skia, type SkPicture } from '@shopify/react-native-skia';
import { paintGame } from '../game/draw';
import type { GameState } from '../game/types';
import { createSkiaPainter } from './skiaPainter';
import type { GameCanvasHandle } from './types';
import { loadNativeSprites } from './nativeSprites';

interface Props {
  /** The field in game points. The game is recorded in these. */
  width: number;
  height: number;
  /** Screen points for each game point. The canvas covers width * scale by height * scale. */
  scale?: number;
}

export const GameCanvas = forwardRef<GameCanvasHandle, Props>(function GameCanvas({ width, height, scale = 1 }, ref) {
  const [picture, setPicture] = useState<SkPicture | null>(null);
  const held = useRef<SkPicture[]>([]);

  useImperativeHandle(
    ref,
    () => ({
      draw(state: GameState) {
        if (width <= 0 || height <= 0) return;
        const recorder = Skia.PictureRecorder();
        const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height));
        const painter = createSkiaPainter(canvas);
        paintGame(painter, state);
        const next = recorder.finishRecordingAsPicture();
        painter.dispose();
        held.current.push(next);
        if (held.current.length > 2) held.current.shift()?.dispose();
        setPicture(next);
      },
    }),
    [width, height],
  );

  useEffect(() => {
    loadNativeSprites();
  }, []);

  useEffect(() => {
    const pictures = held.current;
    return () => {
      for (const item of pictures) item.dispose();
      pictures.length = 0;
    };
  }, []);

  if (scale === 1) {
    return (
      <Canvas style={{ width, height }} opaque>
        {picture ? <Picture picture={picture} /> : null}
      </Canvas>
    );
  }
  // A scaled stage: the picture is recorded in game points and drawn enlarged, so its shapes stay sharp.
  return (
    <Canvas style={{ width: width * scale, height: height * scale }} opaque>
      {picture ? (
        <Group transform={[{ scale }]}>
          <Picture picture={picture} />
        </Group>
      ) : null}
    </Canvas>
  );
});
