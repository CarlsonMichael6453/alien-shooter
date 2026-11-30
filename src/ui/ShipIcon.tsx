import { useEffect, useState } from 'react';
import { Canvas, Picture, Skia, type SkPicture } from '@shopify/react-native-skia';
import { createSkiaPainter } from '../render/skiaPainter';
import { paintShipIcon, SHIP_ICON_SIZE } from './shipIcon';

export function ShipIcon({ shipId, size = SHIP_ICON_SIZE }: { shipId: string; size?: number }) {
  const [picture, setPicture] = useState<SkPicture | null>(null);
  useEffect(() => {
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, size, size));
    const painter = createSkiaPainter(canvas);
    paintShipIcon(painter, shipId, size);
    const next = recorder.finishRecordingAsPicture();
    painter.dispose();
    setPicture(next);
    return () => next.dispose();
  }, [shipId, size]);
  return (
    <Canvas style={{ width: size, height: size, marginRight: 8 }}>
      {picture ? <Picture picture={picture} /> : null}
    </Canvas>
  );
}
