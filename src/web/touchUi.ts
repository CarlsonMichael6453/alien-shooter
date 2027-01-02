import type { PointerRole } from '../game/controls';

/**
 * A touch that lands on a button must not become a steering or firing finger,
 * and its touchend must not be cancelled. Cancelling touchend suppresses the
 * click that mobile browsers use to activate a button.
 */
export function classifyTouch(
  targetIsUi: boolean,
  role: PointerRole,
  claimedFire = false,
  claimedPower = false,
): { play: boolean; cancel: boolean; dropPlayPointer: boolean } {
  // iOS Safari can hit-test the fire graphic even though it is pointer-events: none.
  // That graphic sits inside a HUD node, so a plain UI check would drop the finger.
  // The fire button also wins when a nearby ability icon is reported as the target.
  if (claimedFire) return { play: true, cancel: true, dropPlayPointer: false };
  // An ability glyph can be reported as a menu control. Keep the slot tap.
  if (claimedPower || role === 'power') return { play: false, cancel: true, dropPlayPointer: false };
  if (role === 'chrome') return { play: false, cancel: !targetIsUi, dropPlayPointer: false };
  if (targetIsUi) return { play: false, cancel: false, dropPlayPointer: true };
  return { play: true, cancel: true, dropPlayPointer: false };
}

/**
 * A point in the browser window as a point on the field, in game points.
 *
 * `rect` is where the field is drawn (its bounding box, after any scaling) and `layoutWidth` and
 * `layoutHeight` are its size before scaling (offsetWidth and offsetHeight). On a phone the two
 * sizes are equal and the field starts at the window's corner, so the point comes back unchanged.
 * On a tablet or a monitor the field is drawn larger, beside dark bars, and both are undone here.
 */
export function fieldPointFrom(
  rect: { left: number; top: number; width: number; height: number },
  layoutWidth: number,
  layoutHeight: number,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  return { x: (clientX - rect.left) * unscale(layoutWidth, rect.width), y: (clientY - rect.top) * unscale(layoutHeight, rect.height) };
}

/**
 * Game points for each screen point along one side. The browser reports the size before scaling
 * as a whole number, so a field 351.56 points wide that is not scaled at all reads as 352. A
 * difference that small is rounding, not a scale.
 */
function unscale(layout: number, drawn: number): number {
  if (!(layout > 0) || !(drawn > 0)) return 1;
  if (Math.abs(layout - drawn) <= 0.5) return 1;
  return layout / drawn;
}

export type TouchSurface = 'fire' | 'laser' | 'other';

/**
 * Safari can report a touch on the fire button as a hit on the laser stick,
 * because the stick sits just above that button. The button wins by finger
 * position. The stick receives a touch only while the laser is armed.
 */
export function resolveTouchSurface(input: {
  target: TouchSurface;
  onFireButton: boolean;
  laserArmed: boolean;
  onLaserStick: boolean;
}): 'fire' | 'laser' | 'other' {
  if (input.onFireButton || input.target === 'fire') return 'fire';
  if (input.laserArmed && (input.target === 'laser' || input.onLaserStick)) return 'laser';
  return 'other';
}

/**
 * Pointer events and touch events number the same finger differently: a
 * pointerId counts up from 2 while Touch.identifier counts from 0 (or is a
 * large number on iOS). Steering and power-up claims made from pointer events
 * are stored under `pointerKey(pointerId)` so they can never collide with, or
 * be pruned as, a touch identifier.
 */
export const POINTER_KEY_BASE = 100000;

export function pointerKey(pointerId: number): number {
  return POINTER_KEY_BASE + pointerId;
}

/** Every finger that is still down, in the ids Controls stores them under. */
export function liveTrackIds(touchIds: Iterable<number>, pointerIds: Iterable<number>): number[] {
  return [...touchIds, ...Array.from(pointerIds, pointerKey)];
}
