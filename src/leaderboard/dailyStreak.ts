import type { Kv } from '../ui/kv';
import { isDateKey } from '../game/daily';

/**
 * Daily play streak, streak trails and weekly medals. All of it is looks and bragging
 * rights: nothing here touches the simulation, and nothing changes how a run plays.
 *
 * A "streak day" is a UTC day (the same key the daily seed uses) on which at least one
 * daily run was finished. Missing a day resets the current streak to zero, but the best
 * streak, the unlocked tiers and the earned medals are kept for good.
 */

export const STREAK_KEY = 'alien-shooter:daily-streak';

export type TierId = 'ember' | 'comet' | 'ribbon' | 'void' | 'nova';

export interface StreakTier {
  id: TierId;
  name: string;
  /** Streak length that unlocks it. */
  days: number;
  /** One short line for the picker. */
  text: string;
}

export const TIERS: readonly StreakTier[] = [
  { id: 'ember', name: 'Ember Wisp', days: 3, text: 'A warm wisp of sparks' },
  { id: 'comet', name: 'Blue Comet', days: 7, text: 'A long ice-blue tail' },
  { id: 'ribbon', name: 'Plasma Ribbon', days: 14, text: 'Twin ribbons with sparks' },
  { id: 'void', name: 'Void Fire', days: 30, text: 'Black-violet flame and embers' },
  { id: 'nova', name: 'Nova Wake', days: 60, text: 'Gold-white fire, lightning, afterimages' },
];

export function tierDef(id: TierId): StreakTier {
  return TIERS.find((tier) => tier.id === id) ?? TIERS[0];
}

/** How many tiers a streak of `days` reaches (0 to 5). */
export function tierCount(days: number): number {
  let count = 0;
  for (const tier of TIERS) if (days >= tier.days) count += 1;
  return count;
}

/** Highest tier reached by `days`, or null below three days. */
export function tierFor(days: number): StreakTier | null {
  const count = tierCount(days);
  return count > 0 ? TIERS[count - 1] : null;
}

/** The next tier still to earn, with the days left to it. */
export function nextTier(days: number): { tier: StreakTier; daysLeft: number } | null {
  const count = tierCount(days);
  if (count >= TIERS.length) return null;
  return { tier: TIERS[count], daysLeft: TIERS[count].days - days };
}

/* ---------- UTC days and weeks ---------- */

const DAY_MS = 86_400_000;

