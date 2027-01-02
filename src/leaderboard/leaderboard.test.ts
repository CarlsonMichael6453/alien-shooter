import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { memoryStore } from '../ui/kv';
import { DAILY_KEEP, DAILY_KEY, LocalLeaderboard, dailyAllTime, dailyHistory, migrateBoardsToLocal, parseBoards, recordBoards } from './leaderboard';

describe('local leaderboard', () => {
  it('keeps the best daily score, counts every attempt, and tracks the all-time best', async () => {
    const board = new LocalLeaderboard(memoryStore());
    await board.submit({ kind: 'daily', dateKey: '2026-12-05' }, { score: 900, wave: 4, at: 1 });
    await board.submit({ kind: 'daily', dateKey: '2026-12-05' }, { score: 500, wave: 3, at: 2 });
    await board.submit({ kind: 'endless' }, { score: 700, wave: 5, at: 3 });
    await board.submit({ kind: 'endless' }, { score: 300, wave: 2, at: 4 });
    const boards = await board.load();
    assert.deepEqual(boards.days['2026-12-05'], { best: 900, wave: 4, attempts: 2, at: 1 });
    assert.equal((await board.personalBest({ kind: 'endless' }))?.score, 700);
    assert.equal(await board.personalBest({ kind: 'daily', dateKey: '2026-12-06' }), null);
  });

  it('survives a reload and bad saves, and trims old days', () => {
    let boards = parseBoards('{"days":{"bad":{"best":1},"2026-12-01":{"best":"x"}},"endless":7}');
    assert.deepEqual(Object.keys(boards.days), ['2026-12-01']);
    for (let d = 1; d <= DAILY_KEEP + 5; d += 1) {
      boards = recordBoards(boards, { kind: 'daily', dateKey: `2027-01-${String(d).padStart(2, '0')}` }, { score: d, wave: 1, at: d });
    }
    assert.equal(Object.keys(boards.days).length, DAILY_KEEP);
    assert.equal(dailyHistory(boards, 3)[0].dateKey, `2027-01-${DAILY_KEEP + 5}`);
    assert.equal(parseBoards('not json').endless, null);
  });
});

describe('moving saved UTC daily bests to local days', () => {
  const old = (days: Record<string, { best: number; wave: number; attempts: number; at: number }>) => ({ days, endless: null });

  it('folds a day dated after the local date into today, keeping the best score and every attempt', () => {
    const boards = old({
      '2026-12-05': { best: 400, wave: 3, attempts: 2, at: 1 },
      '2026-12-06': { best: 900, wave: 6, attempts: 1, at: 2 },
    });
    const moved = migrateBoardsToLocal(boards, '2026-12-05');
    assert.deepEqual(Object.keys(moved.days), ['2026-12-05']);
    assert.deepEqual(moved.days['2026-12-05'], { best: 900, wave: 6, attempts: 3, at: 2 });
    assert.equal(moved.keys, 'local');
  });

  it('keeps earlier days untouched and runs only once', () => {
    const boards = old({ '2026-12-01': { best: 10, wave: 1, attempts: 1, at: 1 } });
    const moved = migrateBoardsToLocal(boards, '2026-12-05');
    assert.deepEqual(moved.days, boards.days);
    assert.equal(migrateBoardsToLocal(moved, '2026-01-01'), moved);
  });

  it('writes the moved save back, and keeps the marker through later runs', async () => {
    const store = memoryStore({ [DAILY_KEY]: JSON.stringify(old({ '2999-01-01': { best: 5, wave: 2, attempts: 1, at: 1 } })) });
    const board = new LocalLeaderboard(store);
    const loaded = await board.load();
    assert.equal(loaded.keys, 'local');
    assert.equal(Object.keys(loaded.days).includes('2999-01-01'), false);
    const todayBest = Object.values(loaded.days)[0];
    assert.equal(todayBest.best, 5);
    await board.submit({ kind: 'daily', dateKey: '2026-12-05' }, { score: 1, wave: 1, at: 3 });
    assert.equal(JSON.parse((await store.getItem(DAILY_KEY)) as string).keys, 'local');
  });
});

describe('the all-time daily best', () => {
  it('is the best daily score ever made, kept after its day is trimmed, and is not moved by Endless', async () => {
    const store = memoryStore();
    const board = new LocalLeaderboard(store);
    await board.submit({ kind: 'endless' }, { score: 90_000, wave: 20, at: 1 });
    assert.equal(dailyAllTime(await board.load()), 0, 'an Endless run is not a daily score');
    await board.submit({ kind: 'daily', dateKey: '2027-01-01' }, { score: 8000, wave: 6, at: 2 });
    for (let d = 2; d <= DAILY_KEEP + 3; d += 1) {
      const date = new Date(Date.UTC(2027, 0, d));
      const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
      await board.submit({ kind: 'daily', dateKey: key }, { score: 100 + d, wave: 2, at: d });
    }
    const boards = await board.load();
    assert.equal(boards.days['2027-01-01'], undefined, 'the first day has dropped off the list');
    assert.equal(dailyAllTime(boards), 8000);
    // It survives a reload.
    assert.equal(dailyAllTime(await new LocalLeaderboard(store).load()), 8000);
    assert.equal(boards.endless?.best, 90_000);
  });

  it('reads the days still kept when an older save has no figure of its own', () => {
    const old = parseBoards(JSON.stringify({ keys: 'local', days: { '2026-12-30': { best: 4100, wave: 4, attempts: 1, at: 1 }, '2026-12-31': { best: 2600, wave: 3, attempts: 2, at: 2 } }, endless: { best: 50_000, wave: 12, at: 3 } }));
    assert.equal(old.dailyBest, undefined);
    assert.equal(dailyAllTime(old), 4100);
    assert.equal(dailyAllTime(parseBoards(null)), 0);
  });
});
