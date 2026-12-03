import type { Painter } from '../render/painter';
import type { GameState } from './types';

type Pt = readonly [number, number];

/** Hull, trim, and glow for each returning pilot's ship, in sector order. */
export const ALLY_LOOKS = [
  // Cinderfolk: heavy forge hull, ember vents.
  { hull: '#5A2414', trim: '#E25822', glow: '#FFB36B', wing: 'blade' },
  // SuperPink: petal wings.
  { hull: '#7A1F4E', trim: '#FF4FA3', glow: '#FFD1E8', wing: 'petal' },
  // Tidekin: fin hull.
  { hull: '#0E3F52', trim: '#1E9BB5', glow: '#9FF3FF', wing: 'fin' },
  // Drift Miners: boxy drill rig.
  { hull: '#2C3A33', trim: '#3FD9A0', glow: '#C8FFE9', wing: 'box' },
  // Rime Choir: ice crystal.
  { hull: '#4D6B80', trim: '#E7F7FF', glow: '#FFFFFF', wing: 'crystal' },
  // MegaDark: black hull, red fire.
  { hull: '#120404', trim: '#E10600', glow: '#FF5A4F', wing: 'blade' },
] as const;

function wings(kind: string): Pt[][] {
  if (kind === 'petal') return [[[-8, 0], [-30, -6], [-26, 14], [-10, 12]], [[8, 0], [30, -6], [26, 14], [10, 12]]];
  if (kind === 'fin') return [[[-8, -4], [-26, 18], [-8, 12]], [[8, -4], [26, 18], [8, 12]]];
  if (kind === 'box') return [[[-10, -6], [-26, -6], [-26, 14], [-10, 14]], [[10, -6], [26, -6], [26, 14], [10, 14]]];
  if (kind === 'crystal') return [[[-6, -10], [-28, 2], [-8, 16]], [[6, -10], [28, 2], [8, 16]]];
  return [[[-8, -2], [-30, 10], [-24, 18], [-8, 12]], [[8, -2], [30, 10], [24, 18], [8, 12]]];
}

/** A returning pilot's wingman ship. It uses the Vera wingman position fields. */
export function drawAlly(painter: Painter, state: GameState, ally: number): void {
  const look = ALLY_LOOKS[Math.max(0, Math.min(ALLY_LOOKS.length - 1, ally))];
  const flick = 0.7 + Math.sin(state.time * 34) * 0.3;
  painter.save();
  painter.translate(state.veraX, state.veraY);
  painter.rotate(Math.max(-0.35, Math.min(0.35, state.veraVx * 0.004)));
  painter.fillCircle(0, 2, 30, look.trim + '22');
  for (const wing of wings(look.wing)) {
    painter.fillPolygon(wing, look.hull);
    painter.strokePolygon(wing, look.trim, 1.6);
  }
  const body: Pt[] = [[0, -26], [11, 14], [0, 8], [-11, 14]];
  painter.fillPolygon(body, look.hull);
  painter.strokePolygon(body, look.trim, 2);
  painter.fillCircle(0, -4, 4.2, look.glow);
  painter.fillPolygon([[-4, 12], [0, 12 + 12 * flick], [4, 12]], look.trim);
  painter.restore();
}

/** Marshal Nox's Red Nova: a red ring bursting out from the ship. */
export function drawNova(painter: Painter, state: GameState): void {
  const t = 1 - state.novaFlash / 0.5;
  const alpha = Math.max(0, 1 - t);
  painter.strokeCircle(state.shipX, state.shipY, 20 + t * 110, `rgba(225, 6, 0, ${alpha.toFixed(3)})`, 4);
  painter.strokeCircle(state.shipX, state.shipY, 12 + t * 70, `rgba(255, 90, 79, ${(alpha * 0.6).toFixed(3)})`, 2);
}
