/**
 * Shared campaign and Endless world identifiers. soundtrack.ts selects recordings.
 * The step helpers below drive the original synth when recordings are unavailable.
 */
import { WORLD_SCORES } from './scores';
import { songOf, type Song, type SongStep } from './songs';

export type WorldId = 'breakout' | 'cinder' | 'rose' | 'tide' | 'drift' | 'shatter' | 'rime' | 'umbra' | 'finale';

/** A world's song. The title theme (songs.TITLE_ID) is a WorldTheme too. */
export type WorldTheme = Song;

export const WORLD_THEMES: Readonly<Record<WorldId, WorldTheme>> = WORLD_SCORES;

/** If a run ever has no world (it should not), its music is the first sector's, not silence. */
export const FALLBACK_WORLD: WorldId = 'cinder';

const SECTOR_WORLDS: readonly WorldId[] = ['cinder', 'rose', 'tide', 'drift', 'rime', 'umbra'];

/** Which world's music plays, in the campaign and in Endless. Null off the field (the menus play the title theme). */
export function musicWorld(state: {
  runKind: 'endless' | 'campaign';
  mode: 'ready' | 'playing' | 'over';
  campaignStage: string;
  campaignSector: number;
  breakoutBoss: boolean;
}): WorldId | null {
  if (state.mode === 'ready') return null;
  if (state.campaignStage === 'breakout' || state.breakoutBoss) return 'breakout';
  if (state.campaignStage === 'finale') return 'finale';
  if (state.campaignStage === 'shatter') return 'shatter';
  return SECTOR_WORLDS[state.campaignSector] ?? null;
}

export type WorldStep = SongStep;

/** Seconds per eighth note, boss fights a little faster. */
export function worldStepSeconds(theme: WorldTheme, boss: boolean): number {
  return songOf(theme, boss).stepSeconds;
}

/** Eighth notes in one pass of the song (or its boss music) before it loops. */
export function worldLoopSteps(theme: WorldTheme, boss: boolean): number {
  return songOf(theme, boss).steps.length;
}

/** Everything that starts on one eighth note. Pure, so it can be tested. */
export function worldStep(theme: WorldTheme, step: number, boss: boolean): WorldStep {
  const steps = songOf(theme, boss).steps;
  return steps[((Math.floor(step) % steps.length) + steps.length) % steps.length];
}
