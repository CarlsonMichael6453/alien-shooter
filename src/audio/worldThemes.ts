/**
 * World music: which composed song (scores.ts) plays where, and what starts on each
 * eighth note of it. Campaign and Endless both play the world the run is in; boss
 * fights play that world's boss music. Nothing here is a recording.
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
