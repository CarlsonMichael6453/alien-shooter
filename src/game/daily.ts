import { createRng } from './rng';
import { TWISTS, type TwistId } from './twists';
import type { Rng } from './types';

/**
 * Daily challenge. Everyone gets the same run each UTC day: the same starting
 * world, the same opening twist, the same enemy order and drop order, and the
 * same upgrade offers at each boss.
 */

/** "2026-12-05" for the UTC calendar day of `date`. */
export function utcDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isDateKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** FNV-1a, 32 bit. Small, stable on every platform, and good enough to spread seeds. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** Mixes a seed with a salt so each stream (enemies, drops, offers) gets its own sequence. */
export function mixSeed(seed: number, salt: number | string): number {
  const s = typeof salt === 'string' ? hashString(salt) : salt >>> 0;
  let x = (seed ^ Math.imul(s + 0x9e3779b9, 0x85ebca6b)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

export function dailySeed(dateKey: string): number {
  return hashString(`azhurel-daily-${dateKey}`);
}

export interface DailySetup {
  dateKey: string;
  seed: number;
  /** Story world index the run opens in. */
  startWorld: number;
  /** One twist that is on from the first wave. */
  twist: TwistId;
}

export function dailySetup(dateKey: string): DailySetup {
  const seed = dailySeed(dateKey);
  const rng = createRng(mixSeed(seed, 'setup'));
  // Burn one so nearby days do not line up.
  rng.next();
  const startWorld = Math.floor(rng.next() * 6) % 6;
  const twist = TWISTS[Math.floor(rng.next() * TWISTS.length) % TWISTS.length].id;
  return { dateKey, seed, startWorld, twist };
}

export function streamRng(seed: number, salt: string): Rng {
  return createRng(mixSeed(seed, salt));
}

/** "Dec 5" for the menu. */
export function dateLabel(dateKey: string): string {
  if (!isDateKey(dateKey)) return dateKey;
  const [, m, d] = dateKey.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[m - 1] ?? ''} ${d}`;
}
