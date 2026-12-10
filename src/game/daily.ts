import { createRng } from './rng';
import type { Rng } from './types';

/**
 * Daily challenge. Everyone who plays on the same calendar date gets the same run: the
 * same starting world and rules (from the calendar in dailyCalendar.ts), the same enemy
 * order and drop order, and the same upgrade offers at each boss. The day is the player's
 * own LOCAL calendar date and it rolls over at local midnight, so the seed is just the date.
 */

/** "2026-12-05" for the LOCAL calendar day of `date`. This is the daily key. */
export function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** "2026-12-05" for the UTC calendar day of `date`. Older saves used this as their day key. */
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

/**
 * Milliseconds from `now` to the next LOCAL midnight, when the daily run changes. Built from the
 * calendar date, not by adding 24 hours, so a 23-hour or 25-hour daylight-saving day is right.
 */
export function msUntilDailyReset(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  return Math.max(0, next - now.getTime());
}

/** "Resets in 3h 12m", or "Resets in 12m" under an hour. Never says 0m: the last minute reads "1m". */
export function resetsInLabel(now: Date): string {
  const minutes = Math.max(1, Math.ceil(msUntilDailyReset(now) / 60_000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `Resets in ${h}h ${m}m` : `Resets in ${m}m`;
}
