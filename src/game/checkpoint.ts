import type { Kv } from '../ui/kv';
import { SHATTER, STORY, STORY_SECTORS } from './story';
import type { CampaignCheckpoint, GameState } from './types';

export const CHECKPOINT_KEY = 'alien-shooter:campaign-checkpoint';
/** Most losses in a row a checkpoint keeps count of. Easing bottoms out long before this. */
export const MAX_BOSS_LOSSES = 20;

export function markCheckpoint(state: GameState, kind: CampaignCheckpoint['kind'], sector: number): void {
  state.checkpoint = {
    kind,
    sector: Math.max(0, Math.floor(sector)),
    score: Math.max(0, Math.floor(state.score)),
    ammo: Math.max(0, Math.floor(state.ammo)),
    lives: Math.max(0, Math.floor(state.lives)),
    shieldHits: Math.max(0, Math.floor(state.shieldHits)),
    ammoDoubled: state.ammoDoubled === true,
    wave: Math.max(1, Math.floor(state.campaignWave)),
  };
}

export function parseCheckpoint(raw: string | null): CampaignCheckpoint | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<CampaignCheckpoint>;
    const sector = value.sector;
    const score = value.score;
    const ammo = value.ammo;
    const lives = value.lives;
    const shieldHits = value.shieldHits;
    if (value.kind !== 'breakout' && value.kind !== 'sector' && value.kind !== 'shatter' && value.kind !== 'finale') return null;
    if (!Number.isFinite(sector) || !Number.isFinite(score) || !Number.isFinite(ammo) || !Number.isFinite(lives) || !Number.isFinite(shieldHits)) return null;
    if (sector == null || score == null || ammo == null || lives == null || shieldHits == null) return null;
    const place = Math.max(0, Math.floor(sector));
    if (value.kind === 'sector' && place >= STORY_SECTORS.length) return null;
    const losses = Number.isFinite(value.losses) ? Math.min(MAX_BOSS_LOSSES, Math.max(0, Math.floor(value.losses as number))) : 0;
    return {
      kind: value.kind,
      sector: place,
      score: Math.max(0, Math.floor(score)),
      ammo: Math.max(0, Math.floor(ammo)),
      lives: Math.max(0, Math.floor(lives)),
      shieldHits: Math.max(0, Math.floor(shieldHits)),
      ammoDoubled: value.ammoDoubled === true,
      // 1 to 10 are the sector's waves; 11 is the checkpoint at the sector boss.
      wave: Number.isFinite(value.wave) ? Math.min(11, Math.max(1, Math.floor(value.wave as number))) : 1,
      ...(losses > 0 ? { losses } : {}),
    };
  } catch {
    return null;
  }
}

export function checkpointLabel(saved: CampaignCheckpoint, veraRevealed = false): string {
  const place =
    saved.kind === 'breakout'
      ? 'Breakout'
      : saved.kind === 'finale'
        ? (veraRevealed || (saved.wave ?? 1) > 1 ? STORY.vera : 'Unknown destination')
        : saved.kind === 'shatter'
          ? SHATTER.name
          : (STORY_SECTORS[saved.sector]?.name ?? 'Sector');
  const score = saved.score.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${place} · ${score}`;
}

export async function loadCheckpoint(store: Kv): Promise<CampaignCheckpoint | null> {
  return parseCheckpoint(await store.getItem(CHECKPOINT_KEY));
}

export async function saveCheckpoint(store: Kv, saved: CampaignCheckpoint): Promise<void> {
  await store.setItem(CHECKPOINT_KEY, JSON.stringify(saved));
}

export async function clearCheckpoint(store: Kv): Promise<void> {
  await store.setItem(CHECKPOINT_KEY, '');
}
