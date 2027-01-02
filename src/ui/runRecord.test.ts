import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { prepareEndless, startEndlessRun } from '../game/endless';
import { createGame, quitToMenu, startBossPractice } from '../game/logic';
import { createRng } from '../game/rng';
import type { GameState } from '../game/types';
import { DailyStreakStore } from '../leaderboard/dailyStreak';
import { LocalLeaderboard } from '../leaderboard/leaderboard';
import { memoryStore } from './kv';
import { FRESH_PROFILE, recordRun, type Profile } from './profile';
import { beatsBoard, boardBest, fileRun, finishedRun, profileAfter, quitRun, runBoard, shownBest, type FinishedRun } from './runRecord';

const DAY = '2027-01-02';

function endless(score = 4200, wave = 5): GameState {
  const state = createGame(390, 700, createRng(3));
  state.mode = 'playing';
  startEndlessRun(state);
  state.score = score;
  state.wave = wave;
  return state;
}

function daily(score = 4200, wave = 5): GameState {
  const state = createGame(390, 700, createRng(3));
  prepareEndless(state, { daily: true, dateKey: DAY });
  state.mode = 'playing';
  startEndlessRun(state);
  state.score = score;
  state.wave = wave;
  return state;
}

function campaign(score = 4200): GameState {
  const state = endless(score);
  state.runKind = 'campaign';
  state.campaignSector = 2;
  return state;
}

/** Files a run the way the game screen does: the profile first, then the leaderboards. */
async function file(run: FinishedRun, profile: Profile, board: LocalLeaderboard, streaks: DailyStreakStore): Promise<Profile> {
  await fileRun(run, board, streaks);
  return profileAfter(profile, run);
}

describe('which board a run is filed on', () => {
  it('tells Endless, the daily, the campaign and boss practice apart', () => {
    assert.equal(runBoard(endless()), 'endless');
    assert.equal(runBoard(daily()), 'daily');
    assert.equal(runBoard(campaign()), 'campaign');
    const practice = endless();
    practice.mode = 'over';
    assert.equal(startBossPractice(practice, 3), true);
    assert.equal(runBoard(practice), 'practice');
    assert.equal(finishedRun(practice, 1), null, 'practice saves nothing');
  });

  it('keeps a daily score on its own day and off the Endless board, the top ten and the unlock marks', async () => {
    const store = memoryStore();
    const board = new LocalLeaderboard(store);
    const streaks = new DailyStreakStore(store);
    let profile: Profile = recordRun(FRESH_PROFILE, 1800, 3, 1);
    await board.submit({ kind: 'endless' }, { score: 1800, wave: 3, at: 1 });

    // A four-times-score day ends far above anything this pilot has done in Endless.
    const run = finishedRun(daily(64_000, 14), 2);
    assert.ok(run);
    assert.deepEqual(run, { board: 'daily', score: 64_000, wave: 14, sector: run.sector, dateKey: DAY, at: 2 });
    profile = await file(run, profile, board, streaks);

    const boards = await board.load();
    assert.deepEqual(boards.days[DAY], { best: 64_000, wave: 14, attempts: 1, at: 2 });
    assert.deepEqual(boards.endless, { best: 1800, wave: 3, at: 1 }, 'the Endless all-time best is untouched');
    assert.equal(profile.bestScore, 1800, 'so is the score that unlocks ships');
    assert.equal(profile.bestWave, 3);
    assert.deepEqual(profile.scores.map((entry) => entry.score), [1800]);
    const streak = await streaks.load();
    assert.equal(streak.current, 1, 'the day still counts toward the streak');
    assert.equal(streak.lastDay, DAY);
  });

  it('files an Endless run on the top ten, the unlock marks and the all-time board, and not on a day', async () => {
    const store = memoryStore();
    const board = new LocalLeaderboard(store);
    const streaks = new DailyStreakStore(store);
    const run = finishedRun(endless(9100, 8), 5);
    assert.ok(run);
    const profile = await file(run, FRESH_PROFILE, board, streaks);
    assert.equal(profile.bestScore, 9100);
    assert.equal(profile.bestWave, 8);
    assert.deepEqual(profile.scores, [{ score: 9100, wave: 8, at: 5 }]);
    const boards = await board.load();
    assert.deepEqual(boards.endless, { best: 9100, wave: 8, at: 5 });
    assert.deepEqual(boards.days, {});
    assert.equal((await streaks.load()).current, 0);
  });

  it('files a campaign run on the campaign list only', () => {
    const run = finishedRun(campaign(7000), 9);
    assert.ok(run);
    const profile = profileAfter(FRESH_PROFILE, run);
    assert.deepEqual(profile.campaignScores, [{ score: 7000, wave: 3, at: 9 }]);
    assert.equal(profile.bestScore, 0);
    assert.deepEqual(profile.scores, []);
  });
});

