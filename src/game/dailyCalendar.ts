import { dailySeed, isDateKey } from './daily';
import { CALENDAR } from './dailyCalendarData';
import { describeRules, makeRules, type RunRules } from './runRules';
import { STORY_SECTORS } from './story';

/**
 * The daily challenge calendar: every date of the year, leap day included, has its
 * own named run with its own rules. The table lives in dailyCalendarData.ts and is
 * part of the game, so the daily works offline and needs no server. The date still
 * seeds the ships, drops and upgrade cards, so the same day plays differently from
 * one year to the next, but its name and rules come round again.
 */
export interface CalendarEntry {
  /** Month and day, "02-29". */
  day: string;
  name: string;
  /** Story world index the run opens in. */
  world: number;
  /** What the run changes. Anything left out plays as normal. */
  rules: Partial<RunRules>;
  /** The season event or occasion the day belongs to. Shown above the name. */
  event?: string;
  /** A line of flavour for special days. */
  note?: string;
}

export interface DailyRun {
  day: string;
  name: string;
  world: number;
  rules: RunRules;
  /** '' on an ordinary day. */
  event: string;
  note: string;
}

const BY_DAY = new Map<string, CalendarEntry>(CALENDAR.map((entry) => [entry.day, entry]));

/** A plain run in Cinder Reach. Only reached for a malformed date. */
const FALLBACK: CalendarEntry = { day: '', name: 'Open Skies', world: 0, rules: {} };

export function calendarDay(dateKey: string): string {
  return isDateKey(dateKey) ? dateKey.slice(5) : '';
}

/** The run for a "2026-12-25" date. */
export function dailyRun(dateKey: string): DailyRun {
  const entry = BY_DAY.get(calendarDay(dateKey)) ?? FALLBACK;
  return {
    day: entry.day,
    name: entry.name,
    world: ((entry.world % STORY_SECTORS.length) + STORY_SECTORS.length) % STORY_SECTORS.length,
    rules: makeRules(entry.rules),
    event: entry.event ?? '',
    note: entry.note ?? '',
  };
}

export function dailyWorldName(run: Pick<DailyRun, 'world'>): string {
  return STORY_SECTORS[run.world]?.name ?? STORY_SECTORS[0].name;
}

/** The run's rules as short lines, the most distinctive first. */
export function dailyLines(run: DailyRun): string[] {
  return describeRules(run.rules, dailyWorldName(run));
}

/** One line for the banner that opens the run: as many rule lines as fit. */
export function dailyTagline(run: DailyRun, limit = 58): string {
  const lines = dailyLines(run);
  if (lines.length === 0) return `Opens in ${dailyWorldName(run)}`;
  let text = lines[0];
  for (let i = 1; i < lines.length; i += 1) {
    const next = `${text} · ${lines[i]}`;
    if (next.length > limit) break;
    text = next;
  }
  return text;
}

/** What the daily screen says about today's run. */
export function dailySummary(run: DailyRun): string {
  // A run that never leaves its world says so itself.
  const opening = run.rules.homeTurf ? [] : [`Opens in ${dailyWorldName(run)}`];
  return `${[...opening, ...dailyLines(run)].join('. ')}.`;
}

export interface DailySetup {
  dateKey: string;
  seed: number;
  /** Story world index the run opens in. */
  startWorld: number;
  run: DailyRun;
}

export function dailySetup(dateKey: string): DailySetup {
  const run = dailyRun(dateKey);
  return { dateKey, seed: dailySeed(dateKey), startWorld: run.world, run };
}

export function calendarEntries(): readonly CalendarEntry[] {
  return CALENDAR;
}
