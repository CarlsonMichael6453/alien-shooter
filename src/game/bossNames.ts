import { SHATTER, STORY, STORY_SECTORS } from './story';
import type { GameState } from './types';

/** Endless bosses, one per sky theme (the themes loop). */
export const ENDLESS_BOSS_NAMES = ['Void Sentinel', 'Rock Crusher', 'Nebula Wraith', 'Solar Tyrant', 'Hive Mother'] as const;

/** The unit name over the boss health bar, e.g. "Forgewarden" or "Ember Smith". */
export function bossName(
  state: Pick<GameState, 'runKind' | 'campaignStage' | 'campaignSector' | 'breakoutBoss' | 'boss' | 'sector'>,
): string {
  if (!state.boss) return '';
  if (state.runKind !== 'campaign') return ENDLESS_BOSS_NAMES[((state.sector % 5) + 5) % 5];
  if (state.breakoutBoss) return 'Hangar Door';
  if (state.campaignStage === 'finale') return STORY.engine;
  if (state.campaignStage === 'shatter') return `${SHATTER.name.replace(/^The /, '')} Giant`;
  const place = STORY_SECTORS[state.campaignSector];
  if (!place) return 'Boss';
  return state.campaignStage === 'miniboss' ? place.mini : place.boss;
}

/** Label sizing so the longest names still fit the bar on a 320px phone. */
export function bossLabelSize(name: string): { fontSize: number; letterSpacing: number } {
  if (name.length > 13) return { fontSize: 10, letterSpacing: 0.5 };
  if (name.length > 10) return { fontSize: 11, letterSpacing: 1 };
  return { fontSize: 11, letterSpacing: 2 };
}
