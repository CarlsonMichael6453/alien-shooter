import { idleShipPose, paintShipSprite } from '../game/draw';
import type { Painter } from '../render/painter';

export const SHIP_ICON_SIZE = 52;

/** Same ship drawing as the playfield, fitted into an icon. */
export function paintShipIcon(painter: Painter, shipId: string, size = SHIP_ICON_SIZE): void {
  painter.save();
  painter.translate(size / 2, size * 0.48);
  painter.scale(0.62, 0.62);
  paintShipSprite(painter, idleShipPose(shipId));
  painter.restore();
}
