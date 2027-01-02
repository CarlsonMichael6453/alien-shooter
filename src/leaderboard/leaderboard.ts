import type { Kv } from '../ui/kv';
import { isDateKey, localDateKey } from '../game/daily';

/**
 * Leaderboards. The game talks to one provider through this interface.
 * Today only the local provider exists: personal daily bests and the all-time
 * endless best, kept on this device. Store providers plug in later, once the
 * developer accounts exist (see STORE NOTES below).
 */
export type BoardId = { kind: 'daily'; dateKey: string } | { kind: 'endless' };

export interface BoardEntry {
  /** Player name, or "You" for local rows. */
  name: string;
  score: number;
  wave: number;
  at: number;
  /** For daily rows: the local calendar day. */
  dateKey?: string;
}

export interface RunResult {
  score: number;
  wave: number;
  at: number;
}

export interface LeaderboardProvider {
  readonly id: 'local' | 'gamecenter' | 'playgames' | 'steam';
  /** False when the player is not signed in to the store service. */
  available(): Promise<boolean>;
  submit(board: BoardId, result: RunResult): Promise<void>;
  personalBest(board: BoardId): Promise<BoardEntry | null>;
  /** Top rows. The local provider returns only the player's own rows. */
  top(board: BoardId, limit: number): Promise<BoardEntry[]>;
}

/*
 * STORE NOTES (nothing below is wired yet; each needs its account first)
 *
 * Board ids to create, same names on every store:
 *   azhurel_daily      - daily challenge, one board that resets each UTC day
 *   azhurel_endless    - all-time endless best
 *
 * Apple Game Center (Apple Developer account, App Store Connect):
 *   - Create a "recurring" leaderboard azhurel_daily: start 00:00 UTC, duration 1 day.
 *     And a classic leaderboard azhurel_endless. Higher score is better.
 *   - Native module needed: an Expo config plugin plus a small Swift module around
 *     GKLocalPlayer.authenticateHandler and GKLeaderboard.submitScore (no maintained
 *     Expo SDK 58 package; expo-game-center style libraries are unmaintained).
 *   - Needs a development build (not Expo Go) and the real bundle id.
 *
 * Google Play Games Services v2 (Google Play Console account):
 *   - Create both leaderboards in Play Console > Play Games Services.
 *   - Play's built-in "daily" time span resets at midnight Pacific, not UTC. To keep
 *     everyone on the same daily seed, submit to azhurel_daily with a score tag
 *     holding the UTC date and show the "daily" span only as an approximation, or
 *     create one board per week and filter by tag. Decide before launch.
 *   - Native module needed: Play Games Services v2 SDK
 *     (com.google.android.gms:play-services-games-v2) via a config plugin, plus the
 *     real application id and the OAuth client tied to the signing key.
 *
 * Steam (Steamworks account, after the app fee):
 *   - Boards can be created at runtime: FindOrCreateLeaderboard("azhurel_daily_2026-12-05",
 *     k_ELeaderboardSortMethodDescending, k_ELeaderboardDisplayTypeNumeric), then
 *     UploadLeaderboardScore with k_ELeaderboardUploadScoreMethodKeepBest.
 *   - The desktop build needs a Steamworks binding (e.g. steamworks.js in an Electron
 *     or Tauri wrapper); the browser build cannot reach Steam.
 */

export const DAILY_KEY = 'alien-shooter:daily';
/** Days of personal daily bests kept on the device. */
export const DAILY_KEEP = 30;

export interface DailyRecord {
  best: number;
  wave: number;
  attempts: number;
  at: number;
}

export interface LocalBoards {
  days: Record<string, DailyRecord>;
  /** 'local' once the day keys are local calendar dates. Older saves used UTC days. */
  keys?: 'local';
  endless: { best: number; wave: number; at: number } | null;
  /** The best daily score ever made on this device. Days are trimmed after DAILY_KEEP; this is not. */
  dailyBest?: number;
}

export const EMPTY_BOARDS: LocalBoards = { days: {}, endless: null };

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function parseBoards(raw: string | null): LocalBoards {
  if (!raw) return { days: {}, endless: null };
  try {
    const value = JSON.parse(raw) as Partial<LocalBoards> | null;
    const days: Record<string, DailyRecord> = {};
    if (value?.days && typeof value.days === 'object') {
      for (const [key, record] of Object.entries(value.days)) {
        if (!isDateKey(key) || !record || typeof record !== 'object') continue;
        const r = record as Partial<DailyRecord>;
        days[key] = { best: Math.max(0, Math.floor(num(r.best))), wave: Math.max(1, Math.floor(num(r.wave))), attempts: Math.max(0, Math.floor(num(r.attempts))), at: num(r.at) };
      }
    }
    const e = value?.endless;
    const endless = e && typeof e === 'object' ? { best: Math.max(0, Math.floor(num(e.best))), wave: Math.max(1, Math.floor(num(e.wave))), at: num(e.at) } : null;
    const dailyBest = Math.max(0, Math.floor(num(value?.dailyBest)));
    return { days, endless, ...(value?.keys === 'local' ? { keys: 'local' as const } : {}), ...(dailyBest > 0 ? { dailyBest } : {}) };
  } catch {
    return { days: {}, endless: null };
  }
}

