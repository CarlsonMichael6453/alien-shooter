/**
 * The game's one-shot effects by name, shared by the web synth (arcade.ts), the native
 * player (engine.native.ts) and the render script. Pure, so `npm test` covers it.
 */

export const EFFECTS = [
  'chip',
  'enemyPop',
  'enemyBoom',
  'shipHit',
  'shieldHit',
  'bombLaunch',
  'bombTick',
  'bombBurst',
  'dryFire',
  'lowAmmo',
  'ammoPickup',
  'gameOver',
  'waveClear',
  'newBest',
] as const;

export type EffectName = (typeof EFFECTS)[number];

export interface EffectOptions {
  /** Which take: the bomb tick's step (0 to 2). Ignored by sounds with one take. */
  variant?: number;
  /** Seconds from now. */
  delay?: number;
}

/** Ammo under this plays the low-ammo beeps, once per drop below it. */
export const LOW_AMMO = 30;

/**
 * Minimum seconds between two starts of the same effect. Ten chips in one frame are one
 * chip to the ear, and a stack of them only adds harshness.
 */
export const EFFECT_GAP: Readonly<Record<EffectName, number>> = {
  chip: 0.035,
  enemyPop: 0.03,
  enemyBoom: 0.06,
  shipHit: 0.1,
  shieldHit: 0.1,
  bombLaunch: 0.1,
  bombTick: 0.05,
  bombBurst: 0.2,
  dryFire: 0.1,
  lowAmmo: 0.5,
  ammoPickup: 0.05,
  gameOver: 1,
  waveClear: 0.5,
  newBest: 1,
};

/**
 * Rendered takes per effect for the native builds. The web synth varies pitch on every
 * pop, so native cycles a few renders instead of one file. The bomb's takes are its
 * three rising ticks.
 */
export const EFFECT_TAKES: Readonly<Record<EffectName, number>> = {
  chip: 3,
  enemyPop: 3,
  enemyBoom: 2,
  shipHit: 1,
  shieldHit: 1,
  bombLaunch: 1,
  bombTick: 3,
  bombBurst: 1,
  dryFire: 1,
  lowAmmo: 1,
  ammoPickup: 1,
  gameOver: 1,
  waveClear: 1,
  newBest: 1,
};

/** Native file stem for an effect: chip-0, enemy-pop-2, bomb-tick-1, ship-hit. */
export function effectFile(name: EffectName, take = 0): string {
  const stem = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const takes = EFFECT_TAKES[name];
  if (takes <= 1) return stem;
  const index = Math.max(0, Math.min(takes - 1, Math.floor(Number.isFinite(take) ? take : 0)));
  return `${stem}-${index}`;
}

/** Boss blasts are effects too, with two takes. */
export const BOSS_BLAST_TAKES = 2;

export function bossBlastFile(take: number): string {
  return `boss-blast-${((Math.floor(take) % BOSS_BLAST_TAKES) + BOSS_BLAST_TAKES) % BOSS_BLAST_TAKES}`;
}

/** Ammo just fell below LOW_AMMO. Refills above it arm the beeps again. */
export function lowAmmoCrossed(before: number, after: number): boolean {
  return before >= LOW_AMMO && after < LOW_AMMO;
}
