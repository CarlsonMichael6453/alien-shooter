import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { paintGame } from '../game/draw';
import type { GameState } from '../game/types';
import { canvasRatio } from '../ui/stage';
import { createCanvasPainter } from './canvasPainter';
import type { GameCanvasHandle } from './types';
import { loadWebSprites } from './webSprites';

interface Props {
  /** The field in game points. The game is painted in these. */
  width: number;
  height: number;
  /** Screen points for each game point. The canvas covers width * scale by height * scale. */
  scale?: number;
}

export const GameCanvas = forwardRef<GameCanvasHandle, Props>(function GameCanvas({ width, height, scale = 1 }, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef({ width, height, scale });
  sizeRef.current = { width, height, scale };

  useEffect(() => {
    loadWebSprites();
  }, []);

  useEffect(() => {
    const host = document.getElementById('alien-shooter-canvas');
    if (!host) return;
    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    canvas.style.pointerEvents = 'none';
    host.replaceChildren(canvas);
    canvasRef.current = canvas;
    return () => {
      canvas.remove();
      canvasRef.current = null;
    };
  }, []);

  useImperativeHandle(ref, () => ({
    draw(state: GameState) {
      const canvas = canvasRef.current;
      const { width: fieldWidth, height: fieldHeight, scale: stageScale } = sizeRef.current;
      if (!canvas || fieldWidth <= 0 || fieldHeight <= 0) return;
      // Pixels for each game point. On a scaled stage the canvas holds the enlarged picture at
      // full sharpness; the painter still works in game points.
      const ratio = canvasRatio(window.devicePixelRatio || 1, stageScale);
      const pixelWidth = Math.max(1, Math.round(fieldWidth * ratio));
      const pixelHeight = Math.max(1, Math.round(fieldHeight * ratio));
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      paintGame(createCanvasPainter(ctx), state);
    },
  }));

  return <View nativeID="alien-shooter-canvas" pointerEvents="none" style={[styles.host, { width: width * scale, height: height * scale }]} />;
});

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
