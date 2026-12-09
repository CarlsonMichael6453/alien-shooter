import { FINALE_TELEGRAPH } from './campaign';
import type { GameState } from './types';

/** One painted boss per campaign slot. The ids match the files in assets/bosses/. */
export type MiniBossId = 'ember' | 'thornbow' | 'lure' | 'borehound' | 'chime' | 'spire';
/** Boss ids, plus the six sector mini-bosses (their frames live in assets/minibosses/). */
export type BossId = 'hangar' | 'forgewarden' | 'bloom' | 'deepmaw' | 'rig' | 'rime' | 'bastion' | 'prism' | MiniBossId;

export type BossFrame = 'idle' | 'attack' | 'hurt';

/** Story sector index (STORY_SECTORS) to its boss. */
export const SECTOR_BOSSES: readonly BossId[] = ['forgewarden', 'bloom', 'deepmaw', 'rig', 'rime', 'bastion'];

/** Story sector index to its mid-sector mini-boss. */
export const SECTOR_MINIBOSSES: readonly MiniBossId[] = ['ember', 'thornbow', 'lure', 'borehound', 'chime', 'spire'];

export function isMiniBossId(id: BossId): id is MiniBossId {
  return (SECTOR_MINIBOSSES as readonly string[]).includes(id);
}

/** Painted size of each sprite file, in pixels. Frames of one boss share a size. */
export const BOSS_ART_SIZE: Record<BossId, readonly [number, number]> = {
  hangar: [319, 320],
  forgewarden: [310, 320],
  bloom: [320, 308],
  deepmaw: [316, 320],
  rig: [320, 312],
  rime: [320, 297],
  bastion: [239, 320],
  prism: [320, 320],
  ember: [182, 288],
  thornbow: [285, 288],
  lure: [288, 255],
  borehound: [256, 288],
  chime: [286, 288],
  spire: [190, 288],
};

/** On-screen size (longest side) for each boss. The hit circle stays 54. */
export const BOSS_DRAW_SIZE: Record<BossId, number> = {
  hangar: 0,
  forgewarden: 176,
  bloom: 176,
  deepmaw: 184,
  rig: 176,
  rime: 184,
  bastion: 176,
  prism: 188,
  ember: 164,
  thornbow: 150,
  lure: 146,
  borehound: 160,
  chime: 150,
  spire: 164,
};

/** HP fraction at which the damaged / enraged / split / cracked frame takes over. */
export const HURT_AT: Record<BossId, number> = {
  hangar: 0.5,
  forgewarden: 0.5,
  bloom: 0.5,
  deepmaw: 0.5,
  rig: 0.5,
  rime: 0.34,
  bastion: 0.5,
  prism: 0.33,
  ember: 0.5,
  thornbow: 0.5,
  lure: 0.5,
  borehound: 0.5,
  chime: 0.5,
  spire: 0.5,
};

/** Which painted boss or mini-boss is on the field right now, or null for the belt and endless. */
export function campaignBossId(state: Pick<GameState, 'campaignStage' | 'campaignSector' | 'breakoutBoss' | 'boss'>): BossId | null {
  if (!state.boss) return null;
  if (state.breakoutBoss && state.campaignStage === 'boss') return 'hangar';
  if (state.campaignStage === 'finale') return 'prism';
  if (state.campaignStage === 'miniboss') return SECTOR_MINIBOSSES[state.campaignSector] ?? null;
  if (state.campaignStage !== 'boss') return null;
  return SECTOR_BOSSES[state.campaignSector] ?? null;
}

export function bossEnraged(state: GameState, id: BossId): boolean {
  const boss = state.boss;
  if (!boss) return false;
  if (id === 'prism') return state.finalePhase === 3;
  return boss.hp <= boss.maxHp * HURT_AT[id];
}

/** Idle, the attack pose on wind-ups and volleys, or the damaged frame past the phase line. */
export function bossFrame(state: GameState): BossFrame {
  const id = campaignBossId(state);
  const boss = state.boss;
  if (!id || !boss) return 'idle';
  if (bossEnraged(state, id)) return 'hurt';
  if (id === 'prism') {
    // Phase 1 stays calm. Phase 2 shows the beam pose while a power fires.
    if (state.finalePhase === 2 && state.finalePower >= 0 && state.finalePowerTime >= FINALE_TELEGRAPH) return 'attack';
    return 'idle';
  }
  if ((boss.tell ?? 0) > 0 || (boss.pose ?? 0) > 0) return 'attack';
  return 'idle';
}

/** Gem centres in the Prism Engine art, in hand-back order: Ember, Bloom, Tide, Drift, Rime, Umbral. */
export const PRISM_GEMS: ReadonlyArray<readonly [number, number]> = [
  [140, 117],
  [181, 118],
  [120, 148],
  [197, 148],
  [141, 182],
  [180, 179],
];

/** Where gem i sits on screen, from the Prism Engine's centre. */
export function prismGemOffset(i: number): [number, number] {
  const [aw, ah] = BOSS_ART_SIZE.prism;
  const scale = BOSS_DRAW_SIZE.prism / Math.max(aw, ah);
  const [x, y] = PRISM_GEMS[Math.max(0, Math.min(PRISM_GEMS.length - 1, Math.floor(i)))];
  return [(x - aw / 2) * scale, (y - ah / 2) * scale];
}

/**
 * Prism Engine art for the gems taken so far: prism-* holds all six, prism1-* to prism5-* lose
 * one more each, and the cracked last-stage frames are prism5-hurt and prism6-hurt. Before the
 * last stage a dying Engine burns out in its own idle frame.
 */
export function prismArtKey(taken: number, frame: BossFrame): string {
  const k = Math.max(0, Math.min(PRISM_GEMS.length, Math.floor(taken)));
  if (k === 0) return `prism-${frame}`;
  if (frame === 'hurt' || k >= PRISM_GEMS.length) return k >= 5 ? `prism${k}-hurt` : `prism${k}-idle`;
  return `prism${k}-${frame}`;
}

export function bossArtKey(id: BossId, frame: BossFrame): string {
  return `${id}-${frame}`;
}