/** Whole UTC days since 1970-01-01 for a date key. */
export function dayNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function keyFromDayNumber(day: number): string {
  const date = new Date(day * DAY_MS);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Days from `a` to `b` (positive when b is later). */
export function dayGap(a: string, b: string): number {
  return dayNumber(b) - dayNumber(a);
}

/** The Monday (UTC) that starts the Mon–Sun week holding `dateKey`. */
export function weekKey(dateKey: string): string {
  const day = dayNumber(dateKey);
  // 1970-01-01 was a Thursday, so day 0 is Thursday: Monday-based index is (day + 3) mod 7.
  const sinceMonday = (((day + 3) % 7) + 7) % 7;
  return keyFromDayNumber(day - sinceMonday);
}

/* ---------- weekly medals ---------- */

export type Medal = 'bronze' | 'silver' | 'gold';

export interface MedalDef {
  id: Medal;
  name: string;
  /** Total of the week's daily bests (best score of each UTC day, Mon to Sun). */
  target: number;
}

/*
 * How the targets were picked. An aim-bot that never dies, with the streak multiplier at
 * its x4 cap, scored about 4k to 12k at the end of the first world (wave 6), 26k to 77k at
 * wave 12, 57k to 112k at wave 18 and 215k to 246k for a full 36-wave loop. A real pilot
 * takes hits, so the multiplier keeps resetting and scores run well below that.
 * The medals count the total of a week's daily bests, so every day played moves the bar:
 *   bronze   15,000  about three casual runs, or one decent run past the second world
 *   silver   75,000  a few solid runs reaching the third or fourth world
 *   gold    250,000  about a full-loop run's worth: several strong days, or one near perfect run
 */
export const MEDALS: readonly MedalDef[] = [
  { id: 'bronze', name: 'Bronze', target: 15_000 },
  { id: 'silver', name: 'Silver', target: 75_000 },
  { id: 'gold', name: 'Gold', target: 250_000 },
];

export function medalFor(total: number): Medal | null {
  let earned: Medal | null = null;
  for (const medal of MEDALS) if (total >= medal.target) earned = medal.id;
  return earned;
}

export function medalRank(medal: Medal | null): number {
  return medal ? MEDALS.findIndex((m) => m.id === medal) + 1 : 0;
}

export function nextMedal(total: number): { medal: MedalDef; remaining: number } | null {
  for (const medal of MEDALS) if (total < medal.target) return { medal, remaining: medal.target - total };
  return null;
}

/* ---------- saved state ---------- */

export type TrailChoice = 'auto' | 'none' | TierId;

export interface WeekRecord {
  /** Best daily score for each UTC day played that week. */
  bests: Record<string, number>;
  /** Best medal reached that week; kept even if the totals are later pruned. */
  medal: Medal | null;
}

export interface StreakState {
  /** Length of the streak as of `lastDay`. Use `activeStreak` for what to show today. */
  current: number;
  best: number;
  lastDay: string | null;
  /** Tiers unlocked, 0 to 5. Never goes down. */
  unlocked: number;
  trail: TrailChoice;
  weeks: Record<string, WeekRecord>;
  /** The streak length reached on each recent day, for the badge in the history. */
  reached: Record<string, number>;
}

export const EMPTY_STREAK: StreakState = { current: 0, best: 0, lastDay: null, unlocked: 0, trail: 'auto', weeks: {}, reached: {} };

/** Weeks kept on the device (about half a year of past medals). */
export const WEEKS_KEEP = 26;
export const REACHED_KEEP = 60;

function whole(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function isMedal(value: unknown): value is Medal {
  return value === 'bronze' || value === 'silver' || value === 'gold';
}

function isTrail(value: unknown): value is TrailChoice {
  return value === 'auto' || value === 'none' || TIERS.some((tier) => tier.id === value);
}

export function parseStreak(raw: string | null): StreakState {
  if (!raw) return { ...EMPTY_STREAK, weeks: {}, reached: {} };
  try {
    const v = JSON.parse(raw) as Partial<StreakState> | null;
    if (!v || typeof v !== 'object') return { ...EMPTY_STREAK, weeks: {}, reached: {} };
    const weeks: Record<string, WeekRecord> = {};
    if (v.weeks && typeof v.weeks === 'object') {
      for (const [key, record] of Object.entries(v.weeks)) {
        if (!isDateKey(key) || !record || typeof record !== 'object') continue;
        const r = record as Partial<WeekRecord>;
        const bests: Record<string, number> = {};
        if (r.bests && typeof r.bests === 'object') {
          for (const [day, score] of Object.entries(r.bests)) if (isDateKey(day)) bests[day] = whole(score);
        }
        weeks[key] = { bests, medal: isMedal(r.medal) ? r.medal : null };
      }
    }
    const reached: Record<string, number> = {};
    if (v.reached && typeof v.reached === 'object') {
      for (const [day, count] of Object.entries(v.reached)) if (isDateKey(day)) reached[day] = whole(count);
    }
    const best = whole(v.best);
    const current = Math.min(whole(v.current), Math.max(best, whole(v.current)));
    const lastDay = isDateKey(v.lastDay) ? v.lastDay : null;
    return {
      current,
      best: Math.max(best, current),
      lastDay,
      unlocked: Math.min(TIERS.length, Math.max(whole(v.unlocked), tierCount(Math.max(best, current)))),
      trail: isTrail(v.trail) ? v.trail : 'auto',
      weeks,
      reached,
    };
  } catch {
    return { ...EMPTY_STREAK, weeks: {}, reached: {} };
  }
}

/** The streak to show on `today`: a gap of more than one day since the last run has broken it. */
export function activeStreak(state: StreakState, today: string): number {
  if (!state.lastDay || state.current <= 0) return 0;
  const gap = dayGap(state.lastDay, today);
  if (gap <= 1) return state.current;
  return 0;
}

/** True when the streak is alive but today's daily run has not been finished yet. */
export function streakAtRisk(state: StreakState, today: string): boolean {
  return activeStreak(state, today) > 0 && state.lastDay !== today;
}

export function weekTotal(record: WeekRecord | undefined): number {
  if (!record) return 0;
  let total = 0;
  for (const score of Object.values(record.bests)) total += score;
  return total;
}

/**
 * Records one finished daily run. Any number of runs on one UTC day count as one streak day.
 * A run stamped with a day before the last recorded day (a clock set back) never lowers or
 * breaks anything; it only counts toward that day's best score.
 */
export function recordStreakRun(state: StreakState, dateKey: string, score: number): StreakState {
  if (!isDateKey(dateKey)) return state;
  const points = whole(score);
  let { current, best, lastDay } = state;
  if (lastDay === null) {
    current = 1;
    lastDay = dateKey;
  } else if (dateKey === lastDay) {
    // Another run on a day already counted.
  } else if (dateKey > lastDay) {
    current = dayGap(lastDay, dateKey) === 1 ? current + 1 : 1;
    lastDay = dateKey;
  }
  best = Math.max(best, current);
  const unlocked = Math.max(state.unlocked, tierCount(best));

  const week = weekKey(dateKey);
  const old = state.weeks[week] ?? { bests: {}, medal: null };
  const bests = { ...old.bests, [dateKey]: Math.max(old.bests[dateKey] ?? 0, points) };
  const earned = medalFor(weekTotal({ bests, medal: null }));
  const medal = medalRank(earned) > medalRank(old.medal) ? earned : old.medal;
  const weeks = { ...state.weeks, [week]: { bests, medal } };
  const keepWeeks = Object.keys(weeks).sort().reverse().slice(0, WEEKS_KEEP);

  const reached = { ...state.reached };
  // The badge beside a day is the streak that day ended on; an older day can only keep what it had.
  if (dateKey === lastDay) reached[dateKey] = Math.max(reached[dateKey] ?? 0, current);
  else reached[dateKey] = Math.max(reached[dateKey] ?? 0, 1);
  const keepReached = Object.keys(reached).sort().reverse().slice(0, REACHED_KEEP);

  return {
    ...state,
    current,
    best,
    lastDay,
    unlocked,
    weeks: Object.fromEntries(keepWeeks.map((key) => [key, weeks[key]])),
    reached: Object.fromEntries(keepReached.map((key) => [key, reached[key]])),
  };
}

/** The trail to draw: the pick if it is unlocked, otherwise the best unlocked one. Null means none. */
export function selectedTrail(state: StreakState): TierId | null {
  if (state.trail === 'none') return null;
  if (state.trail !== 'auto') {
    const index = TIERS.findIndex((tier) => tier.id === state.trail);
    if (index >= 0 && index < state.unlocked) return state.trail;
  }
  return state.unlocked > 0 ? TIERS[state.unlocked - 1].id : null;
}

export function setTrailChoice(state: StreakState, choice: TrailChoice): StreakState {
  return { ...state, trail: choice };
}

/** Everything the Daily screen, the menu and the ship select need, for one UTC day. */
export interface StreakView {
  current: number;
  best: number;
  atRisk: boolean;
  unlocked: number;
  trail: TierId | null;
  choice: TrailChoice;
  weekStart: string;
  weekTotal: number;
  weekMedal: Medal | null;
  next: { medal: MedalDef; remaining: number } | null;
  /** Past weeks with a medal, newest first, not counting the current week. */
  pastMedals: Array<{ weekStart: string; medal: Medal; total: number }>;
  /** Streak length reached on each recent day, for history badges. */
  reached: Record<string, number>;
}

export const EMPTY_STREAK_VIEW: StreakView = {
  current: 0,
  best: 0,
  atRisk: false,
  unlocked: 0,
  trail: null,
  choice: 'auto',
  weekStart: '',
  weekTotal: 0,
  weekMedal: null,
  next: nextMedal(0),
  pastMedals: [],
  reached: {},
};

export function streakView(state: StreakState, today: string, pastLimit = 6): StreakView {
  const start = weekKey(today);
  const here = state.weeks[start];
  const total = weekTotal(here);
  const pastMedals = Object.keys(state.weeks)
    .filter((key) => key !== start && state.weeks[key].medal)
    .sort()
    .reverse()
    .slice(0, pastLimit)
    .map((key) => ({ weekStart: key, medal: state.weeks[key].medal as Medal, total: weekTotal(state.weeks[key]) }));
  return {
    current: activeStreak(state, today),
    best: state.best,
    atRisk: streakAtRisk(state, today),
    unlocked: state.unlocked,
    trail: selectedTrail(state),
    choice: state.trail,
    weekStart: start,
    weekTotal: total,
    weekMedal: here?.medal ?? medalFor(total),
    next: nextMedal(total),
    pastMedals,
    reached: state.reached,
  };
}

/** "Dec 7" for a week that starts on that Monday. */
export function dateLabelWeek(weekStart: string): string {
  const [, m, d] = weekStart.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[m - 1] ?? ''} ${d}`;
}

export class DailyStreakStore {
  private cache: StreakState | null = null;
  constructor(private store: Kv) {}

  async load(): Promise<StreakState> {
    if (!this.cache) this.cache = parseStreak(await this.store.getItem(STREAK_KEY));
    return this.cache;
  }

  private async save(next: StreakState): Promise<StreakState> {
    this.cache = next;
    await this.store.setItem(STREAK_KEY, JSON.stringify(next));
    return next;
  }

  async recordRun(dateKey: string, score: number): Promise<StreakState> {
    return this.save(recordStreakRun(await this.load(), dateKey, score));
  }

  async setTrail(choice: TrailChoice): Promise<StreakState> {
    return this.save(setTrailChoice(await this.load(), choice));
  }
}