/**
 * Older saves keyed days by UTC date, so a western evening run can sit under tomorrow. Anything
 * dated after the local `today` is folded into today (best kept, attempts added). Runs once.
 */
export function migrateBoardsToLocal(boards: LocalBoards, today: string): LocalBoards {
  if (boards.keys === 'local' || !isDateKey(today)) return boards;
  const days: Record<string, DailyRecord> = {};
  for (const [key, record] of Object.entries(boards.days)) {
    const target = key > today ? today : key;
    const old = days[target];
    if (!old) days[target] = record;
    else {
      const better = record.best > old.best;
      days[target] = { best: better ? record.best : old.best, wave: better ? record.wave : old.wave, attempts: old.attempts + record.attempts, at: better ? record.at : old.at };
    }
  }
  return { ...boards, days, keys: 'local' };
}

/**
 * The best daily score on this device: the ALL-TIME figure on the Daily card. Daily runs used to
 * be filed on the Endless board as well, and the card showed that. A save from before the two
 * were split has no figure of its own yet, so the days still kept stand in for it.
 */
export function dailyAllTime(boards: LocalBoards): number {
  let best = boards.dailyBest ?? 0;
  for (const record of Object.values(boards.days)) best = Math.max(best, record.best);
  return best;
}

/** Unlimited daily attempts: every run counts as an attempt, and the best score of the day is kept. */
export function recordBoards(boards: LocalBoards, board: BoardId, result: RunResult): LocalBoards {
  const score = Math.max(0, Math.floor(result.score));
  const wave = Math.max(1, Math.floor(result.wave));
  if (board.kind === 'endless') {
    const old = boards.endless;
    if (old && old.best >= score) return boards;
    return { ...boards, endless: { best: score, wave, at: result.at } };
  }
  const old = boards.days[board.dateKey];
  const better = !old || score > old.best;
  const next: DailyRecord = {
    best: better ? score : old.best,
    wave: better ? wave : old.wave,
    attempts: (old?.attempts ?? 0) + 1,
    at: better ? result.at : old.at,
  };
  const days = { ...boards.days, [board.dateKey]: next };
  const keep = Object.keys(days).sort().reverse().slice(0, DAILY_KEEP);
  // Taken before the trim, so a best made on a day that is about to drop off is not lost.
  const dailyBest = Math.max(dailyAllTime(boards), score);
  return { ...boards, keys: 'local' as const, days: Object.fromEntries(keep.map((key) => [key, days[key]])), dailyBest };
}

/** Personal daily bests, newest day first. */
export function dailyHistory(boards: LocalBoards, limit = 7): BoardEntry[] {
  return Object.keys(boards.days)
    .sort()
    .reverse()
    .slice(0, limit)
    .map((key) => ({ name: 'You', score: boards.days[key].best, wave: boards.days[key].wave, at: boards.days[key].at, dateKey: key }));
}

export class LocalLeaderboard implements LeaderboardProvider {
  readonly id = 'local' as const;
  private cache: LocalBoards | null = null;
  constructor(private store: Kv) {}

  async load(): Promise<LocalBoards> {
    if (!this.cache) {
      const saved = parseBoards(await this.store.getItem(DAILY_KEY));
      const moved = migrateBoardsToLocal(saved, localDateKey(new Date()));
      this.cache = moved;
      if (moved !== saved) await this.store.setItem(DAILY_KEY, JSON.stringify(moved)).catch(() => {});
    }
    return this.cache;
  }

  async available(): Promise<boolean> {
    return true;
  }

  async submit(board: BoardId, result: RunResult): Promise<void> {
    const next = recordBoards(await this.load(), board, result);
    this.cache = next;
    await this.store.setItem(DAILY_KEY, JSON.stringify(next));
  }

  async personalBest(board: BoardId): Promise<BoardEntry | null> {
    const boards = await this.load();
    if (board.kind === 'endless') return boards.endless ? { name: 'You', score: boards.endless.best, wave: boards.endless.wave, at: boards.endless.at } : null;
    const day = boards.days[board.dateKey];
    return day ? { name: 'You', score: day.best, wave: day.wave, at: day.at, dateKey: board.dateKey } : null;
  }

  async top(board: BoardId, limit: number): Promise<BoardEntry[]> {
    const best = await this.personalBest(board);
    return best ? [best].slice(0, limit) : [];
  }
}
