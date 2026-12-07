/**
 * When a finished run earns the new-best fanfare: a best score on this device, or a
 * daily run that lifts this week's medal. Pure, so `npm test` covers it.
 */
import { medalFor, medalRank, weekKey, weekTotal, type StreakState } from '../leaderboard/dailyStreak';
import type { Profile } from './profile';

/** Seconds after game over before the fanfare, so the game-over line finishes first. */
export const NEW_BEST_DELAY = 2.4;

/** The best score on this device's board for the run kind, before this run. */
export function bestBefore(profile: Profile, campaign: boolean): number {
  return campaign ? (profile.campaignScores[0]?.score ?? 0) : profile.bestScore;
}

/** A run that scored and beat the best before it. */
export function isNewBest(previousBest: number, score: number): boolean {
  return score > 0 && score > previousBest;
}

/** A daily run lifted this week's medal: none to bronze, bronze to silver, silver to gold. */
export function medalRaised(before: StreakState, after: StreakState, dateKey: string): boolean {
  const week = weekKey(dateKey);
  const rank = (state: StreakState) => {
    const record = state.weeks[week];
    return Math.max(medalRank(record?.medal ?? null), medalRank(medalFor(weekTotal(record))));
  };
  return rank(after) > rank(before);
}
