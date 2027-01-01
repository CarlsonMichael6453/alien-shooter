import type { AudioSettings } from './arcade';
import type { CREDITS_ID } from './creditsTheme';
import type { EffectName, EffectOptions } from './effects';
import type { TITLE_ID } from './songs';
import type { WorldId } from './worldThemes';

/** What music plays: a campaign or Endless world, the credits roll, or the title theme on the menus. */
export type MusicPlace = WorldId | typeof CREDITS_ID | typeof TITLE_ID | 'prologue' | null;

/** Both sound engines play the same recordings alongside platform-specific effects. */
export interface GameAudio {
  settings: AudioSettings;
  installUnlock(): void;
  unlock(): void;
  musicNeedsGesture(): boolean;
  applySettings(next: AudioSettings): void;
  typeBlip(): void;
  shoot(shipId?: string): void;
  /** One of the named one-shot effects in effects.ts. */
  effect(name: EffectName, options?: EffectOptions): void;
  /** One blast in a boss's death chain. */
  explosion(): void;
  /** A power-up collected. Ammo boxes have their own effect. */
  pickup(): void;
  rest(): void;
  pauseMusic(): void;
  syncLaser(beamOn: boolean, paused: boolean): void;
  power(kind: string, shipId?: string): void;
  bossIntro(): void;
  bossAttack(): void;
  bossDown(): void;
  bossWin(): void;
  tickMusic(shipId: string, boss: boolean, world?: MusicPlace): void;
}
