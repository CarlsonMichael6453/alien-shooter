/**
 * Where a run's score is filed, and the best already on that board. Pure apart from `fileRun`,
 * which writes through the stores it is handed, so `npm test` covers all of it.
 *
 * Each kind of run has its own board. Endless: the top ten, the unlock marks and the all-time
 * best. A daily: that day's best, its attempts and the streak. The campaign: its own top ten.
 * Boss practice is unranked.
 */
import type { GameState } from '../game/types';
import type { DailyStreakStore, StreakState } from '../leaderboard/dailyStreak';
import type { LeaderboardProvider, LocalBoards } from '../leaderboard/leaderboard';
import { bestBefore } from './celebrate';
import { recordCampaign, recordRun, type Profile } from './profile';

export type RunBoard = 'endless' | 'daily' | 'campaign' | 'practice';

export function runBoard(state: Pick<GameState, 'runKind' | 'run'>): RunBoard {
  if (state.runKind === 'campaign') return 'campaign';
  if (state.run.practice) return 'practice';
  return state.run.daily ? 'daily' : 'endless';
}

/** A finished run, copied out of the game state before that state is reset for the next one. */
export interface FinishedRun {
  board: Exclude<RunBoard, 'practice'>;
  score: number;
  /** The wave the run ended on. */
  wave: number;
  /** Campaign only: the world it ended in, counted from 1. */
  sector: number;
  /** Daily only: the local day the run belongs to. */
  dateKey: string;
  at: number;
}

type RunState = Pick<GameState, 'runKind' | 'run' | 'score' | 'wave' | 'campaignSector' | 'mode'>;

/** The run to file when it ends. Null for boss practice, which saves nothing. */
export function finishedRun(state: RunState, at: number): FinishedRun | null {
  const board = runBoard(state);
  if (board === 'practice') return null;
  return {
    board,
    score: Math.max(0, Math.floor(state.score)),
    wave: Math.max(1, Math.floor(state.wave)),
    sector: state.campaignSector + 1,
    dateKey: board === 'daily' ? state.run.dateKey : '',
    at,
  };
}

/**
 * The run to file when the pilot leaves it from the pause menu. Quitting used to throw the run
 * away: no score, no daily result, no attempt and no streak day. A live Endless or daily run
 * that has scored is now filed as if it had ended there. A campaign run is not: its checkpoint
 * already carries the score, and filing it on every quit would fill the campaign list with copies.
 */
export function quitRun(state: RunState, at: number): FinishedRun | null {
  if (state.mode !== 'playing') return null;
  const run = finishedRun(state, at);
  if (!run || run.board === 'campaign' || run.score <= 0) return null;
  return run;
}

/** The best score already saved on a run's own board. */
export function boardBest(run: Pick<FinishedRun, 'board' | 'dateKey'>, profile: Profile, boards: LocalBoards | null): number {
  if (run.board === 'daily') return boards?.days[run.dateKey]?.best ?? 0;
  return bestBefore(profile, run.board === 'campaign');
}

/**
 * BEST on the game-over card: the best on the board this run is on. A daily or campaign score
 * used to raise the one number every card shared, so it showed up as the Endless best.
 */
export function shownBest(state: RunState, profile: Profile, boards: LocalBoards | null): number {
  const board = runBoard(state);
  if (board === 'practice') return profile.bestScore;
  const saved = boardBest({ board, dateKey: state.run.dateKey }, profile, boards);
  // The card is up before the daily board has been written, so count the score on it as well.
  return state.mode === 'over' ? Math.max(saved, Math.floor(state.score)) : saved;
}

/**
 * The profile after a run. Endless fills the top ten and raises the marks that unlock ships.
 * The campaign has its own list. A daily touches neither: its rules can multiply the score or
 * start deep in the worlds, so it must not pass for an Endless run.
 */
export function profileAfter(profile: Profile, run: FinishedRun): Profile {
  if (run.board === 'endless') return recordRun(profile, run.score, run.wave, run.at);
  if (run.board === 'campaign') return recordCampaign(profile, run.score, run.sector, run.at);
  return profile;
}

/** True when the run beat a score already on its board. A day's first daily run has nothing to beat. */
export function beatsBoard(run: FinishedRun, previousBest: number): boolean {
  if (run.score <= 0 || run.score <= previousBest) return false;
  return run.board !== 'daily' || previousBest > 0;
}

/**
 * Files an Endless or daily run on its leaderboard. A daily goes on its own day and counts
 * toward the streak, and the streak before and after are handed back for the medal fanfare.
 * It is not filed on the Endless board.
 */
export async function fileRun(
  run: FinishedRun,
  leaderboard: Pick<LeaderboardProvider, 'submit'>,
  streaks: Pick<DailyStreakStore, 'load' | 'recordRun'> | null,
): Promise<{ before: StreakState; after: StreakState } | null> {
  const result = { score: run.score, wave: run.wave, at: run.at };
  if (run.board === 'endless') {
    await leaderboard.submit({ kind: 'endless' }, result);
    return null;
  }
  if (run.board !== 'daily') return null;
  await leaderboard.submit({ kind: 'daily', dateKey: run.dateKey }, result);
  if (!streaks) return null;
  const before = await streaks.load();
  const after = await streaks.recordRun(run.dateKey, run.score, run.at);
  return { before, after };
}
