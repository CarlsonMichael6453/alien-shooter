import type { Painter } from '../render/painter';
import type { ShipPose } from './draw';

/**
 * Painted hulls for the four score ships (Classic, Ember, Violet, Gold). They wear their own
 * paint on the same hull as the premium ships, drawn in the same box, so the hit circle and
 * feel do not change. Until the sprite has loaded, the flat ship draws instead.
 */
export type ScoreShipId = 'classic' | 'ember' | 'violet' | 'gold';

/** Same hull and nozzle as the SuperPink sprite these were painted from (134 x 192). */
export const SCORE_SHIP_ART = { size: [134, 192] as const, height: 56, top: -26, nozzle: [0.503, 0.92] as const };

export function scoreShipId(shipId: string): ScoreShipId | null {
  return shipId === 'classic' || shipId === 'ember' || shipId === 'violet' || shipId === 'gold' ? shipId : null;
}

export function scoreShipKey(id: ScoreShipId): string {
  return `ship-${id}`;
}

export function scoreShipRect(): { x: number; y: number; w: number; h: number } {
  const h = SCORE_SHIP_ART.height;
  const w = (SCORE_SHIP_ART.size[0] / SCORE_SHIP_ART.size[1]) * h;
  return { x: -w / 2, y: SCORE_SHIP_ART.top, w, h };
}

/** Paints a score ship if its sprite has loaded. Returns false while it has not. */
export function paintScoreShip(painter: Painter, pose: ShipPose): boolean {
  const id = scoreShipId(pose.shipId);
  if (!id || !painter.drawImage) return false;
  const rect = scoreShipRect();
  const nx = rect.x + rect.w * SCORE_SHIP_ART.nozzle[0];
  const ny = rect.y + rect.h * SCORE_SHIP_ART.nozzle[1];
  if (!pose.blink) {
    // The same two-tone flame the flat ship had, from the round nozzle.
    const length = (pose.firing ? 22 : 12) * pose.flick;
    painter.fillEllipse(nx, ny + 4, 9, 6, 'rgba(255, 140, 40, 0.3)');
    painter.fillPolygon(
      [
        [nx - 4.5, ny],
        [nx, ny + length],
        [nx + 4.5, ny],
      ],
      pose.firing ? '#FFD36A' : '#FF8A3D',
    );
    painter.fillPolygon(
      [
        [nx - 2.2, ny],
        [nx, ny + length * 0.62],
        [nx + 2.2, ny],
      ],
      '#FFF6D8',
    );
  }
  if (!painter.drawImage(scoreShipKey(id), rect.x, rect.y, rect.w, rect.h, pose.blink ? 0.4 : 1)) return false;
  if (pose.muzzle > 0) painter.fillCircle(0, SCORE_SHIP_ART.top, 8, 'rgba(231,251,255,0.85)');
  if (pose.invuln) painter.strokeCircle(0, 0, 30, 'rgba(154,246,255,0.75)', 1.5);
  return true;
}
