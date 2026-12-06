/**
 * Endless kill-streak multiplier. Every 10 kills without taking a hit adds x0.5,
 * up to x4. A hit that costs a life drops the streak to zero. A hit the shield
 * soaks up drops it one step instead, so a shield is still worth carrying.
 */
export const STREAK_STEP = 10;
export const STREAK_BONUS = 0.5;
export const STREAK_MAX_TIER = 6;

export function streakTier(streak: number): number {
  return Math.min(STREAK_MAX_TIER, Math.floor(Math.max(0, streak) / STREAK_STEP));
}

export function streakMultiplier(streak: number): number {
  return 1 + streakTier(streak) * STREAK_BONUS;
}

/** 0..1 toward the next step. 1 once the top step is reached. */
export function streakProgress(streak: number): number {
  if (streakTier(streak) >= STREAK_MAX_TIER) return 1;
  return (Math.max(0, streak) % STREAK_STEP) / STREAK_STEP;
}

/** Streak left after a hit. */
export function streakAfterHit(streak: number, shielded: boolean): number {
  if (!shielded) return 0;
  const tier = streakTier(streak);
  return Math.max(0, (tier - 1) * STREAK_STEP);
}

export function formatMultiplier(multiplier: number): string {
  return `x${Number.isInteger(multiplier) ? multiplier.toFixed(0) : multiplier.toFixed(1)}`;
}
