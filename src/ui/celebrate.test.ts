import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EMPTY_STREAK, recordStreakRun } from '../leaderboard/dailyStreak';
import { bestBefore, isNewBest, medalRaised } from './celebrate';
import { FRESH_PROFILE } from './profile';

describe('new best fanfare', () => {
  it('plays for a run that beats the board it belongs to', () => {
    const profile = { ...FRESH_PROFILE, bestScore: 5000, campaignScores: [{ score: 9000, wave: 2, at: 1 }] };
    assert.equal(bestBefore(profile, false), 5000);
    assert.equal(bestBefore(profile, true), 9000);
    assert.equal(isNewBest(5000, 5001), true);
    assert.equal(isNewBest(5000, 5000), false);
    assert.equal(isNewBest(0, 0), false);
  });

  it('plays when a daily run lifts the week to a new medal, once', () => {
    const day = '2026-12-07';
    const first = recordStreakRun(EMPTY_STREAK, day, 10_000);
    assert.equal(medalRaised(EMPTY_STREAK, first, day), false);
    const bronze = recordStreakRun(first, day, 16_000);
    assert.equal(medalRaised(first, bronze, day), true);
    const again = recordStreakRun(bronze, day, 17_000);
    assert.equal(medalRaised(bronze, again, day), false);
  });
});
