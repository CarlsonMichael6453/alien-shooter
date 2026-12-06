import type { AudioSettings } from './arcade';
import type { CREDITS_ID } from './creditsTheme';
import type { WorldId } from './worldThemes';

/** What the game calls on its sound engine. Web synthesizes; iOS and Android play rendered files. */
export interface GameAudio {
  settings: AudioSettings;
  installUnlock(): void;
  unlock(): void;
  applySettings(next: AudioSettings): void;
  typeBlip(): void;
  shoot(shipId?: string): void;
  hit(): void;
  explosion(): void;
  pickup(): void;
  rest(): void;
  syncLaser(beamOn: boolean, paused: boolean): void;
  power(kind: string, shipId?: string): void;
  bossIntro(): void;
  bossAttack(): void;
  bossDown(): void;
  bossWin(): void;
  tickMusic(shipId: string, boss: boolean, world?: WorldId | typeof CREDITS_ID | null): void;
}
