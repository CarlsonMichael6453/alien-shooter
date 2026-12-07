/**
 * Endless loop twists. One full pass through all six worlds is a loop. Each
 * finished loop adds the next twist in this list, and the list repeats with
 * stacked values once it runs out, so the run keeps getting harder after the
 * #70 threat curve has topped out.
 */
export type TwistId = 'hulls' | 'bullets' | 'swarm' | 'fuse' | 'tide';

export interface Twist {
  id: TwistId;
  name: string;
  text: string;
}

export const TWISTS: readonly Twist[] = [
  { id: 'hulls', name: 'Hardened Hulls', text: 'Enemies and bosses take 25% more hits' },
  { id: 'bullets', name: 'Quickened Fire', text: 'Enemy shots fly 18% faster' },
  { id: 'swarm', name: 'Swarm Tide', text: 'Waves send 35% more ships' },
  { id: 'fuse', name: 'Short Fuse', text: 'Enemies fire 20% more often' },
  { id: 'tide', name: 'Rising Tide', text: 'Enemies fly 15% faster' },
];

export function twistById(id: TwistId): Twist {
  return TWISTS.find((twist) => twist.id === id) ?? TWISTS[0];
}

export interface TwistScale {
  /** Hit points, applied after the threat cap. */
  hp: number;
  /** Enemy shot travel speed. */
  bullet: number;
  /** Ships per wave. */
  density: number;
  /** Fire rate (a divisor on the wait between shots). */
  fire: number;
  /** Enemy movement speed. */
  speed: number;
}

export const NO_TWIST: TwistScale = { hp: 1, bullet: 1, density: 1, fire: 1, speed: 1 };

/**
 * Twists active in the given loop: loop 0 has none, loop 1 has the first, and so on.
 * `extra` is what a daily run opens with, on top of the loops.
 */
export function activeTwists(loop: number, extra: TwistId | readonly TwistId[] | null = null): TwistId[] {
  const count = Math.max(0, Math.floor(loop));
  const list: TwistId[] = [];
  if (typeof extra === 'string') list.push(extra);
  else if (extra) list.push(...extra);
  for (let i = 0; i < count; i += 1) list.push(TWISTS[i % TWISTS.length].id);
  return list;
}

/** The twist a loop adds when it starts, or null for the first loop. */
export function twistForLoop(loop: number): Twist | null {
  if (loop <= 0) return null;
  return TWISTS[(loop - 1) % TWISTS.length];
}

export function twistScale(ids: readonly TwistId[]): TwistScale {
  const scale = { ...NO_TWIST };
  for (const id of ids) {
    if (id === 'hulls') scale.hp *= 1.25;
    else if (id === 'bullets') scale.bullet *= 1.18;
    else if (id === 'swarm') scale.density *= 1.35;
    else if (id === 'fuse') scale.fire *= 1.2;
    else if (id === 'tide') scale.speed *= 1.15;
  }
  // Keep the far loops playable on a phone: shots and ships never pass these.
  scale.bullet = Math.min(scale.bullet, 1.9);
  scale.speed = Math.min(scale.speed, 1.75);
  scale.density = Math.min(scale.density, 2.4);
  return scale;
}

/** Each loop adds a quarter to every kill's base score. */
export function loopScoreBonus(loop: number): number {
  return 1 + Math.max(0, Math.floor(loop)) * 0.25;
}

/** Twists on right now: endless only, from finished loops plus the daily run's own. */
export function stateTwistScale(state: { runKind: string; mode?: string; run?: { loop: number; rules?: { twists: readonly TwistId[] } } }): TwistScale {
  if (state.runKind !== 'endless' || !state.run) return NO_TWIST;
  const opening = state.run.rules?.twists ?? [];
  if (state.run.loop <= 0 && opening.length === 0) return NO_TWIST;
  return twistScale(activeTwists(state.run.loop, opening));
}
