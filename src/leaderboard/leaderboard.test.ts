import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { memoryStore } from '../ui/kv';
import { DAILY_KEEP, LocalLeaderboard, dailyHistory, parseBoards, recordBoards } from './leaderboard';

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
