import type { GameState } from './types';
import { stateTwistScale } from './twists';

export type FireTier = 0 | 1 | 2;

/**
 * Endless fire-rate steps: 10,000 doubles the center gun (tier 1), 20,000 adds
 * the side streams (tier 2). Campaign steps: the Cinder Reach prism doubles the
 * center gun (tier 1), the Hollow Drift prism adds the side streams (tier 2).
 */
export function fireRateTier(state: Pick<GameState, 'runKind' | 'weaponsUpgrade' | 'sideStreams' | 'modFire' | 'modSides'>): FireTier {
  if (state.runKind === 'campaign') {
    if (state.modSides) return 2;
    if (state.modFire) return 1;
    return 0;
  }
  if (state.sideStreams) return 2;
  if (state.weaponsUpgrade) return 1;
  return 0;
}

/** Stick the ammo doubling on once the second fire-rate increase is in hand. */
export function noteAmmoDouble(state: GameState): void {
  if (fireRateTier(state) >= 2) state.ammoDoubled = true;
}

/** How much tougher the field is from progress alone. The opening stays at 1. */
export function progressFactor(state: Pick<GameState, 'runKind' | 'campaignSector' | 'campaignStage' | 'campaignWave' | 'wave'>): number {
  if (state.runKind === 'campaign') {
    if (state.campaignSector <= 0 && state.campaignStage !== 'finale') return 1;
    const sector = state.campaignStage === 'finale' ? 6 : state.campaignSector;
    const wave = Math.max(1, state.campaignWave);
    return 1 + sector * 0.1 + (wave - 1) * 0.04;
  }
  const wave = Math.max(1, state.wave);
  if (wave <= 3) return 1;
  return 1 + (wave - 3) * 0.07;
}

/** Hit points for each fire-rate tier. Tier 0 is the opening gun. */
export const TIER_HP = [1, 1.7, 2.6] as const;
/** Combined hit-point multiplier never goes past this. */
export const HP_CAP = 3.2;

export interface ThreatScale {
  hp: number;
  speed: number;
  fire: number;
}

/** Endless: the wave after which the field keeps toughening, wave by wave, with no cap on hull. */
export const OVERTIME_WAVE = 18;
/** Extra hull per wave of overtime, as a share of the capped value. */
export const OVERTIME_HP = 0.04;
/** Extra fire rate per wave of overtime, and where that stops. */
export const OVERTIME_FIRE = 0.01;
export const OVERTIME_FIRE_CAP = 1.6;

/**
 * The capped curve tops out around wave 12 to 16 while the run's upgrades keep coming until
 * about wave 50, so a run that survived the opening never ended. Overtime keeps the enemy
 * side growing: hull without limit, fire rate up to a cap, speed not at all (a phone still
 * has to be able to dodge it).
 */
export function overtimeScale(state: Pick<GameState, 'runKind' | 'wave'>): { hp: number; fire: number } {
  if (state.runKind !== 'endless') return { hp: 1, fire: 1 };
  const late = Math.max(0, Math.floor(state.wave) - OVERTIME_WAVE);
  return { hp: 1 + OVERTIME_HP * late, fire: Math.min(OVERTIME_FIRE_CAP, 1 + OVERTIME_FIRE * late) };
}

export function threatScales(state: GameState): ThreatScale {
  const hp = Math.min(HP_CAP, progressFactor(state) * TIER_HP[fireRateTier(state)]);
  // Endless loop twists and overtime push past the cap once the curve has topped out.
  const twist = stateTwistScale(state);
  const late = overtimeScale(state);
  return {
    hp: hp * twist.hp * late.hp,
    speed: (1 + (hp - 1) * 0.28) * twist.speed,
    fire: (1 + (hp - 1) * 0.4) * twist.fire * late.fire,
  };
}

export function scaledHp(base: number, state: GameState): number {
  return Math.max(1, Math.round(base * threatScales(state).hp));
}

export function scaledSpeed(base: number, state: GameState): number {
  return base * threatScales(state).speed;
}

export function scaledFireWait(base: number, state: GameState): number {
  return base / threatScales(state).fire;
}