describe('quitting from the pause menu', () => {
  it('files a live Endless or daily run that has scored, before the state is reset', async () => {
    const store = memoryStore();
    const board = new LocalLeaderboard(store);
    const streaks = new DailyStreakStore(store);

    const state = daily(3300, 4);
    const run = quitRun(state, 7);
    quitToMenu(state);
    assert.equal(state.score, 0, 'the menu starts clean');
    assert.deepEqual(run, { board: 'daily', score: 3300, wave: 4, sector: run!.sector, dateKey: DAY, at: 7 }, 'and the run was copied out first');
    await file(run!, FRESH_PROFILE, board, streaks);
    const boards = await board.load();
    assert.deepEqual(boards.days[DAY], { best: 3300, wave: 4, attempts: 1, at: 7 });
    assert.equal((await streaks.load()).current, 1);

    const second = quitRun(endless(5100, 6), 8);
    assert.ok(second);
    const profile = await file(second, FRESH_PROFILE, board, streaks);
    assert.equal(profile.bestScore, 5100);
    assert.equal((await board.load()).endless?.best, 5100);
  });

  it('files nothing for a run with no score, a campaign run, boss practice, or a run that is already over', () => {
    assert.equal(quitRun(endless(0, 1), 1), null, 'nothing was earned');
    assert.equal(quitRun(campaign(5000), 1), null, 'the checkpoint carries a campaign score');
    const over = endless(5000);
    over.mode = 'over';
    assert.equal(quitRun(over, 1), null, 'a run that ended was filed when it ended');
    const menu = endless(5000);
    menu.mode = 'ready';
    assert.equal(quitRun(menu, 1), null);
    const practice = endless();
    practice.mode = 'over';
    startBossPractice(practice, 3);
    practice.score = 900;
    assert.equal(quitRun(practice, 1), null);
  });
});

describe('the best shown on the game-over card', () => {
  const profile: Profile = { ...FRESH_PROFILE, bestScore: 12_000, campaignScores: [{ score: 30_000, wave: 4, at: 1 }] };
  const boards = { days: { [DAY]: { best: 2500, wave: 3, attempts: 2, at: 1 } }, endless: { best: 12_000, wave: 9, at: 1 } };

  it('is the best on the run’s own board', () => {
    assert.equal(shownBest(endless(100), profile, boards), 12_000);
    assert.equal(shownBest(daily(100), profile, boards), 2500, 'today’s best, not the Endless best');
    assert.equal(shownBest(campaign(100), profile, boards), 30_000);
    assert.equal(shownBest(daily(100), profile, null), 0, 'before the boards have loaded');
  });

  it('counts the score on the card once the run is over, and never lets a daily raise the Endless best', () => {
    const state = daily(64_000);
    state.mode = 'over';
    assert.equal(shownBest(state, profile, boards), 64_000);
    assert.equal(shownBest(endless(100), profile, boards), 12_000);
    assert.equal(boardBest({ board: 'endless', dateKey: '' }, profile, boards), 12_000);
  });

  it('cheers a run that beats its board, and not the first daily run of a day', () => {
    const run = (board: FinishedRun['board'], score: number): FinishedRun => ({ board, score, wave: 2, sector: 1, dateKey: board === 'daily' ? DAY : '', at: 1 });
    assert.equal(beatsBoard(run('endless', 12_001), 12_000), true);
    assert.equal(beatsBoard(run('endless', 12_000), 12_000), false);
    assert.equal(beatsBoard(run('endless', 50), 0), true, 'a first Endless score is a best');
    assert.equal(beatsBoard(run('daily', 2600), 2500), true);
    assert.equal(beatsBoard(run('daily', 2600), 0), false, 'a day’s first run has nothing to beat');
    assert.equal(beatsBoard(run('campaign', 0), 0), false);
  });
});
