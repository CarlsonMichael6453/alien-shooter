import type { EnemyShape, GameState } from './types';

/**
 * Painted grunts. Each one stands in for a vector ship in its sector, keyed by
 * (story sector, shape), so the hit circle, hp, speed and role stay with the shape.
 * The ids match the files in assets/enemies/.
 */
export type EnemyArtId =
  | 'brute'
  | 'needlefin'
  | 'jelly'
  | 'pike'
  | 'urchin'
  | 'shardcharge'
  | 'veinchunk'
  | 'orehauler'
  | 'rimeneedle'
  | 'frigate'
  | 'spirelance'
  | 'gloomlancer';

/** Painted size of each sprite file, in pixels. */
export const ENEMY_ART_SIZE: Record<EnemyArtId, readonly [number, number]> = {
  brute: [97, 192],
  needlefin: [104, 192],
  jelly: [154, 192],
  pike: [78, 192],
  urchin: [148, 192],
  shardcharge: [131, 192],
  veinchunk: [169, 192],
  orehauler: [115, 192],
  rimeneedle: [95, 192],
  frigate: [130, 192],
  spirelance: [77, 192],
  gloomlancer: [105, 192],
};

/** On-screen size (longest side) for each grunt. The hit circle is the shape's own. */
export const ENEMY_DRAW_SIZE: Record<EnemyArtId, number> = {
  brute: 78,
  needlefin: 58,
  jelly: 54,
  pike: 70,
  urchin: 56,
  shardcharge: 54,
  veinchunk: 54,
  orehauler: 80,
  rimeneedle: 58,
  frigate: 84,
  spirelance: 70,
  gloomlancer: 66,
};

/** Story sector index (STORY_SECTORS) to the shapes it paints. Rosefall keeps its bow ships. */
const SECTOR_ART: Partial<Record<number, Partial<Record<EnemyShape, EnemyArtId>>>> = {
  // Cinder Reach: a furnace tank joins the scouts.
  0: { cruiser: 'brute' },
  // Tidehollow: deep-sea cyber creatures.
  2: { dart: 'needlefin', saucer: 'jelly', lance: 'pike', rock: 'urchin' },
  // Hollow Drift: mining rigs and drones.
  3: { mine: 'shardcharge', rock: 'veinchunk', cruiser: 'orehauler' },
  // Rime Expanse: ice, crystal and bells.
  4: { dart: 'rimeneedle', cruiser: 'frigate', lance: 'spirelance' },
  // Umbral Deep: a black diver joins the walkers.
  5: { lance: 'gloomlancer' },
};

/** The story sector whose grunts are painted right now, or null in endless, the Breakout, the belt and the finale. */
export function enemyArtSector(state: Pick<GameState, 'runKind' | 'campaignStage' | 'campaignSector'>): number | null {
  if (state.runKind !== 'campaign') return null;
  if (state.campaignStage !== 'waves' && state.campaignStage !== 'miniboss' && state.campaignStage !== 'boss') return null;
  return state.campaignSector;
}

export function enemyArtId(sector: number, shape: EnemyShape): EnemyArtId | null {
  return SECTOR_ART[sector]?.[shape] ?? null;
}

export function enemyArtKey(id: EnemyArtId): string {
  return `enemy-${id}`;
}
